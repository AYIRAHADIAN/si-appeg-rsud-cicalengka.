import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  assessmentIndicators,
  assessmentInstruments,
  assessmentPeriods,
  assessmentResults,
  assessmentScores,
  assessmentSessions,
  auditLogs,
  competencyAssessments,
  competencyBank,
  employeeDocuments,
  employees,
  followUpActions,
  integrityPledges,
  organizationalUnits,
  performanceRecords,
  positions,
  qualityIndicatorRecords,
  qualityIndicators,
  recommendations,
  roles,
  trainingRecords,
} from './schema.ts';
import {
  ASSESSMENT_ASPECTS,
  QUALITY_INDICATORS_SEED,
  ROLE_DEFINITIONS,
  classifyScoreCategory,
  getRequiredDocTypesForEmployee,
  round2,
} from '../lib/domain-constants.ts';

export async function ensureReferenceData() {
  // 1. Seed / sync Roles
  for (const r of ROLE_DEFINITIONS) {
    await db
      .insert(roles)
      .values({
        code: r.code,
        name: r.name,
        description: r.description,
        permissions: [...r.permissions],
      })
      .onConflictDoUpdate({
        target: roles.code,
        set: {
          name: r.name,
          description: r.description,
          permissions: [...r.permissions],
        },
      });
  }

  // 2. Seed Quality Indicators (4 Indikator Mutu 2027)
  for (const qi of QUALITY_INDICATORS_SEED) {
    await db
      .insert(qualityIndicators)
      .values({
        code: qi.code,
        name: qi.name,
        targetPercentage: qi.targetPercentage,
        targetOperator: qi.targetOperator,
        numeratorDesc: qi.numeratorDesc,
        denominatorDesc: qi.denominatorDesc,
        collectionPeriod: qi.collectionPeriod,
        picName: qi.picName,
      })
      .onConflictDoNothing({ target: qualityIndicators.code });
  }

  // 3. Seed default app_settings if absent
  const existingMode = await db.select().from(appSettings).where(eq(appSettings.key, 'data_mode')).limit(1);
  if (existingMode.length === 0) {
    await db.insert(appSettings).values({
      key: 'data_mode',
      value: { mode: 'demo' },
    });
  }

  const existingReportTpl = await db.select().from(appSettings).where(eq(appSettings.key, 'report_template')).limit(1);
  if (existingReportTpl.length === 0) {
    await db.insert(appSettings).values({
      key: 'report_template',
      value: {
        headerTop: 'PEMERINTAH KABUPATEN BANDUNG',
        headerMain: 'RUMAH SAKIT UMUM DAERAH CICALENGKA',
        headerAddress: 'Jl. Haji Darham No. 35, Tenjolaya, Kec. Cicalengka, Kabupaten Bandung, Jawa Barat 40395',
        circularNumber: '800/SE-RSUD/XII/2026',
        circularDate: '14 Desember 2026',
        directorName: 'dr. Hj. Yani Sumpena, M.K.M.',
        directorNip: 'NIP. 19720512 200212 2 004',
        hrHeadName: 'H. Dedi Kurniawan, S.Sos., M.Si.',
        hrHeadNip: 'NIP. 19780817 200501 1 009',
      },
    });
  }

  // 4. Ensure Production Assessment Period 2027 exists
  const prodPeriods = await db
    .select()
    .from(assessmentPeriods)
    .where(eq(assessmentPeriods.isDemo, false))
    .limit(1);

  if (prodPeriods.length === 0) {
    await seedPeriodAndInstruments(false);
  }

  // 5. Seed Competency Bank (shared reference per profession group)
  const existingBank = await db.select({ cnt: sql<number>`count(*)::int` }).from(competencyBank);
  if ((existingBank[0]?.cnt ?? 0) === 0) {
    await seedCompetencyBank();
  }
}

async function seedPeriodAndInstruments(isDemo: boolean): Promise<number> {
  const defaultWeights: Record<string, number> = {
    '1': 14.29,
    '2': 14.29,
    '3': 14.29,
    '4': 14.29,
    '5': 14.28,
    '6': 14.28,
    '7': 14.28,
  };

  const [period] = await db
    .insert(assessmentPeriods)
    .values({
      year: 2027,
      title: isDemo
        ? 'Assessment Tahunan Pegawai Tahun 2027 (Data Uji Coba / Demo)'
        : 'Assessment Tahunan Pegawai RSUD Cicalengka Tahun 2027',
      circularNumber: '800/SE-RSUD/XII/2026',
      circularDate: '2026-12-14',
      scheduleNote: 'Minggu kedua Januari 2027',
      status: 'AKTIF',
      aspectWeights: defaultWeights,
      selfAssessmentEnabled: true,
      isDemo,
    })
    .returning();

  for (const asp of ASSESSMENT_ASPECTS) {
    const [inst] = await db
      .insert(assessmentInstruments)
      .values({
        periodId: period.id,
        aspectNumber: asp.aspectNumber,
        aspectName: asp.aspectName,
        description: asp.description,
        weight: defaultWeights[String(asp.aspectNumber)] ?? 14.29,
        isApproved: true,
        sortOrder: asp.aspectNumber,
        isDemo,
      })
      .returning();

    for (let idx = 0; idx < asp.indicators.length; idx++) {
      await db.insert(assessmentIndicators).values({
        instrumentId: inst.id,
        aspectNumber: asp.aspectNumber,
        indicatorNumber: idx + 1,
        indicatorText: asp.indicators[idx],
        maxScore: 100,
        sortOrder: idx + 1,
        isDemo,
      });
    }
  }

  return period.id;
}

