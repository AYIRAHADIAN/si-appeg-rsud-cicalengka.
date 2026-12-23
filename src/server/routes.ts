import { Router, type Response } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  appSettings,
  approvals,
  assessmentIndicators,
  assessmentInstruments,
  assessmentPeriods,
  assessmentResults,
  assessmentScores,
  assessmentSessions,
  auditLogs,
  competencyAssessments,
  competencyBank,
  employeeDocuments,
  employeeHistory,
  employees,
  followUpActions,
  integrityPledges,
  organizationalUnits,
  performanceRecords,
  positions,
  qualityIndicatorRecords,
  qualityIndicators,
  recommendations,
  roles,
  trainingRecords,
  users,
} from '../db/schema.ts';
import { ensureDemoDataSeeded, ensureReferenceData } from '../db/seed.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';
import {
  classifyScoreCategory,
  getRequiredDocTypesForEmployee,
  round2,
} from '../lib/domain-constants.ts';

let initPromise: Promise<void> | null = null;
async function ensureInitialized() {
  if (!initPromise) {
    initPromise = ensureDemoDataSeeded().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

async function getDataMode(): Promise<'demo' | 'production'> {
  const row = await db.select().from(appSettings).where(eq(appSettings.key, 'data_mode')).limit(1);
  return (row[0]?.value?.mode as 'demo' | 'production' | undefined) ?? 'demo';
}

async function logAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number,
  details: Record<string, unknown> = {},
  reason = '',
  isDemo = false,
) {
  try {
    await db.insert(auditLogs).values({
      userId: req.dbUser?.id ?? null,
      userEmail: req.dbUser?.email ?? 'system',
      userRole: req.dbUser?.roleCode ?? 'SYSTEM',
      action,
      entityType,
      entityId: String(entityId),
      details,
      reason,
      isDemo,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function resolveScopeForUser(req: AuthRequest, isDemo: boolean) {
  const user = req.dbUser!;
  const isPreview = user.actualRoleCode === 'SUPER_ADMIN' && user.roleCode !== 'SUPER_ADMIN';

  let unitId = user.unitId;
  let divisionScope = user.divisionScope;
  let employeeId = user.employeeId;

  if (isPreview && isDemo) {
    const demoUnits = await db
      .select()
      .from(organizationalUnits)
      .where(eq(organizationalUnits.isDemo, true));
    const demoEmps = await db.select().from(employees).where(eq(employees.isDemo, true));
    if (user.roleCode === 'KA_UNIT' && !unitId) {
      unitId = demoUnits.find((u) => u.code === 'INST-IGD')?.id ?? demoUnits[0]?.id ?? null;
    }
    if ((user.roleCode === 'KABAG_KABID' || user.roleCode === 'WAKIL_DIREKTUR') && !divisionScope) {
      divisionScope =
        user.roleCode === 'KABAG_KABID' ? 'Bidang Keperawatan' : 'Bidang Pelayanan Medis';
    }
    if (user.roleCode === 'PEGAWAI' && !employeeId) {
      employeeId = demoEmps[0]?.id ?? null;
    }
  }

  return { unitId, divisionScope, employeeId, roleCode: user.roleCode };
}

function filterEmployeesByScope<
  T extends { id: number; unitId: number | null; divisionName: string },
>(rows: T[], scope: { roleCode: string; unitId: number | null; divisionScope: string; employeeId: number | null }): T[] {
  if (['SUPER_ADMIN', 'ADMIN', 'DIREKTUR'].includes(scope.roleCode)) return rows;
  if (scope.roleCode === 'PEJABAT_PENILAI') {
    if (scope.unitId) return rows.filter((r) => r.unitId === scope.unitId);
    if (scope.divisionScope) return rows.filter((r) => r.divisionName === scope.divisionScope);
    return rows;
  }
  if (scope.roleCode === 'WAKIL_DIREKTUR' || scope.roleCode === 'KABAG_KABID') {
    if (!scope.divisionScope) return rows;
    return rows.filter((r) => r.divisionName === scope.divisionScope);
  }
  if (scope.roleCode === 'KA_UNIT') {
    if (!scope.unitId) return [];
    return rows.filter((r) => r.unitId === scope.unitId);
  }
  if (scope.roleCode === 'PEGAWAI') {
    if (!scope.employeeId) return [];
    return rows.filter((r) => r.id === scope.employeeId);
  }
  return [];
}

function handleError(res: Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'SI-APPEG RSUD Cicalengka' });
  });

  router.use(requireAuth);
  router.use(async (_req, res, next) => {
    try {
      await ensureInitialized();
      next();
    } catch (error) {
      handleError(res, error, 'Gagal menginisialisasi sistem database.');
    }
  });

  // 1. AUTH & CURRENT CONTEXT
  router.get('/auth/me', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);
      const allRoles = await db.select().from(roles);
      let linkedEmployee = null;
      if (scope.employeeId) {
        const empRows = await db
          .select()
          .from(employees)
          .where(eq(employees.id, scope.employeeId))
          .limit(1);
        linkedEmployee = empRows[0] ?? null;
      }
      res.json({
        user: {
          ...req.dbUser,
          effectiveUnitId: scope.unitId,
          effectiveDivisionScope: scope.divisionScope,
          effectiveEmployeeId: scope.employeeId,
        },
        linkedEmployee,
        dataMode: mode,
        roles: allRoles,
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat profil pengguna.');
    }
  });

  // 2. SETTINGS & DATA MODE (DEMO vs PRODUCTION)
  router.get('/settings', async (_req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(appSettings);
      const map: Record<string, unknown> = {};
      for (const r of rows) {
        map[r.key] = r.value;
      }
      res.json({ settings: map });
    } catch (error) {
      handleError(res, error, 'Gagal memuat pengaturan sistem.');
    }
  });

  router.put('/settings', requireRoles('SUPER_ADMIN'), async (req: AuthRequest, res) => {
    try {
      const { key, value } = req.body as { key?: string; value?: Record<string, unknown> };
      if (!key || !value || typeof value !== 'object') {
        res.status(400).json({ error: 'Parameter pengaturan tidak valid.' });
        return;
      }
      await db
        .insert(appSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value, updatedAt: new Date() },
        });
      const mode = await getDataMode();
      await logAudit(req, 'UPDATE_SETTINGS', 'APP_SETTINGS', key, value, 'Perubahan pengaturan sistem', mode === 'demo');
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menyimpan pengaturan.');
    }
  });

  router.post('/system/reset-demo', requireRoles('SUPER_ADMIN'), async (req: AuthRequest, res) => {
    try {
      await db.delete(auditLogs).where(eq(auditLogs.isDemo, true));
      await db.delete(approvals).where(eq(approvals.isDemo, true));
      await db.delete(followUpActions).where(eq(followUpActions.isDemo, true));
      await db.delete(recommendations).where(eq(recommendations.isDemo, true));
      await db.delete(qualityIndicatorRecords).where(eq(qualityIndicatorRecords.isDemo, true));
      await db.delete(performanceRecords).where(eq(performanceRecords.isDemo, true));
      await db.delete(integrityPledges).where(eq(integrityPledges.isDemo, true));
      await db.delete(employeeDocuments).where(eq(employeeDocuments.isDemo, true));
      await db.delete(trainingRecords).where(eq(trainingRecords.isDemo, true));
      await db.delete(competencyAssessments).where(eq(competencyAssessments.isDemo, true));
      await db.delete(assessmentResults).where(eq(assessmentResults.isDemo, true));
      await db.delete(assessmentScores).where(eq(assessmentScores.isDemo, true));
      await db.delete(assessmentSessions).where(eq(assessmentSessions.isDemo, true));
      await db.delete(assessmentPeriods).where(eq(assessmentPeriods.isDemo, true));
      await db.delete(employees).where(eq(employees.isDemo, true));
      await db.delete(positions).where(eq(positions.isDemo, true));
      await db.delete(organizationalUnits).where(eq(organizationalUnits.isDemo, true));
      await ensureDemoDataSeeded();
      await logAudit(req, 'RESET_DEMO_DATA', 'SYSTEM', 'DEMO', {}, 'Reset dataset demo SI-APPEG', true);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal mereset data demo.');
    }
  });

  // 3. ORGANIZATIONAL UNITS & POSITIONS
  router.get('/units', async (_req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const rows = await db
        .select()
        .from(organizationalUnits)
        .where(eq(organizationalUnits.isDemo, isDemo))
        .orderBy(organizationalUnits.name);
      res.json({ units: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat unit kerja.');
    }
  });

  router.post('/units', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const { code, name, category, parentDivision, headName, headTitle } = req.body;
      if (!code || !name || !category || !parentDivision) {
        res.status(400).json({ error: 'Kode, nama, kategori, dan bidang induk wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(organizationalUnits)
        .values({
          code: String(code).trim(),
          name: String(name).trim(),
          category: String(category).trim(),
          parentDivision: String(parentDivision).trim(),
          headName: String(headName ?? '').trim(),
          headTitle: String(headTitle ?? '').trim(),
          isActive: true,
          isDemo,
        })
        .returning();
      await logAudit(req, 'CREATE_UNIT', 'ORGANIZATIONAL_UNIT', created.id, created, '', isDemo);
      res.status(201).json({ unit: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan unit kerja.');
    }
  });

  router.put('/units/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { code, name, category, parentDivision, headName, headTitle, isActive } = req.body;
      const [updated] = await db
        .update(organizationalUnits)
        .set({
          code: String(code ?? '').trim(),
          name: String(name ?? '').trim(),
          category: String(category ?? '').trim(),
          parentDivision: String(parentDivision ?? '').trim(),
          headName: String(headName ?? '').trim(),
          headTitle: String(headTitle ?? '').trim(),
          isActive: Boolean(isActive ?? true),
        })
        .where(eq(organizationalUnits.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Unit kerja tidak ditemukan.' });
        return;
      }
      await logAudit(req, 'UPDATE_UNIT', 'ORGANIZATIONAL_UNIT', id, updated, '', updated.isDemo);
      res.json({ unit: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui unit kerja.');
    }
  });

  router.delete('/units/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID unit kerja tidak valid.' });
        return;
      }
      const existing = await db.select().from(organizationalUnits).where(eq(organizationalUnits.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Unit kerja tidak ditemukan.' });
        return;
      }
      await db.update(employees).set({ unitId: null }).where(eq(employees.unitId, id));
      await db.update(users).set({ unitId: null }).where(eq(users.unitId, id));
      await db.delete(organizationalUnits).where(eq(organizationalUnits.id, id));
      await logAudit(req, 'DELETE_UNIT', 'ORGANIZATIONAL_UNIT', id, { code: existing[0].code, name: existing[0].name }, 'Hapus unit kerja', existing[0].isDemo);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus unit kerja.');
    }
  });

  router.get('/positions', async (_req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const rows = await db
        .select()
        .from(positions)
        .where(eq(positions.isDemo, isDemo))
        .orderBy(positions.title);
      res.json({ positions: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat jabatan dan profesi.');
    }
  });

  router.post('/positions', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const { code, title, professionGroup, positionType, description, requiredCompetencies } = req.body;
      if (!code || !title || !professionGroup || !positionType) {
        res.status(400).json({ error: 'Data jabatan tidak lengkap.' });
        return;
      }
      const [created] = await db
        .insert(positions)
        .values({
          code: String(code).trim(),
          title: String(title).trim(),
          professionGroup: String(professionGroup).trim(),
          positionType: String(positionType).trim(),
          description: String(description ?? '').trim(),
          requiredCompetencies: Array.isArray(requiredCompetencies) ? requiredCompetencies : [],
          isDemo,
        })
        .returning();
      await logAudit(req, 'CREATE_POSITION', 'POSITION', created.id, { code: created.code, title: created.title }, '', isDemo);
      res.status(201).json({ position: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan jabatan.');
    }
  });

  router.delete('/positions/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID jabatan tidak valid.' });
        return;
      }
      const existing = await db.select().from(positions).where(eq(positions.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Jabatan tidak ditemukan.' });
        return;
      }
      await db.update(employees).set({ positionId: null }).where(eq(employees.positionId, id));
      await db.delete(positions).where(eq(positions.id, id));
      await logAudit(req, 'DELETE_POSITION', 'POSITION', id, { code: existing[0].code, title: existing[0].title }, 'Hapus jabatan', existing[0].isDemo);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus jabatan.');
    }
  });

  // 4. MASTER PEGAWAI (EMPLOYEES)
  router.get('/employees', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);
      const rows = await db
        .select()
        .from(employees)
        .where(eq(employees.isDemo, isDemo))
        .orderBy(employees.fullNameWithTitle);
      const filtered = filterEmployeesByScope(rows, scope);
      res.json({ employees: filtered });
    } catch (error) {
      handleError(res, error, 'Gagal memuat database master pegawai.');
    }
  });

  router.post('/employees', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const b = req.body;
      if (!b.nik || !b.nipNrp || !b.fullNameWithTitle || !b.employmentStatus || !b.unitName) {
        res.status(400).json({ error: 'NIK, NIP/NRP, Nama Lengkap, Status Kepegawaian, dan Unit Kerja wajib diisi.' });
        return;
      }

      const [created] = await db
        .insert(employees)
        .values({
          nik: String(b.nik).trim(),
          nipNrp: String(b.nipNrp).trim(),
          fullNameWithTitle: String(b.fullNameWithTitle).trim(),
          birthPlace: String(b.birthPlace ?? 'Bandung'),
          birthDate: String(b.birthDate ?? '1990-01-01'),
          gender: String(b.gender ?? 'Laki-laki'),
          lastEducation: String(b.lastEducation ?? 'S1'),
          educationMajor: String(b.educationMajor ?? ''),
          positionId: b.positionId ? Number(b.positionId) : null,
          positionTitle: String(b.positionTitle ?? 'Pelaksana'),
          positionType: String(b.positionType ?? 'Pelaksana'),
          professionGroup: String(b.professionGroup ?? 'Tenaga Administrasi'),
          rankGrade: String(b.rankGrade ?? '-'),
          employmentStatus: String(b.employmentStatus),
          unitId: b.unitId ? Number(b.unitId) : null,
          unitName: String(b.unitName),
          divisionName: String(b.divisionName ?? 'Bagian Tata Usaha'),
          startWorkDate: String(b.startWorkDate ?? '2024-01-01'),
          tenureMonths: Number(b.tenureMonths ?? 0),
          contractNumber: String(b.contractNumber ?? '-'),
          contractStartDate: String(b.contractStartDate ?? ''),
          contractEndDate: String(b.contractEndDate ?? ''),
          supervisorName: String(b.supervisorName ?? ''),
          supervisorPosition: String(b.supervisorPosition ?? ''),
          maritalStatus: String(b.maritalStatus ?? 'Belum Kawin'),
          childrenCount: Number(b.childrenCount ?? 0),
          email: String(b.email ?? ''),
          phone: String(b.phone ?? ''),
          isActive: b.isActive !== false,
          isDemo,
        })
        .returning();

      // Initialize 18 document checklist items for this employee
      const reqDocs = getRequiredDocTypesForEmployee(created.employmentStatus, created.professionGroup);
      for (const d of reqDocs) {
        await db.insert(employeeDocuments).values({
          employeeId: created.id,
          docType: d.docType,
          docLabel: d.docLabel,
          isRequired: d.isRequired,
          status: 'BELUM_LENGKAP',
          isDemo,
        });
      }

      // Initialize 2026 performance monitoring row
      await db.insert(performanceRecords).values({
        employeeId: created.id,
        year: 2026,
        isFunctionalPosition: created.positionType === 'Fungsional' && created.employmentStatus === 'PNS',
        isDemo,
      });

      // Initialize 2027 Integrity Pledge row
      const activePeriods = await db
        .select()
        .from(assessmentPeriods)
        .where(eq(assessmentPeriods.isDemo, isDemo))
        .limit(1);
      if (activePeriods[0]) {
        await db.insert(integrityPledges).values({
          periodId: activePeriods[0].id,
          employeeId: created.id,
          year: 2027,
          officialName: created.supervisorName,
          officialTitle: created.supervisorPosition,
          status: 'BELUM_TANDATANGAN',
          isDemo,
        });
      }

      await db.insert(employeeHistory).values({
        employeeId: created.id,
        changedBy: req.dbUser!.email,
        changeSummary: 'Penambahan data pegawai baru',
        newData: created as unknown as Record<string, unknown>,
      });
      await logAudit(req, 'CREATE_EMPLOYEE', 'EMPLOYEE', created.id, { name: created.fullNameWithTitle }, '', isDemo);
      res.status(201).json({ employee: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan data pegawai.');
    }
  });

  router.put('/employees/:id', async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const existingRows = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Data pegawai tidak ditemukan.' });
        return;
      }

      if (scope.roleCode === 'PEGAWAI' && scope.employeeId !== id) {
        res.status(403).json({ error: 'Anda hanya dapat memperbarui data pribadi Anda sendiri.' });
        return;
      }
      if (!['SUPER_ADMIN', 'ADMIN', 'PEGAWAI'].includes(scope.roleCode)) {
        res.status(403).json({ error: 'Hanya Superadmin, Admin, atau pegawai bersangkutan yang dapat mengubah data master.' });
        return;
      }

      const b = req.body;
      const updatePayload =
        scope.roleCode === 'PEGAWAI'
          ? {
              maritalStatus: String(b.maritalStatus ?? existing.maritalStatus),
              childrenCount: Number(b.childrenCount ?? existing.childrenCount),
              email: String(b.email ?? existing.email),
              phone: String(b.phone ?? existing.phone),
              lastEducation: String(b.lastEducation ?? existing.lastEducation),
              educationMajor: String(b.educationMajor ?? existing.educationMajor),
              updatedAt: new Date(),
            }
          : {
              nik: String(b.nik ?? existing.nik),
              nipNrp: String(b.nipNrp ?? existing.nipNrp),
              fullNameWithTitle: String(b.fullNameWithTitle ?? existing.fullNameWithTitle),
              birthPlace: String(b.birthPlace ?? existing.birthPlace),
              birthDate: String(b.birthDate ?? existing.birthDate),
              gender: String(b.gender ?? existing.gender),
              lastEducation: String(b.lastEducation ?? existing.lastEducation),
              educationMajor: String(b.educationMajor ?? existing.educationMajor),
              positionId: b.positionId ? Number(b.positionId) : existing.positionId,
              positionTitle: String(b.positionTitle ?? existing.positionTitle),
              positionType: String(b.positionType ?? existing.positionType),
              professionGroup: String(b.professionGroup ?? existing.professionGroup),
              rankGrade: String(b.rankGrade ?? existing.rankGrade),
              employmentStatus: String(b.employmentStatus ?? existing.employmentStatus),
              unitId: b.unitId ? Number(b.unitId) : existing.unitId,
              unitName: String(b.unitName ?? existing.unitName),
              divisionName: String(b.divisionName ?? existing.divisionName),
              startWorkDate: String(b.startWorkDate ?? existing.startWorkDate),
              tenureMonths: Number(b.tenureMonths ?? existing.tenureMonths),
              contractNumber: String(b.contractNumber ?? existing.contractNumber),
              contractStartDate: String(b.contractStartDate ?? existing.contractStartDate),
              contractEndDate: String(b.contractEndDate ?? existing.contractEndDate),
              supervisorName: String(b.supervisorName ?? existing.supervisorName),
              supervisorPosition: String(b.supervisorPosition ?? existing.supervisorPosition),
              maritalStatus: String(b.maritalStatus ?? existing.maritalStatus),
              childrenCount: Number(b.childrenCount ?? existing.childrenCount),
              email: String(b.email ?? existing.email),
              phone: String(b.phone ?? existing.phone),
              isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
              updatedAt: new Date(),
            };

      const [updated] = await db
        .update(employees)
        .set(updatePayload)
        .where(eq(employees.id, id))
        .returning();

      await db.insert(employeeHistory).values({
        employeeId: id,
        changedBy: req.dbUser!.email,
        changeSummary:
          scope.roleCode === 'PEGAWAI' ? 'Pembaruan data mandiri pegawai' : 'Pembaruan data master oleh Kepegawaian',
        previousData: existing as unknown as Record<string, unknown>,
        newData: updated as unknown as Record<string, unknown>,
      });
      await logAudit(req, 'UPDATE_EMPLOYEE', 'EMPLOYEE', id, { name: updated.fullNameWithTitle }, '', existing.isDemo);
      res.json({ employee: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui data pegawai.');
    }
  });

  router.get('/employees/:id/history', async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const rows = await db
        .select()
        .from(employeeHistory)
        .where(eq(employeeHistory.employeeId, id))
        .orderBy(desc(employeeHistory.createdAt));
      res.json({ history: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat riwayat perubahan pegawai.');
    }
  });

  router.delete('/employees/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID pegawai tidak valid.' });
        return;
      }
      const existing = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Data pegawai tidak ditemukan.' });
        return;
      }
      await db.update(users).set({ employeeId: null }).where(eq(users.employeeId, id));
      await db.delete(employees).where(eq(employees.id, id));
      await logAudit(req, 'DELETE_EMPLOYEE', 'EMPLOYEE', id, { name: existing[0].fullNameWithTitle, nipNrp: existing[0].nipNrp }, 'Hapus data pegawai', existing[0].isDemo);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus data pegawai.');
    }
  });

  router.post('/employees/import', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const { rows } = req.body as { rows?: Array<Record<string, unknown>> };
      if (!Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ error: 'Tidak ada baris data pegawai untuk diimpor.' });
        return;
      }

      const activePeriods = await db
        .select()
        .from(assessmentPeriods)
        .where(eq(assessmentPeriods.isDemo, isDemo))
        .limit(1);
      const unitList = await db.select().from(organizationalUnits).where(eq(organizationalUnits.isDemo, isDemo));

      let importedCount = 0;
      for (const r of rows.slice(0, 500)) {
        const fullName = String(r.fullNameWithTitle ?? r['Nama Lengkap'] ?? '').trim();
        const nik = String(r.nik ?? r['NIK'] ?? '').trim();
        const nipNrp = String(r.nipNrp ?? r['NIP/NRP'] ?? '').trim();
        if (!fullName || !nik || !nipNrp) continue;

        const unitName = String(r.unitName ?? r['Unit Kerja'] ?? 'Subbagian Umum dan Kepegawaian').trim();
        const matchedUnit = unitList.find((u) => u.name.toLowerCase() === unitName.toLowerCase());
        const status = String(r.employmentStatus ?? r['Status Kepegawaian'] ?? 'BLUD').trim().toUpperCase();
        const professionGroup = String(r.professionGroup ?? r['Kelompok Profesi'] ?? 'Tenaga Administrasi').trim();

        const [created] = await db
          .insert(employees)
          .values({
            nik,
            nipNrp,
            fullNameWithTitle: fullName,
            birthPlace: String(r.birthPlace ?? r['Tempat Lahir'] ?? 'Bandung'),
            birthDate: String(r.birthDate ?? r['Tanggal Lahir'] ?? '1990-01-01'),
            gender: String(r.gender ?? r['Jenis Kelamin'] ?? 'Laki-laki'),
            lastEducation: String(r.lastEducation ?? r['Pendidikan Terakhir'] ?? 'S1'),
            educationMajor: String(r.educationMajor ?? r['Jurusan'] ?? ''),
            positionTitle: String(r.positionTitle ?? r['Jabatan'] ?? 'Staf Pelaksana'),
            positionType: String(r.positionType ?? r['Jenis Jabatan'] ?? 'Pelaksana'),
            professionGroup,
            rankGrade: String(r.rankGrade ?? r['Pangkat/Golongan'] ?? '-'),
            employmentStatus: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'].includes(status) ? status : 'BLUD',
            unitId: matchedUnit?.id ?? null,
            unitName: matchedUnit?.name ?? unitName,
            divisionName: matchedUnit?.parentDivision ?? String(r.divisionName ?? r['Bidang/Bagian'] ?? 'Bagian Tata Usaha'),
            startWorkDate: String(r.startWorkDate ?? r['Tanggal Mulai Kerja'] ?? '2024-01-01'),
            tenureMonths: Number(r.tenureMonths ?? r['Masa Kerja (Bulan)'] ?? 12),
            contractNumber: String(r.contractNumber ?? r['Nomor Perjanjian Kerja'] ?? '-'),
            contractStartDate: String(r.contractStartDate ?? ''),
            contractEndDate: String(r.contractEndDate ?? ''),
            supervisorName: String(r.supervisorName ?? r['Nama Atasan Langsung'] ?? ''),
            supervisorPosition: String(r.supervisorPosition ?? r['Jabatan Atasan'] ?? ''),
            isActive: true,
            isDemo,
          })
          .returning();

        const reqDocs = getRequiredDocTypesForEmployee(created.employmentStatus, created.professionGroup);
        for (const d of reqDocs) {
          await db.insert(employeeDocuments).values({
            employeeId: created.id,
            docType: d.docType,
            docLabel: d.docLabel,
            isRequired: d.isRequired,
            status: 'BELUM_LENGKAP',
            isDemo,
          });
        }
        await db.insert(performanceRecords).values({
          employeeId: created.id,
          year: 2026,
          isFunctionalPosition: created.positionType === 'Fungsional' && created.employmentStatus === 'PNS',
          isDemo,
        });
        if (activePeriods[0]) {
          await db.insert(integrityPledges).values({
            periodId: activePeriods[0].id,
            employeeId: created.id,
            year: 2027,
            status: 'BELUM_TANDATANGAN',
            isDemo,
          });
        }
        importedCount++;
      }

      await logAudit(req, 'IMPORT_EMPLOYEES_EXCEL', 'EMPLOYEE', 'BATCH', { importedCount }, 'Impor data Excel', isDemo);
      res.json({ importedCount });
    } catch (error) {
      handleError(res, error, 'Gagal mengimpor data pegawai dari Excel.');
    }
  });

  // 5. DOCUMENTS (MODUL 2)
  router.get('/documents', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ documents: [], employeeSummary: [], unitSummary: [] });
        return;
      }

      const docs = await db
        .select({
          id: employeeDocuments.id,
          employeeId: employeeDocuments.employeeId,
          docType: employeeDocuments.docType,
          docLabel: employeeDocuments.docLabel,
          isRequired: employeeDocuments.isRequired,
          fileName: employeeDocuments.fileName,
          fileMime: employeeDocuments.fileMime,
          fileSize: employeeDocuments.fileSize,
          status: employeeDocuments.status,
          deficiencyNote: employeeDocuments.deficiencyNote,
          uploadedAt: employeeDocuments.uploadedAt,
          verifiedBy: employeeDocuments.verifiedBy,
          verifiedAt: employeeDocuments.verifiedAt,
          history: employeeDocuments.history,
          updatedAt: employeeDocuments.updatedAt,
        })
        .from(employeeDocuments)
        .where(and(eq(employeeDocuments.isDemo, isDemo), inArray(employeeDocuments.employeeId, allowedIds)));

      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      const employeeSummary = allowedEmps.map((e) => {
        const eDocs = docs.filter((d) => d.employeeId === e.id);
        const reqDocs = eDocs.filter((d) => d.isRequired);
        const baseList = reqDocs.length > 0 ? reqDocs : eDocs;
        const verifiedCount = baseList.filter((d) => d.status === 'TERVERIFIKASI').length;
        const uploadedCount = baseList.filter((d) => d.status !== 'BELUM_LENGKAP').length;
        const completionPct = baseList.length > 0 ? round2((verifiedCount / baseList.length) * 100) : 0;
        const uploadPct = baseList.length > 0 ? round2((uploadedCount / baseList.length) * 100) : 0;
        return {
          employeeId: e.id,
          fullNameWithTitle: e.fullNameWithTitle,
          nipNrp: e.nipNrp,
          employmentStatus: e.employmentStatus,
          unitName: e.unitName,
          totalRequired: baseList.length,
          uploadedCount,
          verifiedCount,
          completionPct,
          uploadPct,
        };
      });

      const unitGroups: Record<string, { unitName: string; totalReq: number; totalVerified: number }> = {};
      for (const s of employeeSummary) {
        const emp = empMap.get(s.employeeId);
        const uName = emp?.unitName ?? 'Lainnya';
        if (!unitGroups[uName]) unitGroups[uName] = { unitName: uName, totalReq: 0, totalVerified: 0 };
        unitGroups[uName].totalReq += s.totalRequired;
        unitGroups[uName].totalVerified += s.verifiedCount;
      }
      const unitSummary = Object.values(unitGroups).map((u) => ({
        unitName: u.unitName,
        completionPct: u.totalReq > 0 ? round2((u.totalVerified / u.totalReq) * 100) : 0,
        totalRequired: u.totalReq,
        totalVerified: u.totalVerified,
      }));

      res.json({ documents: docs, employeeSummary, unitSummary });
    } catch (error) {
      handleError(res, error, 'Gagal memuat data dokumen kepegawaian.');
    }
  });

  router.get('/documents/:id/file', async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const rows = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, id)).limit(1);
      const doc = rows[0];
      if (!doc || !doc.fileDataUrl) {
        res.status(404).json({ error: 'Berkas dokumen belum diunggah atau tidak ditemukan.' });
        return;
      }
      res.json({ fileName: doc.fileName, fileMime: doc.fileMime, fileDataUrl: doc.fileDataUrl });
    } catch (error) {
      handleError(res, error, 'Gagal mengunduh berkas dokumen.');
    }
  });

  router.post('/documents/:id/upload', async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { fileName, fileMime, fileSize, fileDataUrl } = req.body;
      if (!fileName || !fileDataUrl) {
        res.status(400).json({ error: 'Nama file dan konten file wajib diisi.' });
        return;
      }
      const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (fileMime && !allowedMimes.includes(String(fileMime).toLowerCase())) {
        res.status(400).json({ error: 'Format dokumen harus PDF, JPG, atau PNG.' });
        return;
      }
      if (Number(fileSize) > 6 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran berkas maksimal 5 MB.' });
        return;
      }

      const rows = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Item dokumen tidak ditemukan.' });
        return;
      }

      const scope = await resolveScopeForUser(req, existing.isDemo);
      if (scope.roleCode === 'PEGAWAI' && scope.employeeId !== existing.employeeId) {
        res.status(403).json({ error: 'Anda hanya dapat mengunggah dokumen milik Anda sendiri.' });
        return;
      }

      const nextHistory = [
        ...(existing.history ?? []),
        {
          date: new Date().toISOString().slice(0, 10),
          action: `Unggah berkas: ${String(fileName)}`,
          actor: req.dbUser!.displayName,
        },
      ];

      const [updated] = await db
        .update(employeeDocuments)
        .set({
          fileName: String(fileName),
          fileMime: String(fileMime || 'application/pdf'),
          fileSize: Number(fileSize || 0),
          fileDataUrl: String(fileDataUrl),
          status: 'MENUNGGU_VERIFIKASI',
          deficiencyNote: '',
          uploadedAt: new Date(),
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(employeeDocuments.id, id))
        .returning();

      await logAudit(req, 'UPLOAD_DOCUMENT', 'EMPLOYEE_DOCUMENT', id, { docType: existing.docType, fileName }, '', existing.isDemo);
      res.json({ document: { ...updated, fileDataUrl: undefined } });
    } catch (error) {
      handleError(res, error, 'Gagal mengunggah dokumen kepegawaian.');
    }
  });

  router.post(
    '/documents/:id/verify',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const { status, deficiencyNote } = req.body;
        if (!['TERVERIFIKASI', 'DITOLAK', 'BELUM_LENGKAP'].includes(String(status))) {
          res.status(400).json({ error: 'Status verifikasi tidak valid.' });
          return;
        }
        const rows = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, id)).limit(1);
        const existing = rows[0];
        if (!existing) {
          res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
          return;
        }
        const nextHistory = [
          ...(existing.history ?? []),
          {
            date: new Date().toISOString().slice(0, 10),
            action: `Status diubah menjadi ${status}`,
            actor: req.dbUser!.displayName,
            note: String(deficiencyNote ?? ''),
          },
        ];
        const [updated] = await db
          .update(employeeDocuments)
          .set({
            status: String(status),
            deficiencyNote: String(deficiencyNote ?? ''),
            verifiedBy: req.dbUser!.displayName,
            verifiedAt: new Date(),
            history: nextHistory,
            updatedAt: new Date(),
          })
          .where(eq(employeeDocuments.id, id))
          .returning();

        await logAudit(req, 'VERIFY_DOCUMENT', 'EMPLOYEE_DOCUMENT', id, { status, deficiencyNote }, String(deficiencyNote ?? ''), existing.isDemo);
        res.json({ document: { ...updated, fileDataUrl: undefined } });
      } catch (error) {
        handleError(res, error, 'Gagal memverifikasi dokumen.');
      }
    },
  );

  // 6. ASSESSMENT INSTRUMENTS & ANNUAL SESSIONS (MODUL 3 & 4)
  router.get('/assessments/instruments', async (_req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const periods = await db
        .select()
        .from(assessmentPeriods)
        .where(eq(assessmentPeriods.isDemo, isDemo))
        .orderBy(desc(assessmentPeriods.year));
      const period = periods[0];
      if (!period) {
        res.json({ period: null, instruments: [] });
        return;
      }
      const instruments = await db
        .select()
        .from(assessmentInstruments)
        .where(eq(assessmentInstruments.periodId, period.id))
        .orderBy(assessmentInstruments.sortOrder);
      const indicators = await db
        .select()
        .from(assessmentIndicators)
        .where(inArray(assessmentIndicators.instrumentId, instruments.map((i) => i.id)))
        .orderBy(assessmentIndicators.sortOrder);

      const combined = instruments.map((inst) => ({
        ...inst,
        indicators: indicators.filter((ind) => ind.instrumentId === inst.id),
      }));
      res.json({ period, instruments: combined });
    } catch (error) {
      handleError(res, error, 'Gagal memuat instrumen assessment.');
    }
  });

  router.put('/assessments/weights', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const { periodId, weights } = req.body as { periodId?: number; weights?: Record<string, number> };
      if (!periodId || !weights) {
        res.status(400).json({ error: 'Periode dan bobot penilaian wajib diisi.' });
        return;
      }
      const total = Object.values(weights).reduce((a, b) => a + Number(b), 0);
      if (Math.abs(total - 100) > 0.5) {
        res.status(400).json({ error: `Total bobot 7 aspek harus berjumlah 100% (saat ini: ${round2(total)}%).` });
        return;
      }

      const [updatedPeriod] = await db
        .update(assessmentPeriods)
        .set({ aspectWeights: weights })
        .where(eq(assessmentPeriods.id, Number(periodId)))
        .returning();

      for (const [aspStr, w] of Object.entries(weights)) {
        await db
          .update(assessmentInstruments)
          .set({ weight: Number(w) })
          .where(
            and(
              eq(assessmentInstruments.periodId, Number(periodId)),
              eq(assessmentInstruments.aspectNumber, Number(aspStr)),
            ),
          );
      }

      await logAudit(req, 'UPDATE_ASSESSMENT_WEIGHTS', 'ASSESSMENT_PERIOD', periodId, weights, 'Penyesuaian bobot oleh Kepegawaian', updatedPeriod?.isDemo ?? false);
      res.json({ ok: true, period: updatedPeriod });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui bobot assessment.');
    }
  });

  router.get('/assessments/sessions', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ sessions: [] });
        return;
      }

      const sessions = await db
        .select()
        .from(assessmentSessions)
        .where(and(eq(assessmentSessions.isDemo, isDemo), inArray(assessmentSessions.employeeId, allowedIds)))
        .orderBy(desc(assessmentSessions.updatedAt));

      const sessionIds = sessions.map((s) => s.id);
      const scores =
        sessionIds.length > 0
          ? await db.select().from(assessmentScores).where(inArray(assessmentScores.sessionId, sessionIds))
          : [];
      const results =
        sessionIds.length > 0
          ? await db.select().from(assessmentResults).where(inArray(assessmentResults.sessionId, sessionIds))
          : [];

      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      const enriched = sessions
        .map((s) => {
          const result = results.find((r) => r.sessionId === s.id) ?? null;
          // Pegawai can only view their own published results or self-assessment
          if (scope.roleCode === 'PEGAWAI' && s.sessionType === 'ATASAN' && result && !result.isPublished) {
            return {
              ...s,
              employee: empMap.get(s.employeeId) ?? null,
              scores: [],
              result: { ...result, hiddenUntilPublished: true },
            };
          }
          return {
            ...s,
            employee: empMap.get(s.employeeId) ?? null,
            scores: scores.filter((sc) => sc.sessionId === s.id),
            result,
          };
        });

      res.json({ sessions: enriched });
    } catch (error) {
      handleError(res, error, 'Gagal memuat sesi assessment.');
    }
  });

  router.post(
    '/assessments/sessions',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'),
    async (req: AuthRequest, res) => {
      try {
        const mode = await getDataMode();
        const isDemo = mode === 'demo';
        const scope = await resolveScopeForUser(req, isDemo);

        const {
          employeeId,
          periodId,
          sessionType = 'ATASAN',
          scores,
          aspectNotes = {},
          overallNote = '',
          submitForVerification = false,
        } = req.body as {
          employeeId: number;
          periodId: number;
          sessionType?: string;
          scores: Array<{ indicatorId: number; aspectNumber: number; score: number; assessorNote?: string }>;
          aspectNotes?: Record<string, string>;
          overallNote?: string;
          submitForVerification?: boolean;
        };

        if (!employeeId || !periodId || !Array.isArray(scores) || scores.length === 0) {
          res.status(400).json({ error: 'Pegawai, periode, dan nilai indikator wajib diisi.' });
          return;
        }

        const empRows = await db.select().from(employees).where(eq(employees.id, Number(employeeId))).limit(1);
        const emp = empRows[0];
        if (!emp) {
          res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
          return;
        }

        // Enforce Assessor Authority (Ketentuan #7: Setiap asesor hanya dapat menilai pegawai sesuai kewenangan)
        if (scope.roleCode === 'PEGAWAI') {
          if (scope.employeeId !== emp.id || sessionType !== 'MANDIRI') {
            res.status(403).json({ error: 'Pegawai hanya diperbolehkan mengisi Assessment Mandiri milik sendiri.' });
            return;
          }
        } else if (scope.roleCode === 'PEJABAT_PENILAI') {
          if (scope.unitId && emp.unitId !== scope.unitId) {
            res.status(403).json({ error: 'Pejabat penilai hanya berwenang menilai pegawai di unit kerjanya.' });
            return;
          }
          if (!scope.unitId && scope.divisionScope && emp.divisionName !== scope.divisionScope) {
            res.status(403).json({ error: 'Pejabat penilai hanya berwenang menilai pegawai di bawah koordinasinya.' });
            return;
          }
        } else if (scope.roleCode === 'KA_UNIT' && scope.unitId && emp.unitId !== scope.unitId) {
          res.status(403).json({ error: 'Asesor unit hanya berwenang menilai pegawai di unit kerjanya.' });
          return;
        } else if (scope.roleCode === 'KABAG_KABID' && scope.divisionScope && emp.divisionName !== scope.divisionScope) {
          res.status(403).json({ error: 'Kepala Bagian/Bidang hanya berwenang menilai pegawai di bawah koordinasinya.' });
          return;
        }

        // Check existing session for same employee/period/sessionType
        const existingSessions = await db
          .select()
          .from(assessmentSessions)
          .where(
            and(
              eq(assessmentSessions.periodId, Number(periodId)),
              eq(assessmentSessions.employeeId, emp.id),
              eq(assessmentSessions.sessionType, sessionType),
            ),
          )
          .limit(1);

        let session = existingSessions[0];
        if (session && session.status === 'DISAHKAN') {
          res.status(409).json({
            error: 'Penilaian sudah disahkan. Perubahan nilai harus melalui mekanisme Pembukaan Kembali oleh Unit Kepegawaian dengan alasan.',
          });
          return;
        }

        const nextStatus = submitForVerification ? 'MENUNGGU_VERIFIKASI' : 'DRAFT';

        if (!session) {
          const [created] = await db
            .insert(assessmentSessions)
            .values({
              periodId: Number(periodId),
              employeeId: emp.id,
              assessorUserId: req.dbUser!.id,
              assessorName: req.dbUser!.displayName,
              assessorRole: scope.roleCode,
              sessionType,
              status: nextStatus,
              aspectNotes,
              overallNote,
              submittedAt: submitForVerification ? new Date() : null,
              isDemo,
            })
            .returning();
          session = created;
        } else {
          // Record history snapshot before updating
          const prevResult = await db
            .select()
            .from(assessmentResults)
            .where(eq(assessmentResults.sessionId, session.id))
            .limit(1);
          const historySnap = [
            ...(session.scoreHistory ?? []),
            {
              version: session.versionNumber,
              updatedAt: new Date().toISOString(),
              actor: req.dbUser!.displayName,
              previousScore: prevResult[0]?.finalScore ?? null,
              statusBefore: session.status,
            },
          ];

          const [updated] = await db
            .update(assessmentSessions)
            .set({
              assessorUserId: req.dbUser!.id,
              assessorName: req.dbUser!.displayName,
              status: nextStatus,
              aspectNotes,
              overallNote,
              submittedAt: submitForVerification ? new Date() : session.submittedAt,
              versionNumber: session.versionNumber + 1,
              scoreHistory: historySnap,
              updatedAt: new Date(),
            })
            .where(eq(assessmentSessions.id, session.id))
            .returning();
          session = updated;
          await db.delete(assessmentScores).where(eq(assessmentScores.sessionId, session.id));
        }

        // Insert validated indicator scores (0-100) and compute aspect & final scores
        const aspectBuckets: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
        for (const sc of scores) {
          const clamped = Math.max(0, Math.min(100, round2(Number(sc.score))));
          aspectBuckets[Number(sc.aspectNumber)]?.push(clamped);
          await db.insert(assessmentScores).values({
            sessionId: session.id,
            indicatorId: Number(sc.indicatorId),
            aspectNumber: Number(sc.aspectNumber),
            score: clamped,
            assessorNote: String(sc.assessorNote ?? ''),
            isDemo,
          });
        }

        // Load period weights (default equal weights 1/7 each if equal)
        const periodRows = await db.select().from(assessmentPeriods).where(eq(assessmentPeriods.id, Number(periodId))).limit(1);
        const weights = periodRows[0]?.aspectWeights ?? {};

        const aspectScoresMap: Record<string, number> = {};
        let weightedSum = 0;
        let weightTotal = 0;
        let simpleSum = 0;
        let aspectCount = 0;

        for (let a = 1; a <= 7; a++) {
          const arr = aspectBuckets[a];
          const avg = arr.length > 0 ? round2(arr.reduce((x, y) => x + y, 0) / arr.length) : 0;
          aspectScoresMap[String(a)] = avg;
          simpleSum += avg;
          aspectCount++;
          const w = Number(weights[String(a)] ?? 14.2857);
          weightedSum += avg * w;
          weightTotal += w;
        }

        // Default: equal weights => exact average of 7 aspects; if custom weights configured => weighted average
        const isDefaultEqual = Object.values(weights).every((w) => Math.abs(Number(w) - 14.2857) < 0.05);
        const finalScore = isDefaultEqual
          ? round2(simpleSum / aspectCount)
          : round2(weightTotal > 0 ? weightedSum / weightTotal : simpleSum / aspectCount);
        const category = classifyScoreCategory(finalScore);

        await db
          .insert(assessmentResults)
          .values({
            sessionId: session.id,
            employeeId: emp.id,
            periodId: Number(periodId),
            aspectScores: aspectScoresMap,
            finalScore,
            category,
            overallNote,
            followUpSummary: finalScore < 65 ? 'Perlu pembinaan dan evaluasi lanjutan' : 'Mempertahankan kinerja',
            isPublished: false,
            isDemo,
            calculatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: assessmentResults.sessionId,
            set: {
              aspectScores: aspectScoresMap,
              finalScore,
              category,
              overallNote,
              calculatedAt: new Date(),
            },
          });

        await logAudit(
          req,
          submitForVerification ? 'SUBMIT_ASSESSMENT' : 'SAVE_ASSESSMENT_DRAFT',
          'ASSESSMENT_SESSION',
          session.id,
          { employeeName: emp.fullNameWithTitle, finalScore, category },
          '',
          isDemo,
        );

        res.json({ session, finalScore, category, aspectScores: aspectScoresMap });
      } catch (error) {
        handleError(res, error, 'Gagal menyimpan nilai assessment.');
      }
    },
  );

  router.post(
    '/assessments/sessions/:id/transition',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const { action, reason = '', notes = '' } = req.body as {
          action: 'VERIFY' | 'RETURN' | 'APPROVE' | 'REOPEN';
          reason?: string;
          notes?: string;
        };

        const rows = await db.select().from(assessmentSessions).where(eq(assessmentSessions.id, id)).limit(1);
        const session = rows[0];
        if (!session) {
          res.status(404).json({ error: 'Sesi assessment tidak ditemukan.' });
          return;
        }

        if (action === 'REOPEN') {
          if (req.dbUser!.roleCode !== 'SUPER_ADMIN') {
            res.status(403).json({ error: 'Hanya Super Admin / Unit Kepegawaian yang dapat membuka kembali penilaian yang telah disahkan.' });
            return;
          }
          if (!reason.trim()) {
            res.status(400).json({ error: 'Alasan pembukaan kembali penilaian wajib diisi untuk Audit Log.' });
            return;
          }
        }

        let newStatus = session.status;
        const updateFields: Record<string, unknown> = { updatedAt: new Date() };

        if (action === 'VERIFY') {
          newStatus = 'TERVERIFIKASI';
          updateFields.verifiedBy = req.dbUser!.displayName;
          updateFields.verifiedAt = new Date();
        } else if (action === 'RETURN') {
          newStatus = 'PERLU_PERBAIKAN';
        } else if (action === 'APPROVE') {
          if (!['DIREKTUR', 'SUPER_ADMIN'].includes(req.dbUser!.roleCode)) {
            res.status(403).json({ error: 'Pengesahan akhir hanya dapat dilakukan oleh Direktur atau Super Admin.' });
            return;
          }
          newStatus = 'DISAHKAN';
          updateFields.approvedBy = req.dbUser!.displayName;
          updateFields.approvedAt = new Date();
          await db
            .update(assessmentResults)
            .set({ isPublished: true })
            .where(eq(assessmentResults.sessionId, id));
        } else if (action === 'REOPEN') {
          newStatus = 'DIBUKA_KEMBALI';
          updateFields.reopenReason = reason.trim();
          updateFields.reopenedBy = req.dbUser!.displayName;
          await db
            .update(assessmentResults)
            .set({ isPublished: false })
            .where(eq(assessmentResults.sessionId, id));
        }

        updateFields.status = newStatus;
        const [updated] = await db
          .update(assessmentSessions)
          .set(updateFields)
          .where(eq(assessmentSessions.id, id))
          .returning();

        await db.insert(approvals).values({
          entityType: 'ASSESSMENT_SESSION',
          entityId: id,
          approverUserId: req.dbUser!.id,
          approverName: req.dbUser!.displayName,
          approverRole: req.dbUser!.roleCode,
          action: action === 'APPROVE' || action === 'VERIFY' ? 'DISETUJUI' : 'DIKEMBALIKAN',
          notes: reason || notes,
          isDemo: session.isDemo,
        });

        await logAudit(req, `ASSESSMENT_${action}`, 'ASSESSMENT_SESSION', id, { newStatus, notes }, reason, session.isDemo);
        res.json({ session: updated });
      } catch (error) {
        handleError(res, error, 'Gagal memperbarui status verifikasi/pengesahan assessment.');
      }
    },
  );

  router.delete(
    '/assessments/sessions/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID sesi assessment tidak valid.' });
          return;
        }
        const rows = await db.select().from(assessmentSessions).where(eq(assessmentSessions.id, id)).limit(1);
        const session = rows[0];
        if (!session) {
          res.status(404).json({ error: 'Sesi assessment tidak ditemukan.' });
          return;
        }
        if (session.status === 'DISAHKAN' && req.dbUser!.roleCode !== 'SUPER_ADMIN') {
          res.status(403).json({ error: 'Sesi yang sudah disahkan tidak dapat dihapus oleh Admin. Hubungi Superadmin untuk membuka kembali terlebih dahulu.' });
          return;
        }
        await db.delete(assessmentSessions).where(eq(assessmentSessions.id, id));
        await logAudit(req, 'DELETE_ASSESSMENT_SESSION', 'ASSESSMENT_SESSION', id, { employeeId: session.employeeId, status: session.status }, 'Hapus sesi assessment', session.isDemo);
        res.json({ ok: true });
      } catch (error) {
        handleError(res, error, 'Gagal menghapus sesi assessment.');
      }
    },
  );

  // 7. COMPETENCY BANK & ASSESSMENTS (MODUL 5)
  router.get('/competencies/bank', async (_req: AuthRequest, res) => {
    try {
      const items = await db.select().from(competencyBank).orderBy(competencyBank.professionGroup, competencyBank.code);
      res.json({ items });
    } catch (error) {
      handleError(res, error, 'Gagal memuat bank instrumen kompetensi.');
    }
  });

  router.post('/competencies/bank', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const { professionGroup, competencyType, code, title, indicatorText, targetLevel, questionOptions, correctAnswerIndex } = req.body;
      if (!professionGroup || !competencyType || !code || !title || !indicatorText) {
        res.status(400).json({ error: 'Semua kolom bank kompetensi wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(competencyBank)
        .values({
          professionGroup: String(professionGroup),
          competencyType: String(competencyType),
          code: String(code),
          title: String(title),
          indicatorText: String(indicatorText),
          targetLevel: Number(targetLevel ?? 80),
          questionOptions: Array.isArray(questionOptions) ? questionOptions : [],
          correctAnswerIndex: correctAnswerIndex !== undefined && correctAnswerIndex !== null ? Number(correctAnswerIndex) : null,
          isDemo: false,
        })
        .returning();
      await logAudit(req, 'CREATE_COMPETENCY_BANK', 'COMPETENCY_BANK', created.id, { code: created.code, title: created.title }, '', false);
      res.status(201).json({ item: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan instrumen kompetensi.');
    }
  });

  router.delete('/competencies/bank/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID instrumen kompetensi tidak valid.' });
        return;
      }
      const existing = await db.select().from(competencyBank).where(eq(competencyBank.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Instrumen kompetensi tidak ditemukan.' });
        return;
      }
      await db.delete(competencyBank).where(eq(competencyBank.id, id));
      await logAudit(req, 'DELETE_COMPETENCY_BANK', 'COMPETENCY_BANK', id, { code: existing[0].code, title: existing[0].title }, 'Hapus instrumen kompetensi', existing[0].isDemo);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus instrumen kompetensi.');
    }
  });

  router.get('/competencies', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ assessments: [] });
        return;
      }

      const rows = await db
        .select()
        .from(competencyAssessments)
        .where(and(eq(competencyAssessments.isDemo, isDemo), inArray(competencyAssessments.employeeId, allowedIds)))
        .orderBy(desc(competencyAssessments.updatedAt));
      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      res.json({
        assessments: rows.map((r) => ({ ...r, employee: empMap.get(r.employeeId) ?? null })),
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat hasil assessment kompetensi.');
    }
  });

  router.post(
    '/competencies',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'),
    async (req: AuthRequest, res) => {
      try {
        const mode = await getDataMode();
        const isDemo = mode === 'demo';
        const b = req.body;
        if (!b.employeeId || !b.periodId) {
          res.status(400).json({ error: 'Pegawai dan periode wajib dipilih.' });
          return;
        }
        const [created] = await db
          .insert(competencyAssessments)
          .values({
            periodId: Number(b.periodId),
            employeeId: Number(b.employeeId),
            professionGroup: String(b.professionGroup ?? 'Tenaga Administrasi'),
            assessorName: req.dbUser!.displayName,
            technicalScore: round2(Number(b.technicalScore ?? 0)),
            behavioralScore: round2(Number(b.behavioralScore ?? 0)),
            managerialScore: round2(Number(b.managerialScore ?? 0)),
            knowledgeTestScore: round2(Number(b.knowledgeTestScore ?? 0)),
            practiceScore: round2(Number(b.practiceScore ?? 0)),
            competencyMatrix: Array.isArray(b.competencyMatrix) ? b.competencyMatrix : [],
            strengthsNote: String(b.strengthsNote ?? ''),
            gapsNote: String(b.gapsNote ?? ''),
            trainingNeeds: String(b.trainingNeeds ?? ''),
            evidenceFileName: String(b.evidenceFileName ?? ''),
            evidenceDataUrl: String(b.evidenceDataUrl ?? ''),
            status: String(b.status ?? 'SELESAI'),
            isDemo,
          })
          .returning();
        await logAudit(req, 'SAVE_COMPETENCY_ASSESSMENT', 'COMPETENCY_ASSESSMENT', created.id, { employeeId: created.employeeId }, '', isDemo);
        res.status(201).json({ assessment: created });
      } catch (error) {
        handleError(res, error, 'Gagal menyimpan assessment kompetensi.');
      }
    },
  );

  router.delete(
    '/competencies/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID hasil kompetensi tidak valid.' });
          return;
        }
        const existing = await db.select().from(competencyAssessments).where(eq(competencyAssessments.id, id)).limit(1);
        if (!existing[0]) {
          res.status(404).json({ error: 'Hasil assessment kompetensi tidak ditemukan.' });
          return;
        }
        await db.delete(competencyAssessments).where(eq(competencyAssessments.id, id));
        await logAudit(req, 'DELETE_COMPETENCY_ASSESSMENT', 'COMPETENCY_ASSESSMENT', id, { employeeId: existing[0].employeeId }, 'Hapus hasil kompetensi', existing[0].isDemo);
        res.json({ ok: true });
      } catch (error) {
        handleError(res, error, 'Gagal menghapus hasil assessment kompetensi.');
      }
    },
  );

  // 8. EVALUASI KINERJA 2026 / SASIKAP / e-KINERJA / SKUM / ANGKA KREDIT JF (MODUL 7)
  router.get('/performance-2026', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ records: [] });
        return;
      }

      const rows = await db
        .select()
        .from(performanceRecords)
        .where(and(eq(performanceRecords.isDemo, isDemo), inArray(performanceRecords.employeeId, allowedIds)));
      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      res.json({
        records: rows.map((r) => ({ ...r, employee: empMap.get(r.employeeId) ?? null })),
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat monitoring evaluasi kinerja 2026.');
    }
  });

  router.put(
    '/performance-2026/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const rows = await db.select().from(performanceRecords).where(eq(performanceRecords.id, id)).limit(1);
        const existing = rows[0];
        if (!existing) {
          res.status(404).json({ error: 'Data evaluasi kinerja 2026 tidak ditemukan.' });
          return;
        }
        const b = req.body;
        const [updated] = await db
          .update(performanceRecords)
          .set({
            isFunctionalPosition: b.isFunctionalPosition !== undefined ? Boolean(b.isFunctionalPosition) : existing.isFunctionalPosition,
            sasikapStatus: String(b.sasikapStatus ?? existing.sasikapStatus),
            ekinerjaStatus: String(b.ekinerjaStatus ?? existing.ekinerjaStatus),
            supervisorEvalStatus: String(b.supervisorEvalStatus ?? existing.supervisorEvalStatus),
            finalizationStatus: String(b.finalizationStatus ?? existing.finalizationStatus),
            printoutStatus: String(b.printoutStatus ?? existing.printoutStatus),
            submissionStatus: String(b.submissionStatus ?? existing.submissionStatus),
            skumUpdateStatus: String(b.skumUpdateStatus ?? existing.skumUpdateStatus),
            skumPrintStatus: String(b.skumPrintStatus ?? existing.skumPrintStatus),
            skumCompleteStatus: String(b.skumCompleteStatus ?? existing.skumCompleteStatus),
            jfSkAppointment: String(b.jfSkAppointment ?? existing.jfSkAppointment),
            jfSkPromotion: String(b.jfSkPromotion ?? existing.jfSkPromotion),
            jfLastPak: String(b.jfLastPak ?? existing.jfLastPak),
            jfPerformanceDoc: String(b.jfPerformanceDoc ?? existing.jfPerformanceDoc),
            jfCreditConversion: String(b.jfCreditConversion ?? existing.jfCreditConversion),
            jfOtherDocs: String(b.jfOtherDocs ?? existing.jfOtherDocs),
            pakValue: Number(b.pakValue ?? existing.pakValue),
            predicate2026: String(b.predicate2026 ?? existing.predicate2026),
            overallStatus: String(b.overallStatus ?? existing.overallStatus),
            notes: String(b.notes ?? existing.notes),
            verifiedBy: ['SUPER_ADMIN', 'ADMIN'].includes(req.dbUser!.roleCode) ? req.dbUser!.displayName : existing.verifiedBy,
            updatedAt: new Date(),
          })
          .where(eq(performanceRecords.id, id))
          .returning();

        await logAudit(req, 'UPDATE_PERFORMANCE_2026', 'PERFORMANCE_RECORD', id, { overallStatus: updated.overallStatus }, '', existing.isDemo);
        res.json({ record: updated });
      } catch (error) {
        handleError(res, error, 'Gagal memperbarui status evaluasi kinerja 2026.');
      }
    },
  );

  // 9. TRAINING RECORDS (PELATIHAN & >=20 JP AUTO-CALC)
  router.get('/trainings', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ trainings: [], summaryByEmployee: [] });
        return;
      }

      const rows = await db
        .select({
          id: trainingRecords.id,
          employeeId: trainingRecords.employeeId,
          title: trainingRecords.title,
          organizer: trainingRecords.organizer,
          trainingType: trainingRecords.trainingType,
          year: trainingRecords.year,
          startDate: trainingRecords.startDate,
          endDate: trainingRecords.endDate,
          hours: trainingRecords.hours,
          certificateNumber: trainingRecords.certificateNumber,
          fileName: trainingRecords.fileName,
          verificationStatus: trainingRecords.verificationStatus,
          verifiedBy: trainingRecords.verifiedBy,
          createdAt: trainingRecords.createdAt,
        })
        .from(trainingRecords)
        .where(and(eq(trainingRecords.isDemo, isDemo), inArray(trainingRecords.employeeId, allowedIds)))
        .orderBy(desc(trainingRecords.createdAt));

      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      const summaryByEmployee = allowedEmps.map((e) => {
        const empTrainings = rows.filter((t) => t.employeeId === e.id && t.verificationStatus !== 'DITOLAK');
        const totalHours = empTrainings.reduce((acc, t) => acc + t.hours, 0);
        return {
          employeeId: e.id,
          fullNameWithTitle: e.fullNameWithTitle,
          unitName: e.unitName,
          employmentStatus: e.employmentStatus,
          totalHours,
          meets20Hours: totalHours >= 20,
          recordsCount: empTrainings.length,
        };
      });

      res.json({
        trainings: rows.map((r) => ({ ...r, employee: empMap.get(r.employeeId) ?? null })),
        summaryByEmployee,
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat data pelatihan dan sertifikat.');
    }
  });

  router.post('/trainings', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const b = req.body;
      if (!b.employeeId || !b.title || !b.hours) {
        res.status(400).json({ error: 'Pegawai, judul pelatihan, dan jumlah jam (JP) wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(trainingRecords)
        .values({
          employeeId: Number(b.employeeId),
          title: String(b.title).trim(),
          organizer: String(b.organizer ?? 'RSUD Cicalengka'),
          trainingType: String(b.trainingType ?? 'Pelatihan'),
          year: Number(b.year ?? 2026),
          startDate: String(b.startDate ?? '2026-06-01'),
          endDate: String(b.endDate ?? '2026-06-02'),
          hours: Math.max(1, Number(b.hours)),
          certificateNumber: String(b.certificateNumber ?? ''),
          fileName: String(b.fileName ?? ''),
          fileDataUrl: String(b.fileDataUrl ?? ''),
          verificationStatus: ['SUPER_ADMIN', 'ADMIN'].includes(req.dbUser!.roleCode) ? 'TERVERIFIKASI' : 'MENUNGGU_VERIFIKASI',
          verifiedBy: ['SUPER_ADMIN', 'ADMIN'].includes(req.dbUser!.roleCode) ? req.dbUser!.displayName : '',
          isDemo,
        })
        .returning();
      await logAudit(req, 'ADD_TRAINING_RECORD', 'TRAINING_RECORD', created.id, { title: created.title, hours: created.hours }, '', isDemo);
      res.status(201).json({ training: { ...created, fileDataUrl: undefined } });
    } catch (error) {
      handleError(res, error, 'Gagal menyimpan catatan pelatihan.');
    }
  });

  router.post('/trainings/:id/verify', requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KA_UNIT'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { verificationStatus } = req.body;
      const [updated] = await db
        .update(trainingRecords)
        .set({
          verificationStatus: String(verificationStatus),
          verifiedBy: req.dbUser!.displayName,
        })
        .where(eq(trainingRecords.id, id))
        .returning();
      res.json({ training: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memverifikasi sertifikat pelatihan.');
    }
  });

  router.delete('/trainings/:id', requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KA_UNIT'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID data pelatihan tidak valid.' });
        return;
      }
      const existing = await db.select().from(trainingRecords).where(eq(trainingRecords.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Catatan pelatihan tidak ditemukan.' });
        return;
      }
      await db.delete(trainingRecords).where(eq(trainingRecords.id, id));
      await logAudit(req, 'DELETE_TRAINING_RECORD', 'TRAINING_RECORD', id, { title: existing[0].title, employeeId: existing[0].employeeId }, 'Hapus catatan pelatihan', existing[0].isDemo);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus catatan pelatihan.');
    }
  });

  // 10. PAKTA INTEGRITAS 2027 (MODUL 6)
  router.get('/integrity-pledges', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ pledges: [] });
        return;
      }

      const rows = await db
        .select()
        .from(integrityPledges)
        .where(and(eq(integrityPledges.isDemo, isDemo), inArray(integrityPledges.employeeId, allowedIds)));
      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      res.json({
        pledges: rows.map((r) => ({ ...r, employee: empMap.get(r.employeeId) ?? null })),
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat data Pakta Integritas 2027.');
    }
  });

  router.post('/integrity-pledges/:id/sign', async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { commitmentsChecked, employeeSignatureData, officialName, officialTitle, officialSignatureData } = req.body;
      const rows = await db.select().from(integrityPledges).where(eq(integrityPledges.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Pakta integritas tidak ditemukan.' });
        return;
      }
      if (!Array.isArray(commitmentsChecked) || commitmentsChecked.length < 10) {
        res.status(400).json({ error: 'Seluruh 10 butir komitmen Pakta Integritas wajib dicentang.' });
        return;
      }
      if (!employeeSignatureData) {
        res.status(400).json({ error: 'Tanda tangan pegawai wajib diisi.' });
        return;
      }

      const [updated] = await db
        .update(integrityPledges)
        .set({
          commitmentsChecked,
          signedAt: new Date().toISOString().slice(0, 10),
          employeeSignatureData: String(employeeSignatureData),
          officialName: String(officialName ?? existing.officialName),
          officialTitle: String(officialTitle ?? existing.officialTitle),
          officialSignatureData: String(officialSignatureData ?? existing.officialSignatureData),
          status: 'SUDAH_TANDATANGAN',
          updatedAt: new Date(),
        })
        .where(eq(integrityPledges.id, id))
        .returning();

      await logAudit(req, 'SIGN_INTEGRITY_PLEDGE', 'INTEGRITY_PLEDGE', id, { employeeId: existing.employeeId }, '', existing.isDemo);
      res.json({ pledge: updated });
    } catch (error) {
      handleError(res, error, 'Gagal menandatangani Pakta Integritas.');
    }
  });

  router.post('/integrity-pledges/:id/verify', requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [updated] = await db
        .update(integrityPledges)
        .set({
          status: 'TERVERIFIKASI',
          verifiedBy: req.dbUser!.displayName,
          updatedAt: new Date(),
        })
        .where(eq(integrityPledges.id, id))
        .returning();
      res.json({ pledge: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memverifikasi Pakta Integritas.');
    }
  });

  // 11. RECOMMENDATIONS, FOLLOW-UPS & BLUD EVALUATION (MODUL 8)
  router.get('/recommendations', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ recommendations: [], followUps: [] });
        return;
      }

      const recs = await db
        .select()
        .from(recommendations)
        .where(and(eq(recommendations.isDemo, isDemo), inArray(recommendations.employeeId, allowedIds)))
        .orderBy(desc(recommendations.updatedAt));
      const fups = await db
        .select()
        .from(followUpActions)
        .where(and(eq(followUpActions.isDemo, isDemo), inArray(followUpActions.employeeId, allowedIds)));
      const resRows = await db
        .select()
        .from(assessmentResults)
        .where(and(eq(assessmentResults.isDemo, isDemo), inArray(assessmentResults.employeeId, allowedIds)));

      const empMap = new Map(allowedEmps.map((e) => [e.id, e]));
      res.json({
        recommendations: recs.map((r) => ({
          ...r,
          employee: empMap.get(r.employeeId) ?? null,
          assessmentResult: resRows.find((ar) => ar.employeeId === r.employeeId) ?? null,
          followUps: fups.filter((f) => f.recommendationId === r.id),
        })),
        followUps: fups,
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat rekomendasi dan pembinaan.');
    }
  });

  router.post(
    '/recommendations',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'),
    async (req: AuthRequest, res) => {
      try {
        const mode = await getDataMode();
        const isDemo = mode === 'demo';
        const b = req.body;
        if (!b.employeeId || !b.periodId) {
          res.status(400).json({ error: 'Pegawai dan periode assessment wajib dipilih.' });
          return;
        }
        const [created] = await db
          .insert(recommendations)
          .values({
            sessionId: b.sessionId ? Number(b.sessionId) : null,
            employeeId: Number(b.employeeId),
            periodId: Number(b.periodId),
            categories: Array.isArray(b.categories) ? b.categories : [],
            strengths: String(b.strengths ?? ''),
            weaknesses: String(b.weaknesses ?? ''),
            competenciesToImprove: String(b.competenciesToImprove ?? ''),
            trainingPlan: String(b.trainingPlan ?? ''),
            improvementTarget: String(b.improvementTarget ?? ''),
            evaluationTimeframe: String(b.evaluationTimeframe ?? '3 Bulan'),
            coachPersonInCharge: String(b.coachPersonInCharge ?? ''),
            bludRecommendation: String(b.bludRecommendation ?? ''),
            bludConsiderations: b.bludConsiderations ?? {},
            directorNote: String(b.directorNote ?? ''),
            createdBy: req.dbUser!.displayName,
            isDemo,
          })
          .returning();

        if (b.initialActionTitle) {
          await db.insert(followUpActions).values({
            recommendationId: created.id,
            employeeId: created.employeeId,
            actionTitle: String(b.initialActionTitle),
            targetDate: String(b.targetDate ?? '2027-06-30'),
            picName: String(b.coachPersonInCharge ?? req.dbUser!.displayName),
            status: 'DIRENCANAKAN',
            isDemo,
          });
        }

        await logAudit(req, 'CREATE_RECOMMENDATION', 'RECOMMENDATION', created.id, { employeeId: created.employeeId }, '', isDemo);
        res.status(201).json({ recommendation: created });
      } catch (error) {
        handleError(res, error, 'Gagal menyimpan rekomendasi tindak lanjut.');
      }
    },
  );

  router.put(
    '/recommendations/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const rows = await db.select().from(recommendations).where(eq(recommendations.id, id)).limit(1);
        const existing = rows[0];
        if (!existing) {
          res.status(404).json({ error: 'Rekomendasi tidak ditemukan.' });
          return;
        }
        const b = req.body;
        const [updated] = await db
          .update(recommendations)
          .set({
            categories: Array.isArray(b.categories) ? b.categories : existing.categories,
            strengths: String(b.strengths ?? existing.strengths),
            weaknesses: String(b.weaknesses ?? existing.weaknesses),
            competenciesToImprove: String(b.competenciesToImprove ?? existing.competenciesToImprove),
            trainingPlan: String(b.trainingPlan ?? existing.trainingPlan),
            improvementTarget: String(b.improvementTarget ?? existing.improvementTarget),
            evaluationTimeframe: String(b.evaluationTimeframe ?? existing.evaluationTimeframe),
            coachPersonInCharge: String(b.coachPersonInCharge ?? existing.coachPersonInCharge),
            bludRecommendation: String(b.bludRecommendation ?? existing.bludRecommendation),
            bludConsiderations: b.bludConsiderations ?? existing.bludConsiderations,
            directorNote: String(b.directorNote ?? existing.directorNote),
            updatedAt: new Date(),
          })
          .where(eq(recommendations.id, id))
          .returning();
        await logAudit(req, 'UPDATE_RECOMMENDATION', 'RECOMMENDATION', id, { bludRecommendation: updated.bludRecommendation }, '', existing.isDemo);
        res.json({ recommendation: updated });
      } catch (error) {
        handleError(res, error, 'Gagal memperbarui rekomendasi.');
      }
    },
  );

  router.delete(
    '/recommendations/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID rekomendasi tidak valid.' });
          return;
        }
        const existing = await db.select().from(recommendations).where(eq(recommendations.id, id)).limit(1);
        if (!existing[0]) {
          res.status(404).json({ error: 'Rekomendasi tidak ditemukan.' });
          return;
        }
        await db.delete(recommendations).where(eq(recommendations.id, id));
        await logAudit(req, 'DELETE_RECOMMENDATION', 'RECOMMENDATION', id, { employeeId: existing[0].employeeId }, 'Hapus rekomendasi pembinaan/BLUD', existing[0].isDemo);
        res.json({ ok: true });
      } catch (error) {
        handleError(res, error, 'Gagal menghapus rekomendasi.');
      }
    },
  );

  // 12. QUALITY INDICATORS (MODUL 9 - INDIKATOR MUTU KEPEGAWAIAN 2027)
  router.get('/quality-indicators', async (_req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const indicators = await db.select().from(qualityIndicators).orderBy(qualityIndicators.code);
      const records = await db
        .select()
        .from(qualityIndicatorRecords)
        .where(eq(qualityIndicatorRecords.isDemo, isDemo))
        .orderBy(qualityIndicatorRecords.year, qualityIndicatorRecords.month);

      // Compute automatic IM-KEP-03 (Pelatihan >= 20 jam) live from training_records & employees
      const empRows = await db.select().from(employees).where(and(eq(employees.isDemo, isDemo), eq(employees.isActive, true)));
      const trainRows = await db
        .select()
        .from(trainingRecords)
        .where(and(eq(trainingRecords.isDemo, isDemo), eq(trainingRecords.verificationStatus, 'TERVERIFIKASI')));

      const hoursPerEmp: Record<number, number> = {};
      for (const t of trainRows) {
        hoursPerEmp[t.employeeId] = (hoursPerEmp[t.employeeId] ?? 0) + t.hours;
      }
      const autoDenominator = empRows.length;
      const autoNumerator = empRows.filter((e) => (hoursPerEmp[e.id] ?? 0) >= 20).length;
      const autoRate = autoDenominator === 0 ? null : round2((autoNumerator / autoDenominator) * 100);

      res.json({
        indicators,
        records,
        autoTraining20Hours: {
          numerator: autoNumerator,
          denominator: autoDenominator,
          achievementRate: autoRate,
          targetMet: autoRate === null ? null : autoRate >= 60,
        },
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat indikator mutu kepegawaian.');
    }
  });

  router.post(
    '/quality-indicators/records',
    requireRoles('SUPER_ADMIN', 'ADMIN', 'KABAG_KABID'),
    async (req: AuthRequest, res) => {
      try {
        const mode = await getDataMode();
        const isDemo = mode === 'demo';
        const { indicatorId, year, month, periodLabel, numerator, denominator, evidenceName, evidenceDataUrl, evaluationNote, picName } = req.body;

        const indRows = await db.select().from(qualityIndicators).where(eq(qualityIndicators.id, Number(indicatorId))).limit(1);
        const ind = indRows[0];
        if (!ind) {
          res.status(404).json({ error: 'Indikator mutu tidak ditemukan.' });
          return;
        }

        const num = Math.max(0, Number(numerator ?? 0));
        const den = Math.max(0, Number(denominator ?? 0));
        // Safe zero-denominator guard: return null (N/A) and never divide by zero
        const rate = den === 0 ? null : round2((num / den) * 100);
        const targetMet = rate === null ? null : rate >= ind.targetPercentage;

        const [created] = await db
          .insert(qualityIndicatorRecords)
          .values({
            indicatorId: ind.id,
            year: Number(year ?? 2027),
            month: Number(month ?? 1),
            periodLabel: String(periodLabel ?? `Bulan ${month} ${year}`),
            numerator: num,
            denominator: den,
            achievementRate: rate,
            targetMet,
            evidenceName: String(evidenceName ?? ''),
            evidenceDataUrl: String(evidenceDataUrl ?? ''),
            evaluationNote: String(evaluationNote ?? ''),
            picName: String(picName ?? ind.picName),
            isDemo,
          })
          .returning();

        await logAudit(req, 'LOG_QUALITY_INDICATOR', 'QUALITY_INDICATOR_RECORD', created.id, { code: ind.code, rate }, '', isDemo);
        res.status(201).json({ record: created });
      } catch (error) {
        handleError(res, error, 'Gagal menyimpan capaian indikator mutu.');
      }
    },
  );

  router.delete(
    '/quality-indicators/records/:id',
    requireRoles('SUPER_ADMIN', 'ADMIN'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID catatan indikator mutu tidak valid.' });
          return;
        }
        const existing = await db.select().from(qualityIndicatorRecords).where(eq(qualityIndicatorRecords.id, id)).limit(1);
        if (!existing[0]) {
          res.status(404).json({ error: 'Catatan indikator mutu tidak ditemukan.' });
          return;
        }
        await db.delete(qualityIndicatorRecords).where(eq(qualityIndicatorRecords.id, id));
        await logAudit(req, 'DELETE_QUALITY_INDICATOR_RECORD', 'QUALITY_INDICATOR_RECORD', id, { periodLabel: existing[0].periodLabel }, 'Hapus capaian indikator mutu', existing[0].isDemo);
        res.json({ ok: true });
      } catch (error) {
        handleError(res, error, 'Gagal menghapus catatan indikator mutu.');
      }
    },
  );

  // 13. MONITORING & NOTIFICATIONS (MODUL 12)
  router.get('/monitoring', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      const allowedEmps = filterEmployeesByScope(empRows, scope);
      const allowedIds = allowedEmps.map((e) => e.id);
      if (allowedIds.length === 0) {
        res.json({ alerts: [] });
        return;
      }

      const docs = await db.select().from(employeeDocuments).where(and(eq(employeeDocuments.isDemo, isDemo), inArray(employeeDocuments.employeeId, allowedIds)));
      const sessions = await db.select().from(assessmentSessions).where(and(eq(assessmentSessions.isDemo, isDemo), inArray(assessmentSessions.employeeId, allowedIds)));
      const pledges = await db.select().from(integrityPledges).where(and(eq(integrityPledges.isDemo, isDemo), inArray(integrityPledges.employeeId, allowedIds)));
      const trainings = await db.select().from(trainingRecords).where(and(eq(trainingRecords.isDemo, isDemo), inArray(trainingRecords.employeeId, allowedIds)));
      const perf = await db.select().from(performanceRecords).where(and(eq(performanceRecords.isDemo, isDemo), inArray(performanceRecords.employeeId, allowedIds)));

      const alerts: Array<{
        id: string;
        type: string;
        severity: 'danger' | 'warning' | 'info';
        employeeId: number;
        employeeName: string;
        unitName: string;
        picName: string;
        message: string;
        targetModule: string;
      }> = [];

      for (const e of allowedEmps) {
        const incompleteReq = docs.filter((d) => d.employeeId === e.id && d.isRequired && d.status === 'BELUM_LENGKAP');
        if (incompleteReq.length > 0) {
          alerts.push({
            id: `doc-${e.id}`,
            type: 'DOKUMEN_BELUM_LENGKAP',
            severity: 'warning',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.fullNameWithTitle,
            message: `${incompleteReq.length} dokumen wajib kepegawaian belum diunggah.`,
            targetModule: 'documents',
          });
        }

        const empSession = sessions.find((s) => s.employeeId === e.id && s.sessionType === 'ATASAN');
        if (!empSession) {
          alerts.push({
            id: `ass-none-${e.id}`,
            type: 'BELUM_ASSESSMENT',
            severity: 'danger',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.supervisorName || 'Kepala Unit',
            message: 'Assessment Tahunan 2027 belum dilakukan oleh asesor.',
            targetModule: 'assessment',
          });
        } else if (empSession.status === 'DRAFT') {
          alerts.push({
            id: `ass-draft-${e.id}`,
            type: 'ATASAN_BELUM_SELESAI',
            severity: 'warning',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.supervisorName || 'Kepala Unit',
            message: 'Penilaian atasan masih berstatus Draft dan belum dikirim.',
            targetModule: 'assessment',
          });
        } else if (empSession.status === 'MENUNGGU_VERIFIKASI') {
          alerts.push({
            id: `ass-ver-${e.id}`,
            type: 'MENUNGGU_VERIFIKASI',
            severity: 'info',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: 'Kabag / Kabid / Kepegawaian',
            message: 'Hasil assessment menunggu verifikasi berjenjang.',
            targetModule: 'assessment',
          });
        } else if (empSession.status === 'PERLU_PERBAIKAN') {
          alerts.push({
            id: `ass-rev-${e.id}`,
            type: 'PERLU_PERBAIKAN',
            severity: 'danger',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.supervisorName || 'Kepala Unit',
            message: 'Assessment dikembalikan dan memerlukan perbaikan nilai/catatan.',
            targetModule: 'assessment',
          });
        }

        const pledge = pledges.find((p) => p.employeeId === e.id);
        if (!pledge || pledge.status === 'BELUM_TANDATANGAN') {
          alerts.push({
            id: `pledge-${e.id}`,
            type: 'PAKTA_BELUM_TTD',
            severity: 'warning',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.fullNameWithTitle,
            message: 'Pakta Integritas dan Komitmen Kinerja 2027 belum ditandatangani.',
            targetModule: 'integrity',
          });
        }

        const empTrainings = trainings.filter((t) => t.employeeId === e.id);
        if (empTrainings.length === 0) {
          alerts.push({
            id: `train-${e.id}`,
            type: 'SERTIFIKAT_BELUM_UNGGAH',
            severity: 'info',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.fullNameWithTitle,
            message: 'Belum ada sertifikat pelatihan tercatat (target minimal 20 JP/tahun).',
            targetModule: 'training',
          });
        }

        const empPerf = perf.find((p) => p.employeeId === e.id);
        if (empPerf && ['Belum Diisi', 'Dalam Proses'].includes(empPerf.submissionStatus)) {
          alerts.push({
            id: `perf-${e.id}`,
            type: 'DOKUMEN_KINERJA_BELUM_SERAH',
            severity: 'warning',
            employeeId: e.id,
            employeeName: e.fullNameWithTitle,
            unitName: e.unitName,
            picName: e.fullNameWithTitle,
            message: 'Dokumen Evaluasi Kinerja 2026 belum diserahkan ke Unit Kepegawaian.',
            targetModule: 'performance2026',
          });
        }
      }

      res.json({ alerts });
    } catch (error) {
      handleError(res, error, 'Gagal memuat daftar monitoring dan notifikasi.');
    }
  });

  // 14. DASHBOARD SUMMARY (MODUL 10 - 17 KPIs + CHARTS + FILTERS)
  router.get('/dashboard', async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const scope = await resolveScopeForUser(req, isDemo);

      const qStatus = typeof req.query.status === 'string' ? req.query.status : '';
      const qUnit = typeof req.query.unit === 'string' ? req.query.unit : '';
      const qProfession = typeof req.query.profession === 'string' ? req.query.profession : '';
      const qCategory = typeof req.query.category === 'string' ? req.query.category : '';

      const empRows = await db.select().from(employees).where(eq(employees.isDemo, isDemo));
      let scopedEmps = filterEmployeesByScope(empRows, scope);
      if (qStatus) scopedEmps = scopedEmps.filter((e) => e.employmentStatus === qStatus);
      if (qUnit) scopedEmps = scopedEmps.filter((e) => e.unitName === qUnit);
      if (qProfession) scopedEmps = scopedEmps.filter((e) => e.professionGroup === qProfession);

      const empIds = scopedEmps.map((e) => e.id);
      const results =
        empIds.length > 0
          ? await db
              .select()
              .from(assessmentResults)
              .where(and(eq(assessmentResults.isDemo, isDemo), inArray(assessmentResults.employeeId, empIds)))
          : [];

      let filteredResults = results;
      if (qCategory) {
        filteredResults = results.filter((r) => r.category === qCategory);
        const matchingEmpIds = new Set(filteredResults.map((r) => r.employeeId));
        scopedEmps = scopedEmps.filter((e) => matchingEmpIds.has(e.id));
      }

      const activeEmpIds = scopedEmps.map((e) => e.id);
      const docs =
        activeEmpIds.length > 0
          ? await db
              .select()
              .from(employeeDocuments)
              .where(and(eq(employeeDocuments.isDemo, isDemo), inArray(employeeDocuments.employeeId, activeEmpIds)))
          : [];
      const pledges =
        activeEmpIds.length > 0
          ? await db
              .select()
              .from(integrityPledges)
              .where(and(eq(integrityPledges.isDemo, isDemo), inArray(integrityPledges.employeeId, activeEmpIds)))
          : [];
      const recs =
        activeEmpIds.length > 0
          ? await db
              .select()
              .from(recommendations)
              .where(and(eq(recommendations.isDemo, isDemo), inArray(recommendations.employeeId, activeEmpIds)))
          : [];
      const trainings =
        activeEmpIds.length > 0
          ? await db
              .select()
              .from(trainingRecords)
              .where(and(eq(trainingRecords.isDemo, isDemo), inArray(trainingRecords.employeeId, activeEmpIds)))
          : [];
      const perf =
        activeEmpIds.length > 0
          ? await db
              .select()
              .from(performanceRecords)
              .where(and(eq(performanceRecords.isDemo, isDemo), inArray(performanceRecords.employeeId, activeEmpIds)))
          : [];

      const assessedEmpIds = new Set(filteredResults.map((r) => r.employeeId));
      const totalPegawai = scopedEmps.length;
      const assessedCount = assessedEmpIds.size;
      const unassessedCount = Math.max(0, totalPegawai - assessedCount);
      const completionRate = totalPegawai > 0 ? round2((assessedCount / totalPegawai) * 100) : 0;

      const catCounts = {
        sangatBaik: filteredResults.filter((r) => r.category === 'Sangat Baik').length,
        baik: filteredResults.filter((r) => r.category === 'Baik').length,
        cukup: filteredResults.filter((r) => r.category === 'Cukup').length,
        kurang: filteredResults.filter((r) => r.category === 'Kurang').length,
        sangatKurang: filteredResults.filter((r) => r.category === 'Sangat Kurang').length,
      };

      const empsWithIncompleteDocs = new Set(
        docs.filter((d) => d.isRequired && d.status === 'BELUM_LENGKAP').map((d) => d.employeeId),
      );
      const unsignedPledges = scopedEmps.filter((e) => {
        const p = pledges.find((pl) => pl.employeeId === e.id);
        return !p || p.status === 'BELUM_TANDATANGAN';
      }).length;

      const needCoachingCount = new Set([
        ...filteredResults.filter((r) => r.finalScore < 76).map((r) => r.employeeId),
        ...recs
          .filter((rc) =>
            (rc.categories ?? []).some((c) => c.includes('Pembinaan') || c.includes('Evaluasi lanjutan')),
          )
          .map((rc) => rc.employeeId),
      ]).size;

      const kpis = {
        totalPegawai,
        totalPns: scopedEmps.filter((e) => e.employmentStatus === 'PNS').length,
        totalPppk: scopedEmps.filter((e) => e.employmentStatus === 'PPPK').length,
        totalPppkPw: scopedEmps.filter((e) => e.employmentStatus === 'PPPK_PW').length,
        totalBlud: scopedEmps.filter((e) => e.employmentStatus === 'BLUD').length,
        totalMitra: scopedEmps.filter((e) => e.employmentStatus === 'MITRA_KERJA').length,
        assessedCount,
        unassessedCount,
        completionRate,
        ...catCounts,
        incompleteDocsCount: empsWithIncompleteDocs.size,
        unsignedPledges,
        needCoachingCount,
      };

      // Chart 1: Unit assessment averages
      const unitStatsMap: Record<string, { unit: string; totalScore: number; count: number }> = {};
      const empById = new Map(scopedEmps.map((e) => [e.id, e]));
      for (const r of filteredResults) {
        const emp = empById.get(r.employeeId);
        if (!emp) continue;
        if (!unitStatsMap[emp.unitName]) unitStatsMap[emp.unitName] = { unit: emp.unitName, totalScore: 0, count: 0 };
        unitStatsMap[emp.unitName].totalScore += r.finalScore;
        unitStatsMap[emp.unitName].count += 1;
      }
      const unitChart = Object.values(unitStatsMap).map((u) => ({
        name: u.unit.length > 22 ? u.unit.slice(0, 22) + '…' : u.unit,
        fullName: u.unit,
        rataRata: round2(u.totalScore / u.count),
        jumlah: u.count,
      }));

      // Chart 2: Score distribution
      const distributionChart = [
        { kategori: 'Sangat Baik', jumlah: catCounts.sangatBaik },
        { kategori: 'Baik', jumlah: catCounts.baik },
        { kategori: 'Cukup', jumlah: catCounts.cukup },
        { kategori: 'Kurang', jumlah: catCounts.kurang },
        { kategori: 'Sangat Kurang', jumlah: catCounts.sangatKurang },
      ];

      // Chart 3: Competency / score by profession
      const profMap: Record<string, { profession: string; total: number; count: number }> = {};
      for (const r of filteredResults) {
        const emp = empById.get(r.employeeId);
        if (!emp) continue;
        if (!profMap[emp.professionGroup]) profMap[emp.professionGroup] = { profession: emp.professionGroup, total: 0, count: 0 };
        profMap[emp.professionGroup].total += r.finalScore;
        profMap[emp.professionGroup].count += 1;
      }
      const professionChart = Object.values(profMap).map((p) => ({
        profesi: p.profession.replace('Tenaga ', ''),
        rataRata: round2(p.total / p.count),
      }));

      // Chart 4: Doc completeness by unit
      const docUnitMap: Record<string, { unit: string; verified: number; required: number }> = {};
      for (const d of docs) {
        if (!d.isRequired) continue;
        const emp = empById.get(d.employeeId);
        if (!emp) continue;
        if (!docUnitMap[emp.unitName]) docUnitMap[emp.unitName] = { unit: emp.unitName, verified: 0, required: 0 };
        docUnitMap[emp.unitName].required += 1;
        if (d.status === 'TERVERIFIKASI') docUnitMap[emp.unitName].verified += 1;
      }
      const docChart = Object.values(docUnitMap).map((d) => ({
        unit: d.unit.length > 18 ? d.unit.slice(0, 18) + '…' : d.unit,
        persentase: d.required > 0 ? round2((d.verified / d.required) * 100) : 0,
      }));

      // Chart 5: Admin 2026 compliance
      const adminStatusCounts: Record<string, number> = {};
      for (const p of perf) {
        adminStatusCounts[p.overallStatus] = (adminStatusCounts[p.overallStatus] ?? 0) + 1;
      }
      const adminComplianceChart = Object.entries(adminStatusCounts).map(([status, jumlah]) => ({ status, jumlah }));

      // Chart 6: Training hours bracket
      const trainingHoursMap: Record<number, number> = {};
      for (const t of trainings) {
        if (t.verificationStatus !== 'DITOLAK') {
          trainingHoursMap[t.employeeId] = (trainingHoursMap[t.employeeId] ?? 0) + t.hours;
        }
      }
      const trainingChart = [
        { kelompok: '>= 20 Jam', jumlah: scopedEmps.filter((e) => (trainingHoursMap[e.id] ?? 0) >= 20).length },
        { kelompok: '1 - 19 Jam', jumlah: scopedEmps.filter((e) => (trainingHoursMap[e.id] ?? 0) > 0 && (trainingHoursMap[e.id] ?? 0) < 20).length },
        { kelompok: '0 Jam', jumlah: scopedEmps.filter((e) => (trainingHoursMap[e.id] ?? 0) === 0).length },
      ];

      // Chart 7: Follow up recommendations
      const recCatMap: Record<string, number> = {};
      for (const rc of recs) {
        for (const c of rc.categories ?? []) {
          recCatMap[c] = (recCatMap[c] ?? 0) + 1;
        }
      }
      const followUpChart = Object.entries(recCatMap).map(([kategori, jumlah]) => ({ kategori, jumlah }));

      res.json({
        kpis,
        charts: {
          unitChart,
          distributionChart,
          professionChart,
          docChart,
          adminComplianceChart,
          trainingChart,
          followUpChart,
        },
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat ringkasan dashboard.');
    }
  });

  // 15. USERS, RBAC, AUDIT LOGS & BACKUP/RESTORE
  router.get('/users', requireRoles('SUPER_ADMIN', 'ADMIN'), async (_req: AuthRequest, res) => {
    try {
      const userRows = await db.select().from(users).orderBy(users.roleCode, users.email);
      const roleRows = await db.select().from(roles);
      res.json({ users: userRows, roles: roleRows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat daftar pengguna.');
    }
  });

  router.post('/users', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const { email, displayName, roleCode, unitId, divisionScope, employeeId, isActive } = req.body as {
        email?: string;
        displayName?: string;
        roleCode?: string;
        unitId?: number | null;
        divisionScope?: string;
        employeeId?: number | null;
        isActive?: boolean;
      };
      const cleanEmail = String(email ?? '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        res.status(400).json({ error: 'Alamat email pengguna wajib diisi dan valid.' });
        return;
      }
      const nextRole = String(roleCode ?? 'PEGAWAI').trim().toUpperCase();
      const validRoleRows = await db.select().from(roles).where(eq(roles.code, nextRole)).limit(1);
      if (!validRoleRows[0]) {
        res.status(400).json({ error: 'Kode peran (role) tidak valid.' });
        return;
      }
      if (req.dbUser!.roleCode === 'ADMIN' && nextRole === 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Admin tidak diizinkan membuat akun dengan peran Superadmin.' });
        return;
      }
      const duplicate = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${cleanEmail}`)
        .limit(1);
      if (duplicate[0]) {
        res.status(409).json({ error: `Email ${cleanEmail} sudah terdaftar dalam sistem.` });
        return;
      }

      const [created] = await db
        .insert(users)
        .values({
          uid: `pending:${cleanEmail}`,
          email: cleanEmail,
          displayName: String(displayName ?? '').trim() || cleanEmail.split('@')[0],
          roleCode: nextRole,
          unitId: unitId ? Number(unitId) : null,
          divisionScope: String(divisionScope ?? '').trim(),
          employeeId: employeeId ? Number(employeeId) : null,
          isActive: isActive !== false,
        })
        .returning();

      await logAudit(req, 'CREATE_USER', 'USER', created.id, { email: created.email, roleCode: created.roleCode }, 'Tambah pengguna baru', false);
      res.status(201).json({ user: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan pengguna baru.');
    }
  });

  router.post('/users/sync-employees', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const activeEmps = await db
        .select()
        .from(employees)
        .where(and(eq(employees.isDemo, isDemo), eq(employees.isActive, true)));
      const existingUsers = await db.select().from(users);
      const linkedEmpIds = new Set(existingUsers.map((u) => u.employeeId).filter((x): x is number => x !== null));
      const usedEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));

      let createdCount = 0;
      for (const emp of activeEmps) {
        if (linkedEmpIds.has(emp.id)) continue;
        const rawEmail = String(emp.email ?? '').trim().toLowerCase();
        const fallbackSlug = emp.nipNrp.toLowerCase().replace(/[^a-z0-9]/g, '') || `pegawai${emp.id}`;
        let candidateEmail = rawEmail && rawEmail.includes('@') ? rawEmail : `${fallbackSlug}@rsudcicalengka.local`;
        if (usedEmails.has(candidateEmail)) {
          candidateEmail = `${fallbackSlug}.${emp.id}@rsudcicalengka.local`;
        }
        usedEmails.add(candidateEmail);

        await db
          .insert(users)
          .values({
            uid: `pending:emp-${emp.id}`,
            email: candidateEmail,
            displayName: emp.fullNameWithTitle,
            roleCode: 'PEGAWAI',
            employeeId: emp.id,
            unitId: emp.unitId,
            divisionScope: emp.divisionName,
            isActive: true,
          })
          .onConflictDoNothing({ target: users.uid });
        createdCount++;
      }

      await logAudit(req, 'SYNC_EMPLOYEE_USERS', 'USER', 'BATCH', { createdCount, totalActiveEmployees: activeEmps.length }, 'Pemberian akses massal seluruh pegawai', isDemo);
      res.json({ createdCount, totalActiveEmployees: activeEmps.length });
    } catch (error) {
      handleError(res, error, 'Gagal memberikan akses kepada seluruh pegawai.');
    }
  });

  router.put('/users/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID pengguna tidak valid.' });
        return;
      }
      const existingRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const { roleCode, unitId, divisionScope, employeeId, isActive, displayName } = req.body;
      const nextRole = roleCode ? String(roleCode).trim().toUpperCase() : existing.roleCode;
      if (req.dbUser!.roleCode === 'ADMIN' && (existing.roleCode === 'SUPER_ADMIN' || nextRole === 'SUPER_ADMIN')) {
        res.status(403).json({ error: 'Admin tidak diizinkan mengubah atau menaikkan hak akses Superadmin.' });
        return;
      }
      if (id === req.dbUser!.id && isActive === false) {
        res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({
          displayName: displayName !== undefined ? String(displayName).trim() || existing.displayName : undefined,
          roleCode: nextRole,
          unitId: unitId !== undefined ? (unitId ? Number(unitId) : null) : undefined,
          divisionScope: divisionScope !== undefined ? String(divisionScope) : undefined,
          employeeId: employeeId !== undefined ? (employeeId ? Number(employeeId) : null) : undefined,
          isActive: isActive !== undefined ? Boolean(isActive) : undefined,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();
      await logAudit(req, 'UPDATE_USER_RBAC', 'USER', id, { roleCode: nextRole, unitId, divisionScope, isActive }, '', false);
      res.json({ user: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui hak akses pengguna.');
    }
  });

  router.delete('/users/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID pengguna tidak valid.' });
        return;
      }
      if (id === req.dbUser!.id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' });
        return;
      }
      const existingRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      if (req.dbUser!.roleCode === 'ADMIN' && existing.roleCode === 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Admin tidak diizinkan menghapus akun Superadmin.' });
        return;
      }

      // Lepaskan referensi foreign key agar penghapusan aman
      await db.update(assessmentSessions).set({ assessorUserId: null }).where(eq(assessmentSessions.assessorUserId, id));
      await db.update(approvals).set({ approverUserId: null }).where(eq(approvals.approverUserId, id));
      await db.update(auditLogs).set({ userId: null }).where(eq(auditLogs.userId, id));
      await db.delete(users).where(eq(users.id, id));

      await logAudit(req, 'DELETE_USER', 'USER', id, { email: existing.email, roleCode: existing.roleCode }, 'Hapus pengguna', false);
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus pengguna.');
    }
  });

  router.get('/audit-logs', requireRoles('SUPER_ADMIN', 'ADMIN', 'DIREKTUR'), async (_req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const rows = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.isDemo, isDemo))
        .orderBy(desc(auditLogs.createdAt))
        .limit(200);
      res.json({ logs: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat log audit.');
    }
  });

  router.get('/backup/export', requireRoles('SUPER_ADMIN'), async (req: AuthRequest, res) => {
    try {
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      const payload = {
        exportedAt: new Date().toISOString(),
        dataMode: mode,
        units: await db.select().from(organizationalUnits).where(eq(organizationalUnits.isDemo, isDemo)),
        positions: await db.select().from(positions).where(eq(positions.isDemo, isDemo)),
        employees: await db.select().from(employees).where(eq(employees.isDemo, isDemo)),
        periods: await db.select().from(assessmentPeriods).where(eq(assessmentPeriods.isDemo, isDemo)),
        sessions: await db.select().from(assessmentSessions).where(eq(assessmentSessions.isDemo, isDemo)),
        results: await db.select().from(assessmentResults).where(eq(assessmentResults.isDemo, isDemo)),
        competencies: await db.select().from(competencyAssessments).where(eq(competencyAssessments.isDemo, isDemo)),
        trainings: await db.select().from(trainingRecords).where(eq(trainingRecords.isDemo, isDemo)),
        pledges: await db.select().from(integrityPledges).where(eq(integrityPledges.isDemo, isDemo)),
        performance2026: await db.select().from(performanceRecords).where(eq(performanceRecords.isDemo, isDemo)),
        recommendations: await db.select().from(recommendations).where(eq(recommendations.isDemo, isDemo)),
        qualityRecords: await db.select().from(qualityIndicatorRecords).where(eq(qualityIndicatorRecords.isDemo, isDemo)),
      };
      await logAudit(req, 'EXPORT_DATABASE_BACKUP', 'SYSTEM', mode, { employeeCount: payload.employees.length }, '', isDemo);
      res.json(payload);
    } catch (error) {
      handleError(res, error, 'Gagal mengekspor backup database.');
    }
  });

  router.post('/backup/restore', requireRoles('SUPER_ADMIN'), async (req: AuthRequest, res) => {
    try {
      const backup = req.body as {
        dataMode?: string;
        units?: Array<Record<string, unknown>>;
        employees?: Array<Record<string, unknown>>;
      };
      if (!backup || !Array.isArray(backup.employees)) {
        res.status(400).json({ error: 'Format file backup tidak valid.' });
        return;
      }
      const mode = await getDataMode();
      const isDemo = mode === 'demo';
      let restoredUnits = 0;
      let restoredEmployees = 0;

      if (Array.isArray(backup.units)) {
        for (const u of backup.units) {
          if (!u.code || !u.name) continue;
          const existing = await db
            .select()
            .from(organizationalUnits)
            .where(eq(organizationalUnits.code, String(u.code)))
            .limit(1);
          if (existing.length === 0) {
            await db.insert(organizationalUnits).values({
              code: String(u.code),
              name: String(u.name),
              category: String(u.category ?? 'Unit'),
              parentDivision: String(u.parentDivision ?? 'Bagian Tata Usaha'),
              headName: String(u.headName ?? ''),
              headTitle: String(u.headTitle ?? ''),
              isActive: Boolean(u.isActive ?? true),
              isDemo,
            });
            restoredUnits++;
          }
        }
      }

      for (const e of backup.employees) {
        if (!e.nik || !e.nipNrp || !e.fullNameWithTitle) continue;
        const existing = await db
          .select()
          .from(employees)
          .where(and(eq(employees.nipNrp, String(e.nipNrp)), eq(employees.isDemo, isDemo)))
          .limit(1);
        if (existing.length === 0) {
          await db.insert(employees).values({
            nik: String(e.nik),
            nipNrp: String(e.nipNrp),
            fullNameWithTitle: String(e.fullNameWithTitle),
            birthPlace: String(e.birthPlace ?? 'Bandung'),
            birthDate: String(e.birthDate ?? '1990-01-01'),
            gender: String(e.gender ?? 'Laki-laki'),
            lastEducation: String(e.lastEducation ?? 'S1'),
            educationMajor: String(e.educationMajor ?? ''),
            positionTitle: String(e.positionTitle ?? 'Pelaksana'),
            positionType: String(e.positionType ?? 'Pelaksana'),
            professionGroup: String(e.professionGroup ?? 'Tenaga Administrasi'),
            rankGrade: String(e.rankGrade ?? '-'),
            employmentStatus: String(e.employmentStatus ?? 'BLUD'),
            unitName: String(e.unitName ?? 'Subbagian Umum dan Kepegawaian'),
            divisionName: String(e.divisionName ?? 'Bagian Tata Usaha'),
            startWorkDate: String(e.startWorkDate ?? '2024-01-01'),
            tenureMonths: Number(e.tenureMonths ?? 0),
            contractNumber: String(e.contractNumber ?? '-'),
            contractStartDate: String(e.contractStartDate ?? ''),
            contractEndDate: String(e.contractEndDate ?? ''),
            supervisorName: String(e.supervisorName ?? ''),
            supervisorPosition: String(e.supervisorPosition ?? ''),
            isActive: Boolean(e.isActive ?? true),
            isDemo,
          });
          restoredEmployees++;
        }
      }

      await ensureReferenceData();
      await logAudit(req, 'RESTORE_DATABASE_BACKUP', 'SYSTEM', mode, { restoredUnits, restoredEmployees }, '', isDemo);
      res.json({ ok: true, restoredUnits, restoredEmployees });
    } catch (error) {
      handleError(res, error, 'Gagal memulihkan data dari file backup.');
    }
  });

  return router;
}
