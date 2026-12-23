import { useEffect, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, XCircle, Eye, FileCheck } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { EmployeeDocument } from '../types/app.ts';

interface EmployeeDocSummary {
  employeeId: number;
  fullNameWithTitle: string;
  nipNrp: string;
  employmentStatus: string;
  unitName: string;
  totalRequired: number;
  uploadedCount: number;
  verifiedCount: number;
  completionPct: number;
  uploadPct: number;
}

interface UnitDocSummary {
  unitName: string;
  completionPct: number;
  totalRequired: number;
  totalVerified: number;
}

export function DocumentsModule({ roleCode }: { roleCode: string }) {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [empSummary, setEmpSummary] = useState<EmployeeDocSummary[]>([]);
  const [unitSummary, setUnitSummary] = useState<UnitDocSummary[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [noteInput, setNoteInput] = useState<Record<number, string>>({});
  const [previewDoc, setPreviewDoc] = useState<{ fileName: string; fileMime: string; fileDataUrl: string } | null>(null);

  const canVerify = ['SUPER_ADMIN', 'ADMIN', 'PEJABAT_PENILAI', 'KABAG_KABID', 'KA_UNIT'].includes(roleCode);

  const loadDocs = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/documents');
      const data = await res.json();
      setDocuments(data.documents ?? []);
      setEmpSummary(data.employeeSummary ?? []);
      setUnitSummary(data.unitSummary ?? []);
      if (!selectedEmpId && data.employeeSummary?.length > 0) {
        setSelectedEmpId(data.employeeSummary[0].employeeId);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleFileUpload = async (docId: number, file: File) => {
    setMsg('');
    if (file.size > 5 * 1024 * 1024) {
      setMsg('Ukuran file maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      const res = await authFetch(`/api/documents/${docId}/upload`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          fileMime: file.type,
          fileSize: file.size,
          fileDataUrl: dataUrl,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error || 'Gagal mengunggah dokumen.');
      } else {
        setMsg(`Berkas "${file.name}" berhasil diunggah dan menunggu verifikasi.`);
        loadDocs();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVerify = async (docId: number, status: 'TERVERIFIKASI' | 'DITOLAK') => {
    setMsg('');
    const res = await authFetch(`/api/documents/${docId}/verify`, {
      method: 'POST',
      body: JSON.stringify({
        status,
        deficiencyNote: noteInput[docId] ?? '',
      }),
    });
    if (res.ok) {
      setMsg(`Status dokumen diperbarui menjadi ${status}.`);
      loadDocs();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal memverifikasi dokumen.');
    }
  };

  const handlePreview = async (docId: number) => {
    const res = await authFetch(`/api/documents/${docId}/file`);
    if (res.ok) {
      const d = await res.json();
      setPreviewDoc(d);
    } else {
      setMsg('Dokumen contoh belum memiliki lampiran file fisik atau belum diunggah.');
    }
  };

  const selectedEmp = empSummary.find((e) => e.employeeId === selectedEmpId);
  const selectedDocs = documents.filter((d) => d.employeeId === selectedEmpId);

  if (loading && empSummary.length === 0) {
    return <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs text-slate-500">Memuat checklist dokumen kepegawaian...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Unit Completeness Overview */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Pemutakhiran Dokumen Kepegawaian (18 Item Wajib & Opsional)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Persentase kelengkapan dokumen terverifikasi per unit kerja dan pegawai sesuai status PNS, PPPK, PPPK PW, BLUD, dan Mitra Kerja.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
          {unitSummary.map((u) => (
            <div key={u.unitName} className="p-3 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-800 truncate">{u.unitName}</div>
              <div className="flex items-baseline justify-between mt-1.5">
                <span className="text-lg font-bold text-[#0F2942] tabular-nums">{u.completionPct}%</span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {u.totalVerified}/{u.totalRequired} terverifikasi
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, u.completionPct)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {msg && (
        <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs font-medium">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Employee selector list */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-2 max-h-[680px] overflow-y-auto">
          <h3 className="text-xs font-bold text-slate-700 uppercase pb-2 border-b border-slate-100">
            Pilih Pegawai ({empSummary.length})
          </h3>
          {empSummary.map((emp) => {
            const active = emp.employeeId === selectedEmpId;
            return (
              <button
                key={emp.employeeId}
                type="button"
                onClick={() => setSelectedEmpId(emp.employeeId)}
                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  active ? 'bg-[#0F2942] text-white border-[#0F2942]' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-900'
                }`}
              >
                <div className="text-xs font-semibold truncate">{emp.fullNameWithTitle}</div>
                <div className={`text-[11px] mt-0.5 ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                  {emp.employmentStatus} · {emp.unitName}
                </div>
                <div className="flex items-center justify-between mt-2 text-[11px] tabular-nums">
                  <span>Terverifikasi: {emp.completionPct}%</span>
                  <span>
                    {emp.verifiedCount}/{emp.totalRequired} wajib
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Checklist table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          {!selectedEmp ? (
            <p className="text-xs text-slate-500 py-8 text-center">Pilih pegawai di sebelah kiri untuk memeriksa kelengkapan dokumen.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{selectedEmp.fullNameWithTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedEmp.nipNrp} · Status {selectedEmp.employmentStatus} · {selectedEmp.unitName}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Kelengkapan Terverifikasi</div>
                  <div className="text-xl font-bold text-[#0F2942] tabular-nums">{selectedEmp.completionPct}%</div>
                </div>
              </div>

              {selectedEmp.completionPct < 100 && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Pengingat: Masih terdapat dokumen wajib yang belum lengkap atau menunggu verifikasi Unit Kepegawaian.
                  </span>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                {selectedDocs.map((doc, idx) => (
                  <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 flex-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <span className="tabular-nums text-slate-400">{String(idx + 1).padStart(2, '0')}.</span>
                        <span>{doc.docLabel}</span>
                        {doc.isRequired && <span className="text-[11px] font-medium text-red-700">· Wajib</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            doc.status === 'TERVERIFIKASI'
                              ? 'text-emerald-700'
                              : doc.status === 'MENUNGGU_VERIFIKASI'
                                ? 'text-amber-700'
                                : doc.status === 'DITOLAK'
                                  ? 'text-red-700'
                                  : 'text-slate-600'
                          }`}
                        >
                          {doc.status === 'TERVERIFIKASI' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {doc.status === 'MENUNGGU_VERIFIKASI' && <FileCheck className="w-3.5 h-3.5" />}
                          {doc.status === 'DITOLAK' && <XCircle className="w-3.5 h-3.5" />}
                          {doc.status}
                        </span>
                        {doc.fileName && <span>· Berkas: {doc.fileName}</span>}
                        {doc.verifiedBy && <span>· Verifikator: {doc.verifiedBy}</span>}
                      </div>
                      {doc.deficiencyNote && (
                        <p className="text-[11px] text-red-700 mt-0.5">Catatan kekurangan: {doc.deficiencyNote}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Unggah PDF/JPG/PNG</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(doc.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {doc.fileName && (
                        <button
                          type="button"
                          onClick={() => handlePreview(doc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-sky-50 hover:bg-sky-100 text-sky-800 rounded cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat</span>
                        </button>
                      )}

                      {canVerify && doc.status !== 'BELUM_LENGKAP' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            placeholder="Catatan verifikator..."
                            value={noteInput[doc.id] ?? ''}
                            onChange={(e) => setNoteInput({ ...noteInput, [doc.id]: e.target.value })}
                            className="px-2 py-1 text-[11px] border border-slate-200 rounded w-32"
                          />
                          <button
                            type="button"
                            onClick={() => handleVerify(doc.id, 'TERVERIFIKASI')}
                            className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded cursor-pointer"
                          >
                            Verifikasi
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerify(doc.id, 'DITOLAK')}
                            className="px-2 py-1 text-[11px] font-medium bg-red-700 text-white rounded cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* File Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-slate-900">{previewDoc.fileName}</h4>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-xs text-slate-500 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            {previewDoc.fileMime.startsWith('image/') ? (
              <img src={previewDoc.fileDataUrl} alt={previewDoc.fileName} className="max-h-[70vh] mx-auto object-contain" />
            ) : (
              <iframe src={previewDoc.fileDataUrl} title={previewDoc.fileName} className="w-full h-[70vh] border border-slate-200 rounded" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