async function seedCompetencyBank() {
  const bankItems = [
    // 1. Jabatan Struktural / Manajerial
    {
      professionGroup: 'Jabatan Struktural / Manajerial',
      competencyType: 'Manajerial',
      code: 'KOM-STR-01',
      title: 'Perencanaan Program & Anggaran BLUD',
      indicatorText: 'Mampu menyusun rencana kerja unit berbasis indikator mutu dan efisiensi anggaran BLUD.',
      targetLevel: 85,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    {
      professionGroup: 'Jabatan Struktural / Manajerial',
      competencyType: 'Perilaku',
      code: 'KOM-STR-02',
      title: 'Kepemimpinan & Pengambilan Keputusan Klinis/Manajerial',
      indicatorText: 'Mengambil keputusan taktis lintas instalasi dengan memprioritaskan keselamatan pasien.',
      targetLevel: 85,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    // 2. Tenaga Medis
    {
      professionGroup: 'Tenaga Medis',
      competencyType: 'Teknis',
      code: 'KOM-MED-01',
      title: 'Kepatuhan Clinical Pathway & Panduan Praktik Klinis (PPK)',
      indicatorText: 'Menegakkan diagnosis dan terapi sesuai PPK serta mendokumentasikan CPPT secara lengkap < 24 jam.',
      targetLevel: 90,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    {
      professionGroup: 'Tenaga Medis',
      competencyType: 'Soal Pengetahuan',
      code: 'KOM-MED-02',
      title: 'Keselamatan Pasien (6 Sasaran Keselamatan Pasien)',
      indicatorText: 'Sasaran keselamatan pasien terkait verifikasi tepat lokasi, tepat prosedur, dan tepat pasien operasi merupakan SKP nomor berapa?',
      targetLevel: 85,
      questionOptions: ['SKP 1', 'SKP 2', 'SKP 4', 'SKP 6'],
      correctAnswerIndex: 2,
    },
    // 3. Tenaga Keperawatan
    {
      professionGroup: 'Tenaga Keperawatan',
      competencyType: 'Teknis',
      code: 'KOM-KEP-01',
      title: 'Asuhan Keperawatan & Triase Gawat Darurat / Rawat Inap',
      indicatorText: 'Melakukan pengkajian awal keperawatan, EWS (Early Warning Score), dan pemberian obat prinsip 7 Benar.',
      targetLevel: 85,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    {
      professionGroup: 'Tenaga Keperawatan',
      competencyType: 'Soal Pengetahuan',
      code: 'KOM-KEP-02',
      title: 'Pencegahan dan Pengendalian Infeksi (PPI)',
      indicatorText: 'Manakah momen cuci tangan WHO yang dilakukan tepat sebelum tindakan aseptik?',
      targetLevel: 85,
      questionOptions: ['Momen 1', 'Momen 2', 'Momen 3', 'Momen 5'],
      correctAnswerIndex: 1,
    },
    // 4. Tenaga Kebidanan
    {
      professionGroup: 'Tenaga Kebidanan',
      competencyType: 'Teknis',
      code: 'KOM-BID-01',
      title: 'Asuhan Persalinan Normal & Kegawatdaruratan Maternal Neonatal (PONEK)',
      indicatorText: 'Mampu melakukan pemantauan partograf dan tatalaksana awal perdarahan pascasalin.',
      targetLevel: 85,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    // 5. Tenaga Kesehatan Lainnya
    {
      professionGroup: 'Tenaga Kesehatan Lainnya',
      competencyType: 'Teknis',
      code: 'KOM-NKL-01',
      title: 'Ketepatan Pelayanan Penunjang Klinis (Farmasi / Lab / Radiologi / Gizi)',
      indicatorText: 'Menjamin akurasi verifikasi sampel/resep, pelabelan High Alert Medication, dan waktu tunggu layanan.',
      targetLevel: 85,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    // 6. Tenaga Administrasi
    {
      professionGroup: 'Tenaga Administrasi',
      competencyType: 'Teknis',
      code: 'KOM-ADM-01',
      title: 'Tata Kelola Administrasi Kepegawaian, SIMRS & Rekam Medis',
      indicatorText: 'Mengelola surat dinas, arsip elektronik, SIMRS, dan ketepatan pelaporan administrasi berkala.',
      targetLevel: 80,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    // 7. Tenaga Penunjang
    {
      professionGroup: 'Tenaga Penunjang',
      competencyType: 'Teknis',
      code: 'KOM-PNJ-01',
      title: 'Pengelolaan Logistik, CSSD, Laundry & Sanitasi Rumah Sakit',
      indicatorText: 'Menjalankan sterilisasi alat medis, pengelolaan limbah B3 medis, dan K3 rumah sakit sesuai standar.',
      targetLevel: 80,
      questionOptions: [],
      correctAnswerIndex: null,
    },
    // 8. Tenaga Teknis dan Operasional
    {
      professionGroup: 'Tenaga Teknis dan Operasional',
      competencyType: 'Teknis',
      code: 'KOM-OPS-01',
      title: 'Pemeliharaan Sarana Prasarana, IPSRS, IT & Keamanan RS',
      indicatorText: 'Melakukan pemeliharaan preventif alat kesehatan/utilitas listrik/jaringan SIMRS dan respons cepat gangguan.',
      targetLevel: 80,
      questionOptions: [],
      correctAnswerIndex: null,
    },
  ];

  for (const item of bankItems) {
    await db.insert(competencyBank).values({
      ...item,
      isDemo: false,
    });
  }
}

export async function ensureDemoDataSeeded() {
  await ensureReferenceData();

  const existingDemoEmp = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(employees)
    .where(eq(employees.isDemo, true));

  if ((existingDemoEmp[0]?.cnt ?? 0) > 0) {
    return;
  }

  const demoPeriodId = await seedPeriodAndInstruments(true);

  // Units (Demo)
  const unitsPayload = [
    { code: 'UNIT-KEP', name: 'Subbagian Umum dan Kepegawaian', category: 'Bagian', parentDivision: 'Bagian Tata Usaha', headName: 'H. Dedi Kurniawan, S.Sos., M.Si.', headTitle: 'Kepala Subbagian Umum & Kepegawaian' },
    { code: 'INST-IGD', name: 'Instalasi Gawat Darurat (IGD)', category: 'Instalasi', parentDivision: 'Bidang Pelayanan Medis', headName: 'dr. Hendra Wijaya, Sp.EM', headTitle: 'Kepala Instalasi Gawat Darurat' },
    { code: 'RUANG-MELATI', name: 'Ruang Rawat Inap Melati', category: 'Ruangan', parentDivision: 'Bidang Keperawatan', headName: 'Ns. Siti Rahmawati, S.Kep.', headTitle: 'Kepala Ruang Melati' },
    { code: 'RUANG-VK', name: 'Ruang Kebidanan & PONEK', category: 'Ruangan', parentDivision: 'Bidang Keperawatan', headName: 'Bd. Ratna Sari, S.Tr.Keb.', headTitle: 'Koordinator Ruang Kebidanan' },
    { code: 'INST-FARMASI', name: 'Instalasi Farmasi', category: 'Instalasi', parentDivision: 'Bidang Penunjang Medis', headName: 'apt. Rizky Pratama, M.Farm.', headTitle: 'Kepala Instalasi Farmasi' },
    { code: 'INST-LAB', name: 'Instalasi Laboratorium Klinik', category: 'Instalasi', parentDivision: 'Bidang Penunjang Medis', headName: 'dr. Maya Puspita, Sp.PK', headTitle: 'Kepala Instalasi Laboratorium' },
    { code: 'UNIT-IT', name: 'Instalasi SIMRS & IPSRS', category: 'Instalasi', parentDivision: 'Bagian Tata Usaha', headName: 'Asep Saepulloh, S.Kom.', headTitle: 'Koordinator SIMRS & IPSRS' },
  ];

  const insertedUnits: Array<{ id: number; code: string; name: string; parentDivision: string; headName: string; headTitle: string }> = [];
  for (const u of unitsPayload) {
    const existingUnit = await db.select().from(organizationalUnits).where(eq(organizationalUnits.code, u.code)).limit(1);
    if (existingUnit[0]) {
      insertedUnits.push(existingUnit[0]);
    } else {
      const [created] = await db.insert(organizationalUnits).values({ ...u, isDemo: true }).returning();
      insertedUnits.push(created);
    }
  }

  // Positions (Demo)
  const positionsPayload = [
    { code: 'JAB-KABAG', title: 'Kepala Subbagian Umum & Kepegawaian', professionGroup: 'Jabatan Struktural / Manajerial', positionType: 'Struktural', requiredCompetencies: ['Manajemen SDM RS', 'Tata Kelola BLUD', 'Regulasi ASN'] },
    { code: 'JAB-DOKTER', title: 'Dokter Umum / Spesialis', professionGroup: 'Tenaga Medis', positionType: 'Fungsional', requiredCompetencies: ['Clinical Pathway', 'Patient Safety', 'ATLS/ACLS'] },
    { code: 'JAB-PERAWAT', title: 'Perawat Ahli Pertama / Terampil', professionGroup: 'Tenaga Keperawatan', positionType: 'Fungsional', requiredCompetencies: ['Asuhan Keperawatan', 'BTCLS', 'PPI & K3RS'] },
    { code: 'JAB-BIDAN', title: 'Bidan Terampil / Ahli', professionGroup: 'Tenaga Kebidanan', positionType: 'Fungsional', requiredCompetencies: ['APN & PONEK', 'Partograf', 'Keselamatan Ibu & Bayi'] },
    { code: 'JAB-APOTEKER', title: 'Apoteker / Tenaga Teknis Kefarmasian', professionGroup: 'Tenaga Kesehatan Lainnya', positionType: 'Fungsional', requiredCompetencies: ['Dispensing Steril', 'High Alert Medication', 'PIO'] },
    { code: 'JAB-ATLM', title: 'Ahli Teknologi Laboratorium Medik', professionGroup: 'Tenaga Kesehatan Lainnya', positionType: 'Fungsional', requiredCompetencies: ['Flebotomi', 'Pemantapan Mutu Internal', 'Biosafety'] },
    { code: 'JAB-ADM', title: 'Pengadministrasi Kepegawaian / Keuangan', professionGroup: 'Tenaga Administrasi', positionType: 'Pelaksana', requiredCompetencies: ['SASIKAP & e-Kinerja', 'Pengarsipan Digital', 'Microsoft Excel'] },
    { code: 'JAB-PENUNJANG', title: 'Petugas Sterilisasi CSSD / Pramusaji', professionGroup: 'Tenaga Penunjang', positionType: 'Pelaksana', requiredCompetencies: ['Sterilisasi Autoclave', 'Limbah B3', 'K3RS'] },
    { code: 'JAB-TEKNIS', title: 'Pranata Komputer / Teknisi IPSRS', professionGroup: 'Tenaga Teknis dan Operasional', positionType: 'Pelaksana', requiredCompetencies: ['SIMRS & Jaringan', 'Kalibrasi Alkes', 'Troubleshooting Utilitas'] },
  ];

  const insertedPositions: Array<{ id: number; code: string; title: string; professionGroup: string; positionType: string }> = [];
  for (const p of positionsPayload) {
    const existingPos = await db.select().from(positions).where(eq(positions.code, p.code)).limit(1);
    if (existingPos[0]) {
      insertedPositions.push(existingPos[0]);
    } else {
      const [created] = await db.insert(positions).values({ ...p, isDemo: true }).returning();
      insertedPositions.push(created);
    }
  }

  const unitByCode = Object.fromEntries(insertedUnits.map((u) => [u.code, u]));
  const posByCode = Object.fromEntries(insertedPositions.map((p) => [p.code, p]));

  // 12 Demo Employees across all 5 employment statuses and 8 profession groups
  const demoEmployeesData = [
    {
      nik: '3204251205880001',
      nipNrp: '198805122014031002',
      fullNameWithTitle: 'dr. Hendra Wijaya, Sp.EM [DEMO]',
      birthPlace: 'Bandung',
      birthDate: '1988-05-12',
      gender: 'Laki-laki',
      lastEducation: 'Sp-1',
      educationMajor: 'Kedokteran Emergensi',
      posCode: 'JAB-DOKTER',
      rankGrade: 'Penata Tk.I / III.d',
      employmentStatus: 'PNS',
      unitCode: 'INST-IGD',
      startWorkDate: '2014-03-01',
      tenureMonths: 153,
      contractNumber: '-',
      contractStartDate: '',
      contractEndDate: '',
      supervisorName: 'dr. Hj. Yani Sumpena, M.K.M.',
      supervisorPosition: 'Direktur RSUD Cicalengka',
      maritalStatus: 'Kawin',
      childrenCount: 2,
      scoreTarget: 92.5,
      trainingHours: 28,
      pledgeSigned: true,
      docsCompleteRatio: 1,
    },
    {
      nik: '3204254408910002',
      nipNrp: '199108042022212011',
      fullNameWithTitle: 'Ns. Siti Rahmawati, S.Kep. [DEMO]',
      birthPlace: 'Garut',
      birthDate: '1991-08-04',
      gender: 'Perempuan',
      lastEducation: 'Profesi Ners',
      educationMajor: 'Keperawatan',
      posCode: 'JAB-PERAWAT',
      rankGrade: 'IX / Ahli Pertama',
      employmentStatus: 'PPPK',
      unitCode: 'RUANG-MELATI',
      startWorkDate: '2022-04-01',
      tenureMonths: 56,
      contractNumber: '810/PPPK/2022/041',
      contractStartDate: '2022-04-01',
      contractEndDate: '2027-03-31',
      supervisorName: 'Hj. Nining Suryani, S.Kep., M.Kep.',
      supervisorPosition: 'Kepala Bidang Keperawatan',
      maritalStatus: 'Kawin',
      childrenCount: 1,
      scoreTarget: 86.2,
      trainingHours: 24,
      pledgeSigned: true,
      docsCompleteRatio: 0.9,
    },
    {
      nik: '3204255502950003',
      nipNrp: '199502152024212008',
      fullNameWithTitle: 'Bd. Ratna Sari, S.Tr.Keb. [DEMO]',
      birthPlace: 'Sumedang',
      birthDate: '1995-02-15',
      gender: 'Perempuan',
      lastEducation: 'D-IV',
      educationMajor: 'Kebidanan',
      posCode: 'JAB-BIDAN',
      rankGrade: 'VII / Terampil',
      employmentStatus: 'PPPK_PW',
      unitCode: 'RUANG-VK',
      startWorkDate: '2024-01-02',
      tenureMonths: 35,
      contractNumber: '814/PPPK-PW/2024/112',
      contractStartDate: '2024-01-02',
      contractEndDate: '2027-12-31',
      supervisorName: 'Hj. Nining Suryani, S.Kep., M.Kep.',
      supervisorPosition: 'Kepala Bidang Keperawatan',
      maritalStatus: 'Kawin',
      childrenCount: 1,
      scoreTarget: 82.4,
      trainingHours: 20,
      pledgeSigned: true,
      docsCompleteRatio: 0.85,
    },
    {
      nik: '3204251907940004',
      nipNrp: 'BLUD-2021-0194',
      fullNameWithTitle: 'apt. Rizky Pratama, M.Farm. [DEMO]',
      birthPlace: 'Cimahi',
      birthDate: '1994-07-19',
      gender: 'Laki-laki',
      lastEducation: 'S2',
      educationMajor: 'Farmasi Klinis',
      posCode: 'JAB-APOTEKER',
      rankGrade: '-',
      employmentStatus: 'BLUD',
      unitCode: 'INST-FARMASI',
      startWorkDate: '2021-02-01',
      tenureMonths: 70,
      contractNumber: '445/PK-BLUD/RSUD/2026/018',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-12-31',
      supervisorName: 'dr. Ahmad Fauzi, M.Kes.',
      supervisorPosition: 'Kepala Bidang Penunjang Medis',
      maritalStatus: 'Belum Kawin',
      childrenCount: 0,
      scoreTarget: 91.0,
      trainingHours: 32,
      pledgeSigned: true,
      docsCompleteRatio: 1,
    },
    {
      nik: '3204256103960005',
      nipNrp: 'BLUD-2023-0287',
      fullNameWithTitle: 'Nadia Putri Lestari, A.Md.AK [DEMO]',
      birthPlace: 'Bandung',
      birthDate: '1996-03-21',
      gender: 'Perempuan',
      lastEducation: 'D-III',
      educationMajor: 'Analis Kesehatan',
      posCode: 'JAB-ATLM',
      rankGrade: '-',
      employmentStatus: 'BLUD',
      unitCode: 'INST-LAB',
      startWorkDate: '2023-05-01',
      tenureMonths: 43,
      contractNumber: '445/PK-BLUD/RSUD/2026/077',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-12-31',
      supervisorName: 'dr. Maya Puspita, Sp.PK',
      supervisorPosition: 'Kepala Instalasi Laboratorium',
      maritalStatus: 'Belum Kawin',
      childrenCount: 0,
      scoreTarget: 78.5,
      trainingHours: 16,
      pledgeSigned: false,
      docsCompleteRatio: 0.7,
    },
    {
      nik: '3204251011890006',
      nipNrp: '198911102019031005',
      fullNameWithTitle: 'Asep Saepulloh, S.Kom. [DEMO]',
      birthPlace: 'Bandung',
      birthDate: '1989-11-10',
      gender: 'Laki-laki',
      lastEducation: 'S1',
      educationMajor: 'Teknik Informatika',
      posCode: 'JAB-TEKNIS',
      rankGrade: 'Penata Muda Tk.I / III.b',
      employmentStatus: 'PNS',
      unitCode: 'UNIT-IT',
      startWorkDate: '2019-03-01',
      tenureMonths: 93,
      contractNumber: '-',
      contractStartDate: '',
      contractEndDate: '',
      supervisorName: 'H. Dedi Kurniawan, S.Sos., M.Si.',
      supervisorPosition: 'Kepala Subbagian Umum & Kepegawaian',
      maritalStatus: 'Kawin',
      childrenCount: 2,
      scoreTarget: 88.6,
      trainingHours: 22,
      pledgeSigned: true,
      docsCompleteRatio: 1,
    },
    {
      nik: '3204252304970007',
      nipNrp: 'BLUD-2024-0312',
      fullNameWithTitle: 'Rendi Gunawan, S.E. [DEMO]',
      birthPlace: 'Bandung',
      birthDate: '1997-04-23',
      gender: 'Laki-laki',
      lastEducation: 'S1',
      educationMajor: 'Manajemen',
      posCode: 'JAB-ADM',
      rankGrade: '-',
      employmentStatus: 'BLUD',
      unitCode: 'UNIT-KEP',
      startWorkDate: '2024-02-01',
      tenureMonths: 34,
      contractNumber: '445/PK-BLUD/RSUD/2026/104',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-12-31',
      supervisorName: 'H. Dedi Kurniawan, S.Sos., M.Si.',
      supervisorPosition: 'Kepala Subbagian Umum & Kepegawaian',
      maritalStatus: 'Belum Kawin',
      childrenCount: 0,
      scoreTarget: 69.4,
      trainingHours: 12,
      pledgeSigned: false,
      docsCompleteRatio: 0.65,
    },
    {
      nik: '3204250809980008',
      nipNrp: 'MITRA-2025-0041',
      fullNameWithTitle: 'Dian Permata, A.Md.Kep. [DEMO]',
      birthPlace: 'Majalaya',
      birthDate: '1998-09-08',
      gender: 'Perempuan',
      lastEducation: 'D-III',
      educationMajor: 'Keperawatan',
      posCode: 'JAB-PERAWAT',
      rankGrade: '-',
      employmentStatus: 'MITRA_KERJA',
      unitCode: 'INST-IGD',
      startWorkDate: '2025-01-02',
      tenureMonths: 23,
      contractNumber: '445/SPK-MITRA/2026/022',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-12-31',
      supervisorName: 'dr. Hendra Wijaya, Sp.EM',
      supervisorPosition: 'Kepala Instalasi Gawat Darurat',
      maritalStatus: 'Belum Kawin',
      childrenCount: 0,
      scoreTarget: 58.2,
      trainingHours: 8,
      pledgeSigned: false,
      docsCompleteRatio: 0.55,
    },
    {
      nik: '3204251406930009',
      nipNrp: 'BLUD-2022-0155',
      fullNameWithTitle: 'Yusuf Hidayat [DEMO]',
      birthPlace: 'Cicalengka',
      birthDate: '1993-06-14',
      gender: 'Laki-laki',
      lastEducation: 'SMA/SMK',
      educationMajor: 'Teknik Mesin',
      posCode: 'JAB-PENUNJANG',
      rankGrade: '-',
      employmentStatus: 'BLUD',
      unitCode: 'RUANG-MELATI',
      startWorkDate: '2022-06-01',
      tenureMonths: 54,
      contractNumber: '445/PK-BLUD/RSUD/2026/053',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-12-31',
      supervisorName: 'Ns. Siti Rahmawati, S.Kep.',
      supervisorPosition: 'Kepala Ruang Melati',
      maritalStatus: 'Kawin',
      childrenCount: 1,
      scoreTarget: 49.5,
      trainingHours: 4,
      pledgeSigned: false,
      docsCompleteRatio: 0.5,
    },
    {
      nik: '3204251708780010',
      nipNrp: '197808172005011009',
      fullNameWithTitle: 'H. Dedi Kurniawan, S.Sos., M.Si. [DEMO]',
      birthPlace: 'Bandung',
      birthDate: '1978-08-17',
      gender: 'Laki-laki',
      lastEducation: 'S2',
      educationMajor: 'Administrasi Publik',
      posCode: 'JAB-KABAG',
      rankGrade: 'Pembina / IV.a',
      employmentStatus: 'PNS',
      unitCode: 'UNIT-KEP',
      startWorkDate: '2005-01-01',
      tenureMonths: 263,
      contractNumber: '-',
      contractStartDate: '',
      contractEndDate: '',
      supervisorName: 'dr. Hj. Yani Sumpena, M.K.M.',
      supervisorPosition: 'Direktur RSUD Cicalengka',
      maritalStatus: 'Kawin',
      childrenCount: 3,
      scoreTarget: 94.1,
      trainingHours: 36,
      pledgeSigned: true,
      docsCompleteRatio: 1,
    },
  ];

  const periodIndicators = await db
    .select()
    .from(assessmentIndicators)
    .where(eq(assessmentIndicators.isDemo, true));

  const demoEmpIds: number[] = [];

  for (let i = 0; i < demoEmployeesData.length; i++) {
    const item = demoEmployeesData[i];
    const unit = unitByCode[item.unitCode];
    const pos = posByCode[item.posCode];

    const [emp] = await db
      .insert(employees)
      .values({
        nik: item.nik,
        nipNrp: item.nipNrp,
        fullNameWithTitle: item.fullNameWithTitle,
        birthPlace: item.birthPlace,
        birthDate: item.birthDate,
        gender: item.gender,
        lastEducation: item.lastEducation,
        educationMajor: item.educationMajor,
        positionId: pos.id,
        positionTitle: pos.title,
        positionType: pos.positionType,
        professionGroup: pos.professionGroup,
        rankGrade: item.rankGrade,
        employmentStatus: item.employmentStatus,
        unitId: unit.id,
        unitName: unit.name,
        divisionName: unit.parentDivision,
        startWorkDate: item.startWorkDate,
        tenureMonths: item.tenureMonths,
        contractNumber: item.contractNumber,
        contractStartDate: item.contractStartDate,
        contractEndDate: item.contractEndDate,
        supervisorName: item.supervisorName,
        supervisorPosition: item.supervisorPosition,
        maritalStatus: item.maritalStatus,
        childrenCount: item.childrenCount,
        isActive: true,
        isDemo: true,
      })
      .returning();

    demoEmpIds.push(emp.id);

    // Documents (18 items per employee)
    const reqDocs = getRequiredDocTypesForEmployee(item.employmentStatus, pos.professionGroup);
    const totalToComplete = Math.round(reqDocs.length * item.docsCompleteRatio);
    for (let dIdx = 0; dIdx < reqDocs.length; dIdx++) {
      const docDef = reqDocs[dIdx];
      let status = 'BELUM_LENGKAP';
      let fileName = '';
      if (dIdx < totalToComplete) {
        status = dIdx % 5 === 4 && item.docsCompleteRatio < 1 ? 'MENUNGGU_VERIFIKASI' : 'TERVERIFIKASI';
        fileName = `${docDef.docType.toLowerCase()}_${emp.nipNrp}.pdf`;
      }
      await db.insert(employeeDocuments).values({
        employeeId: emp.id,
        docType: docDef.docType,
        docLabel: docDef.docLabel,
        isRequired: docDef.isRequired,
        fileName,
        fileMime: fileName ? 'application/pdf' : '',
        fileSize: fileName ? 245760 : 0,
        status,
        deficiencyNote: status === 'BELUM_LENGKAP' && docDef.isRequired ? 'Wajib diunggah sebelum 10 Januari 2027' : '',
        uploadedAt: fileName ? new Date('2026-12-16T09:00:00Z') : null,
        verifiedBy: status === 'TERVERIFIKASI' ? 'H. Dedi Kurniawan, S.Sos., M.Si.' : '',
        verifiedAt: status === 'TERVERIFIKASI' ? new Date('2026-12-17T10:30:00Z') : null,
        history: fileName
          ? [{ date: '2026-12-16', action: 'Diunggah oleh pegawai', actor: emp.fullNameWithTitle }]
          : [],
        isDemo: true,
      });
    }

    // Training records (for Indikator Mutu 3 auto-calculation)
    if (item.trainingHours > 0) {
      await db.insert(trainingRecords).values({
        employeeId: emp.id,
        title:
          pos.professionGroup === 'Tenaga Medis' || pos.professionGroup === 'Tenaga Keperawatan'
            ? 'Pelatihan Keselamatan Pasien, PPI & Penanganan Kegawatdaruratan Terpadu'
            : 'Workshop Tata Kelola Pelayanan Publik, K3RS & Transformasi Digital RSUD',
        organizer: 'Diklat RSUD Cicalengka / Kemenkes RI',
        trainingType: 'Pelatihan',
        year: 2026,
        startDate: '2026-08-10',
        endDate: '2026-08-12',
        hours: item.trainingHours,
        certificateNumber: `CERT-RSUD-2026-${100 + i}`,
        fileName: `sertifikat_2026_${emp.id}.pdf`,
        verificationStatus: 'TERVERIFIKASI',
        verifiedBy: 'Unit Kepegawaian RSUD Cicalengka',
        isDemo: true,
      });
    }

    // Integrity Pledge 2027
    await db.insert(integrityPledges).values({
      periodId: demoPeriodId,
      employeeId: emp.id,
      year: 2027,
      commitmentsChecked: item.pledgeSigned ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1, 2, 3],
      signedAt: item.pledgeSigned ? '2026-12-16' : '',
      employeeSignatureData: item.pledgeSigned ? `Tertanda secara digital: ${item.fullNameWithTitle}` : '',
      officialName: item.supervisorName,
      officialTitle: item.supervisorPosition,
      status: item.pledgeSigned ? 'TERVERIFIKASI' : 'BELUM_TANDATANGAN',
      verifiedBy: item.pledgeSigned ? 'Unit Kepegawaian' : '',
      isDemo: true,
    });

    // 2026 Performance Record
    const isAsn = ['PNS', 'PPPK', 'PPPK_PW'].includes(item.employmentStatus);
    const isJf = pos.positionType === 'Fungsional' && item.employmentStatus === 'PNS';
    await db.insert(performanceRecords).values({
      employeeId: emp.id,
      year: 2026,
      isFunctionalPosition: isJf,
      sasikapStatus: isAsn ? (item.scoreTarget >= 80 ? 'Terverifikasi' : 'Sudah Diisi') : 'Tidak Berlaku',
      ekinerjaStatus: isAsn ? (item.scoreTarget >= 80 ? 'Terverifikasi' : 'Sudah Dinilai') : 'Sudah Dinilai',
      supervisorEvalStatus: item.scoreTarget >= 80 ? 'Sudah Dinilai' : 'Dalam Proses',
      finalizationStatus: item.scoreTarget >= 85 ? 'Sudah Final' : 'Dalam Proses',
      printoutStatus: item.scoreTarget >= 85 ? 'Sudah Diserahkan' : 'Belum Diisi',
      submissionStatus: item.scoreTarget >= 85 ? 'Terverifikasi' : 'Belum Diisi',
      skumUpdateStatus: ['PNS', 'PPPK'].includes(item.employmentStatus) ? 'Sudah Diisi' : 'Tidak Berlaku',
      skumPrintStatus: ['PNS', 'PPPK'].includes(item.employmentStatus) ? 'Sudah Diserahkan' : 'Tidak Berlaku',
      skumCompleteStatus: ['PNS', 'PPPK'].includes(item.employmentStatus) ? 'Terverifikasi' : 'Tidak Berlaku',
      jfSkAppointment: isJf ? 'Terverifikasi' : 'Tidak Berlaku',
      jfSkPromotion: isJf ? 'Sudah Diserahkan' : 'Tidak Berlaku',
      jfLastPak: isJf ? 'Terverifikasi' : 'Tidak Berlaku',
      jfPerformanceDoc: isJf ? 'Terverifikasi' : 'Tidak Berlaku',
      jfCreditConversion: isJf ? 'Sudah Final' : 'Tidak Berlaku',
      jfOtherDocs: isJf ? 'Terverifikasi' : 'Tidak Berlaku',
      pakValue: isJf ? 112.5 : 0,
      predicate2026: item.scoreTarget >= 85 ? 'Sangat Baik' : item.scoreTarget >= 70 ? 'Baik' : 'Butuh Perbaikan',
      overallStatus: item.scoreTarget >= 85 ? 'Terverifikasi' : item.scoreTarget >= 70 ? 'Sudah Dinilai' : 'Dalam Proses',
      notes: isAsn ? 'Sinkronisasi SASIKAP dan e-Kinerja BKN periode 2026.' : 'Evaluasi kinerja tahunan pegawai non-ASN.',
      verifiedBy: item.scoreTarget >= 85 ? 'Unit Kepegawaian' : '',
      isDemo: true,
    });

    // Assessment Session + Scores + Results (create sessions for first 9 employees, leave #9/#10 or #8 partially unassessed to show realistic progress)
    if (i < 9) {
      const status =
        i < 5 ? 'DISAHKAN' : i < 7 ? 'TERVERIFIKASI' : i === 7 ? 'MENUNGGU_VERIFIKASI' : 'PERLU_PERBAIKAN';

      const [session] = await db
        .insert(assessmentSessions)
        .values({
          periodId: demoPeriodId,
          employeeId: emp.id,
          assessorName: item.supervisorName,
          assessorRole: 'KA_UNIT',
          sessionType: 'ATASAN',
          status,
          aspectNotes: {
            '1': 'Target kerja unit tercapai sesuai jadwal dinas.',
            '2': 'Menguasai kompetensi inti sesuai profesi.',
            '3': 'Kehadiran dan kepatuhan jadwal dimonitor.',
            '4': 'Mematuhi SOP, keselamatan pasien, K3, dan PPI.',
            '5': 'Menjaga etika profesi dan kerahasiaan pasien.',
            '6': 'Komunikasi lintas unit berjalan kondusif.',
            '7': 'Aktif mendukung mutu pelayanan RSUD Cicalengka.',
          },
          overallNote:
            item.scoreTarget >= 85
              ? 'Kinerja konsisten dan menjadi teladan di unit kerja.'
              : item.scoreTarget >= 70
                ? 'Kinerja baik, perlu peningkatan konsistensi pelatihan.'
                : 'Memerlukan pembinaan terstruktur pada kedisiplinan dan kompetensi teknis.',
          verifiedBy: ['TERVERIFIKASI', 'DISAHKAN'].includes(status) ? 'Kabag / Kabid Terkait' : '',
          verifiedAt: ['TERVERIFIKASI', 'DISAHKAN'].includes(status) ? new Date('2026-12-17T08:00:00Z') : null,
          approvedBy: status === 'DISAHKAN' ? 'dr. Hj. Yani Sumpena, M.K.M.' : '',
          approvedAt: status === 'DISAHKAN' ? new Date('2026-12-17T11:00:00Z') : null,
          submittedAt: new Date('2026-12-16T15:00:00Z'),
          isDemo: true,
        })
        .returning();

      const aspectBuckets: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
      for (let indIdx = 0; indIdx < periodIndicators.length; indIdx++) {
        const ind = periodIndicators[indIdx];
        const variance = ((indIdx + i) % 5) - 2;
        const val = Math.max(30, Math.min(100, round2(item.scoreTarget + variance * 1.4)));
        aspectBuckets[ind.aspectNumber].push(val);
        await db.insert(assessmentScores).values({
          sessionId: session.id,
          indicatorId: ind.id,
          aspectNumber: ind.aspectNumber,
          score: val,
          assessorNote: '',
          isDemo: true,
        });
      }

      const aspectScoresMap: Record<string, number> = {};
      let sumAspects = 0;
      for (let a = 1; a <= 7; a++) {
        const arr = aspectBuckets[a];
        const avg = arr.length > 0 ? round2(arr.reduce((acc, v) => acc + v, 0) / arr.length) : 0;
        aspectScoresMap[String(a)] = avg;
        sumAspects += avg;
      }
      const finalScore = round2(sumAspects / 7);
      const category = classifyScoreCategory(finalScore);

      await db.insert(assessmentResults).values({
        sessionId: session.id,
        employeeId: emp.id,
        periodId: demoPeriodId,
        aspectScores: aspectScoresMap,
        finalScore,
        category,
        overallNote:
          category === 'Sangat Baik'
            ? 'Pertahankan kinerja unggul dan berperan sebagai mentor unit.'
            : category === 'Baik'
              ? 'Kinerja memenuhi ekspektasi rumah sakit.'
              : 'Diperlukan program pembinaan dan evaluasi berkala.',
        followUpSummary:
          finalScore < 65 ? 'Pembinaan kedisiplinan & peningkatan kompetensi teknis 3 bulan.' : 'Mempertahankan kinerja.',
        isPublished: status === 'DISAHKAN',
        isDemo: true,
      });

      // Competency Assessment
      await db.insert(competencyAssessments).values({
        periodId: demoPeriodId,
        employeeId: emp.id,
        professionGroup: pos.professionGroup,
        assessorName: item.supervisorName,
        technicalScore: round2(item.scoreTarget + 1.2),
        behavioralScore: round2(item.scoreTarget - 0.5),
        managerialScore: pos.positionType === 'Struktural' ? round2(item.scoreTarget + 1.5) : round2(item.scoreTarget - 2),
        knowledgeTestScore: round2(item.scoreTarget),
        practiceScore: round2(item.scoreTarget + 0.5),
        competencyMatrix: [
          {
            competencyName: pos.title + ' - Kompetensi Teknis Inti',
            competencyType: 'Teknis',
            requiredLevel: 80,
            possessedLevel: Math.round(item.scoreTarget),
            assessmentScore: round2(item.scoreTarget),
            gap: round2(item.scoreTarget - 80),
            trainingNeed: item.scoreTarget < 80 ? 'Pelatihan Teknis Jabatan & Coaching Unit' : 'Pengayaan Kompetensi Lanjutan',
          },
        ],
        strengthsNote: 'Responsif dalam pelaksanaan pelayanan sesuai SOP unit.',
        gapsNote: item.scoreTarget < 80 ? 'Perlu penguatan kompetensi teknis spesifik dan pemenuhan jam diklat 20 JP.' : 'Tidak ada kesenjangan signifikan.',
        trainingNeeds: item.scoreTarget < 80 ? 'Diklat teknis jabatan & keselamatan pasien (minimal 20 JP/tahun)' : 'Workshop mutu lanjutan',
        status: status === 'DISAHKAN' ? 'TERVERIFIKASI' : 'SELESAI',
        isDemo: true,
      });

      // Recommendations & BLUD considerations
      const recCategories =
        finalScore >= 85
          ? ['Mempertahankan kinerja']
          : finalScore >= 65
            ? ['Peningkatan kompetensi', 'Pelatihan teknis']
            : ['Pembinaan kedisiplinan', 'Pelatihan teknis', 'Evaluasi lanjutan oleh manajemen'];

      const bludRec =
        item.employmentStatus === 'BLUD'
          ? finalScore >= 75
            ? 'DIREKOMENDASIKAN_DIPERPANJANG'
            : finalScore >= 60
              ? 'EVALUASI_LANJUT'
              : 'TIDAK_DIREKOMENDASIKAN'
          : '';

      const [rec] = await db
        .insert(recommendations)
        .values({
          sessionId: session.id,
          employeeId: emp.id,
          periodId: demoPeriodId,
          categories: recCategories,
          strengths: 'Komitmen terhadap tugas pelayanan pasien dan kolaborasi tim.',
          weaknesses: finalScore < 75 ? 'Ketepatan waktu penyelesaian administrasi dan jam pelatihan masih di bawah target.' : 'Perlu mempertahankan konsistensi beban kerja.',
          competenciesToImprove: finalScore < 75 ? 'Penguasaan SOP terkini & komunikasi efektif' : 'Inovasi mutu pelayanan unit',
          trainingPlan: finalScore < 75 ? 'Pelatihan teknis intensif & mentoring atasan langsung' : 'Seminar/Workshop peningkatan mutu',
          improvementTarget: finalScore < 75 ? 'Peningkatan skor menjadi >= 76 pada evaluasi triwulan berikutnya' : 'Mempertahankan kategori Baik/Sangat Baik',
          evaluationTimeframe: finalScore < 75 ? '3 Bulan' : '6 Bulan',
          coachPersonInCharge: item.supervisorName,
          bludRecommendation: bludRec,
          bludConsiderations:
            item.employmentStatus === 'BLUD'
              ? {
                  kinerja: `Nilai Assessment: ${finalScore} (${category})`,
                  kompetensi: 'Sesuai standar profesi unit kerja',
                  kedisiplinan: finalScore >= 75 ? 'Baik, presensi sesuai jadwal dinas' : 'Perlu pembinaan kehadiran',
                  perilaku: 'Menjaga etika pelayanan RSUD',
                  kebutuhanOrganisasi: 'Dibutuhkan untuk mendukung kapasitas layanan 2027',
                  kebutuhanPelayanan: 'Rasio tenaga unit masih memerlukan dukungan penuh',
                }
              : {},
          directorNote: status === 'DISAHKAN' ? 'Disetujui sebagai bahan pertimbangan pembinaan SDM 2027.' : '',
          createdBy: item.supervisorName,
          isDemo: true,
        })
        .returning();

      if (finalScore < 75) {
        await db.insert(followUpActions).values({
          recommendationId: rec.id,
          employeeId: emp.id,
          actionTitle: 'Program Pembinaan Kinerja & Pemenuhan 20 JP Pelatihan',
          targetDate: '2027-04-30',
          picName: item.supervisorName,
          status: 'BERJALAN',
          progressNote: 'Jadwal mentoring mingguan telah ditetapkan oleh Kepala Unit.',
          isDemo: true,
        });
      }
    }
  }

  // Quality Indicator Monthly Records (2027 Jan - Dec / 2026 baseline)
  const qiList = await db.select().from(qualityIndicators);
  const months = [
    { m: 1, label: 'Januari' },
    { m: 2, label: 'Februari' },
    { m: 3, label: 'Maret' },
    { m: 4, label: 'April' },
    { m: 5, label: 'Mei' },
    { m: 6, label: 'Juni' },
  ];

  for (const qi of qiList) {
    for (const mo of months) {
      let num = 10;
      let den = 10;
      if (qi.code === 'IM-KEP-01') {
        num = mo.m === 4 ? 7 : 8;
        den = 8;
      } else if (qi.code === 'IM-KEP-02') {
        num = 12;
        den = 12;
      } else if (qi.code === 'IM-KEP-03') {
        num = mo.m <= 2 ? 4 : mo.m <= 4 ? 6 : 7;
        den = 10;
      } else if (qi.code === 'IM-KEP-04') {
        num = mo.m === 3 ? 11 : 12;
        den = 12;
      }

      const rate = den === 0 ? null : round2((num / den) * 100);
      const met = rate === null ? null : qi.targetOperator === 'GTE_60' ? rate >= qi.targetPercentage : rate >= qi.targetPercentage;

      await db.insert(qualityIndicatorRecords).values({
        indicatorId: qi.id,
        year: 2027,
        month: mo.m,
        periodLabel: `${mo.label} 2027`,
        numerator: num,
        denominator: den,
        achievementRate: rate,
        targetMet: met,
        evidenceName: `rekap_${qi.code.toLowerCase()}_${mo.m}_2027.pdf`,
        evaluationNote: met ? 'Mencapai target indikator mutu unit kepegawaian.' : 'Perlu percepatan tindak lanjut berkas.',
        picName: qi.picName,
        isDemo: true,
      });
    }
  }

  // Initial Audit Log
  await db.insert(auditLogs).values({
    userEmail: 'kepegawaian@rsudcicalengka.go.id',
    userRole: 'SUPER_ADMIN',
    action: 'SEED_DEMO_DATASET',
    entityType: 'SYSTEM',
    entityId: 'DEMO_2027',
    details: { employeesCount: demoEmpIds.length, periodYear: 2027 },
    reason: 'Inisialisasi dataset demo terpisah untuk pengujian sistem SI-APPEG RSUD Cicalengka.',
    isDemo: true,
  });
}
