/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Users,
  Building2,
  FolderCheck,
  ClipboardList,
  Award,
  FileSpreadsheet,
  CheckSquare,
  FileText,
  GraduationCap,
  ShieldCheck,
  Briefcase,
  UserCheck,
  BarChart3,
  Bell,
  Layers,
  Printer,
  UserCog,
  History,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import {
  auth,
  authFetch,
  getPreviewRoleOverride,
  logOut,
  setPreviewRoleOverride,
} from './lib/firebase.ts';
import { LoginView } from './components/LoginView.tsx';
import { DashboardModule } from './components/DashboardModule.tsx';
import { EmployeesModule, UnitsPositionsModule } from './components/EmployeesUnitsModule.tsx';
import { DocumentsModule } from './components/DocumentsModule.tsx';
import { AssessmentModule } from './components/AssessmentModule.tsx';
import { CompetencyModule } from './components/CompetencyModule.tsx';
import { Performance2026Module } from './components/Performance2026Module.tsx';
import { IntegrityPledgeModule, TrainingModule } from './components/TrainingIntegrityModule.tsx';
import { RecommendationsBludModule } from './components/RecommendationsBludModule.tsx';
import { QualityIndicatorsModule } from './components/QualityIndicatorsModule.tsx';
import {
  MonitoringModule,
  RecapReportsModule,
  UsersAuditSettingsModule,
} from './components/MonitoringReportsAdminModule.tsx';
import type {
  AuthUserContext,
  Employee,
  MenuId,
  OrganizationalUnit,
  PositionItem,
  ReportTemplate,
  RoleDef,
} from './types/app.ts';

interface MenuItemDef {
  id: MenuId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: string[];
}

