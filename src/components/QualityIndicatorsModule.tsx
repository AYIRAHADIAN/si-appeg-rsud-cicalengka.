import { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface QualityIndicator {
  id: number;
  code: string;
  name: string;
  targetPercentage: number;
  targetOperator: string;
  numeratorDesc: string;
  denominatorDesc: string;
  collectionPeriod: string;
  picName: string;
}

interface QualityRecord {
  id: number;
  indicatorId: number;
  year: number;
  month: number;
  periodLabel: string;
  numerator: number;
  denominator: number;
  achievementRate: number | null;
  targetMet: boolean | null;
  evidenceName: string;
  evaluationNote: string;
  picName: string;
}

export function QualityIndicatorsModule({ roleCode }: { roleCode: string }) {
  const [indicators, setIndicators] = useState<QualityIndicator[]>([]);
  const [records, setRecords] = useState<QualityRecord[]>([]);
  const [autoTraining, setAutoTraining] = useState<{
    numerator: number;
    denominator: number;
    achievementRate: number | null;
    targetMet: boolean | null;
  } | null>(null);
  const [selectedIndId, setSelectedIndId] = useState<number>(0);
  const [msg, setMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<QualityRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    month: 7,
    year: 2027,
    numerator: 10,
    denominator: 10,
    evidenceName: '',
    evidenceDataUrl: '',
    evaluationNote: '',
  });

  const loadData = async () => {
    const res = await authFetch('/api/quality-indicators');
    const data = await res.json();
    setIndicators(data.indicators ?? []);
    setRecords(data.records ?? []);
    setAutoTraining(data.autoTraining20Hours ?? null);
    if (!selectedIndId && data.indicators?.length > 0) {
      setSelectedIndId(data.indicators[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const monthNames = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const res = await authFetch('/api/quality-indicators/records', {
      method: 'POST',
      body: JSON.stringify({
        indicatorId: selectedIndId,
        year: form.year,
        month: form.month,
        periodLabel: `${monthNames[form.month] ?? 'Bulan'} ${form.year}`,
        numerator: form.numerator,
        denominator: form.denominator,
        evidenceName: form.evidenceName,
        evidenceDataUrl: form.evidenceDataUrl,
        evaluationNote: form.evaluationNote,
      }),
    });
    if (res.ok) {
      setMsg('Pengukuran indikator mutu berhasil dicatat.');
      setForm({ ...form, evidenceName: '', evidenceDataUrl: '', evaluationNote: '' });
      loadData();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal mencatat indikator mutu.');
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/quality-indicators/records/${deleteTarget.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus catatan indikator mutu.');
      else {
        setMsg(`Catatan indikator mutu periode ${deleteTarget.periodLabel} berhasil dihapus.`);
        loadData();
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const canDeleteRecord = ['SUPER_ADMIN', 'ADMIN'].includes(roleCode);
  const canInputRecord = ['SUPER_ADMIN', 'ADMIN', 'KABAG_KABID'].includes(roleCode);
  const selectedInd = indicators.find((i) => i.id === selectedIndId);
  const selectedRecords = records.filter((r) => r.indicatorId === selectedIndId);
  const chartData = selectedRecords.map((r) => ({
    periode: r.periodLabel.replace(' 2027', ''),
    capaian: r.achievementRate ?? 0,
    target: selectedInd?.targetPercentage ?? 100,
  }));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-bold text-slate-900">Monitoring Indikator Mutu Unit Kepegawaian Tahun 2027</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Berdasarkan Rancangan Penetapan Indikator Mutu Unit Umum dan Sumber Daya Kepegawaian RSUD Cicalengka Tahun 2027.
        </p>
      </div>

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      {/* 4 Quality Indicator Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {indicators.map((ind) => {
          const indRecs = records.filter((r) => r.indicatorId === ind.id);
          const latest = indRecs[indRecs.length - 1];
          const isTrainingAuto = ind.code === 'IM-KEP-03' && autoTraining;
          const num = isTrainingAuto ? autoTraining.numerator : latest?.numerator ?? 0;
          const den = isTrainingAuto ? autoTraining.denominator : latest?.denominator ?? 0;
          const rate = isTrainingAuto ? autoTraining.achievementRate : latest?.achievementRate ?? null;
          const met = isTrainingAuto ? autoTraining.targetMet : latest?.targetMet ?? null;
          const active = ind.id === selectedIndId;

          return (
            <button
              key={ind.id}
              type="button"
              onClick={() => setSelectedIndId(ind.id)}
              className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                active ? 'bg-[#0F2942] text-white border-[#0F2942]' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-900'
              }`}
            >
              <div className={`text-[11px] font-mono-tabular ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                {ind.code} · Target {ind.targetOperator === 'GTE_60' ? '≥' : ''} {ind.targetPercentage}%
              </div>
              <div className="text-xs font-bold mt-1 line-clamp-2">{ind.name}</div>
              <div className="flex items-baseline justify-between mt-3">
                <span className="text-2xl font-bold tabular-nums">
                  {den === 0 || rate === null ? 'N/A' : `${rate}%`}
                </span>
                <span className={`text-[11px] font-medium ${active ? 'text-sky-100' : met ? 'text-emerald-700' : met === false ? 'text-red-700' : 'text-slate-500'}`}>
                  {den === 0 || rate === null ? 'N/A (Denom 0)' : met ? 'Mencapai Target' : 'Belum Mencapai'}
                </span>
              </div>
              <div className={`text-[11px] mt-1 tabular-nums ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                Num: {num} / Den: {den} {isTrainingAuto ? '(Otomatis Sertifikat)' : ''}
              </div>
            </button>
          );
        })}
      </div>

      {selectedInd && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{selectedInd.name}</h3>
              <p className="text-xs text-slate-600 mt-1">
                <strong>Numerator:</strong> {selectedInd.numeratorDesc}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                <strong>Denominator:</strong> {selectedInd.denominatorDesc}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Periode: {selectedInd.collectionPeriod} · PJ: {selectedInd.picName}
              </p>
            </div>

            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="periode" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="capaian" name="Capaian (%)" stroke="#0F2942" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="target" name="Target (%)" stroke="#16A34A" strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Periode</th>
                    <th className="py-2 text-right">Num</th>
                    <th className="py-2 text-right">Den</th>
                    <th className="py-2 text-right">Capaian</th>
                    <th className="py-2 pl-3">Status & Catatan</th>
                    {canDeleteRecord && <th className="py-2 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedRecords.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 font-medium text-slate-900">{r.periodLabel}</td>
                      <td className="py-2 text-right font-mono-tabular">{r.numerator}</td>
                      <td className="py-2 text-right font-mono-tabular">{r.denominator}</td>
                      <td className="py-2 text-right font-mono-tabular font-bold">
                        {r.denominator === 0 || r.achievementRate === null ? 'N/A' : `${r.achievementRate}%`}
                      </td>
                      <td className="py-2 pl-3">
                        <span className={`font-medium ${r.targetMet ? 'text-emerald-700' : r.targetMet === false ? 'text-red-700' : 'text-slate-500'}`}>
                          {r.targetMet === null ? 'N/A' : r.targetMet ? 'Mencapai Target' : 'Tidak Mencapai Target'}
                        </span>
                        {r.evaluationNote && <span className="text-slate-500"> · {r.evaluationNote}</span>}
                      </td>
                      {canDeleteRecord && (
                        <td className="py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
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

          {canInputRecord && (
            <form onSubmit={handleAddRecord} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900">Input Pengukuran Bulanan</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bulan</label>
                  <select value={form.month} onChange={(e) => setForm({ ...form, month: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-slate-200 rounded">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                      <option key={m} value={m}>Bulan {m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tahun</label>
                  <input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-slate-200 rounded" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Numerator</label>
                  <input type="number" min={0} value={form.numerator} onChange={(e) => setForm({ ...form, numerator: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-slate-200 rounded font-mono-tabular" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Denominator</label>
                  <input type="number" min={0} value={form.denominator} onChange={(e) => setForm({ ...form, denominator: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-slate-200 rounded font-mono-tabular" />
                </div>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                Pratinjau Capaian:{' '}
                <strong className="font-mono-tabular text-[#0F2942]">
                  {form.denominator === 0 ? 'N/A (Denominator 0)' : `${((form.numerator / form.denominator) * 100).toFixed(2)}%`}
                </strong>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Catatan Evaluasi</label>
                <textarea rows={2} value={form.evaluationNote} onChange={(e) => setForm({ ...form, evaluationNote: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bukti Pendukung (PDF/Gambar)</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setForm((p) => ({ ...p, evidenceName: f.name, evidenceDataUrl: String(r.result ?? '') }));
                    r.readAsDataURL(f);
                  }}
                  className="text-[11px]"
                />
              </div>
              <button type="submit" className="w-full py-2 bg-[#0F2942] text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>Simpan Capaian Indikator Mutu</span>
              </button>
            </form>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Capaian Indikator Mutu"
        description={`Apakah Anda yakin ingin menghapus catatan indikator mutu periode "${deleteTarget?.periodLabel}"?`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDeleteRecord}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
