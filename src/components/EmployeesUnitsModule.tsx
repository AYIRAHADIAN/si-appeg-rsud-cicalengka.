import { useRef, useState } from 'react';
import { Plus, Search, Upload, Download, Printer, History, Edit2, Building2, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { EMPLOYMENT_STATUSES, PROFESSION_GROUPS } from '../lib/domain-constants.ts';
import { exportRowsToExcel, generateTablePdf, parseExcelFile } from '../lib/export-utils.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type { Employee, OrganizationalUnit, PositionItem, ReportTemplate } from '../types/app.ts';

interface EmployeesModuleProps {
  employees: Employee[];
  units: OrganizationalUnit[];
  positions: PositionItem[];
  roleCode: string;
  reportTemplate?: Partial<ReportTemplate>;
  onReload: () => void;
}

const emptyForm = (): Partial<Employee> => ({
  nik: '',
  nipNrp: '',
  fullNameWithTitle: '',
  birthPlace: 'Bandung',
  birthDate: '1990-01-01',
  gender: 'Laki-laki',
  lastEducation: 'S1',
  educationMajor: '',
  positionTitle: '',
  positionType: 'Fungsional',
  professionGroup: 'Tenaga Keperawatan',
  rankGrade: '-',
  employmentStatus: 'BLUD',
  unitName: '',
  divisionName: 'Bidang Keperawatan',
  startWorkDate: '2024-01-01',
  tenureMonths: 12,
  contractNumber: '-',
  contractStartDate: '',
  contractEndDate: '',
  supervisorName: '',
  supervisorPosition: '',
  maritalStatus: 'Belum Kawin',
  childrenCount: 0,
  isActive: true,
});

export function EmployeesModule({
  employees,
  units,
  positions,
  roleCode,
  reportTemplate,
  onReload,
}: EmployeesModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Employee>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [historyItems, setHistoryItems] = useState<Array<{ id: number; changedBy: string; changeSummary: string; createdAt: string }>>([]);
  const [historyTarget, setHistoryTarget] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canManageAll = ['SUPER_ADMIN', 'ADMIN'].includes(roleCode);
  const filtered = employees.filter((e) => {
    const q = search.toLowerCase().trim();
    const matchQ =
      !q ||
      e.fullNameWithTitle.toLowerCase().includes(q) ||
      e.nipNrp.toLowerCase().includes(q) ||
      e.nik.toLowerCase().includes(q) ||
      e.positionTitle.toLowerCase().includes(q);
    const matchStatus = !statusFilter || e.employmentStatus === statusFilter;
    const matchUnit = !unitFilter || e.unitName === unitFilter;
    return matchQ && matchStatus && matchUnit;
  });

  const openCreate = () => {
    setEditingId(null);
    const firstUnit = units[0];
    setForm({
      ...emptyForm(),
      unitId: firstUnit?.id ?? null,
      unitName: firstUnit?.name ?? '',
      divisionName: firstUnit?.parentDivision ?? 'Bagian Tata Usaha',
      supervisorName: firstUnit?.headName ?? '',
      supervisorPosition: firstUnit?.headTitle ?? '',
    });
    setShowForm(true);
  };

  const openEdit = (emp: Employee) => {
    setEditingId(emp.id);
    setForm({ ...emp });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      const url = editingId ? `/api/employees/${editingId}` : '/api/employees';
      const method = editingId ? 'PUT' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan data pegawai.');
      setShowForm(false);
      setFeedback('Data master pegawai berhasil disimpan.');
      onReload();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback('');
    try {
      const rows = await parseExcelFile(file);
      const res = await authFetch('/api/employees/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengimpor Excel.');
      setFeedback(`Berhasil mengimpor ${data.importedCount} pegawai dari file Excel.`);
      onReload();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal membaca file Excel.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportExcel = () => {
    exportRowsToExcel(
      filtered.map((e, idx) => ({
        No: idx + 1,
        NIK: e.nik,
        'NIP/NRP': e.nipNrp,
        'Nama Lengkap & Gelar': e.fullNameWithTitle,
        'Tempat Lahir': e.birthPlace,
        'Tanggal Lahir': e.birthDate,
        'Jenis Kelamin': e.gender,
        'Pendidikan Terakhir': e.lastEducation,
        Jurusan: e.educationMajor,
        Jabatan: e.positionTitle,
        'Jenis Jabatan': e.positionType,
        'Kelompok Profesi': e.professionGroup,
        'Pangkat/Golongan': e.rankGrade,
        'Status Kepegawaian': e.employmentStatus,
        'Unit Kerja': e.unitName,
        'Bidang/Bagian': e.divisionName,
        'Tanggal Mulai Kerja': e.startWorkDate,
        'Masa Kerja (Bulan)': e.tenureMonths,
        'Nomor Perjanjian Kerja': e.contractNumber,
        'Mulai Kontrak': e.contractStartDate,
        'Berakhir Kontrak': e.contractEndDate,
        'Nama Atasan Langsung': e.supervisorName,
        'Jabatan Atasan': e.supervisorPosition,
        Status: e.isActive ? 'Aktif' : 'Nonaktif',
      })),
      'Master Pegawai',
      'Master_Pegawai_RSUD_Cicalengka_2027.xlsx',
    );
  };

  const handlePrintPdf = () => {
    generateTablePdf(
      'DAFTAR MASTER PEGAWAI RSUD CICALENGKA TAHUN 2027',
      `Total Pegawai Ditampilkan: ${filtered.length} orang`,
      ['No', 'NIP/NRP', 'Nama Lengkap & Gelar', 'Status', 'Jabatan', 'Unit Kerja', 'Atasan Langsung'],
      filtered.map((e, i) => [
        i + 1,
        e.nipNrp,
        e.fullNameWithTitle,
        e.employmentStatus,
        e.positionTitle,
        e.unitName,
        e.supervisorName || '-',
      ]),
      'Daftar_Pegawai_RSUD_Cicalengka_2027.pdf',
      reportTemplate,
      'landscape',
    );
  };

  const viewHistory = async (emp: Employee) => {
    setHistoryTarget(emp.fullNameWithTitle);
    try {
      const res = await authFetch(`/api/employees/${emp.id}/history`);
      const data = await res.json();
      setHistoryItems(data.history ?? []);
    } catch {
      setHistoryItems([]);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback('');
    try {
      const res = await authFetch(`/api/employees/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus data pegawai.');
      setFeedback(`Data pegawai "${deleteTarget.fullNameWithTitle}" berhasil dihapus.`);
      onReload();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menghapus data pegawai.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Database Master Pegawai RSUD Cicalengka</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sumber data tunggal terintegrasi untuk seluruh modul assessment, dokumen, kinerja, dan indikator mutu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageAll && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Impor Excel</span>
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#173a5e] text-white rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Pegawai</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-sky-700 hover:bg-sky-800 text-white rounded-md cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak PDF</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs font-medium">
          {feedback}
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIK, NIP/NRP, atau jabatan..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
        >
          <option value="">Semua Status Kepegawaian</option>
          {EMPLOYMENT_STATUSES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
        >
          <option value="">Semua Unit Kerja</option>
          {units.map((u) => (
            <option key={u.id} value={u.name}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-2.5 px-3">NIP / NRP & NIK</th>
                <th className="py-2.5 px-3">Nama Lengkap & Gelar</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Jabatan & Profesi</th>
                <th className="py-2.5 px-3">Unit Kerja</th>
                <th className="py-2.5 px-3">Atasan Langsung</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Belum ada data pegawai pada mode/filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono-tabular">
                      <div className="font-medium text-slate-900">{emp.nipNrp}</div>
                      <div className="text-[11px] text-slate-500">NIK: {emp.nik}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{emp.fullNameWithTitle}</div>
                      <div className="text-[11px] text-slate-500">
                        {emp.lastEducation} {emp.educationMajor ? `· ${emp.educationMajor}` : ''} · {emp.isActive ? 'Aktif' : 'Nonaktif'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-[#0F2942]">{emp.employmentStatus}</div>
                      <div className="text-[11px] text-slate-500">{emp.rankGrade !== '-' ? emp.rankGrade : emp.contractNumber}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{emp.positionTitle}</div>
                      <div className="text-[11px] text-slate-500">{emp.professionGroup}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{emp.unitName}</div>
                      <div className="text-[11px] text-slate-500">{emp.divisionName}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{emp.supervisorName || '-'}</div>
                      <div className="text-[11px] text-slate-500">{emp.supervisorPosition}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {(canManageAll || roleCode === 'PEGAWAI') && (
                        <button
                          type="button"
                          onClick={() => openEdit(emp)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-sky-700 hover:bg-sky-50 rounded cursor-pointer mr-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => viewHistory(emp)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer mr-1"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Riwayat</span>
                      </button>
                      {canManageAll && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Data Master Pegawai' : 'Tambah Data Pegawai Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIK *</label>
                <input
                  required
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.nik ?? ''}
                  onChange={(e) => setForm({ ...form, nik: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIP / NRP / No. Induk *</label>
                <input
                  required
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.nipNrp ?? ''}
                  onChange={(e) => setForm({ ...form, nipNrp: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Lengkap & Gelar *</label>
                <input
                  required
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.fullNameWithTitle ?? ''}
                  onChange={(e) => setForm({ ...form, fullNameWithTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tempat Lahir</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.birthPlace ?? ''}
                  onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.birthDate ?? ''}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                <select
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.gender ?? 'Laki-laki'}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Pendidikan Terakhir</label>
                <input
                  value={form.lastEducation ?? ''}
                  onChange={(e) => setForm({ ...form, lastEducation: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jurusan Pendidikan</label>
                <input
                  value={form.educationMajor ?? ''}
                  onChange={(e) => setForm({ ...form, educationMajor: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Status Kepegawaian *</label>
                <select
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.employmentStatus ?? 'BLUD'}
                  onChange={(e) => setForm({ ...form, employmentStatus: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {EMPLOYMENT_STATUSES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jabatan *</label>
                <input
                  required
                  disabled={roleCode === 'PEGAWAI'}
                  list="positions-datalist"
                  value={form.positionTitle ?? ''}
                  onChange={(e) => {
                    const matched = positions.find((p) => p.title === e.target.value);
                    setForm({
                      ...form,
                      positionTitle: e.target.value,
                      positionId: matched?.id ?? form.positionId,
                      positionType: matched?.positionType ?? form.positionType,
                      professionGroup: matched?.professionGroup ?? form.professionGroup,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
                <datalist id="positions-datalist">
                  {positions.map((p) => (
                    <option key={p.id} value={p.title} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis Jabatan</label>
                <select
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.positionType ?? 'Fungsional'}
                  onChange={(e) => setForm({ ...form, positionType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Struktural">Struktural</option>
                  <option value="Fungsional">Fungsional</option>
                  <option value="Pelaksana">Pelaksana</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelompok Profesi</label>
                <select
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.professionGroup ?? 'Tenaga Keperawatan'}
                  onChange={(e) => setForm({ ...form, professionGroup: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {PROFESSION_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Pangkat / Golongan</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.rankGrade ?? '-'}
                  onChange={(e) => setForm({ ...form, rankGrade: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit Kerja *</label>
                <select
                  required
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.unitName ?? ''}
                  onChange={(e) => {
                    const u = units.find((item) => item.name === e.target.value);
                    setForm({
                      ...form,
                      unitId: u?.id ?? null,
                      unitName: e.target.value,
                      divisionName: u?.parentDivision ?? form.divisionName,
                      supervisorName: u?.headName || form.supervisorName,
                      supervisorPosition: u?.headTitle || form.supervisorPosition,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="">-- Pilih Unit Kerja --</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bidang / Bagian / Instalasi</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.divisionName ?? ''}
                  onChange={(e) => setForm({ ...form, divisionName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Mulai Bekerja</label>
                <input
                  type="date"
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.startWorkDate ?? ''}
                  onChange={(e) => setForm({ ...form, startWorkDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Masa Kerja (Bulan)</label>
                <input
                  type="number"
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.tenureMonths ?? 0}
                  onChange={(e) => setForm({ ...form, tenureMonths: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nomor Perjanjian Kerja</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.contractNumber ?? '-'}
                  onChange={(e) => setForm({ ...form, contractNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Mulai Kontrak</label>
                <input
                  type="date"
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.contractStartDate ?? ''}
                  onChange={(e) => setForm({ ...form, contractStartDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Berakhir Kontrak</label>
                <input
                  type="date"
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.contractEndDate ?? ''}
                  onChange={(e) => setForm({ ...form, contractEndDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Atasan Langsung</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.supervisorName ?? ''}
                  onChange={(e) => setForm({ ...form, supervisorName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jabatan Atasan Langsung</label>
                <input
                  disabled={roleCode === 'PEGAWAI'}
                  value={form.supervisorPosition ?? ''}
                  onChange={(e) => setForm({ ...form, supervisorPosition: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Status Perkawinan</label>
                <select
                  value={form.maritalStatus ?? 'Belum Kawin'}
                  onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Belum Kawin">Belum Kawin</option>
                  <option value="Kawin">Kawin</option>
                  <option value="Cerai Hidup">Cerai Hidup</option>
                  <option value="Cerai Mati">Cerai Mati</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jumlah Anak</label>
                <input
                  type="number"
                  value={form.childrenCount ?? 0}
                  onChange={(e) => setForm({ ...form, childrenCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pt-4 border-t border-slate-200 mt-2">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={roleCode === 'PEGAWAI'}
                    checked={form.isActive !== false}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <span className="font-medium text-slate-700">Pegawai Aktif</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2 text-xs font-medium bg-slate-100 rounded-md cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Data Pegawai'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
              <h3 className="text-sm font-bold text-slate-900">Riwayat Perubahan: {historyTarget}</h3>
              <button
                type="button"
                onClick={() => setHistoryTarget('')}
                className="text-xs text-slate-500 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {historyItems.length === 0 ? (
                <p className="text-slate-500 py-4 text-center">Belum ada riwayat perubahan tercatat.</p>
              ) : (
                historyItems.map((h) => (
                  <div key={h.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                    <div className="font-medium text-slate-800">{h.changeSummary}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Oleh: {h.changedBy} · {new Date(h.createdAt).toLocaleString('id-ID')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Pegawai"
        description={`Apakah Anda yakin ingin menghapus data pegawai "${deleteTarget?.fullNameWithTitle}" (${deleteTarget?.nipNrp})? Seluruh riwayat assessment, dokumen, pelatihan, dan pakta integritas terkait akan ikut dihapus.`}
        confirmLabel="Ya, Hapus Pegawai"
        loading={deleting}
        onConfirm={handleDeleteEmployee}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function UnitsPositionsModule({
  units,
  positions,
  roleCode,
  onReload,
}: {
  units: OrganizationalUnit[];
  positions: PositionItem[];
  roleCode: string;
  onReload: () => void;
}) {
  const [unitForm, setUnitForm] = useState({
    code: '',
    name: '',
    category: 'Instalasi',
    parentDivision: 'Bidang Pelayanan Medis',
    headName: '',
    headTitle: '',
  });
  const [posForm, setPosForm] = useState({
    code: '',
    title: '',
    professionGroup: 'Tenaga Keperawatan',
    positionType: 'Fungsional',
    description: '',
  });
  const [msg, setMsg] = useState('');
  const [deleteUnit, setDeleteUnit] = useState<OrganizationalUnit | null>(null);
  const [deletePos, setDeletePos] = useState<PositionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = ['SUPER_ADMIN', 'ADMIN'].includes(roleCode);

  const addUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await authFetch('/api/units', { method: 'POST', body: JSON.stringify(unitForm) });
    if (res.ok) {
      setUnitForm({ code: '', name: '', category: 'Instalasi', parentDivision: 'Bidang Pelayanan Medis', headName: '', headTitle: '' });
      setMsg('Unit kerja berhasil ditambahkan.');
      onReload();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal menambah unit.');
    }
  };

  const handleDeleteUnit = async () => {
    if (!deleteUnit) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/units/${deleteUnit.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus unit kerja.');
      else {
        setMsg(`Unit kerja "${deleteUnit.name}" berhasil dihapus.`);
        onReload();
      }
    } finally {
      setDeleting(false);
      setDeleteUnit(null);
    }
  };

  const addPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await authFetch('/api/positions', { method: 'POST', body: JSON.stringify(posForm) });
    if (res.ok) {
      setPosForm({ code: '', title: '', professionGroup: 'Tenaga Keperawatan', positionType: 'Fungsional', description: '' });
      setMsg('Jabatan/profesi berhasil ditambahkan.');
      onReload();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal menambah jabatan.');
    }
  };

  const handleDeletePosition = async () => {
    if (!deletePos) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/positions/${deletePos.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus jabatan.');
      else {
        setMsg(`Jabatan "${deletePos.title}" berhasil dihapus.`);
        onReload();
      }
    } finally {
      setDeleting(false);
      setDeletePos(null);
    }
  };

  return (
    <div className="space-y-6">
      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Units */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0F2942]" />
            <h2 className="text-sm font-bold text-slate-900">Master Unit Kerja, Instalasi & Ruangan</h2>
          </div>

          {canManage && (
            <form onSubmit={addUnit} className="grid grid-cols-2 gap-2 text-xs p-3 bg-slate-50 border border-slate-200 rounded-md">
              <input
                required
                placeholder="Kode (mis: INST-RAD)"
                value={unitForm.code}
                onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <input
                required
                placeholder="Nama Unit Kerja"
                value={unitForm.name}
                onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <select
                value={unitForm.category}
                onChange={(e) => setUnitForm({ ...unitForm, category: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              >
                <option value="Instalasi">Instalasi</option>
                <option value="Ruangan">Ruangan</option>
                <option value="Bagian">Bagian</option>
                <option value="Bidang">Bidang</option>
                <option value="Unit">Unit</option>
              </select>
              <input
                required
                placeholder="Bidang Induk"
                value={unitForm.parentDivision}
                onChange={(e) => setUnitForm({ ...unitForm, parentDivision: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <input
                placeholder="Nama Kepala Unit"
                value={unitForm.headName}
                onChange={(e) => setUnitForm({ ...unitForm, headName: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#0F2942] text-white font-medium rounded cursor-pointer"
              >
                + Tambah Unit
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2">Kode</th>
                  <th className="py-2 pr-2">Unit Kerja</th>
                  <th className="py-2 pr-2">Bidang Induk</th>
                  <th className="py-2 pr-2">Kepala Unit</th>
                  {canManage && <th className="py-2 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 pr-2 font-mono-tabular text-slate-600">{u.code}</td>
                    <td className="py-2 pr-2 font-medium text-slate-900">{u.name}</td>
                    <td className="py-2 pr-2 text-slate-600">{u.parentDivision}</td>
                    <td className="py-2 pr-2 text-slate-700">{u.headName || '-'}</td>
                    {canManage && (
                      <td className="py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteUnit(u)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Positions */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Master Jabatan & Kelompok Profesi</h2>

          {canManage && (
            <form onSubmit={addPosition} className="grid grid-cols-2 gap-2 text-xs p-3 bg-slate-50 border border-slate-200 rounded-md">
              <input
                required
                placeholder="Kode Jabatan (mis: JAB-GIZI)"
                value={posForm.code}
                onChange={(e) => setPosForm({ ...posForm, code: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <input
                required
                placeholder="Nama Jabatan"
                value={posForm.title}
                onChange={(e) => setPosForm({ ...posForm, title: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              />
              <select
                value={posForm.professionGroup}
                onChange={(e) => setPosForm({ ...posForm, professionGroup: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              >
                {PROFESSION_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                value={posForm.positionType}
                onChange={(e) => setPosForm({ ...posForm, positionType: e.target.value })}
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
              >
                <option value="Struktural">Struktural</option>
                <option value="Fungsional">Fungsional</option>
                <option value="Pelaksana">Pelaksana</option>
              </select>
              <button
                type="submit"
                className="col-span-2 px-3 py-1.5 bg-[#0F2942] text-white font-medium rounded cursor-pointer"
              >
                + Tambah Jabatan
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2">Kode</th>
                  <th className="py-2 pr-2">Jabatan</th>
                  <th className="py-2 pr-2">Profesi</th>
                  <th className="py-2 pr-2">Jenis</th>
                  {canManage && <th className="py-2 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {positions.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-2 font-mono-tabular text-slate-600">{p.code}</td>
                    <td className="py-2 pr-2 font-medium text-slate-900">{p.title}</td>
                    <td className="py-2 pr-2 text-slate-600">{p.professionGroup}</td>
                    <td className="py-2 pr-2 text-slate-700">{p.positionType}</td>
                    {canManage && (
                      <td className="py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeletePos(p)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteUnit)}
        title="Hapus Unit Kerja"
        description={`Apakah Anda yakin ingin menghapus unit kerja "${deleteUnit?.name}" (${deleteUnit?.code})? Pegawai dan akun pengguna yang terhubung akan dilepaskan tautan unitnya.`}
        confirmLabel="Ya, Hapus Unit"
        loading={deleting}
        onConfirm={handleDeleteUnit}
        onCancel={() => setDeleteUnit(null)}
      />

      <ConfirmDialog
        open={Boolean(deletePos)}
        title="Hapus Jabatan"
        description={`Apakah Anda yakin ingin menghapus jabatan "${deletePos?.title}" (${deletePos?.code})?`}
        confirmLabel="Ya, Hapus Jabatan"
        loading={deleting}
        onConfirm={handleDeletePosition}
        onCancel={() => setDeletePos(null)}
      />
    </div>
  );
}
