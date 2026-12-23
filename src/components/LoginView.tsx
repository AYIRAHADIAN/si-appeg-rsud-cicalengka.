import { useState } from 'react';
import { ShieldCheck, FileText, Users, BarChart3, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface LoginViewProps {
  onSignedIn?: () => void;
}

export function LoginView({ onSignedIn }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [crestBroken, setCrestBroken] = useState(false);
  const [bannerBroken, setBannerBroken] = useState(false);

  const handleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      onSignedIn?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 shrink-0">
            {!crestBroken ? (
              <img
                src="/src/assets/images/rsud_cicalengka_crest_1797577372380.jpg"
                alt="Logo RSUD Cicalengka"
                referrerPolicy="no-referrer"
                onError={() => setCrestBroken(true)}
                className="w-10 h-10 object-contain rounded border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-10 h-10 rounded bg-[#0F2942] text-white flex items-center justify-center font-bold text-sm">
                RC
              </div>
            )}
            <span className="font-display font-bold text-lg text-[#0F2942] tracking-tight whitespace-nowrap shrink-0">
              SI-APPEG RSUD Cicalengka
            </span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap">Kabupaten Bandung</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Assessment Pegawai Tahun 2027</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="relative h-64 sm:h-72 bg-[#0F2942]">
            {!bannerBroken ? (
              <img
                src="/src/assets/images/hospital_banner_cicalengka_1797577376014.jpg"
                alt="Gedung RSUD Cicalengka Kabupaten Bandung"
                referrerPolicy="no-referrer"
                onError={() => setBannerBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2942] to-sky-800" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F2942]/90 via-[#0F2942]/45 to-transparent flex flex-col justify-end p-6 sm:p-8">
              <p className="text-xs font-medium text-sky-200 mb-1.5">
                Pemerintah Kabupaten Bandung · RSUD Cicalengka
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight [text-wrap:balance]">
                Sistem Informasi Assessment Pegawai Terintegrasi Tahun 2027
              </h1>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Platform resmi pengelolaan assessment tahunan, evaluasi kinerja tahun 2026, pemetaan kompetensi berbasis profesi, pemutakhiran dokumen kepegawaian, pakta integritas, serta monitoring indikator mutu kepegawaian RSUD Cicalengka.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Dasar Pelaksanaan</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Surat Edaran Direktur RSUD Cicalengka tanggal 14 Desember 2026 & Rancangan Indikator Mutu Unit Kepegawaian 2027.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Users className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Sasaran Pegawai</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Seluruh kategori PNS, PPPK, PPPK Paruh Waktu, Pegawai BLUD, dan Mitra Kerja lintas unit RSUD Cicalengka.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Keamanan & Audit Trail</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Hak akses berjenjang berbasis peran (RBAC), pembatasan kewenangan unit kerja, serta log audit perubahan nilai.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BarChart3 className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Pelaporan Eksekutif</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Formulir A4 berkop RSUD Cicalengka, ekspor PDF & Excel, serta monitoring evaluasi perpanjangan kontrak BLUD.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-center">
          <div className="max-w-sm mx-auto w-full space-y-6">
            <div>
              <p className="text-xs font-medium text-sky-700 mb-1">Portal Autentikasi Resmi</p>
              <h2 className="font-display text-2xl font-bold text-slate-900">Masuk ke SI-APPEG</h2>
              <p className="text-sm text-slate-600 mt-2">
                Gunakan akun Google resmi yang terdaftar untuk mengakses modul assessment, kepegawaian, atau dashboard pimpinan.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="w-full py-3 px-5 bg-[#0F2942] hover:bg-[#173a5e] disabled:opacity-60 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-3 cursor-pointer"
            >
              <span>{loading ? 'Memverifikasi Sesi...' : 'Masuk dengan Akun Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
              <p>Jadwal Pelaksanaan Assessment Tahunan: Minggu kedua Januari 2027.</p>
              <p>Periode Evaluasi Kinerja: Tahun 2026 · Persiapan Administrasi: Tahun 2027.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
