export const EMPLOYMENT_STATUSES = [
  { code: 'PNS', label: 'PNS' },
  { code: 'PPPK', label: 'PPPK' },
  { code: 'PPPK_PW', label: 'PPPK Paruh Waktu (PW)' },
  { code: 'BLUD', label: 'Pegawai BLUD' },
  { code: 'MITRA_KERJA', label: 'Mitra Kerja' },
] as const;

export const PROFESSION_GROUPS = [
  'Jabatan Struktural / Manajerial',
  'Tenaga Medis',
  'Tenaga Keperawatan',
  'Tenaga Kebidanan',
  'Tenaga Kesehatan Lainnya',
  'Tenaga Administrasi',
  'Tenaga Penunjang',
  'Tenaga Teknis dan Operasional',
] as const;

export const ROLE_DEFINITIONS = [
  {
    code: 'SUPER_ADMIN',
    name: 'Superadmin / Unit Kepegawaian',
    description:
      'Akses penuh pengelolaan database pegawai, unit kerja, jabatan, instrumen assessment, verifikasi dokumen, pakta integritas, indikator mutu, pengguna & hak akses, hapus data, pengaturan sistem, dan seluruh laporan.',
    permissions: ['*'],
  },
  {
    code: 'ADMIN',
    name: 'Admin',
    description:
      'Mengelola data pegawai, unit kerja, jabatan, dokumen kepegawaian, assessment, pelatihan, pakta integritas, indikator mutu, pengguna non-superadmin, hapus data operasional, dan mencetak laporan.',
    permissions: ['employees:all', 'units:all', 'documents:all', 'assessment:all', 'users:manage', 'reports:all'],
  },
  {
    code: 'PEJABAT_PENILAI',
    name: 'Pejabat Penilai',
    description:
      'Melaksanakan penilaian assessment tahunan, penilaian kompetensi, verifikasi dokumen & kinerja, mengisi catatan dan rekomendasi pembinaan serta evaluasi pegawai sesuai kewenangan.',
    permissions: ['employees:scope', 'assessment:score', 'assessment:verify', 'competency:score', 'recommendations:write', 'reports:scope'],
  },
  {
    code: 'DIREKTUR',
    name: 'Direktur RSUD Cicalengka',
    description:
      'Akses eksekutif dashboard seluruh pegawai, hasil assessment, peta kompetensi, pembinaan, evaluasi pegawai BLUD, persetujuan & arahan, dan unduh laporan.',
    permissions: ['dashboard:all', 'assessment:read', 'assessment:approve', 'blud:read', 'blud:approve', 'reports:all'],
  },
  {
    code: 'WAKIL_DIREKTUR',
    name: 'Wakil Direktur',
    description:
      'Monitoring hasil assessment sesuai bidang koordinasi, evaluasi unit di bawah koordinasi, catatan pembinaan, dan kebutuhan pengembangan SDM.',
    permissions: ['dashboard:division', 'assessment:read', 'assessment:note', 'reports:division'],
  },
  {
    code: 'KABAG_KABID',
    name: 'Kepala Bagian / Kepala Bidang',
    description:
      'Melihat pegawai di bawah koordinasi bagian/bidang, melakukan penilaian sesuai kewenangan, memberi catatan dan rekomendasi unit.',
    permissions: ['employees:division', 'assessment:score', 'assessment:verify', 'recommendations:write'],
  },
  {
    code: 'KA_UNIT',
    name: 'Kepala Instalasi / Kepala Ruangan / Koordinator Unit',
    description:
      'Melihat daftar pegawai di unitnya, mengisi evaluasi kinerja, perilaku kerja, penilaian kompetensi, rekomendasi pembinaan, dan unggah bukti pendukung.',
    permissions: ['employees:unit', 'assessment:score', 'competency:score', 'recommendations:write'],
  },
  {
    code: 'PEGAWAI',
    name: 'Pegawai (Seluruh Pegawai)',
    description:
      'Seluruh pegawai RSUD Cicalengka dapat masuk untuk memeriksa identitas kepegawaian, melengkapi dokumen, mengikuti assessment mandiri/kompetensi, mengisi pakta integritas, dan melihat hasil terpublikasi.',
    permissions: ['self:read', 'self:documents', 'self:pledge', 'self:training', 'self:assessment'],
  },
] as const;

