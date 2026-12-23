import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, LockOpen, Printer, Send, ShieldAlert, Sliders, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { classifyScoreCategory, round2 } from '../lib/domain-constants.ts';
import { generateIndividualAssessmentPdf } from '../lib/export-utils.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type {
  AssessmentInstrument,
  AssessmentPeriod,
  AssessmentSession,
  Employee,
  ReportTemplate,
} from '../types/app.ts';

interface AssessmentModuleProps {
  employees: Employee[];
  roleCode: string;
  effectiveEmployeeId: number | null;
  reportTemplate?: Partial<ReportTemplate>;
}

export function AssessmentModule({
  employees,
  roleCode,
  effectiveEmployeeId,
  reportTemplate,
}: AssessmentModuleProps) {
  const [period, setPeriod] = useState<AssessmentPeriod | null>(null);
  const [instruments, setInstruments] = useState<AssessmentInstrument[]>([]);
  const [sessions, setSessions] = useState<AssessmentSession[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [sessionType, setSessionType] = useState<'ATASAN' | 'MANDIRI'>(roleCode === 'PEGAWAI' ? 'MANDIRI' : 'ATASAN');
  const [activeAspect, setActiveAspect] = useState(1);
  const [scoresMap, setScoresMap] = useState<Record<number, number>>({});
  const [aspectNotes, setAspectNotes] = useState<Record<string, string>>({});
  const [overallNote, setOverallNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [showWeightsModal, setShowWeightsModal] = useState(false);
  const [weightsDraft, setWeightsDraft] = useState<Record<string, number>>({});
  const [reopenModalId, setReopenModalId] = useState<number | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [deleteSessionTarget, setDeleteSessionTarget] = useState<AssessmentSession | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);

  const loadData = async () => {
    const [instRes, sessRes] = await Promise.all([
      authFetch('/api/assessments/instruments'),
      authFetch('/api/assessments/sessions'),
    ]);
    const instData = await instRes.json();
    const sessData = await sessRes.json();
    setPeriod(instData.period);
    setInstruments(instData.instruments ?? []);
    setSessions(sessData.sessions ?? []);
    if (instData.period?.aspectWeights) {
      setWeightsDraft(instData.period.aspectWeights);
    }
    if (!selectedEmpId) {
      if (roleCode === 'PEGAWAI' && effectiveEmployeeId) {
        setSelectedEmpId(effectiveEmployeeId);
      } else if (employees.length > 0) {
        setSelectedEmpId(employees[0].id);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [employees.length, roleCode]);

  const activeSession = sessions.find(
    (s) => s.employeeId === selectedEmpId && s.sessionType === sessionType,
  );

  useEffect(() => {
    if (!instruments.length) return;
    const nextScores: Record<number, number> = {};
    for (const inst of instruments) {
      for (const ind of inst.indicators) {
        const existingScore = activeSession?.scores?.find((sc) => sc.indicatorId === ind.id);
        nextScores[ind.id] = existingScore ? existingScore.score : 80;
      }
    }
    setScoresMap(nextScores);
    setAspectNotes(activeSession?.aspectNotes ?? {});
    setOverallNote(activeSession?.overallNote ?? '');
  }, [selectedEmpId, sessionType, activeSession?.id, instruments.length]);

  const computeLiveSummary = () => {
    const aspectScores: Record<number, number> = {};
    let totalWeighted = 0;
    let totalWeight = 0;
    let simpleSum = 0;

    for (const inst of instruments) {
      const vals = inst.indicators.map((ind) => Number(scoresMap[ind.id] ?? 0));
      const avg = vals.length > 0 ? round2(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
      aspectScores[inst.aspectNumber] = avg;
      simpleSum += avg;
      const w = Number(inst.weight ?? 14.29);
      totalWeighted += avg * w;
      totalWeight += w;
    }

    const isDefaultEqual = instruments.every((i) => Math.abs(i.weight - 14.285) < 0.05);
    const finalScore =
      instruments.length === 0
        ? 0
        : isDefaultEqual
          ? round2(simpleSum / instruments.length)
          : round2(totalWeight > 0 ? totalWeighted / totalWeight : simpleSum / instruments.length);

    return {
      aspectScores,
      finalScore,
      category: classifyScoreCategory(finalScore),
    };
  };

  const live = computeLiveSummary();
  const isLocked = activeSession?.status === 'DISAHKAN';
  const canEditScore =
    !isLocked &&
    (['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT'].includes(roleCode) ||
      (roleCode === 'PEGAWAI' && sessionType === 'MANDIRI' && period?.selfAssessmentEnabled));

  const saveSession = async (submitForVerification: boolean) => {
    if (!selectedEmpId || !period) return;
    setSaving(true);
    setMsg('');
    try {
      const scoreRows: Array<{ indicatorId: number; aspectNumber: number; score: number }> = [];
      for (const inst of instruments) {
        for (const ind of inst.indicators) {
          scoreRows.push({
            indicatorId: ind.id,
            aspectNumber: inst.aspectNumber,
            score: Math.max(0, Math.min(100, Number(scoresMap[ind.id] ?? 0))),
          });
        }
      }
      const res = await authFetch('/api/assessments/sessions', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: selectedEmpId,
          periodId: period.id,
          sessionType,
          scores: scoreRows,
          aspectNotes,
          overallNote,
          submitForVerification,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan penilaian.');
      setMsg(
        submitForVerification
          ? `Penilaian dikirim untuk verifikasi. Nilai Akhir: ${data.finalScore} (${data.category}).`
          : `Draft penilaian tersimpan. Nilai Akhir sementara: ${data.finalScore} (${data.category}).`,
      );
      await loadData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.');
    } finally {
      setSaving(false);
    }
  };

  const transitionSession = async (id: number, action: 'VERIFY' | 'RETURN' | 'APPROVE' | 'REOPEN', reason = '') => {
    setMsg('');
    const res = await authFetch(`/api/assessments/sessions/${id}/transition`, {
      method: 'POST',
      body: JSON.stringify({ action, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || 'Gagal memproses status.');
    } else {
      setMsg(`Status penilaian diperbarui menjadi ${data.session.status}.`);
      setReopenModalId(null);
      setReopenReason('');
      loadData();
    }
  };

  const saveWeights = async () => {
    if (!period) return;
    const res = await authFetch('/api/assessments/weights', {
      method: 'PUT',
      body: JSON.stringify({ periodId: period.id, weights: weightsDraft }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || 'Gagal menyimpan bobot.');
    } else {
      setShowWeightsModal(false);
      setMsg('Bobot penilaian 7 aspek berhasil diperbarui.');
      loadData();
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteSessionTarget) return;
    setDeletingSession(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/assessments/sessions/${deleteSessionTarget.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus sesi assessment.');
      else {
        setMsg('Sesi assessment berhasil dihapus.');
        loadData();
      }
    } finally {
      setDeletingSession(false);
      setDeleteSessionTarget(null);
    }
  };

  const currentInst = instruments.find((i) => i.aspectNumber === activeAspect);
  const selectedEmployee = employees.find((e) => e.id === selectedEmpId);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {period?.title ?? 'Assessment Tahunan Pegawai Tahun 2027'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dasar: Surat Edaran Direktur Nomor {period?.circularNumber ?? '800/SE-RSUD/XII/2026'} · Pelaksanaan: {period?.scheduleNote ?? 'Minggu kedua Januari 2027'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['SUPER_ADMIN', 'ADMIN'].includes(roleCode) && (
            <button
              type="button"
              onClick={() => setShowWeightsModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Atur Bobot Aspek</span>
            </button>
          )}
          {activeSession && !activeSession.result?.hiddenUntilPublished && (
            <button
              type="button"
              onClick={() => generateIndividualAssessmentPdf(activeSession, instruments, reportTemplate)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-sky-700 hover:bg-sky-800 text-white rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Formulir A4 (PDF)</span>
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Employee Selector + Session Type + Live Score Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800">Pilih Pegawai Dinilai</label>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded text-[11px]">
              {roleCode !== 'PEGAWAI' && (
                <button
                  type="button"
                  onClick={() => setSessionType('ATASAN')}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${sessionType === 'ATASAN' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                >
                  Penilaian Atasan
                </button>
              )}
              <button
                type="button"
                onClick={() => setSessionType('MANDIRI')}
                className={`px-2 py-1 rounded font-medium cursor-pointer ${sessionType === 'MANDIRI' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                Assessment Mandiri
              </button>
            </div>
          </div>

          <select
            value={selectedEmpId ?? ''}
            onChange={(e) => setSelectedEmpId(Number(e.target.value))}
            disabled={roleCode === 'PEGAWAI'}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
          >
            {employees.map((e) => {
              const s = sessions.find((ss) => ss.employeeId === e.id && ss.sessionType === sessionType);
              return (
                <option key={e.id} value={e.id}>
                  {e.fullNameWithTitle} ({s ? s.status : 'Belum Dinilai'})
                </option>
              );
            })}
          </select>

          {selectedEmployee && (
            <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-900">{selectedEmployee.fullNameWithTitle}</div>
              <div>NIP/NRP: <span className="font-mono-tabular">{selectedEmployee.nipNrp}</span></div>
              <div>Status: {selectedEmployee.employmentStatus} · {selectedEmployee.positionTitle}</div>
              <div>Unit: {selectedEmployee.unitName}</div>
              <div>Atasan: {selectedEmployee.supervisorName || '-'}</div>
              <div>
                Status Sesi:{' '}
                <span className="font-semibold text-[#0F2942]">
                  {activeSession?.status ?? 'BELUM DIMULAI'}
                </span>
              </div>
              {activeSession?.reopenReason && (
                <div className="text-amber-800 bg-amber-50 p-2 rounded mt-1">
                  Dibuka kembali: {activeSession.reopenReason}
                </div>
              )}
            </div>
          )}

          {/* Non-automatic decision disclaimer */}
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Nilai assessment merupakan bahan pertimbangan objektif pembinaan SDM, bukan keputusan otomatis pemberhentian atau perpanjangan kontrak.
            </span>
          </div>
        </div>

        {/* 7 Aspects Stepper & Live Score */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          {activeSession?.result?.hiddenUntilPublished && sessionType === 'ATASAN' ? (
            <div className="py-12 text-center text-xs text-slate-600">
              Hasil penilaian atasan sedang dalam proses verifikasi/pengesahan dan akan tampil setelah dipublikasikan oleh Direktur / Unit Kepegawaian.
            </div>
          ) : (
            <>
              {/* Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
                <div>
                  <span className="text-xs text-slate-500">Nilai Akhir Sementara (Rata-rata 7 Aspek)</span>
                  <div className="flex items-baseline gap-3 mt-0.5">
                    <span className="text-3xl font-bold text-[#0F2942] tabular-nums">
                      {live.finalScore.toFixed(2)}
                    </span>
                    <span className="text-sm font-semibold text-sky-800">{live.category}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeSession && ['MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'].includes(activeSession.status) && ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'WAKIL_DIREKTUR'].includes(roleCode) && (
                    <>
                      <button
                        type="button"
                        onClick={() => transitionSession(activeSession.id, 'VERIFY')}
                        className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded cursor-pointer"
                      >
                        Verifikasi Hasil
                      </button>
                      <button
                        type="button"
                        onClick={() => transitionSession(activeSession.id, 'RETURN')}
                        className="px-3 py-1.5 text-xs font-medium bg-amber-600 text-white rounded cursor-pointer"
                      >
                        Kembalikan (Perlu Perbaikan)
                      </button>
                    </>
                  )}
                  {activeSession && activeSession.status === 'TERVERIFIKASI' && ['DIREKTUR', 'SUPER_ADMIN'].includes(roleCode) && (
                    <button
                      type="button"
                      onClick={() => transitionSession(activeSession.id, 'APPROVE')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Sahkan & Publikasikan</span>
                    </button>
                  )}
                  {activeSession && activeSession.status === 'DISAHKAN' && roleCode === 'SUPER_ADMIN' && (
                    <button
                      type="button"
                      onClick={() => setReopenModalId(activeSession.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-amber-700 text-white rounded cursor-pointer"
                    >
                      <LockOpen className="w-3.5 h-3.5" />
                      <span>Buka Kembali Nilai</span>
                    </button>
                  )}
                  {activeSession &&
                    ['SUPER_ADMIN', 'ADMIN'].includes(roleCode) &&
                    (activeSession.status !== 'DISAHKAN' || roleCode === 'SUPER_ADMIN') && (
                      <button
                        type="button"
                        onClick={() => setDeleteSessionTarget(activeSession)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-red-50 hover:bg-red-100 text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Sesi</span>
                      </button>
                    )}
                </div>
              </div>

              {/* Aspect Navigation Tabs */}
              <div className="grid grid-cols-7 gap-1.5">
                {instruments.map((inst) => {
                  const isAct = inst.aspectNumber === activeAspect;
                  const aScore = live.aspectScores[inst.aspectNumber] ?? 0;
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => setActiveAspect(inst.aspectNumber)}
                      className={`p-2 rounded-md border text-center transition-colors cursor-pointer ${
                        isAct
                          ? 'bg-[#0F2942] text-white border-[#0F2942]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-[11px] font-medium">Aspek {inst.aspectNumber}</div>
                      <div className="text-xs font-bold tabular-nums mt-0.5">{aScore.toFixed(2)}</div>
                    </button>
                  );
                })}
              </div>

              {/* Active Aspect Indicators */}
              {currentInst && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Aspek {currentInst.aspectNumber}. {currentInst.aspectName}
                      </h3>
                      <p className="text-xs text-slate-500">{currentInst.description}</p>
                    </div>
                    <div className="text-right text-xs">
                      <span className="text-slate-500">Bobot: {currentInst.weight}%</span>
                      <div className="font-bold text-[#0F2942] tabular-nums">
                        Nilai Aspek: {(live.aspectScores[currentInst.aspectNumber] ?? 0).toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {currentInst.indicators.map((ind) => (
                      <div key={ind.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-slate-800 flex-1">
                          <span className="font-semibold text-slate-500 mr-1.5">{ind.indicatorNumber}.</span>
                          {ind.indicatorText}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            disabled={!canEditScore}
                            value={scoresMap[ind.id] ?? 0}
                            onChange={(e) =>
                              setScoresMap({ ...scoresMap, [ind.id]: Number(e.target.value) })
                            }
                            className="w-28 accent-[#0F2942]"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.01}
                            disabled={!canEditScore}
                            value={scoresMap[ind.id] ?? 0}
                            onChange={(e) =>
                              setScoresMap({
                                ...scoresMap,
                                [ind.id]: Math.max(0, Math.min(100, Number(e.target.value))),
                              })
                            }
                            className="w-16 px-2 py-1 text-xs font-mono-tabular text-right border border-slate-200 rounded"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Catatan Asesor Aspek {currentInst.aspectNumber}
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEditScore}
                      value={aspectNotes[String(currentInst.aspectNumber)] ?? ''}
                      onChange={(e) =>
                        setAspectNotes({
                          ...aspectNotes,
                          [String(currentInst.aspectNumber)]: e.target.value,
                        })
                      }
                      placeholder="Tuliskan catatan objektif indikator aspek ini..."
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
              )}

              {/* Overall Note & Actions */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Catatan Keseluruhan & Ringkasan Tindak Lanjut
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEditScore}
                    value={overallNote}
                    onChange={(e) => setOverallNote(e.target.value)}
                    placeholder="Kesimpulan penilaian kinerja & perilaku kerja..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>

                {canEditScore && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {activeAspect > 1 && (
                        <button
                          type="button"
                          onClick={() => setActiveAspect((a) => a - 1)}
                          className="px-3 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                        >
                          Sebelumnya
                        </button>
                      )}
                      {activeAspect < 7 && (
                        <button
                          type="button"
                          onClick={() => setActiveAspect((a) => a + 1)}
                          className="px-3 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                        >
                          Aspek Berikutnya
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveSession(false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-700 hover:bg-slate-800 text-white rounded-md cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Simpan Draft</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveSession(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#173a5e] text-white rounded-md cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim untuk Verifikasi</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Weights Modal */}
      {showWeightsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Pengaturan Bobot Penilaian (Total 100%)</h3>
            <div className="space-y-2 text-xs">
              {instruments.map((inst) => (
                <div key={inst.id} className="flex items-center justify-between gap-2">
                  <span className="truncate flex-1">{inst.aspectNumber}. {inst.aspectName}</span>
                  <input
                    type="number"
                    step={0.01}
                    value={weightsDraft[String(inst.aspectNumber)] ?? inst.weight}
                    onChange={(e) =>
                      setWeightsDraft({ ...weightsDraft, [String(inst.aspectNumber)]: Number(e.target.value) })
                    }
                    className="w-20 px-2 py-1 border border-slate-200 rounded text-right font-mono-tabular"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowWeightsModal(false)} className="px-3 py-1.5 text-xs bg-slate-100 rounded cursor-pointer">
                Batal
              </button>
              <button type="button" onClick={saveWeights} className="px-3 py-1.5 text-xs bg-[#0F2942] text-white rounded cursor-pointer">
                Simpan Bobot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reopen Reason Modal */}
      {reopenModalId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Pembukaan Kembali Penilaian Disahkan</h3>
            <p className="text-xs text-slate-600">
              Perubahan nilai setelah pengesahan wajib mencantumkan alasan resmi dan tercatat dalam Audit Log.
            </p>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Tuliskan alasan pembukaan kembali..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenModalId(null)} className="px-3 py-1.5 text-xs bg-slate-100 rounded cursor-pointer">
                Batal
              </button>
              <button
                type="button"
                onClick={() => transitionSession(reopenModalId, 'REOPEN', reopenReason)}
                className="px-3 py-1.5 text-xs bg-amber-700 text-white rounded cursor-pointer"
              >
                Buka Kembali
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteSessionTarget)}
        title="Hapus Sesi Assessment"
        description={`Apakah Anda yakin ingin menghapus sesi assessment (${deleteSessionTarget?.sessionType}) untuk "${selectedEmployee?.fullNameWithTitle ?? 'pegawai ini'}"? Seluruh skor indikator pada sesi ini akan dihapus.`}
        confirmLabel="Ya, Hapus Sesi"
        loading={deletingSession}
        onConfirm={handleDeleteSession}
        onCancel={() => setDeleteSessionTarget(null)}
      />
    </div>
  );
}