const SIDEBAR_MENUS: MenuItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'employees', label: 'Master Pegawai', icon: Users, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'units', label: 'Master Unit Kerja', icon: Building2, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID'] },
  { id: 'documents', label: 'Pemutakhiran Dokumen', icon: FolderCheck, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'assessment', label: 'Assessment Tahunan', icon: ClipboardList, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'competency', label: 'Assessment Kompetensi', icon: Award, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'performance2026', label: 'Evaluasi Kinerja 2026', icon: FileSpreadsheet, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'sasikap', label: 'SASIKAP dan e-Kinerja', icon: CheckSquare, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'skum', label: 'SKUM', icon: FileText, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'KABAG_KABID', 'PEGAWAI'] },
  { id: 'angka_kredit', label: 'Angka Kredit JF', icon: GraduationCap, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'KABAG_KABID', 'PEGAWAI'] },
  { id: 'training', label: 'Pelatihan & SDM', icon: GraduationCap, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'integrity', label: 'Pakta Integritas', icon: ShieldCheck, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'blud', label: 'Evaluasi Pegawai BLUD', icon: Briefcase, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'] },
  { id: 'recommendations', label: 'Rekomendasi & Pembinaan', icon: UserCheck, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'] },
  { id: 'quality', label: 'Indikator Mutu Kepegawaian', icon: BarChart3, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID'] },
  { id: 'monitoring', label: 'Monitoring', icon: Bell, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT', 'PEGAWAI'] },
  { id: 'recap', label: 'Rekapitulasi', icon: Layers, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'] },
  { id: 'reports', label: 'Laporan', icon: Printer, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID'] },
  { id: 'users', label: 'Pengguna & Hak Akses', icon: UserCog, allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
  { id: 'audit', label: 'Audit Log', icon: History, allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'DIREKTUR'] },
  { id: 'settings', label: 'Pengaturan', icon: Settings, allowedRoles: ['SUPER_ADMIN'] },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [userCtx, setUserCtx] = useState<AuthUserContext | null>(null);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [dataMode, setDataMode] = useState<'demo' | 'production'>('demo');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [units, setUnits] = useState<OrganizationalUnit[]>([]);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [activePeriodId, setActivePeriodId] = useState<number>(1);
  const [reportTemplate, setReportTemplate] = useState<ReportTemplate>({
    headerTop: 'PEMERINTAH KABUPATEN BANDUNG',
    headerMain: 'RUMAH SAKIT UMUM DAERAH CICALENGKA',
    headerAddress: 'Jl. Haji Darham No. 35, Tenjolaya, Kec. Cicalengka, Kab. Bandung',
    circularNumber: '800/SE-RSUD/XII/2026',
    circularDate: '14 Desember 2026',
    directorName: 'dr. Hj. Yani Sumpena, M.K.M.',
    directorNip: 'NIP. 19720512 200212 2 004',
    hrHeadName: 'H. Dedi Kurniawan, S.Sos., M.Si.',
    hrHeadNip: 'NIP. 19780817 200501 1 009',
  });

  const [activeMenu, setActiveMenu] = useState<MenuId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [crestBroken, setCrestBroken] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadWorkspace = async () => {
    if (!auth.currentUser) return;
    setLoadingWorkspace(true);
    setWorkspaceError('');
    try {
      const [meRes, empRes, unitRes, posRes, setRes, instRes] = await Promise.all([
        authFetch('/api/auth/me'),
        authFetch('/api/employees'),
        authFetch('/api/units'),
        authFetch('/api/positions'),
        authFetch('/api/settings'),
        authFetch('/api/assessments/instruments'),
      ]);

      if (!meRes.ok) throw new Error('Gagal memuat sesi pengguna SI-APPEG.');
      const meData = await meRes.json();
      const empData = await empRes.json();
      const unitData = await unitRes.json();
      const posData = await posRes.json();
      const setData = await setRes.json();
      const instData = await instRes.json();

      setUserCtx(meData.user);
      setRoles(meData.roles ?? []);
      setDataMode(meData.dataMode ?? 'demo');
      setEmployees(empData.employees ?? []);
      setUnits(unitData.units ?? []);
      setPositions(posData.positions ?? []);
      if (instData.period?.id) setActivePeriodId(instData.period.id);
      if (setData.settings?.report_template) {
        setReportTemplate(setData.settings.report_template as ReportTemplate);
      }
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Gagal memuat ruang kerja.');
    } finally {
      setLoadingWorkspace(false);
    }
  };

  useEffect(() => {
    if (firebaseUser) {
      loadWorkspace();
    } else {
      setUserCtx(null);
    }
  }, [firebaseUser]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Memuat sistem SI-APPEG RSUD Cicalengka...
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginView onSignedIn={loadWorkspace} />;
  }

  const roleCode = userCtx?.roleCode ?? 'PEGAWAI';
  const visibleMenus = SIDEBAR_MENUS.filter((m) => m.allowedRoles.includes(roleCode));
  const currentMenuMeta = SIDEBAR_MENUS.find((m) => m.id === activeMenu) ?? SIDEBAR_MENUS[0];

  const handleRoleSwitch = async (nextRole: string) => {
    setPreviewRoleOverride(nextRole === userCtx?.actualRoleCode ? null : nextRole);
    await loadWorkspace();
    setActiveMenu('dashboard');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0F2942] text-white shrink-0 no-print">
        <div className="p-4 border-b border-white/10 flex items-center gap-3">
          {!crestBroken ? (
            <img
              src="/src/assets/images/rsud_cicalengka_crest_1797577372380.jpg"
              alt="Logo RSUD Cicalengka"
              referrerPolicy="no-referrer"
              onError={() => setCrestBroken(true)}
              className="w-9 h-9 rounded object-contain bg-white p-0.5 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded bg-sky-700 flex items-center justify-center font-bold text-xs shrink-0">
              RC
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display font-bold text-sm tracking-tight truncate">SI-APPEG</div>
            <div className="text-[11px] text-sky-200 truncate">RSUD Cicalengka</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {visibleMenus.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveMenu(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-sky-600/30 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 text-[11px] text-slate-300">
          <div className="font-medium text-white truncate">{userCtx?.displayName ?? firebaseUser.email}</div>
          <div className="text-sky-200 truncate mt-0.5">
            {roles.find((r) => r.code === roleCode)?.name ?? roleCode}
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-full bg-[#0F2942] text-white flex flex-col z-10">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <span className="font-display font-bold text-sm">SI-APPEG RSUD Cicalengka</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
              {visibleMenus.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveMenu(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-left ${
                      active ? 'bg-sky-600/30 text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-700"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                <span>RSUD Cicalengka</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-900 font-semibold truncate">{currentMenuMeta.label}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-slate-600 whitespace-nowrap">
              {dataMode === 'demo' ? 'Dataset Uji Coba (Demo)' : 'Database Produksi'}
            </span>

            {userCtx?.actualRoleCode === 'SUPER_ADMIN' && dataMode === 'demo' && (
              <select
                aria-label="Simulasi Peran Pengguna"
                value={getPreviewRoleOverride() ?? userCtx.actualRoleCode}
                onChange={(e) => handleRoleSwitch(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 whitespace-nowrap"
              >
                <option value="SUPER_ADMIN">Peran: Superadmin / Kepegawaian</option>
                <option value="ADMIN">Peran: Admin</option>
                <option value="PEJABAT_PENILAI">Peran: Pejabat Penilai</option>
                <option value="DIREKTUR">Peran: Direktur</option>
                <option value="WAKIL_DIREKTUR">Peran: Wakil Direktur</option>
                <option value="KABAG_KABID">Peran: Kabag / Kabid</option>
                <option value="KA_UNIT">Peran: Kepala Instalasi / Ruangan</option>
                <option value="PEGAWAI">Peran: Pegawai (Seluruh Pegawai)</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => logOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {workspaceError && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 text-xs flex items-center justify-between">
              <span>{workspaceError}</span>
              <button type="button" onClick={loadWorkspace} className="px-3 py-1 bg-red-700 text-white rounded cursor-pointer">
                Coba Lagi
              </button>
            </div>
          )}

          {loadingWorkspace && !userCtx ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
              Menyiapkan data kepegawaian dan instrumen assessment...
            </div>
          ) : (
            <>
              {activeMenu === 'dashboard' && <DashboardModule units={units} onNavigate={setActiveMenu} />}
              {activeMenu === 'employees' && (
                <EmployeesModule
                  employees={employees}
                  units={units}
                  positions={positions}
                  roleCode={roleCode}
                  reportTemplate={reportTemplate}
                  onReload={loadWorkspace}
                />
              )}
              {activeMenu === 'units' && (
                <UnitsPositionsModule
                  units={units}
                  positions={positions}
                  roleCode={roleCode}
                  onReload={loadWorkspace}
                />
              )}
              {activeMenu === 'documents' && <DocumentsModule roleCode={roleCode} />}
              {activeMenu === 'assessment' && (
                <AssessmentModule
                  employees={employees}
                  roleCode={roleCode}
                  effectiveEmployeeId={userCtx?.effectiveEmployeeId ?? null}
                  reportTemplate={reportTemplate}
                />
              )}
              {activeMenu === 'competency' && (
                <CompetencyModule employees={employees} periodId={activePeriodId} roleCode={roleCode} />
              )}
              {(activeMenu === 'performance2026' ||
                activeMenu === 'sasikap' ||
                activeMenu === 'skum' ||
                activeMenu === 'angka_kredit') && <Performance2026Module viewMode={activeMenu} />}
              {activeMenu === 'training' && <TrainingModule employees={employees} roleCode={roleCode} />}
              {activeMenu === 'integrity' && (
                <IntegrityPledgeModule roleCode={roleCode} reportTemplate={reportTemplate} />
              )}
              {(activeMenu === 'recommendations' || activeMenu === 'blud') && (
                <RecommendationsBludModule
                  mode={activeMenu}
                  employees={employees}
                  periodId={activePeriodId}
                  roleCode={roleCode}
                />
              )}
              {activeMenu === 'quality' && <QualityIndicatorsModule roleCode={roleCode} />}
              {activeMenu === 'monitoring' && <MonitoringModule onNavigate={setActiveMenu} />}
              {(activeMenu === 'recap' || activeMenu === 'reports') && (
                <RecapReportsModule
                  viewMode={activeMenu}
                  employees={employees}
                  reportTemplate={reportTemplate}
                />
              )}
              {(activeMenu === 'users' || activeMenu === 'audit' || activeMenu === 'settings') && (
                <UsersAuditSettingsModule
                  viewMode={activeMenu}
                  units={units}
                  employees={employees}
                  dataMode={dataMode}
                  reportTemplate={reportTemplate}
                  currentUserId={userCtx?.id ?? 0}
                  roleCode={roleCode}
                  onReloadAll={loadWorkspace}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
