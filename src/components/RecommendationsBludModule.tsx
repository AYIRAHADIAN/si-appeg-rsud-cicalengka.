import { useEffect, useState } from 'react';
import { ShieldAlert, Save, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { RECOMMENDATION_CATEGORIES } from '../lib/domain-constants.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type { Employee } from '../types/app.ts';

interface RecommendationRow {
  id: number;
  employeeId: number;
  periodId: number;
  categories: string[];
  strengths: string;
  weaknesses: string;
  competenciesToImprove: string;
  trainingPlan: string;
  improvementTarget: string;
  evaluationTimeframe: string;
  coachPersonInCharge: string;
  bludRecommendation: string;
  bludConsiderations: Record<string, string>;
  directorNote: string;
  createdBy: string;
  employee: Employee | null;
  assessmentResult: { finalScore: number; category: string } | null;
}

export function RecommendationsBludModule({
  mode,
  employees,
  periodId,
  roleCode,
}: {
  mode: 'recommendations' | 'blud';
  employees: Employee[];
  periodId: number;
  roleCode: string;
}) {
  const [recs, setRecs] = useState<RecommendationRow[]>([]);
  const [msg, setMsg] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);
  const [deleteTarget, setDeleteTarget] = useState<RecommendationRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [categories, setCategories] = useState<string[]>(['Mempertahankan kinerja']);
  const [strengths, setStrengths] = useState('');
  const [weaknesses, setWeaknesses] = useState('');
  const [competenciesToImprove, setCompetenciesToImprove] = useState('');
  const [trainingPlan, setTrainingPlan] = useState('');
  const [improvementTarget, setImprovementTarget] = useState('');
  const [evaluationTimeframe, setEvaluationTimeframe] = useState('3 Bulan');
  const [coachPic, setCoachPic] = useState('');
  const [bludRec, setBludRec] = useState('DIREKOMENDASIKAN_DIPERPANJANG');
  const [directorNote, setDirectorNote] = useState('');

  const loadData = async () => {
    const res = await authFetch('/api/recommendations');
    const data = await res.json();
    setRecs(data.recommendations ?? []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const targetEmployees = mode === 'blud' ? employees.filter((e) => e.employmentStatus === 'BLUD') : employees;

  useEffect(() => {
    if (!selectedEmpId && targetEmployees[0]) {
      setSelectedEmpId(targetEmployees[0].id);
    }
  }, [mode, targetEmployees.length]);

  const existingRec = recs.find((r) => r.employeeId === selectedEmpId);

  useEffect(() => {
    if (existingRec) {
      setCategories(existingRec.categories ?? []);
      setStrengths(existingRec.strengths ?? '');
      setWeaknesses(existingRec.weaknesses ?? '');
      setCompetenciesToImprove(existingRec.competenciesToImprove ?? '');
      setTrainingPlan(existingRec.trainingPlan ?? '');
      setImprovementTarget(existingRec.improvementTarget ?? '');
      setEvaluationTimeframe(existingRec.evaluationTimeframe ?? '3 Bulan');
      setCoachPic(existingRec.coachPersonInCharge ?? '');
      setBludRec(existingRec.bludRecommendation || 'DIREKOMENDASIKAN_DIPERPANJANG');
      setDirectorNote(existingRec.directorNote ?? '');
    } else {
      setCategories(['Mempertahankan kinerja']);
      setStrengths('');
      setWeaknesses('');
      setCompetenciesToImprove('');
      setTrainingPlan('');
      setImprovementTarget('');
      setEvaluationTimeframe('3 Bulan');
      setCoachPic(targetEmployees.find((e) => e.id === selectedEmpId)?.supervisorName ?? '');
      setBludRec('DIREKOMENDASIKAN_DIPERPANJANG');
      setDirectorNote('');
    }
  }, [selectedEmpId, existingRec?.id]);

  const canEdit = ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR', 'WAKIL_DIREKTUR', 'KABAG_KABID', 'KA_UNIT'].includes(roleCode);
  const canDelete = ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'DIREKTUR'].includes(roleCode);

  const handleDeleteRec = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/recommendations/${deleteTarget.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus rekomendasi.');
      else {
        setMsg(`Rekomendasi untuk "${deleteTarget.employee?.fullNameWithTitle ?? 'pegawai'}" berhasil dihapus.`);
        loadData();
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) return;
    setMsg('');
    const emp = targetEmployees.find((x) => x.id === selectedEmpId);
    const payload = {
      employeeId: selectedEmpId,
      periodId,
      categories,
      strengths,
      weaknesses,
      competenciesToImprove,
      trainingPlan,
      improvementTarget,
      evaluationTimeframe,
      coachPersonInCharge: coachPic,
      bludRecommendation: emp?.employmentStatus === 'BLUD' ? bludRec : '',
      bludConsiderations:
        emp?.employmentStatus === 'BLUD'
          ? {
              kinerja: existingRec?.assessmentResult ? `${existingRec.assessmentResult.finalScore} (${existingRec.assessmentResult.category})` : 'Dalam Evaluasi',
              kompetensi: competenciesToImprove || 'Memenuhi standar profesi',
              kedisiplinan: 'Sesuai evaluasi atasan langsung',
              kebutuhanOrganisasi: 'Dibutuhkan sesuai peta kebutuhan SDM 2027',
            }
          : {},
      directorNote,
    };

    const url = existingRec ? `/api/recommendations/${existingRec.id}` : '/api/recommendations';
    const method = existingRec ? 'PUT' : 'POST';
    const res = await authFetch(url, { method, body: JSON.stringify(payload) });
    if (res.ok) {
      setMsg('Rekomendasi tindak lanjut berhasil disimpan.');
      loadData();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal menyimpan rekomendasi.');
    }
  };

  const displayRecs = mode === 'blud' ? recs.filter((r) => r.employee?.employmentStatus === 'BLUD') : recs;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-bold text-slate-900">
          {mode === 'blud'
            ? 'Evaluasi Perpanjangan Perjanjian Kerja Pegawai BLUD Tahun 2027'
            : 'Rekomendasi dan Rencana Tindak Lanjut Pembinaan SDM'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {mode === 'blud'
            ? 'Bahan pertimbangan objektif berdasarkan kinerja, kompetensi, kedisiplinan, perilaku kerja, kebutuhan organisasi, dan pelayanan RSUD Cicalengka.'
            : 'Penyusunan rencana pelatihan, target perbaikan, jangka waktu evaluasi, dan penanggung jawab pembinaan.'}
        </p>
      </div>

      {mode === 'blud' && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Ketentuan Penting:</strong> Hasil assessment dan rekomendasi ini hanya menjadi bahan pertimbangan manajemen. Keputusan perpanjangan atau tidak diperpanjangnya perjanjian kerja pegawai BLUD ditetapkan oleh pejabat berwenang sesuai ketentuan peraturan perundang-undangan.
          </span>
        </div>
      )}

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {canEdit && (
          <form onSubmit={handleSave} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Formulir Rekomendasi & Tindak Lanjut</h3>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pegawai</label>
              <select value={selectedEmpId} onChange={(e) => setSelectedEmpId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-md">
                {targetEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullNameWithTitle} ({e.employmentStatus})
                  </option>
                ))}
              </select>
            </div>

            {mode === 'blud' && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Rekomendasi Pertimbangan Kontrak BLUD</label>
                <select value={bludRec} onChange={(e) => setBludRec(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-md font-medium text-[#0F2942]">
                  <option value="DIREKOMENDASIKAN_DIPERPANJANG">Direkomendasikan untuk diperpanjang</option>
                  <option value="EVALUASI_LANJUT">Memerlukan evaluasi dan pertimbangan lebih lanjut</option>
                  <option value="TIDAK_DIREKOMENDASIKAN">Direkomendasikan untuk tidak diperpanjang</option>
                </select>
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-700 mb-1">Kategori Rekomendasi (10 Pilihan)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 border border-slate-200 rounded p-2.5 max-h-40 overflow-y-auto">
                {RECOMMENDATION_CATEGORIES.map((cat) => (
                  <label key={cat} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={categories.includes(cat)}
                      onChange={(e) => {
                        if (e.target.checked) setCategories([...categories, cat]);
                        else setCategories(categories.filter((c) => c !== cat));
                      }}
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelebihan Pegawai</label>
                <textarea rows={2} value={strengths} onChange={(e) => setStrengths(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kekurangan Pegawai</label>
                <textarea rows={2} value={weaknesses} onChange={(e) => setWeaknesses(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Kompetensi yang Perlu Ditingkatkan</label>
              <input value={competenciesToImprove} onChange={(e) => setCompetenciesToImprove(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Rencana Pelatihan & Target Perbaikan</label>
              <input value={trainingPlan} onChange={(e) => setTrainingPlan(e.target.value)} placeholder="Rencana pelatihan..." className="w-full px-3 py-1.5 border border-slate-200 rounded mb-1.5" />
              <input value={improvementTarget} onChange={(e) => setImprovementTarget(e.target.value)} placeholder="Target perbaikan..." className="w-full px-3 py-1.5 border border-slate-200 rounded" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jangka Waktu Evaluasi</label>
                <input value={evaluationTimeframe} onChange={(e) => setEvaluationTimeframe(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Penanggung Jawab Pembinaan</label>
                <input value={coachPic} onChange={(e) => setCoachPic(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
            </div>

            {['DIREKTUR', 'WAKIL_DIREKTUR', 'SUPER_ADMIN', 'ADMIN'].includes(roleCode) && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Arahan / Catatan Pimpinan (Direktur / Wadir)</label>
                <textarea rows={2} value={directorNote} onChange={(e) => setDirectorNote(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded" />
              </div>
            )}

            <button type="submit" className="w-full py-2 bg-[#0F2942] text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Rekomendasi</span>
            </button>
          </form>
        )}

        <div className={`${canEdit ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-lg p-5`}>
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            {mode === 'blud' ? 'Daftar Evaluasi & Pertimbangan Pegawai BLUD' : 'Daftar Rekomendasi & Rencana Pembinaan'}
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {displayRecs.length === 0 ? (
              <p className="py-8 text-center text-slate-500">Belum ada rekomendasi tersimpan.</p>
            ) : (
              displayRecs.map((r) => (
                <div key={r.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {r.employee?.fullNameWithTitle} ·{' '}
                      <span className="text-slate-500 font-normal">{r.employee?.unitName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.assessmentResult && (
                        <span className="font-mono-tabular font-bold text-[#0F2942]">
                          Skor: {r.assessmentResult.finalScore.toFixed(2)} ({r.assessmentResult.category})
                        </span>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-slate-700">
                    Kategori: <span className="font-medium">{(r.categories ?? []).join(', ') || '-'}</span>
                  </div>
                  {r.bludRecommendation && (
                    <div
                      className={`font-semibold ${
                        r.bludRecommendation === 'DIREKOMENDASIKAN_DIPERPANJANG'
                          ? 'text-emerald-700'
                          : r.bludRecommendation === 'TIDAK_DIREKOMENDASIKAN'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      Pertimbangan BLUD: {r.bludRecommendation.replace(/_/g, ' ')}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-600">
                    Rencana Pelatihan: {r.trainingPlan || '-'} · Evaluasi: {r.evaluationTimeframe} · PJ: {r.coachPersonInCharge || '-'}
                  </div>
                  {r.directorNote && (
                    <div className="text-[11px] text-sky-900 bg-sky-50 px-2.5 py-1.5 rounded">
                      Arahan Pimpinan: {r.directorNote}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Rekomendasi"
        description={`Apakah Anda yakin ingin menghapus data rekomendasi/evaluasi untuk "${deleteTarget?.employee?.fullNameWithTitle ?? 'pegawai ini'}"?`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDeleteRec}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
