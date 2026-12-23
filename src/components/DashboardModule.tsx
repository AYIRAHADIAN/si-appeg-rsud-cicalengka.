import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { RefreshCw, Filter } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { EMPLOYMENT_STATUSES, PROFESSION_GROUPS } from '../lib/domain-constants.ts';
import type { MenuId, OrganizationalUnit } from '../types/app.ts';

interface DashboardData {
  kpis: {
    totalPegawai: number;
    totalPns: number;
    totalPppk: number;
    totalPppkPw: number;
    totalBlud: number;
    totalMitra: number;
    assessedCount: number;
    unassessedCount: number;
    completionRate: number;
    sangatBaik: number;
    baik: number;
    cukup: number;
    kurang: number;
    sangatKurang: number;
    incompleteDocsCount: number;
    unsignedPledges: number;
    needCoachingCount: number;
  };
  charts: {
    unitChart: Array<{ name: string; fullName: string; rataRata: number; jumlah: number }>;
    distributionChart: Array<{ kategori: string; jumlah: number }>;
    professionChart: Array<{ profesi: string; rataRata: number }>;
    docChart: Array<{ unit: string; persentase: number }>;
    adminComplianceChart: Array<{ status: string; jumlah: number }>;
    trainingChart: Array<{ kelompok: string; jumlah: number }>;
    followUpChart: Array<{ kategori: string; jumlah: number }>;
  };
}

interface DashboardModuleProps {
  units: OrganizationalUnit[];
  onNavigate: (menu: MenuId) => void;
}

const DIST_COLORS = ['#16A34A', '#0284C7', '#D97706', '#EA580C', '#DC2626'];

