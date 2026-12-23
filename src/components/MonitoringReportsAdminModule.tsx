import { useEffect, useState } from 'react';
import { BellRing, Download, FileSpreadsheet, Printer, Shield, Database, Upload, BookOpen, Trash2, UserPlus, Users, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportRowsToExcel, generateIndividualAssessmentPdf, generateTablePdf } from '../lib/export-utils.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type {
  AssessmentInstrument,
  AssessmentSession,
  Employee,
  MenuId,
  OrganizationalUnit,
  ReportTemplate,
  RoleDef,
} from '../types/app.ts';

interface AlertItem {
  id: string;
  type: string;
  severity: 'danger' | 'warning' | 'info';
  employeeId: number;
  employeeName: string;
  unitName: string;
  picName: string;
  message: string;
  targetModule: MenuId;
}

export function MonitoringModule({ onNavigate }: { onNavigate: (menu: MenuId) => void }) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [filterType, setFilterType] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch('/api/monitoring')
      .then((r) => r.json())
      .then((d) => setAlerts(d.alerts ?? []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = filterType ? alerts.filter((a) => a.type === filterType) : alerts;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BellRing className="w-5 h-5 text-[#0F2942]" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Monitoring Kepatuhan & Notifikasi Tindak Lanjut</h2>
            <p className="text-xs text-slate-500">
              Pemantauan dokumen belum lengkap, assessment tertunda, verifikasi, pakta integritas, dan sertifikat pelatihan per unit kerja.
            </p>
          </div>
        </div>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md">
          <option value="">Semua Jenis Peringatan ({alerts.length})</option>
          <option value="DOKUMEN_BELUM_LENGKAP">Dokumen Belum Lengkap</option>
          <option value="BELUM_ASSESSMENT">Belum Mengikuti Assessment</option>
          <option value="ATASAN_BELUM_SELESAI">Atasan Belum Selesai Menilai</option>
          <option value="MENUNGGU_VERIFIKASI">Assessment Menunggu Verifikasi</option>
          <option value="PERLU_PERBAIKAN">Assessment Perlu Perbaikan</option>
          <option value="PAKTA_BELUM_TTD">Pakta Integritas Belum Ditandatangani</option>
          <option value="SERTIFIKAT_BELUM_UNGGAH">Sertifikat Pelatihan Belum Diunggah</option>
          <option value="DOKUMEN_KINERJA_BELUM_SERAH">Dokumen Administrasi Belum Diserahkan</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {loading ? (
          <p className="p-6 text-xs text-slate-500">Memuat notifikasi monitoring...</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-xs text-emerald-700 font-medium">Seluruh kewajiban administrasi dan assessment pada ruang lingkup ini telah terpenuhi.</p>
        ) : (
          filtered.map((a) => (
            <div key={a.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-slate-900">
                  {a.employeeName} <span className="font-normal text-slate-500">· {a.unitName}</span>
                </div>
                <div className={a.severity === 'danger' ? 'text-red-700 mt-0.5' : a.severity === 'warning' ? 'text-amber-700 mt-0.5' : 'text-sky-800 mt-0.5'}>
                  {a.message}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Penanggung Jawab: {a.picName}</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(a.targetModule)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded shrink-0 cursor-pointer"
              >
                Tindak Lanjut
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function RecapReportsModule({
  viewMode,
  employees,
  reportTemplate,
}: {
  viewMode: 'recap' | 'reports';
  employees: Employee[];
  reportTemplate?: Partial<ReportTemplate>;
}) {
  const [sessions, setSessions] = useState<AssessmentSession[]>([]);
  const [instruments, setInstruments] = useState<AssessmentInstrument[]>([]);

  useEffect(() => {
    Promise.all([authFetch('/api/assessments/sessions'), authFetch('/api/assessments/instruments')]).then(async ([sR, iR]) => {
      const sD = await sR.json();
      const iD = await iR.json();
      setSessions(sD.sessions ?? []);
      setInstruments(iD.instruments ?? []);
    });
  }, []);

  const atasanSessions = sessions.filter((s) => s.sessionType === 'ATASAN' && s.result && !s.result.hiddenUntilPublished);

  const exportRecapAll = () => {
    exportRowsToExcel(
      atasanSessions.map((s, idx) => ({
        No: idx + 1,
        'NIP/NRP': s.employee?.nipNrp ?? '',
        'Nama Pegawai': s.employee?.fullNameWithTitle ?? '',
        Status: s.employee?.employmentStatus ?? '',
        'Unit Kerja': s.employee?.unitName ?? '',
        'Nilai Akhir': s.result?.finalScore ?? 0,
        Kategori: s.result?.category ?? '-',
        'Status Verifikasi': s.status,
      })),
      'Rekap Assessment 2027',
      'Rekapitulasi_Assessment_2027_RSUD_Cicalengka.xlsx',
    );
  };

  const exportPdfReport = (type: number) => {
    if (type === 1 && atasanSessions[0]) {
      generateIndividualAssessmentPdf(atasanSessions[0], instruments, reportTemplate);
      return;
    }
    if (type === 2 || type === 11) {
      generateTablePdf(
        type === 11 ? 'LAPORAN PELAKSANAAN ASSESSMENT TAHUNAN 2027' : 'REKAPITULASI HASIL ASSESSMENT SELURUH PEGAWAI',
        'RSUD Cicalengka Kabupaten Bandung · Tahun 2027',
        ['No', 'NIP/NRP', 'Nama Pegawai', 'Status', 'Unit Kerja', 'Nilai Akhir', 'Kategori'],
        atasanSessions.map((s, i) => [
          i + 1,
          s.employee?.nipNrp ?? '-',
          s.employee?.fullNameWithTitle ?? '-',
          s.employee?.employmentStatus ?? '-',
          s.employee?.unitName ?? '-',
          (s.result?.finalScore ?? 0).toFixed(2),
          s.result?.category ?? '-',
        ]),
        'Laporan_Assessment_RSUD_Cicalengka_2027.pdf',
        reportTemplate,
        'landscape',
      );
      return;
    }
    if (type === 6) {
      const coaching = atasanSessions.filter((s) => (s.result?.finalScore ?? 100) < 76);
      generateTablePdf(
        'DAFTAR PEGAWAI MEMBUTUHKAN PEMBINAAN',
        'Pegawai dengan nilai assessment di bawah kategori Baik (< 76)',
        ['No', 'Nama Pegawai', 'Unit Kerja', 'Status', 'Nilai Akhir', 'Kategori'],
        coaching.map((s, i) => [
          i + 1,
          s.employee?.fullNameWithTitle ?? '-',
          s.employee?.unitName ?? '-',
          s.employee?.employmentStatus ?? '-',
          (s.result?.finalScore ?? 0).toFixed(2),
          s.result?.category ?? '-',
        ]),
        'Daftar_Pembinaan_Pegawai_2027.pdf',
        reportTemplate,
      );
      return;
    }
    if (type === 10) {
      const blud = atasanSessions.filter((s) => s.employee?.employmentStatus === 'BLUD');
      generateTablePdf(
        'LAPORAN EVALUASI PEGAWAI BLUD TAHUN 2027',
        'Bahan Pertimbangan Evaluasi Kinerja Pegawai BLUD RSUD Cicalengka',
        ['No', 'NRP/Kontrak', 'Nama Pegawai', 'Unit Kerja', 'Nilai Akhir', 'Kategori'],
        blud.map((s, i) => [
          i + 1,
          s.employee?.nipNrp ?? '-',
          s.employee?.fullNameWithTitle ?? '-',
          s.employee?.unitName ?? '-',
          (s.result?.finalScore ?? 0).toFixed(2),
          s.result?.category ?? '-',
        ]),
        'Laporan_Evaluasi_BLUD_2027.pdf',
        reportTemplate,
      );
      return;
    }
    generateTablePdf(
      'REKAPITULASI DATA KEPEGAWAIAN RSUD CICALENGKA 2027',
      `Total Pegawai: ${employees.length}`,
      ['No', 'NIP/NRP', 'Nama Pegawai', 'Status', 'Profesi', 'Unit Kerja'],
      employees.map((e, i) => [i + 1, e.nipNrp, e.fullNameWithTitle, e.employmentStatus, e.professionGroup, e.unitName]),
      'Laporan_Kepegawaian_2027.pdf',
      reportTemplate,
      'landscape',
    );
  };

  const reportCatalog = [
    { id: 1, title: '1. Formulir Assessment Individu (Format A4 Berkop RSUD)', desc: 'Mencetak formulir individu pegawai pertama atau pilih dari tabel di bawah.' },
    { id: 2, title: '2. Rekapitulasi Hasil Assessment Seluruh Pegawai', desc: 'Rekap seluruh nilai akhir dan kategori 0–100.' },
    { id: 3, title: '3. Rekapitulasi Assessment per Unit Kerja', desc: 'Perbandingan capaian unit/instalasi/ruangan.' },
    { id: 4, title: '4. Rekapitulasi Berdasarkan Status Kepegawaian', desc: 'PNS, PPPK, PPPK PW, BLUD, dan Mitra Kerja.' },
    { id: 5, title: '5. Peta Kompetensi Pegawai', desc: 'Ringkasan pemetaan kompetensi per profesi.' },
    { id: 6, title: '6. Daftar Pegawai yang Membutuhkan Pembinaan', desc: 'Pegawai dengan kategori Cukup, Kurang, dan Sangat Kurang.' },
    { id: 7, title: '7. Daftar Kebutuhan Pelatihan SDM', desc: 'Daftar kesenjangan pelatihan dan target ≥ 20 JP.' },
    { id: 8, title: '8. Daftar Kelengkapan Dokumen Kepegawaian', desc: 'Persentase kelengkapan 18 berkas pegawai.' },
    { id: 9, title: '9. Daftar Pakta Integritas Tahun 2027', desc: 'Status penandatanganan Pakta Integritas.' },
    { id: 10, title: '10. Laporan Evaluasi Pegawai BLUD', desc: 'Bahan pertimbangan perpanjangan perjanjian kerja BLUD.' },
    { id: 11, title: '11. Laporan Pelaksanaan Assessment Tahunan', desc: 'Laporan eksekutif lengkap untuk Direktur RSUD Cicalengka.' },
    { id: 12, title: '12. Laporan Indikator Mutu Kepegawaian', desc: 'Rekap 4 Indikator Mutu Unit Kepegawaian 2027.' },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {viewMode === 'recap' ? 'Rekapitulasi Hasil Assessment Pegawai 2027' : 'Pusat Laporan & Dokumen Resmi (PDF / Excel / Cetak A4)'}
          </h2>
          <p className="text-xs text-slate-500">
            Dokumen resmi RSUD Cicalengka Kabupaten Bandung siap cetak A4 maupun ekspor XLSX.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={exportRecapAll} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Ekspor Excel Rekap</span>
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer">
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Langsung</span>
          </button>
        </div>
      </div>

      {viewMode === 'reports' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {reportCatalog.map((rep) => (
            <div key={rep.id} className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">{rep.title}</h3>
                <p className="text-[11px] text-slate-500 mt-1">{rep.desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => exportPdfReport(rep.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-sky-700 text-white rounded cursor-pointer">
                  <Download className="w-3 h-3" />
                  <span>Unduh PDF</span>
                </button>
                <button type="button" onClick={exportRecapAll} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-100 text-slate-800 rounded cursor-pointer">
                  <span>Excel</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recap Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print-sheet">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-2.5 px-3">Pegawai</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Unit Kerja</th>
                <th className="py-2.5 px-3 text-right">Nilai Akhir</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-3">Status Pengesahan</th>
                <th className="py-2.5 px-3 text-right no-print">Formulir A4</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {atasanSessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{s.employee?.fullNameWithTitle}</td>
                  <td className="py-2.5 px-3">{s.employee?.employmentStatus}</td>
                  <td className="py-2.5 px-3 text-slate-600">{s.employee?.unitName}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-[#0F2942]">{(s.result?.finalScore ?? 0).toFixed(2)}</td>
                  <td className="py-2.5 px-3 font-medium">{s.result?.category}</td>
                  <td className="py-2.5 px-3">{s.status}</td>
                  <td className="py-2.5 px-3 text-right no-print">
                    <button
                      type="button"
                      onClick={() => generateIndividualAssessmentPdf(s, instruments, reportTemplate)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-sky-50 text-sky-800 rounded cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      <span>PDF A4</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function UsersAuditSettingsModule({
  viewMode,
  units,
  employees,
  dataMode,
  reportTemplate,
  currentUserId,
  roleCode,
  onReloadAll,
}: {
  viewMode: 'users' | 'audit' | 'settings';
  units: OrganizationalUnit[];
  employees: Employee[];
  dataMode: 'demo' | 'production';
  reportTemplate: ReportTemplate;
  currentUserId: number;
  roleCode: string;
  onReloadAll: () => void;
}) {
  const [usersList, setUsersList] = useState<Array<{ id: number; email: string; displayName: string; roleCode: string; unitId: number | null; divisionScope: string; employeeId: number | null; isActive: boolean }>>([]);
  const [rolesList, setRolesList] = useState<RoleDef[]>([]);
  const [logs, setLogs] = useState<Array<{ id: number; userEmail: string; userRole: string; action: string; entityType: string; reason: string; createdAt: string }>>([]);
  const [tpl, setTpl] = useState<ReportTemplate>(reportTemplate);
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [searchUser, setSearchUser] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [newUser, setNewUser] = useState({
    displayName: '',
    email: '',
    roleCode: 'PEJABAT_PENILAI',
    unitId: '',
    divisionScope: '',
    employeeId: '',
  });
  const [savingUser, setSavingUser] = useState(false);
  const [syncingEmps, setSyncingEmps] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; email: string; displayName: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = async () => {
    const r = await authFetch('/api/users');
    const d = await r.json();
    setUsersList(d.users ?? []);
    setRolesList(d.roles ?? []);
  };

  useEffect(() => {
    setMsg('');
    setErrorMsg('');
    if (viewMode === 'users') {
      loadUsers();
    } else if (viewMode === 'audit') {
      authFetch('/api/audit-logs')
        .then((r) => r.json())
        .then((d) => setLogs(d.logs ?? []));
    }
  }, [viewMode]);

  const updateUser = async (id: number, patch: Record<string, unknown>) => {
    setMsg('');
    setErrorMsg('');
    const res = await authFetch(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    const d = await res.json();
    if (res.ok) {
      setMsg('Hak akses pengguna diperbarui.');
      await loadUsers();
    } else {
      setErrorMsg(d.error || 'Gagal memperbarui hak akses pengguna.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    setSavingUser(true);
    try {
      const res = await authFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: newUser.displayName,
          email: newUser.email,
          roleCode: newUser.roleCode,
          unitId: newUser.unitId ? Number(newUser.unitId) : null,
          divisionScope: newUser.divisionScope,
          employeeId: newUser.employeeId ? Number(newUser.employeeId) : null,
          isActive: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setErrorMsg(d.error || 'Gagal menambahkan pengguna.');
      } else {
        setNewUser({ displayName: '', email: '', roleCode: 'PEGAWAI', unitId: '', divisionScope: '', employeeId: '' });
        setMsg(`Pengguna ${d.user.email} (${d.user.roleCode}) berhasil ditambahkan.`);
        await loadUsers();
      }
    } finally {
      setSavingUser(false);
    }
  };

  const handleSyncEmployees = async () => {
    setMsg('');
    setErrorMsg('');
    setSyncingEmps(true);
    try {
      const res = await authFetch('/api/users/sync-employees', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) {
        setErrorMsg(d.error || 'Gagal memberikan akses kepada seluruh pegawai.');
      } else {
        setMsg(
          d.createdCount > 0
            ? `Berhasil memberikan akses masuk kepada ${d.createdCount} pegawai baru (total pegawai aktif: ${d.totalActiveEmployees}).`
            : `Seluruh ${d.totalActiveEmployees} pegawai aktif sudah memiliki akun akses.`,
        );
        await loadUsers();
      }
    } finally {
      setSyncingEmps(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setMsg('');
    setErrorMsg('');
    try {
      const res = await authFetch(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) {
        setErrorMsg(d.error || 'Gagal menghapus pengguna.');
      } else {
        setMsg(`Pengguna ${deleteTarget.displayName} (${deleteTarget.email}) berhasil dihapus.`);
        await loadUsers();
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const switchDataMode = async (mode: 'demo' | 'production') => {
    const res = await authFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ key: 'data_mode', value: { mode } }),
    });
    if (res.ok) {
      setMsg(`Mode sistem beralih ke ${mode === 'demo' ? 'Mode Demo (Uji Coba)' : 'Database Produksi RSUD Cicalengka'}.`);
      onReloadAll();
    }
  };

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ key: 'report_template', value: tpl as unknown as Record<string, unknown> }),
    });
    if (res.ok) {
      setMsg('Template Kop Surat & Pejabat Pengesahan berhasil disimpan.');
      onReloadAll();
    }
  };

  const exportBackup = async () => {
    const res = await authFetch('/api/backup/export');
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SI-APPEG_Backup_${dataMode}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const res = await authFetch('/api/backup/restore', { method: 'POST', body: text });
    const d = await res.json();
    if (res.ok) {
      setMsg(`Pemulihan berhasil: ${d.restoredUnits} unit dan ${d.restoredEmployees} pegawai dipulihkan.`);
      onReloadAll();
    } else {
      setMsg(d.error || 'Gagal memulihkan backup.');
    }
    e.target.value = '';
  };

  if (viewMode === 'users') {
    const superAdminCount = usersList.filter((u) => u.roleCode === 'SUPER_ADMIN').length;
    const adminCount = usersList.filter((u) => u.roleCode === 'ADMIN').length;
    const penilaiCount = usersList.filter((u) => u.roleCode === 'PEJABAT_PENILAI').length;
    const pegawaiCount = usersList.filter((u) => u.roleCode === 'PEGAWAI').length;

    const filteredUsers = usersList.filter((u) => {
      const q = searchUser.trim().toLowerCase();
      const matchQ = !q || u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      const matchRole = !filterRole || u.roleCode === filterRole;
      return matchQ && matchRole;
    });

    const assignableRoles = rolesList.filter((r) => roleCode === 'SUPER_ADMIN' || r.code !== 'SUPER_ADMIN');

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0F2942]" />
              <span>Manajemen Pengguna & Hak Akses Berjenjang</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola akun Superadmin, Admin, Pejabat Penilai, dan pemberian akses bagi seluruh pegawai RSUD Cicalengka.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingEmps}
            onClick={handleSyncEmployees}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{syncingEmps ? 'Memproses...' : 'Berikan Akses Seluruh Pegawai'}</span>
          </button>
        </div>

        {/* Ringkasan 4 Kelompok Pengguna Utama */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-medium text-slate-500">1. Superadmin</div>
            <div className="text-2xl font-bold text-[#0F2942] tabular-nums mt-0.5">{superAdminCount}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-medium text-slate-500">2. Admin</div>
            <div className="text-2xl font-bold text-sky-800 tabular-nums mt-0.5">{adminCount}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-medium text-slate-500">3. Pejabat Penilai</div>
            <div className="text-2xl font-bold text-amber-700 tabular-nums mt-0.5">{penilaiCount}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-medium text-slate-500">4. Pegawai (Seluruh Pegawai)</div>
            <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-0.5">{pegawaiCount}</div>
          </div>
        </div>

        {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2 text-xs font-medium">{msg}</div>}
        {errorMsg && <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2 text-xs font-medium">{errorMsg}</div>}

        {/* Form Tambah Pengguna Baru */}
        <form onSubmit={handleCreateUser} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <UserPlus className="w-4 h-4 text-[#0F2942]" />
            <span>Tambah Pengguna Baru</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <input
              required
              placeholder="Nama Lengkap *"
              value={newUser.displayName}
              onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
            />
            <input
              required
              type="email"
              placeholder="Email Google / Akun *"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
            />
            <select
              value={newUser.roleCode}
              onChange={(e) => setNewUser({ ...newUser, roleCode: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
            >
              {assignableRoles.map((r) => (
                <option key={r.code} value={r.code}>{r.name}</option>
              ))}
            </select>
            <select
              value={newUser.unitId}
              onChange={(e) => setNewUser({ ...newUser, unitId: e.target.value })}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
            >
              <option value="">Unit: Semua / Bebas</option>
              {units.map((un) => (
                <option key={un.id} value={un.id}>{un.name}</option>
              ))}
            </select>
            <select
              value={newUser.employeeId}
              onChange={(e) => {
                const emp = employees.find((x) => x.id === Number(e.target.value));
                setNewUser({
                  ...newUser,
                  employeeId: e.target.value,
                  displayName: newUser.displayName || emp?.fullNameWithTitle || '',
                  unitId: newUser.unitId || (emp?.unitId ? String(emp.unitId) : ''),
                });
              }}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
            >
              <option value="">Tautkan Pegawai (Opsional)</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.fullNameWithTitle}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={savingUser}
              className="px-3 py-1.5 bg-[#0F2942] hover:bg-[#173a5e] text-white font-medium rounded-md cursor-pointer disabled:opacity-60"
            >
              {savingUser ? 'Menyimpan...' : '+ Tambah'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Pengguna yang ditambahkan dapat langsung masuk menggunakan akun Google dengan alamat email yang sama dan otomatis menerima peran yang ditetapkan.
          </p>
        </form>

        {/* Pencarian & Filter */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              placeholder="Cari nama atau email pengguna..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
          >
            <option value="">Semua Peran ({usersList.length})</option>
            {rolesList.map((r) => (
              <option key={r.code} value={r.code}>{r.name}</option>
            ))}
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3">Pengguna</th>
                <th className="py-2.5 px-3">Peran (Role)</th>
                <th className="py-2.5 px-3">Unit Kerja</th>
                <th className="py-2.5 px-3">Tautan Data Pegawai</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Tidak ada pengguna yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const lockedByRole = roleCode === 'ADMIN' && u.roleCode === 'SUPER_ADMIN';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {u.displayName} {isSelf && <span className="text-[11px] font-normal text-sky-700">· Anda</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={lockedByRole}
                          value={u.roleCode}
                          onChange={(e) => updateUser(u.id, { roleCode: e.target.value })}
                          className="px-2 py-1 border border-slate-200 rounded bg-white disabled:bg-slate-100"
                        >
                          {rolesList.map((r) => (
                            <option
                              key={r.code}
                              value={r.code}
                              disabled={roleCode === 'ADMIN' && r.code === 'SUPER_ADMIN'}
                            >
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={lockedByRole}
                          value={u.unitId ?? ''}
                          onChange={(e) => updateUser(u.id, { unitId: e.target.value ? Number(e.target.value) : null })}
                          className="px-2 py-1 border border-slate-200 rounded bg-white disabled:bg-slate-100"
                        >
                          <option value="">- Semua / Tidak Terbatas -</option>
                          {units.map((un) => (
                            <option key={un.id} value={un.id}>{un.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={lockedByRole}
                          value={u.employeeId ?? ''}
                          onChange={(e) => updateUser(u.id, { employeeId: e.target.value ? Number(e.target.value) : null })}
                          className="px-2 py-1 border border-slate-200 rounded bg-white disabled:bg-slate-100"
                        >
                          <option value="">- Belum Ditautkan -</option>
                          {employees.map((emp) => (
                            <option key={emp.id} value={emp.id}>{emp.fullNameWithTitle}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={isSelf || lockedByRole}
                          onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                          className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${u.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isSelf || lockedByRole}
                          onClick={() => setDeleteTarget({ id: u.id, email: u.email, displayName: u.displayName })}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Hapus Pengguna"
          description={`Apakah Anda yakin ingin menghapus akun pengguna "${deleteTarget?.displayName}" (${deleteTarget?.email})? Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Ya, Hapus Pengguna"
          loading={deleting}
          onConfirm={handleDeleteUser}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    );
  }

  if (viewMode === 'audit') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h2 className="text-base font-bold text-slate-900">Audit Log & Jejak Perubahan Penilaian</h2>
          <p className="text-xs text-slate-500">Rekaman kronologis seluruh aktivitas perubahan data master, verifikasi dokumen, pengesahan, dan pembukaan kembali nilai.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Pengguna & Peran</th>
                <th className="py-2.5 px-3">Aksi</th>
                <th className="py-2.5 px-3">Entitas</th>
                <th className="py-2.5 px-3">Alasan / Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-3 font-mono-tabular text-[11px] text-slate-600">{new Date(l.createdAt).toLocaleString('id-ID')}</td>
                  <td className="py-2 px-3">{l.userEmail} · <span className="font-medium">{l.userRole}</span></td>
                  <td className="py-2 px-3 font-mono-tabular font-semibold text-[#0F2942]">{l.action}</td>
                  <td className="py-2 px-3">{l.entityType}</td>
                  <td className="py-2 px-3 text-slate-600">{l.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Data Mode & Backup */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0F2942]" />
            <span>Pemisahan Database Demo & Produksi serta Backup Data</span>
          </h3>
          <p className="text-slate-600 leading-relaxed">
            Data demo pengujian dipisahkan secara ketat dari database produksi RSUD Cicalengka. Beralih ke Mode Produksi akan menampilkan database bersih siap input/impor pegawai riil tanpa data fiktif.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => switchDataMode('demo')}
              className={`px-3.5 py-2 rounded-md font-medium cursor-pointer ${dataMode === 'demo' ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-800'}`}
            >
              Mode Data Demo (Uji Coba)
            </button>
            <button
              type="button"
              onClick={() => switchDataMode('production')}
              className={`px-3.5 py-2 rounded-md font-medium cursor-pointer ${dataMode === 'production' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-800'}`}
            >
              Mode Database Produksi RSUD
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <button type="button" onClick={exportBackup} className="inline-flex items-center gap-1.5 px-3 py-2 bg-sky-700 text-white rounded-md font-medium cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Backup JSON</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Pulihkan dari Backup JSON</span>
              <input type="file" accept=".json" onChange={restoreBackup} className="hidden" />
            </label>
          </div>
        </div>

        {/* Report Template */}
        <form onSubmit={saveTemplate} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900">Pengaturan Kop Surat & Pejabat Pengesahan Laporan A4</h3>
          <input value={tpl.headerTop} onChange={(e) => setTpl({ ...tpl, headerTop: e.target.value })} placeholder="Header Atas" className="w-full px-3 py-1.5 border border-slate-200 rounded" />
          <input value={tpl.headerMain} onChange={(e) => setTpl({ ...tpl, headerMain: e.target.value })} placeholder="Nama Instansi" className="w-full px-3 py-1.5 border border-slate-200 rounded" />
          <input value={tpl.headerAddress} onChange={(e) => setTpl({ ...tpl, headerAddress: e.target.value })} placeholder="Alamat Rumah Sakit" className="w-full px-3 py-1.5 border border-slate-200 rounded" />
          <div className="grid grid-cols-2 gap-2">
            <input value={tpl.circularNumber} onChange={(e) => setTpl({ ...tpl, circularNumber: e.target.value })} placeholder="Nomor Surat Edaran" className="px-3 py-1.5 border border-slate-200 rounded" />
            <input value={tpl.circularDate} onChange={(e) => setTpl({ ...tpl, circularDate: e.target.value })} placeholder="Tanggal Surat Edaran" className="px-3 py-1.5 border border-slate-200 rounded" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input value={tpl.directorName} onChange={(e) => setTpl({ ...tpl, directorName: e.target.value })} placeholder="Nama Direktur" className="px-3 py-1.5 border border-slate-200 rounded" />
            <input value={tpl.directorNip} onChange={(e) => setTpl({ ...tpl, directorNip: e.target.value })} placeholder="NIP Direktur" className="px-3 py-1.5 border border-slate-200 rounded" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-medium rounded-md cursor-pointer">
            Simpan Template Laporan
          </button>
        </form>
      </div>

      {/* User Documentation */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2 text-xs text-slate-700 leading-relaxed">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#0F2942]" />
          <span>Dokumentasi Singkat Penggunaan Aplikasi SI-APPEG RSUD Cicalengka</span>
        </h3>
        <ol className="list-decimal pl-5 space-y-1">
          <li><strong>Persiapan Data Produksi:</strong> Alihkan mode ke Database Produksi pada panel di atas, lalu impor data pegawai riil menggunakan fitur Impor Excel di menu Master Pegawai.</li>
          <li><strong>Pemutakhiran Dokumen:</strong> Pegawai mengunggah berkas PDF/JPG/PNG pada 18 item checklist; Unit Kepegawaian memverifikasi dan mencatat kekurangan bila ada.</li>
          <li><strong>Pelaksanaan Assessment Tahunan 2027:</strong> Kepala Unit / Atasan Langsung mengisi 7 aspek (43 indikator) skala 0–100, mengirim untuk verifikasi Kabag/Kabid, dan disahkan oleh Direktur.</li>
          <li><strong>Pembukaan Kembali Nilai:</strong> Nilai yang telah disahkan hanya dapat diubah setelah dibuka kembali oleh Super Admin dengan alasan tertulis yang tercatat di Audit Log.</li>
          <li><strong>Indikator Mutu & Laporan:</strong> Pantau 4 Indikator Mutu Unit Kepegawaian serta cetak formulir A4, rekapitulasi Excel, dan evaluasi pegawai BLUD melalui menu Laporan.</li>
        </ol>
      </div>
    </div>
  );
}
