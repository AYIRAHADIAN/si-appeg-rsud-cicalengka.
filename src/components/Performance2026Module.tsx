import { useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { PERFORMANCE_2026_STATUSES } from '../lib/domain-constants.ts';
import type { Employee } from '../types/app.ts';

interface PerformanceRecordRow {
  id: number;
  employeeId: number;
  year: number;
  isFunctionalPosition: boolean;
  sasikapStatus: string;
  ekinerjaStatus: string;
  supervisorEvalStatus: string;
  finalizationStatus: string;
  printoutStatus: string;
  submissionStatus: string;
  skumUpdateStatus: string;
  skumPrintStatus: string;
  skumCompleteStatus: string;
  jfSkAppointment: string;
  jfSkPromotion: string;
  jfLastPak: string;
  jfPerformanceDoc: string;
  jfCreditConversion: string;
  jfOtherDocs: string;
  pakValue: number;
  predicate2026: string;
  overallStatus: string;
  notes: string;
  verifiedBy: string;
  employee: Employee | null;
}

export function Performance2026Module({
  viewMode,
}: {
  viewMode: 'performance2026' | 'sasikap' | 'skum' | 'angka_kredit';
}) {
  const [records, setRecords] = useState<PerformanceRecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/performance-2026');
      const data = await res.json();
      setRecords(data.records ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const updateRow = async (id: number, patch: Partial<PerformanceRecordRow>) => {
    setMsg('');
    const res = await authFetch(`/api/performance-2026/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setMsg('Status administrasi kinerja 2026 berhasil diperbarui.');
      loadRecords();
    } else {
      const d = await res.json();
      setMsg(d.error || 'Gagal memperbarui status.');
    }
  };

  const filteredRows = records.filter((r) => {
    const st = r.employee?.employmentStatus ?? '';
    if (viewMode === 'sasikap') return ['PNS', 'PPPK', 'PPPK_PW'].includes(st);
    if (viewMode === 'skum') return ['PNS', 'PPPK'].includes(st);
    if (viewMode === 'angka_kredit') return st === 'PNS' && r.isFunctionalPosition;
    return true;
  });

  const titleMap = {
    performance2026: 'Evaluasi Kinerja dan Administrasi Tahun 2026',
    sasikap: 'Monitoring Pengisian SASIKAP dan e-Kinerja (PNS, PPPK & PPPK PW)',
    skum: 'Monitoring Pembaruan & Printout SKUM (PNS & PPPK)',
    angka_kredit: 'Monitoring Angka Kredit & PAK Jabatan Fungsional PNS',
  };

  if (loading && records.length === 0) {
    return <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs text-slate-500">Memuat data evaluasi kinerja 2026...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-bold text-slate-900">{titleMap[viewMode]}</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Monitoring kepatuhan administrasi kinerja Tahun 2026 sebagai persiapan administrasi kepegawaian Tahun 2027.
        </p>
      </div>

      {msg && <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-4 py-2.5 text-xs">{msg}</div>}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-2.5 px-3">Pegawai & Status</th>
                {viewMode === 'performance2026' && (
                  <>
                    <th className="py-2.5 px-3">Penilaian Atasan</th>
                    <th className="py-2.5 px-3">Finalisasi</th>
                    <th className="py-2.5 px-3">Printout</th>
                    <th className="py-2.5 px-3">Penyerahan Kepeg.</th>
                    <th className="py-2.5 px-3">Predikat 2026</th>
                  </>
                )}
                {viewMode === 'sasikap' && (
                  <>
                    <th className="py-2.5 px-3">SASIKAP</th>
                    <th className="py-2.5 px-3">e-Kinerja</th>
                    <th className="py-2.5 px-3">Penilaian Atasan</th>
                    <th className="py-2.5 px-3">Final & Printout</th>
                    <th className="py-2.5 px-3">Penyerahan</th>
                  </>
                )}
                {viewMode === 'skum' && (
                  <>
                    <th className="py-2.5 px-3">Pembaruan SKUM</th>
                    <th className="py-2.5 px-3">Printout SKUM</th>
                    <th className="py-2.5 px-3">Kelengkapan Dokumen</th>
                  </>
                )}
                {viewMode === 'angka_kredit' && (
                  <>
                    <th className="py-2.5 px-3">SK JF & Kenaikan</th>
                    <th className="py-2.5 px-3">PAK Terakhir</th>
                    <th className="py-2.5 px-3">Konversi Angka Kredit</th>
                    <th className="py-2.5 px-3">Nilai PAK</th>
                  </>
                )}
                <th className="py-2.5 px-3">Status Keseluruhan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Tidak ada pegawai pada kategori monitoring ini.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{r.employee?.fullNameWithTitle}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.employee?.employmentStatus} · {r.employee?.unitName}
                      </div>
                    </td>

                    {viewMode === 'performance2026' && (
                      <>
                        <td className="py-2.5 px-3">
                          <select value={r.supervisorEvalStatus} onChange={(e) => updateRow(r.id, { supervisorEvalStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.finalizationStatus} onChange={(e) => updateRow(r.id, { finalizationStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.printoutStatus} onChange={(e) => updateRow(r.id, { printoutStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.submissionStatus} onChange={(e) => updateRow(r.id, { submissionStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F2942]">{r.predicate2026}</td>
                      </>
                    )}

                    {viewMode === 'sasikap' && (
                      <>
                        <td className="py-2.5 px-3">
                          <select value={r.sasikapStatus} onChange={(e) => updateRow(r.id, { sasikapStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.ekinerjaStatus} onChange={(e) => updateRow(r.id, { ekinerjaStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.supervisorEvalStatus} onChange={(e) => updateRow(r.id, { supervisorEvalStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.finalizationStatus} onChange={(e) => updateRow(r.id, { finalizationStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.submissionStatus} onChange={(e) => updateRow(r.id, { submissionStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                      </>
                    )}

                    {viewMode === 'skum' && (
                      <>
                        <td className="py-2.5 px-3">
                          <select value={r.skumUpdateStatus} onChange={(e) => updateRow(r.id, { skumUpdateStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.skumPrintStatus} onChange={(e) => updateRow(r.id, { skumPrintStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.skumCompleteStatus} onChange={(e) => updateRow(r.id, { skumCompleteStatus: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                      </>
                    )}

                    {viewMode === 'angka_kredit' && (
                      <>
                        <td className="py-2.5 px-3">
                          <select value={r.jfSkAppointment} onChange={(e) => updateRow(r.id, { jfSkAppointment: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.jfLastPak} onChange={(e) => updateRow(r.id, { jfLastPak: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select value={r.jfCreditConversion} onChange={(e) => updateRow(r.id, { jfCreditConversion: e.target.value })} className="px-2 py-1 border border-slate-200 rounded bg-white">
                            {PERFORMANCE_2026_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold">{r.pakValue}</td>
                      </>
                    )}

                    <td className="py-2.5 px-3">
                      <select
                        value={r.overallStatus}
                        onChange={(e) => updateRow(r.id, { overallStatus: e.target.value })}
                        className="px-2 py-1 border border-slate-200 rounded bg-slate-50 font-medium text-[#0F2942]"
                      >
                        {PERFORMANCE_2026_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
