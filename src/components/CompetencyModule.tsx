import { useEffect, useState } from 'react';
import { Plus, BookOpen, Save, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { PROFESSION_GROUPS } from '../lib/domain-constants.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type { Employee } from '../types/app.ts';

interface CompetencyBankItem {
  id: number;
  professionGroup: string;
  competencyType: string;
  code: string;
  title: string;
  indicatorText: string;
  targetLevel: number;
  questionOptions: string[];
  correctAnswerIndex: number | null;
}

interface CompetencyAssessmentRow {
  id: number;
  employeeId: number;
  professionGroup: string;
  assessorName: string;
  technicalScore: number;
  behavioralScore: number;
  managerialScore: number;
  knowledgeTestScore: number;
  practiceScore: number;
  competencyMatrix: Array<{
    competencyName: string;
    competencyType: string;
    requiredLevel: number;
    possessedLevel: number;
    assessmentScore: number;
    gap: number;
    trainingNeed: string;
  }>;
  strengthsNote: string;
  gapsNote: string;
  trainingNeeds: string;
  evidenceFileName: string;
  status: string;
  employee: Employee | null;
}

export function CompetencyModule({
  employees,
  periodId,
  roleCode,
}: {
  employees: Employee[];
  periodId: number;
  roleCode: string;
}) {
  const [bank, setBank] = useState<CompetencyBankItem[]>([]);
  const [assessments, setAssessments] = useState<CompetencyAssessmentRow[]>([]);
  const [selectedProfession, setSelectedProfession] = useState<string>(PROFESSION_GROUPS[1]);
  const [selectedEmpId, setSelectedEmpId] = useState<number>(employees[0]?.id ?? 0);
  const [tab, setTab] = useState<'assess' | 'bank'>('assess');
  const [msg, setMsg] = useState('');
  const [deleteAssessment, setDeleteAssessment] = useState<CompetencyAssessmentRow | null>(null);
  const [deleteBankItem, setDeleteBankItem] = useState<CompetencyBankItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [tech, setTech] = useState(82);
  const [behav, setBehav] = useState(85);
  const [manag, setManag] = useState(78);
  const [practice, setPractice] = useState(84);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [strengths, setStrengths] = useState('');
  const [gaps, setGaps] = useState('');
  const [trainingNeeds, setTrainingNeeds] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<{ name: string; dataUrl: string }>({ name: '', dataUrl: '' });

  const [newBank, setNewBank] = useState({
    professionGroup: PROFESSION_GROUPS[1] as string,
    competencyType: 'Teknis',
    code: '',
    title: '',
    indicatorText: '',
    targetLevel: 85,
  });

  const loadData = async () => {
    const [bRes, aRes] = await Promise.all([
      authFetch('/api/competencies/bank'),
      authFetch('/api/competencies'),
    ]);
    const bData = await bRes.json();
    const aData = await aRes.json();
    setBank(bData.items ?? []);
    setAssessments(aData.assessments ?? []);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedEmpId && employees[0]) {
      setSelectedEmpId(employees[0].id);
      setSelectedProfession(employees[0].professionGroup);
    }
  }, [employees]);

  const currentEmp = employees.find((e) => e.id === selectedEmpId);
  const empProfession = currentEmp?.professionGroup ?? selectedProfession;
  const profBankItems = bank.filter((b) => b.professionGroup === empProfession);
  const quizQuestions = profBankItems.filter((b) => b.competencyType === 'Soal Pengetahuan' && b.questionOptions.length > 0);

  const calcQuizScore = () => {
    if (quizQuestions.length === 0) return tech;
    let correct = 0;
    for (const q of quizQuestions) {
      if (quizAnswers[q.id] === q.correctAnswerIndex) correct++;
    }
    return Math.round((correct / quizQuestions.length) * 100);
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) return;
    setMsg('');
    const knowledgeScore = quizQuestions.length > 0 ? calcQuizScore() : tech;

    const matrix = profBankItems.map((b) => {
      const score = b.competencyType === 'Perilaku' ? behav : b.competencyType === 'Manajerial' ? manag : b.competencyType === 'Soal Pengetahuan' ? knowledgeScore : tech;
      const gap = score - b.targetLevel;
      return {
        competencyName: b.title,
        competencyType: b.competencyType,
        requiredLevel: b.targetLevel,
        possessedLevel: score,
        assessmentScore: score,
        gap,
        trainingNeed: gap < 0 ? `Pelatihan ${b.title}` : 'Memenuhi standar kompetensi',
      };
    });

    const res = await authFetch('/api/competencies', {
      method: 'POST',
      body: JSON.stringify({
        periodId,
        employeeId: selectedEmpId,
        professionGroup: empProfession,
        technicalScore: tech,
        behavioralScore: behav,
        managerialScore: manag,
        knowledgeTestScore: knowledgeScore,
        practiceScore: practice,
        competencyMatrix: matrix,
        strengthsNote: strengths,
        gapsNote: gaps,
        trainingNeeds,
        evidenceFileName: evidenceFile.name,
        evidenceDataUrl: evidenceFile.dataUrl,
        status: 'SELESAI',
      }),
    });
    if (res.ok) {
      setMsg('Assessment kompetensi jabatan berhasil disimpan beserta matriks kesenjangan.');
      loadData();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal menyimpan assessment kompetensi.');
    }
  };

  const handleAddBankItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/competencies/bank', {
      method: 'POST',
      body: JSON.stringify(newBank),
    });
    if (res.ok) {
      setNewBank({ ...newBank, code: '', title: '', indicatorText: '' });
      setMsg('Instrumen kompetensi baru ditambahkan ke bank soal/kompetensi.');
      loadData();
    }
  };

  const handleDeleteAssessment = async () => {
    if (!deleteAssessment) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/competencies/${deleteAssessment.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus hasil kompetensi.');
      else {
        setMsg('Hasil assessment kompetensi berhasil dihapus.');
        loadData();
      }
    } finally {
      setDeleting(false);
      setDeleteAssessment(null);
    }
  };

  const handleDeleteBankItem = async () => {
    if (!deleteBankItem) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/competencies/bank/${deleteBankItem.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus instrumen kompetensi.');
      else {
        setMsg(`Instrumen "${deleteBankItem.title}" berhasil dihapus.`);
        loadData();
      }
    } finally {
      setDeleting(false);
      setDeleteBankItem(null);
    }
  };

  const canManageBank = ['SUPER_ADMIN', 'ADMIN'].includes(roleCode);
  const canDeleteAssessment = ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI'].includes(roleCode);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Assessment Kompetensi Berdasarkan Jabatan & Profesi</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bank instrumen terpisah untuk 8 kelompok profesi rumah sakit (Medis, Keperawatan, Kebidanan, Nakes Lain, Struktural, Administrasi, Penunjang, Teknis).
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('assess')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${tab === 'assess' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Penilaian & Matriks Kompetensi
          </button>
          <button
            type="button"
            onClick={() => setTab('bank')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${tab === 'bank' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Bank Instrumen Profesi
          </button>
        </div>
      </div>

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      {tab === 'assess' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSaveAssessment} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Input Penilaian Kompetensi</h3>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pegawai</label>
              <select
                value={selectedEmpId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setSelectedEmpId(id);
                  const emp = employees.find((x) => x.id === id);
                  if (emp) setSelectedProfession(emp.professionGroup);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-md"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullNameWithTitle} — {e.professionGroup}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
              <div className="font-semibold text-slate-800">Kelompok Profesi: {empProfession}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Instrumen khusus profesi tersedia: {profBankItems.length} item kompetensi/soal.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kompetensi Teknis (0-100)</label>
                <input type="number" min={0} max={100} value={tech} onChange={(e) => setTech(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kompetensi Perilaku (0-100)</label>
                <input type="number" min={0} max={100} value={behav} onChange={(e) => setBehav(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kompetensi Manajerial (0-100)</label>
                <input type="number" min={0} max={100} value={manag} onChange={(e) => setManag(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Penilaian Praktik (0-100)</label>
                <input type="number" min={0} max={100} value={practice} onChange={(e) => setPractice(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
              </div>
            </div>

            {quizQuestions.length > 0 && (
              <div className="p-3 bg-sky-50/70 border border-sky-200 rounded space-y-2">
                <div className="font-semibold text-sky-900">Tes Pengetahuan Profesi ({empProfession})</div>
                {quizQuestions.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <div className="font-medium text-slate-800">{q.indicatorText}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {q.questionOptions.map((opt, idx) => (
                        <label key={idx} className="inline-flex items-center gap-1.5 bg-white px-2 py-1 border border-slate-200 rounded cursor-pointer">
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            checked={quizAnswers[q.id] === idx}
                            onChange={() => setQuizAnswers({ ...quizAnswers, [q.id]: idx })}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-700 mb-1">Catatan Kekuatan Kompetensi</label>
              <textarea rows={2} value={strengths} onChange={(e) => setStrengths(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Catatan Kesenjangan & Kebutuhan Pelatihan</label>
              <textarea rows={2} value={gaps} onChange={(e) => setGaps(e.target.value)} placeholder="Kesenjangan kompetensi..." className="w-full px-3 py-1.5 border border-slate-200 rounded mb-1.5" />
              <input type="text" value={trainingNeeds} onChange={(e) => setTrainingNeeds(e.target.value)} placeholder="Rekomendasi judul pelatihan..." className="w-full px-3 py-1.5 border border-slate-200 rounded" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unggah Bukti Kompetensi (Opsional)</label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => setEvidenceFile({ name: f.name, dataUrl: String(r.result ?? '') });
                  r.readAsDataURL(f);
                }}
                className="text-[11px]"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2 bg-[#0F2942] hover:bg-[#173a5e] text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Hasil & Matriks Kompetensi</span>
            </button>
          </form>

          {/* Matrix & History */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Matriks Kompetensi & Pemetaan Kesenjangan</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5">Pegawai & Profesi</th>
                    <th className="py-2 px-2.5 text-right">Teknis</th>
                    <th className="py-2 px-2.5 text-right">Perilaku</th>
                    <th className="py-2 px-2.5 text-right">Manajerial</th>
                    <th className="py-2 px-2.5 text-right">Praktik</th>
                    <th className="py-2 px-2.5">Kesenjangan & Kebutuhan Diklat</th>
                    {canDeleteAssessment && <th className="py-2 px-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.length === 0 ? (
                    <tr>
                      <td colSpan={canDeleteAssessment ? 7 : 6} className="py-8 text-center text-slate-500">
                        Belum ada hasil assessment kompetensi tercatat.
                      </td>
                    </tr>
                  ) : (
                    assessments.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-2.5">
                          <div className="font-semibold text-slate-900">{a.employee?.fullNameWithTitle ?? `Pegawai #${a.employeeId}`}</div>
                          <div className="text-[11px] text-slate-500">{a.professionGroup}</div>
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono-tabular">{a.technicalScore}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono-tabular">{a.behavioralScore}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono-tabular">{a.managerialScore}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono-tabular">{a.practiceScore}</td>
                        <td className="py-2.5 px-2.5">
                          <div className="text-slate-800">{a.gapsNote || '-'}</div>
                          <div className="text-[11px] text-sky-700 mt-0.5">{a.trainingNeeds}</div>
                        </td>
                        {canDeleteAssessment && (
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDeleteAssessment(a)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0F2942]" />
              <h3 className="text-sm font-bold text-slate-900">Bank Instrumen Kompetensi per Kelompok Profesi</h3>
            </div>
            <select
              value={selectedProfession}
              onChange={(e) => setSelectedProfession(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
            >
              {PROFESSION_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          {canManageBank && (
            <form onSubmit={handleAddBankItem} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <input required placeholder="Kode (mis: KOM-RAD-01)" value={newBank.code} onChange={(e) => setNewBank({ ...newBank, code: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
              <select value={newBank.professionGroup} onChange={(e) => setNewBank({ ...newBank, professionGroup: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded bg-white">
                {PROFESSION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <select value={newBank.competencyType} onChange={(e) => setNewBank({ ...newBank, competencyType: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded bg-white">
                <option value="Teknis">Teknis</option>
                <option value="Perilaku">Perilaku</option>
                <option value="Manajerial">Manajerial</option>
              </select>
              <input required placeholder="Judul Kompetensi" value={newBank.title} onChange={(e) => setNewBank({ ...newBank, title: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
              <button type="submit" className="px-3 py-1.5 bg-[#0F2942] text-white rounded font-medium inline-flex items-center justify-center gap-1 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
              <input required placeholder="Indikator Penilaian Kompetensi..." value={newBank.indicatorText} onChange={(e) => setNewBank({ ...newBank, indicatorText: e.target.value })} className="sm:col-span-5 px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
            </form>
          )}

          <div className="divide-y divide-slate-100 text-xs">
            {bank
              .filter((b) => b.professionGroup === selectedProfession)
              .map((b) => (
                <div key={b.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono-tabular text-sky-700 mr-2">{b.code}</span>
                      {b.title}
                    </div>
                    <p className="text-slate-600 mt-0.5">{b.indicatorText}</p>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-slate-500 space-y-1">
                    <div>{b.competencyType}</div>
                    <div className="font-mono-tabular">Target: {b.targetLevel}</div>
                    {canManageBank && (
                      <button
                        type="button"
                        onClick={() => setDeleteBankItem(b)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteAssessment)}
        title="Hapus Hasil Assessment Kompetensi"
        description={`Apakah Anda yakin ingin menghapus hasil kompetensi untuk "${deleteAssessment?.employee?.fullNameWithTitle ?? 'pegawai ini'}"?`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDeleteAssessment}
        onCancel={() => setDeleteAssessment(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteBankItem)}
        title="Hapus Instrumen Kompetensi"
        description={`Apakah Anda yakin ingin menghapus instrumen "${deleteBankItem?.title}" (${deleteBankItem?.code}) dari bank kompetensi?`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDeleteBankItem}
        onCancel={() => setDeleteBankItem(null)}
      />
    </div>
  );
}
