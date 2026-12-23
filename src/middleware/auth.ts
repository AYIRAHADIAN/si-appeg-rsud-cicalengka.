import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { appSettings, users } from '../db/schema.ts';

export interface DbUserContext {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  roleCode: string;
  actualRoleCode: string;
  employeeId: number | null;
  unitId: number | null;
  divisionScope: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUserContext;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Token autentikasi tidak ditemukan.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Token autentikasi kosong.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;

    const email = decoded.email ?? '';
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim()
        : email.split('@')[0] || 'Pengguna';

    // Check existing user by Firebase UID first, then by pre-registered email
    const existingRows = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    let dbUserRow = existingRows[0];

    if (!dbUserRow && email) {
      const byEmail = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
        .limit(1);
      if (byEmail[0]) {
        const [bound] = await db
          .update(users)
          .set({
            uid: decoded.uid,
            displayName: byEmail[0].displayName || displayName,
            updatedAt: new Date(),
          })
          .where(eq(users.id, byEmail[0].id))
          .returning();
        dbUserRow = bound;
      }
    }

    if (!dbUserRow) {
      const countRes = await db.select({ cnt: sql<number>`count(*)::int` }).from(users);
      const userCount = countRes[0]?.cnt ?? 0;
      const initialRole = userCount === 0 || email.toLowerCase() === 'rahadianayi@gmail.com' ? 'SUPER_ADMIN' : 'PEGAWAI';

      const inserted = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          displayName,
          roleCode: initialRole,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email, displayName, updatedAt: new Date() },
        })
        .returning();
      dbUserRow = inserted[0];
    }

    if (!dbUserRow.isActive) {
      res.status(403).json({ error: 'Akun pengguna tidak aktif. Hubungi Unit Kepegawaian.' });
      return;
    }

    let effectiveRole = dbUserRow.roleCode;
    const previewRoleHeader = req.headers['x-preview-role'];
    if (
      dbUserRow.roleCode === 'SUPER_ADMIN' &&
      typeof previewRoleHeader === 'string' &&
      ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'].includes(previewRoleHeader)
    ) {
      const modeRow = await db.select().from(appSettings).where(eq(appSettings.key, 'data_mode')).limit(1);
      const modeVal = (modeRow[0]?.value?.mode as string | undefined) ?? 'demo';
      if (modeVal === 'demo') {
        effectiveRole = previewRoleHeader;
      }
    }

    req.dbUser = {
      id: dbUserRow.id,
      uid: dbUserRow.uid,
      email: dbUserRow.email,
      displayName: dbUserRow.displayName,
      roleCode: effectiveRole,
      actualRoleCode: dbUserRow.roleCode,
      employeeId: dbUserRow.employeeId,
      unitId: dbUserRow.unitId,
      divisionScope: dbUserRow.divisionScope,
      isActive: dbUserRow.isActive,
    };

    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Sesi tidak valid atau kedaluwarsa.' });
  }
};

export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.roleCode)) {
      res.status(403).json({ error: 'Forbidden: Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}