export const ASSESSMENT_ASPECTS = [
  {
    aspectNumber: 1,
    aspectName: 'Kinerja dan Produktivitas',
    description: 'Mengukur pencapaian target kerja, ketepatan waktu, volume, dan efisiensi pelaksanaan tugas sesuai uraian jabatan.',
    indicators: [
      'Kemampuan menyelesaikan tugas sesuai uraian jabatan.',
      'Pencapaian target kerja.',
      'Ketepatan waktu penyelesaian pekerjaan.',
      'Volume pekerjaan sesuai beban kerja.',
      'Konsistensi pencapaian hasil kerja.',
      'Efektivitas dan efisiensi pekerjaan.',
    ],
  },
  {
    aspectNumber: 2,
    aspectName: 'Kompetensi dan Kemampuan Sesuai Jabatan',
    description: 'Mengidentifikasi penguasaan pengetahuan profesi, keterampilan teknis, peralatan kerja, serta adaptasi teknologi.',
    indicators: [
      'Penguasaan pengetahuan sesuai profesi.',
      'Kemampuan teknis sesuai jabatan.',
      'Kemampuan menggunakan peralatan kerja.',
      'Kemampuan menyelesaikan permasalahan pekerjaan.',
      'Kemampuan beradaptasi dengan perkembangan teknologi.',
      'Kemauan meningkatkan kompetensi melalui pelatihan.',
    ],
  },
  {
    aspectNumber: 3,
    aspectName: 'Kedisiplinan dan Tanggung Jawab',
    description: 'Mengukur ketepatan kehadiran, kepatuhan jadwal dinas/jam kerja, dan tanggung jawab terhadap tugas.',
    indicators: [
      'Ketepatan waktu kehadiran.',
      'Kepatuhan terhadap jadwal kerja dan jadwal dinas.',
      'Kepatuhan terhadap jam kerja.',
      'Tidak meninggalkan tempat kerja tanpa izin.',
      'Bertanggung jawab terhadap pekerjaan.',
      'Menyelesaikan tugas sesuai kewenangan.',
    ],
  },
  {
    aspectNumber: 4,
    aspectName: 'Kepatuhan Terhadap Peraturan dan Standar Pelayanan',
    description: 'Mengevaluasi kepatuhan terhadap peraturan RSUD Cicalengka, SOP, standar profesi, keselamatan pasien, K3, dan PPI.',
    indicators: [
      'Kepatuhan terhadap peraturan rumah sakit.',
      'Kepatuhan terhadap SOP.',
      'Kepatuhan terhadap standar pelayanan.',
      'Kepatuhan terhadap standar profesi.',
      'Kepatuhan terhadap kebijakan keselamatan pasien.',
      'Kepatuhan terhadap kebijakan K3 dan PPI sesuai tugasnya.',
    ],
  },
  {
    aspectNumber: 5,
    aspectName: 'Etika, Integritas, dan Perilaku Kerja',
    description: 'Mengidentifikasi kejujuran, integritas, kerahasiaan pasien/rumah sakit, anti-perundungan, dan etika profesi.',
    indicators: [
      'Kejujuran dalam melaksanakan tugas.',
      'Menjaga integritas.',
      'Tidak menyalahgunakan wewenang.',
      'Menjaga rahasia rumah sakit dan pasien.',
      'Menjaga etika profesi.',
      'Tidak melakukan diskriminasi, perundungan, atau pelecehan.',
      'Menjaga nama baik rumah sakit.',
    ],
  },
  {
    aspectNumber: 6,
    aspectName: 'Kerja Sama dan Komunikasi',
    description: 'Mengukur kolaborasi dengan rekan kerja, komunikasi dengan atasan, koordinasi lintas unit, dan pengelolaan konflik.',
    indicators: [
      'Kemampuan bekerja sama dengan rekan kerja.',
      'Kemampuan berkomunikasi dengan atasan.',
      'Kemampuan berkoordinasi lintas unit.',
      'Kemampuan menerima arahan.',
      'Kemampuan menyelesaikan konflik pekerjaan.',
      'Menjaga hubungan kerja yang profesional.',
    ],
  },
  {
    aspectNumber: 7,
    aspectName: 'Kontribusi Terhadap Tujuan Organisasi dan Mutu Pelayanan Rumah Sakit',
    description: 'Mengevaluasi kontribusi nyata terhadap target unit, mutu pelayanan, keselamatan pasien, inovasi, dan kepuasan masyarakat.',
    indicators: [
      'Berkontribusi terhadap pencapaian target unit kerja.',
      'Mendukung peningkatan mutu pelayanan.',
      'Mendukung keselamatan pasien.',
      'Mendukung budaya kerja rumah sakit.',
      'Memberikan ide dan inovasi.',
      'Mendukung kepuasan pasien dan masyarakat.',
    ],
  },
] as const;