export function DashboardModule({ units, onNavigate }: DashboardModuleProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filterStatus, setFilterStatus] = useState('');
  const [filterUnit, setFilterUnit] = useState('');
  const [filterProfession, setFilterProfession] = useState('');
  const [filterCategory, setFilterCategory] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filterStatus) params.set('status', filterStatus);
      if (filterUnit) params.set('unit', filterUnit);
      if (filterProfession) params.set('profession', filterProfession);
      if (filterCategory) params.set('category', filterCategory);
      const res = await authFetch(`/api/dashboard?${params.toString()}`);
      if (!res.ok) throw new Error('Gagal memuat data dashboard.');
      const json = (await res.json()) as DashboardData;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [filterStatus, filterUnit, filterProfession, filterCategory]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-5 text-sm text-red-800 flex items-center justify-between">
        <span>{error}</span>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-3 py-1.5 bg-red-700 text-white rounded text-xs font-medium cursor-pointer"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  const k = data?.kpis;
  const c = data?.charts;

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="w-4 h-4 text-[#0F2942]" />
            <span>Filter Dashboard Eksekutif Tahun 2027</span>
          </div>
          <div className="flex items-center gap-2">
            {(filterStatus || filterUnit || filterProfession || filterCategory) && (
              <button
                type="button"
                onClick={() => {
                  setFilterStatus('');
                  setFilterUnit('');
                  setFilterProfession('');
                  setFilterCategory('');
                }}
                className="text-xs text-sky-700 hover:underline font-medium cursor-pointer"
              >
                Reset Filter
              </button>
            )}
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
          >
            <option value="">Semua Status Pegawai</option>
            {EMPLOYMENT_STATUSES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
          >
            <option value="">Semua Unit Kerja</option>
            {units.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            value={filterProfession}
            onChange={(e) => setFilterProfession(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
          >
            <option value="">Semua Kelompok Profesi</option>
            {PROFESSION_GROUPS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
          >
            <option value="">Semua Kategori Hasil</option>
            <option value="Sangat Baik">Sangat Baik (90–100)</option>
            <option value="Baik">Baik (76–89,99)</option>
            <option value="Cukup">Cukup (61–75,99)</option>
            <option value="Kurang">Kurang (51–60,99)</option>
            <option value="Sangat Kurang">Sangat Kurang (0–50,99)</option>
          </select>
        </div>
      </div>

      {/* Section 1: 17 Key Metrics cleanly grouped without pill clutter */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Pegawai</p>
          <p className="text-2xl font-bold text-[#0F2942] tabular-nums mt-1">{k?.totalPegawai ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">Aktif terdata</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total PNS</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{k?.totalPns ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">ASN Pegawai Negeri</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total PPPK</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{k?.totalPppk ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">PPPK Penuh Waktu</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">PPPK Paruh Waktu</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{k?.totalPppkPw ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">Kategori PPPK PW</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Pegawai BLUD</p>
          <p className="text-2xl font-bold text-sky-800 tabular-nums mt-1">{k?.totalBlud ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">Perjanjian Kerja BLUD</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Mitra Kerja</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{k?.totalMitra ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">Tenaga Mitra RSUD</p>
        </div>
      </div>

      {/* Assessment Progress, Categories, and Compliance Alert Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Progres Pelaksanaan Assessment 2027</p>
            <div className="flex items-baseline gap-3 mt-2">
              <span className="text-3xl font-bold text-[#0F2942] tabular-nums">{k?.completionRate ?? 0}%</span>
              <span className="text-xs text-slate-600 tabular-nums">
                {k?.assessedCount ?? 0} sudah · {k?.unassessedCount ?? 0} belum
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-[#0F2942] transition-all"
                style={{ width: `${Math.min(100, k?.completionRate ?? 0)}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 pt-4 mt-4 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-left hover:bg-slate-50 p-1.5 rounded cursor-pointer"
            >
              <span className="block text-slate-500">Dok. Belum Lengkap</span>
              <span className="text-base font-bold text-amber-700 tabular-nums">{k?.incompleteDocsCount ?? 0}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('integrity')}
              className="text-left hover:bg-slate-50 p-1.5 rounded cursor-pointer"
            >
              <span className="block text-slate-500">Pakta Belum TTD</span>
              <span className="text-base font-bold text-amber-700 tabular-nums">{k?.unsignedPledges ?? 0}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recommendations')}
              className="text-left hover:bg-slate-50 p-1.5 rounded cursor-pointer"
            >
              <span className="block text-slate-500">Perlu Pembinaan</span>
              <span className="text-base font-bold text-red-700 tabular-nums">{k?.needCoachingCount ?? 0}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Distribusi Kategori Hasil Assessment</h3>
            <span className="text-xs text-slate-500">Skala 0–100 (7 Aspek Penilaian)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md">
              <p className="text-xs font-medium text-emerald-800">Sangat Baik</p>
              <p className="text-2xl font-bold text-emerald-900 tabular-nums mt-1">{k?.sangatBaik ?? 0}</p>
              <p className="text-[11px] text-emerald-700 tabular-nums">90 – 100</p>
            </div>
            <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-md">
              <p className="text-xs font-medium text-sky-800">Baik</p>
              <p className="text-2xl font-bold text-sky-900 tabular-nums mt-1">{k?.baik ?? 0}</p>
              <p className="text-[11px] text-sky-700 tabular-nums">76 – 89,99</p>
            </div>
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
              <p className="text-xs font-medium text-amber-800">Cukup</p>
              <p className="text-2xl font-bold text-amber-900 tabular-nums mt-1">{k?.cukup ?? 0}</p>
              <p className="text-[11px] text-amber-700 tabular-nums">61 – 75,99</p>
            </div>
            <div className="p-3 bg-orange-50/70 border border-orange-200 rounded-md">
              <p className="text-xs font-medium text-orange-800">Kurang</p>
              <p className="text-2xl font-bold text-orange-900 tabular-nums mt-1">{k?.kurang ?? 0}</p>
              <p className="text-[11px] text-orange-700 tabular-nums">51 – 60,99</p>
            </div>
            <div className="p-3 bg-red-50/70 border border-red-200 rounded-md">
              <p className="text-xs font-medium text-red-800">Sangat Kurang</p>
              <p className="text-2xl font-bold text-red-900 tabular-nums mt-1">{k?.sangatKurang ?? 0}</p>
              <p className="text-[11px] text-red-700 tabular-nums">0 – 50,99</p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Grid (Recharts) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Rata-rata Nilai Assessment per Unit Kerja</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.unitChart ?? []} margin={{ top: 5, right: 16, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} angle={-12} textAnchor="end" height={45} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="rataRata" name="Rata-rata Skor" fill="#0F2942" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Distribusi Kategori Nilai Assessment</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={c?.distributionChart ?? []}
                  dataKey="jumlah"
                  nameKey="kategori"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {(c?.distributionChart ?? []).map((_, index) => (
                    <Cell key={index} fill={DIST_COLORS[index % DIST_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Rata-rata Kompetensi & Kinerja per Profesi</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.professionChart ?? []} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis dataKey="profesi" type="category" width={120} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="rataRata" name="Rata-rata Skor" fill="#0284C7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Kelengkapan Dokumen Kepegawaian per Unit (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.docChart ?? []} margin={{ top: 5, right: 16, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="unit" tick={{ fontSize: 11, fill: '#475569' }} angle={-12} textAnchor="end" height={45} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="persentase" name="% Terverifikasi" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Kepatuhan Evaluasi Kinerja & Administrasi 2026</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.adminComplianceChart ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Jumlah Pegawai" fill="#0F2942" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Capaian Jam Pelatihan Pegawai (Target ≥ 20 JP/Tahun)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.trainingChart ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="kelompok" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Jumlah Pegawai" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Follow-up Distribution Summary */}
      {(c?.followUpChart?.length ?? 0) > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Rencana Tindak Lanjut & Rekomendasi Pembinaan</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c?.followUpChart ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="kategori" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Pegawai" fill="#0284C7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
