import { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, FileSignature, Printer, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { INTEGRITY_COMMITMENTS } from '../lib/domain-constants.ts';
import { generatePaktaIntegritasPdf } from '../lib/export-utils.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import type { Employee, ReportTemplate } from '../types/app.ts';

interface TrainingRow {
  id: number;
  employeeId: number;
  title: string;
  organizer: string;
  trainingType: string;
  year: number;
  startDate: string;
  endDate: string;
  hours: number;
  certificateNumber: string;
  fileName: string;
  verificationStatus: string;
  employee: Employee | null;
}

interface TrainingSummary {
  employeeId: number;
  fullNameWithTitle: string;
  unitName: string;
  employmentStatus: string;
  totalHours: number;
  meets20Hours: boolean;
  recordsCount: number;
}

export function TrainingModule({ employees, roleCode }: { employees: Employee[]; roleCode: string }) {
  const [trainings, setTrainings] = useState<TrainingRow[]>([]);
  const [summary, setSummary] = useState<TrainingSummary[]>([]);
  const [msg, setMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TrainingRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? 0,
    title: '',
    organizer: 'Diklat RSUD Cicalengka',
    trainingType: 'Pelatihan',
    year: 2026,
    startDate: '2026-06-01',
    endDate: '2026-06-02',
    hours: 8,
    certificateNumber: '',
    fileName: '',
    fileDataUrl: '',
  });

  const loadTrainings = async () => {
    const res = await authFetch('/api/trainings');
    const data = await res.json();
    setTrainings(data.trainings ?? []);
    setSummary(data.summaryByEmployee ?? []);
  };

  useEffect(() => {
    loadTrainings();
  }, []);

  useEffect(() => {
    if (!form.employeeId && employees[0]) {
      setForm((f) => ({ ...f, employeeId: employees[0].id }));
    }
  }, [employees]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await authFetch('/api/trainings', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ ...form, title: '', certificateNumber: '', fileName: '', fileDataUrl: '' });
      setMsg('Catatan pelatihan berhasil disimpan dan jam pelatihan (JP) otomatis diperbarui.');
      loadTrainings();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal menyimpan pelatihan.');
    }
  };

  const handleVerify = async (id: number, verificationStatus: string) => {
    const res = await authFetch(`/api/trainings/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ verificationStatus }),
    });
    if (res.ok) {
      setMsg(`Status pelatihan diperbarui menjadi ${verificationStatus}.`);
      loadTrainings();
    }
  };

  const handleDeleteTraining = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setMsg('');
    try {
      const res = await authFetch(`/api/trainings/${deleteTarget.id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) setMsg(d.error || 'Gagal menghapus catatan pelatihan.');
      else {
        setMsg(`Catatan pelatihan "${deleteTarget.title}" berhasil dihapus.`);
        loadTrainings();
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const canManageTraining = ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KA_UNIT'].includes(roleCode);
  const meet20Count = summary.filter((s) => s.meets20Hours).length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Pelatihan & Pengembangan SDM (Monitoring ≥ 20 JP/Tahun)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Penghitungan otomatis total jam pelatihan setiap pegawai untuk mendukung Indikator Mutu Kepegawaian Tahun 2027.
          </p>
        </div>
        <div className="text-right text-xs">
          <div className="text-slate-500">Pegawai Memenuhi ≥ 20 JP</div>
          <div className="text-lg font-bold text-[#0F2942] tabular-nums">
            {meet20Count} / {summary.length} Pegawai
          </div>
        </div>
      </div>

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#0F2942]" />
            <span>Catat Pelatihan / Seminar / Workshop</span>
          </h3>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Pegawai</label>
            <select
              value={form.employeeId}
              onChange={(e) => setForm({ ...form, employeeId: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-200 rounded-md"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullNameWithTitle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Nama Kegiatan *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Pelatihan PPI & Keselamatan Pasien"
              className="w-full px-3 py-2 border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jenis</label>
              <select value={form.trainingType} onChange={(e) => setForm({ ...form, trainingType: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 rounded-md">
                <option value="Pelatihan">Pelatihan</option>
                <option value="Seminar">Seminar</option>
                <option value="Workshop">Workshop</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jumlah Jam (JP) *</label>
              <input type="number" min={1} max={500} required value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-slate-200 rounded-md" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Penyelenggara</label>
            <input value={form.organizer} onChange={(e) => setForm({ ...form, organizer: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-md" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal Mulai</label>
              <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal Selesai</label>
              <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Nomor & File Sertifikat</label>
            <input value={form.certificateNumber} onChange={(e) => setForm({ ...form, certificateNumber: e.target.value })} placeholder="No. Sertifikat" className="w-full px-3 py-1.5 border border-slate-200 rounded-md mb-2" />
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => setForm((prev) => ({ ...prev, fileName: f.name, fileDataUrl: String(r.result ?? '') }));
                r.readAsDataURL(f);
              }}
              className="text-[11px]"
            />
          </div>
          <button type="submit" className="w-full py-2 bg-[#0F2942] text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Simpan Catatan Pelatihan</span>
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          {/* Summary per Employee */}
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Rekapitulasi Jam Pelatihan Pegawai</h3>
            <div className="overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2">Nama Pegawai</th>
                    <th className="py-2 pr-2">Unit Kerja</th>
                    <th className="py-2 pr-2 text-right">Total JP</th>
                    <th className="py-2">Status Target ≥ 20 JP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.map((s) => (
                    <tr key={s.employeeId}>
                      <td className="py-2 pr-2 font-medium text-slate-900">{s.fullNameWithTitle}</td>
                      <td className="py-2 pr-2 text-slate-600">{s.unitName}</td>
                      <td className="py-2 pr-2 text-right font-mono-tabular font-bold">{s.totalHours} JP</td>
                      <td className="py-2">
                        <span className={`font-medium ${s.meets20Hours ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {s.meets20Hours ? 'Memenuhi Target (≥ 20 JP)' : 'Belum Memenuhi (< 20 JP)'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Records */}
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Daftar Sertifikat & Kegiatan Pelatihan</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {trainings.map((t) => (
                <div key={t.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{t.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {t.employee?.fullNameWithTitle} · {t.trainingType} · {t.hours} JP · {t.organizer}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-medium ${t.verificationStatus === 'TERVERIFIKASI' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {t.verificationStatus}
                    </span>
                    {canManageTraining && t.verificationStatus !== 'TERVERIFIKASI' && (
                      <button
                        type="button"
                        onClick={() => handleVerify(t.id, 'TERVERIFIKASI')}
                        className="px-2 py-1 text-[11px] bg-emerald-700 text-white rounded cursor-pointer"
                      >
                        Verifikasi
                      </button>
                    )}
                    {canManageTraining && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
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
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Pelatihan"
        description={`Apakah Anda yakin ingin menghapus catatan pelatihan "${deleteTarget?.title}" (${deleteTarget?.hours} JP)?`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDeleteTraining}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

interface PledgeRow {
  id: number;
  employeeId: number;
  year: number;
  commitmentsChecked: number[];
  signedAt: string;
  employeeSignatureData: string;
  officialName: string;
  officialTitle: string;
  status: string;
  verifiedBy: string;
  employee: Employee | null;
}

export function IntegrityPledgeModule({
  roleCode,
  reportTemplate,
}: {
  roleCode: string;
  reportTemplate?: Partial<ReportTemplate>;
}) {
  const [pledges, setPledges] = useState<PledgeRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [checked, setChecked] = useState<number[]>([]);
  const [typedSig, setTypedSig] = useState('');
  const [msg, setMsg] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const loadPledges = async () => {
    const res = await authFetch('/api/integrity-pledges');
    const data = await res.json();
    setPledges(data.pledges ?? []);
    if (!selectedId && data.pledges?.length > 0) {
      setSelectedId(data.pledges[0].id);
    }
  };

  useEffect(() => {
    loadPledges();
  }, []);

  const current = pledges.find((p) => p.id === selectedId);

  useEffect(() => {
    if (current) {
      setChecked(current.commitmentsChecked?.length ? current.commitmentsChecked : []);
      setTypedSig(current.employee?.fullNameWithTitle ?? '');
      setHasDrawn(false);
    }
  }, [selectedId, current?.status]);

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0F2942';
    setDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSign = async () => {
    if (!current) return;
    setMsg('');
    const sigData = hasDrawn && canvasRef.current ? canvasRef.current.toDataURL('image/png') : `Tertanda secara digital: ${typedSig}`;
    const res = await authFetch(`/api/integrity-pledges/${current.id}/sign`, {
      method: 'POST',
      body: JSON.stringify({
        commitmentsChecked: checked,
        employeeSignatureData: sigData,
        officialName: current.employee?.supervisorName ?? '',
        officialTitle: current.employee?.supervisorPosition ?? '',
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Gagal menandatangani Pakta Integritas.');
    } else {
      setMsg('Pakta Integritas dan Komitmen Kinerja Tahun 2027 berhasil ditandatangani.');
      loadPledges();
    }
  };

  const handleVerify = async (id: number) => {
    const res = await authFetch(`/api/integrity-pledges/${id}/verify`, { method: 'POST' });
    if (res.ok) {
      setMsg('Pakta Integritas diverifikasi oleh Unit Kepegawaian.');
      loadPledges();
    }
  };

  const unsignedCount = pledges.filter((p) => p.status === 'BELUM_TANDATANGAN').length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Pakta Integritas dan Komitmen Kinerja Tahun 2027</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formulir pernyataan komitmen pegawai RSUD Cicalengka dengan arsip digital dan monitoring kepatuhan.
          </p>
        </div>
        <div className="text-xs text-right">
          <span className="text-slate-500">Belum Menandatangani: </span>
          <span className="font-bold text-amber-700 tabular-nums">{unsignedCount} Pegawai</span>
        </div>
      </div>

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-2 max-h-[640px] overflow-y-auto">
          <h3 className="text-xs font-bold text-slate-700 uppercase pb-2 border-b border-slate-100">
            Monitoring Penandatanganan ({pledges.length})
          </h3>
          {pledges.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`w-full text-left p-3 rounded-lg border cursor-pointer ${
                p.id === selectedId ? 'bg-[#0F2942] text-white border-[#0F2942]' : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-semibold">{p.employee?.fullNameWithTitle}</div>
              <div className={`text-[11px] mt-0.5 flex items-center justify-between ${p.id === selectedId ? 'text-sky-200' : 'text-slate-500'}`}>
                <span>{p.employee?.unitName}</span>
                <span className="font-medium">{p.status}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          {!current || !current.employee ? (
            <p className="text-xs text-slate-500 py-8 text-center">Pilih pegawai untuk melihat formulir Pakta Integritas.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Formulir Pakta Integritas — {current.employee.fullNameWithTitle}</h3>
                  <p className="text-xs text-slate-500">
                    NIP/NRP: {current.employee.nipNrp} · {current.employee.positionTitle} · {current.employee.unitName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID'].includes(roleCode) && current.status === 'SUDAH_TANDATANGAN' && (
                    <button
                      type="button"
                      onClick={() => handleVerify(current.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-emerald-700 text-white rounded cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verifikasi</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      generatePaktaIntegritasPdf(
                        current.employee!,
                        INTEGRITY_COMMITMENTS,
                        current.signedAt || new Date().toISOString().slice(0, 10),
                        current.employeeSignatureData || typedSig,
                        reportTemplate,
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-sky-700 text-white rounded cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak PDF A4</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">10 Butir Pernyataan Komitmen Tahun 2027</span>
                  <button
                    type="button"
                    onClick={() => setChecked([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])}
                    className="text-xs text-sky-700 hover:underline cursor-pointer"
                  >
                    Centang Semua
                  </button>
                </div>
                <div className="space-y-1.5 border border-slate-200 rounded-lg p-3 bg-slate-50/50 text-xs">
                  {INTEGRITY_COMMITMENTS.map((text, idx) => {
                    const num = idx + 1;
                    const isChecked = checked.includes(num);
                    return (
                      <label key={num} className="flex items-start gap-2.5 cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) setChecked([...checked, num]);
                            else setChecked(checked.filter((x) => x !== num));
                          }}
                          className="mt-0.5"
                        />
                        <span className="text-slate-800">
                          {num}. {text}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Goresan Tanda Tangan Pegawai</label>
                    <button type="button" onClick={clearCanvas} className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer">
                      Bersihkan Kanvas
                    </button>
                  </div>
                  <canvas
                    ref={canvasRef}
                    width={320}
                    height={110}
                    onMouseDown={startDraw}
                    onMouseMove={draw}
                    onMouseUp={() => setDrawing(false)}
                    onMouseLeave={() => setDrawing(false)}
                    className="w-full h-28 border border-slate-300 rounded-md bg-white cursor-crosshair"
                  />
                  {current.employeeSignatureData.startsWith('data:image/') && !hasDrawn && (
                    <img src={current.employeeSignatureData} alt="Tanda tangan tersimpan" className="h-14 mt-2 border border-slate-200 rounded p-1" />
                  )}
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nama Penandatangan (Alternatif / Konfirmasi)</label>
                    <input value={typedSig} onChange={(e) => setTypedSig(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-md" />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed bg-slate-50 border border-slate-200 rounded p-2.5">
                    Pemberitahuan Hukum: Gambar tanda tangan ini adalah bukti persetujuan internal dalam aplikasi SI-APPEG RSUD Cicalengka dan bukan merupakan tanda tangan elektronik tersertifikasi (BSrE).
                  </p>
                  <button
                    type="button"
                    onClick={handleSign}
                    className="w-full py-2.5 bg-[#0F2942] hover:bg-[#173a5e] text-white font-medium rounded-md inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FileSignature className="w-4 h-4" />
                    <span>Simpan & Tandatangani Pakta Integritas 2027</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