export const DOCUMENT_TYPES = [
  { docType: 'KTP', docLabel: 'Kartu Tanda Penduduk (KTP)', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'KK', docLabel: 'Kartu Keluarga (KK)', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'IJAZAH', docLabel: 'Ijazah Terakhir', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'TRANSKRIP', docLabel: 'Transkrip Nilai', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'NPWP', docLabel: 'NPWP (Apabila Diperlukan)', requiredFor: ['PNS', 'PPPK', 'BLUD'] },
  { docType: 'REKENING_BANK', docLabel: 'Rekening Bank Aktif', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'STATUS_KELUARGA', docLabel: 'Dokumen Status Perkawinan & Jumlah Anak', requiredFor: ['PNS', 'PPPK'] },
  { docType: 'PAS_FOTO', docLabel: 'Pas Foto Terbaru', requiredFor: ['BLUD', 'MITRA_KERJA'] },
  { docType: 'SERTIFIKAT_PELATIHAN', docLabel: 'Sertifikat Pelatihan', requiredFor: [] },
  { docType: 'SERTIFIKAT_SEMINAR', docLabel: 'Sertifikat Seminar', requiredFor: [] },
  { docType: 'SERTIFIKAT_WORKSHOP', docLabel: 'Sertifikat Workshop', requiredFor: [] },
  { docType: 'STR', docLabel: 'Surat Tanda Registrasi (STR)', requiredFor: [] },
  { docType: 'SIP', docLabel: 'Surat Izin Praktik (SIP)', requiredFor: [] },
  { docType: 'SK_PENGANGKATAN', docLabel: 'SK Pengangkatan', requiredFor: ['PNS', 'PPPK', 'PPPK_PW', 'BLUD'] },
  { docType: 'PERJANJIAN_KERJA', docLabel: 'Perjanjian Kerja yang Masih Berlaku', requiredFor: ['PPPK', 'PPPK_PW', 'BLUD', 'MITRA_KERJA'] },
  { docType: 'RIWAYAT_JABATAN', docLabel: 'Riwayat Jabatan', requiredFor: ['PNS', 'PPPK', 'PPPK_PW'] },
  { docType: 'PANGKAT_GOLONGAN', docLabel: 'SK Pangkat / Golongan', requiredFor: ['PNS'] },
  { docType: 'DOKUMEN_LAINNYA', docLabel: 'Dokumen Administrasi Kepegawaian Lainnya', requiredFor: [] },
] as const;

export const INTEGRITY_COMMITMENTS = [
  'Menaati peraturan perundang-undangan dan ketentuan internal RSUD Cicalengka.',
  'Menjunjung tinggi kejujuran, integritas, profesionalisme, dan tanggung jawab dalam bertugas.',
  'Tidak melakukan korupsi, kolusi, nepotisme, pungutan liar, dan penyalahgunaan wewenang.',
  'Menjaga kerahasiaan data dan informasi pasien serta rumah sakit sesuai ketentuan hukum.',
  'Mematuhi ketentuan jam kerja, jadwal dinas, dan disiplin pegawai.',
  'Melaksanakan tugas sesuai uraian jabatan dan target kinerja yang ditetapkan.',
  'Mematuhi Standar Operasional Prosedur (SOP) dan standar pelayanan rumah sakit.',
  'Mengutamakan keselamatan pasien (patient safety) dan kepuasan masyarakat.',
  'Menjaga etika profesi, etika pelayanan, serta nama baik RSUD Cicalengka.',
  'Bersedia mengikuti evaluasi kinerja, assessment kompetensi, dan pembinaan sesuai ketentuan.',
] as const;

export const RECOMMENDATION_CATEGORIES = [
  'Mempertahankan kinerja',
  'Pembinaan kedisiplinan',
  'Peningkatan kompetensi',
  'Pelatihan teknis',
  'Pelatihan manajerial',
  'Pembinaan etika dan perilaku kerja',
  'Evaluasi beban kerja',
  'Penyesuaian penempatan',
  'Evaluasi kebutuhan tenaga',
  'Evaluasi lanjutan oleh manajemen',
] as const;

export const PERFORMANCE_2026_STATUSES = [
  'Belum Diisi',
  'Dalam Proses',
  'Sudah Diisi',
  'Sudah Dinilai',
  'Sudah Final',
  'Sudah Diserahkan',
  'Terverifikasi',
] as const;

export const QUALITY_INDICATORS_SEED = [
  {
    code: 'IM-KEP-01',
    name: 'Ketepatan Waktu Pengusulan Kenaikan Pangkat',
    targetPercentage: 100,
    targetOperator: 'EQ_100',
    numeratorDesc: 'Jumlah pegawai yang memenuhi persyaratan kenaikan pangkat dan usulannya disampaikan tepat waktu.',
    denominatorDesc: 'Jumlah seluruh pegawai yang memenuhi persyaratan kenaikan pangkat pada periode pengukuran.',
    collectionPeriod: 'Setiap periode pengusulan kenaikan pangkat',
    picName: 'Kepala Subbagian Umum & Kepegawaian',
  },
  {
    code: 'IM-KEP-02',
    name: 'Ketepatan Waktu Pengurusan Kenaikan Gaji Berkala',
    targetPercentage: 100,
    targetOperator: 'EQ_100',
    numeratorDesc: 'Jumlah pegawai yang memenuhi persyaratan kenaikan gaji berkala dan diproses tepat waktu.',
    denominatorDesc: 'Jumlah seluruh pegawai yang memenuhi persyaratan kenaikan gaji berkala pada periode pengukuran.',
    collectionPeriod: 'Bulanan atau sesuai periode kenaikan gaji berkala',
    picName: 'Pengelola Administrasi Kepegawaian',
  },
  {
    code: 'IM-KEP-03',
    name: 'Pegawai yang Mendapat Pelatihan Minimal 20 Jam per Tahun',
    targetPercentage: 60,
    targetOperator: 'GTE_60',
    numeratorDesc: 'Jumlah pegawai yang mengikuti pelatihan dengan total minimal 20 jam dalam satu tahun.',
    denominatorDesc: 'Jumlah seluruh pegawai yang menjadi sasaran pengukuran pada tahun berjalan.',
    collectionPeriod: 'Tahunan / Monitoring Triwulanan (Otomatis dari Sertifikat Pelatihan)',
    picName: 'Koordinator Pengembangan SDM & Diklat',
  },
  {
    code: 'IM-KEP-04',
    name: 'Ketepatan Waktu Rekapitulasi TPP',
    targetPercentage: 100,
    targetOperator: 'EQ_100',
    numeratorDesc: 'Jumlah rekapitulasi TPP yang diselesaikan dan diserahkan tepat waktu.',
    denominatorDesc: 'Jumlah seluruh rekapitulasi TPP yang wajib diselesaikan pada periode pengukuran.',
    collectionPeriod: 'Bulanan',
    picName: 'Petugas Pengelola TPP & Absensi',
  },
] as const;

export function classifyScoreCategory(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  if (rounded >= 90) return 'Sangat Baik';
  if (rounded >= 76) return 'Baik';
  if (rounded >= 61) return 'Cukup';
  if (rounded >= 51) return 'Kurang';
  return 'Sangat Kurang';
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function getRequiredDocTypesForEmployee(
  employmentStatus: string,
  professionGroup: string,
): Array<{ docType: string; docLabel: string; isRequired: boolean }> {
  const isClinical = [
    'Tenaga Medis',
    'Tenaga Keperawatan',
    'Tenaga Kebidanan',
    'Tenaga Kesehatan Lainnya',
  ].includes(professionGroup);

  return DOCUMENT_TYPES.map((d) => {
    let required = (d.requiredFor as readonly string[]).includes(employmentStatus);
    if (isClinical && (d.docType === 'STR' || d.docType === 'SIP')) {
      required = true;
    }
    return {
      docType: d.docType,
      docLabel: d.docLabel,
      isRequired: required,
    };
  });
}
