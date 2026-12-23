import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // SUPER_ADMIN | DIREKTUR | WAKIL_DIREKTUR | KABAG_KABID | KA_UNIT | PEGAWAI
  name: text('name').notNull(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. organizational_units
export const organizationalUnits = pgTable('organizational_units', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // Instalasi | Ruangan | Bidang | Bagian | Unit
  parentDivision: text('parent_division').notNull(), // Pelayanan Medis | Keperawatan | Umum & Kepegawaian | Keuangan & Perencanaan | Penunjang
  headName: text('head_name').notNull().default(''),
  headTitle: text('head_title').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. positions
export const positions = pgTable('positions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  professionGroup: text('profession_group').notNull(), // 1..8 kelompok profesi Modul 5
  positionType: text('position_type').notNull(), // Struktural | Fungsional | Pelaksana
  description: text('description').notNull().default(''),
  requiredCompetencies: jsonb('required_competencies').$type<string[]>().notNull().default([]),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. employees (Database Master Pegawai - 22 fields)
export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  nik: text('nik').notNull(),
  nipNrp: text('nip_nrp').notNull(),
  fullNameWithTitle: text('full_name_with_title').notNull(),
  birthPlace: text('birth_place').notNull().default('Bandung'),
  birthDate: text('birth_date').notNull().default('1990-01-01'),
  gender: text('gender').notNull().default('Laki-laki'), // Laki-laki | Perempuan
  lastEducation: text('last_education').notNull().default('S1'),
  educationMajor: text('education_major').notNull().default(''),
  positionId: integer('position_id').references(() => positions.id),
  positionTitle: text('position_title').notNull(),
  positionType: text('position_type').notNull(), // Struktural | Fungsional | Pelaksana
  professionGroup: text('profession_group').notNull().default('Tenaga Administrasi'),
  rankGrade: text('rank_grade').notNull().default('-'),
  employmentStatus: text('employment_status').notNull(), // PNS | PPPK | PPPK_PW | BLUD | MITRA_KERJA
  unitId: integer('unit_id').references(() => organizationalUnits.id),
  unitName: text('unit_name').notNull(),
  divisionName: text('division_name').notNull(), // Bidang/Bagian/Instalasi
  startWorkDate: text('start_work_date').notNull().default('2020-01-01'),
  tenureMonths: integer('tenure_months').notNull().default(0),
  contractNumber: text('contract_number').notNull().default('-'),
  contractStartDate: text('contract_start_date').notNull().default(''),
  contractEndDate: text('contract_end_date').notNull().default(''),
  supervisorName: text('supervisor_name').notNull().default(''),
  supervisorPosition: text('supervisor_position').notNull().default(''),
  maritalStatus: text('marital_status').notNull().default('Belum Kawin'),
  childrenCount: integer('children_count').notNull().default(0),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Employee change history (Riwayat perubahan data master)
export const employeeHistory = pgTable('employee_history', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  changedBy: text('changed_by').notNull(),
  changeSummary: text('change_summary').notNull(),
  previousData: jsonb('previous_data').$type<Record<string, unknown>>().notNull().default({}),
  newData: jsonb('new_data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Pengguna'),
  roleCode: text('role_code').notNull().default('PEGAWAI'),
  employeeId: integer('employee_id').references(() => employees.id),
  unitId: integer('unit_id').references(() => organizationalUnits.id),
  divisionScope: text('division_scope').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. assessment_periods
export const assessmentPeriods = pgTable('assessment_periods', {
  id: serial('id').primaryKey(),
  year: integer('year').notNull(),
  title: text('title').notNull(),
  circularNumber: text('circular_number').notNull().default('800/SE-RSUD/XII/2026'),
  circularDate: text('circular_date').notNull().default('2026-12-14'),
  scheduleNote: text('schedule_note').notNull().default('Minggu kedua Januari 2027'),
  status: text('status').notNull().default('AKTIF'), // DRAFT | AKTIF | DITUTUP
  aspectWeights: jsonb('aspect_weights').$type<Record<string, number>>().notNull().default({}),
  selfAssessmentEnabled: boolean('self_assessment_enabled').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. assessment_instruments (7 Aspek Surat Edaran Direktur)
export const assessmentInstruments = pgTable('assessment_instruments', {
  id: serial('id').primaryKey(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  aspectNumber: integer('aspect_number').notNull(),
  aspectName: text('aspect_name').notNull(),
  description: text('description').notNull().default(''),
  weight: doublePrecision('weight').notNull().default(14.29),
  isApproved: boolean('is_approved').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  isDemo: boolean('is_demo').notNull().default(false),
});

// 8. assessment_indicators
export const assessmentIndicators = pgTable('assessment_indicators', {
  id: serial('id').primaryKey(),
  instrumentId: integer('instrument_id')
    .references(() => assessmentInstruments.id, { onDelete: 'cascade' })
    .notNull(),
  aspectNumber: integer('aspect_number').notNull(),
  indicatorNumber: integer('indicator_number').notNull(),
  indicatorText: text('indicator_text').notNull(),
  maxScore: integer('max_score').notNull().default(100),
  sortOrder: integer('sort_order').notNull().default(1),
  isDemo: boolean('is_demo').notNull().default(false),
});

// 9. assessment_sessions
export const assessmentSessions = pgTable('assessment_sessions', {
  id: serial('id').primaryKey(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  assessorUserId: integer('assessor_user_id').references(() => users.id),
  assessorName: text('assessor_name').notNull().default(''),
  assessorRole: text('assessor_role').notNull().default('KA_UNIT'),
  sessionType: text('session_type').notNull().default('ATASAN'), // ATASAN | MANDIRI
  status: text('status').notNull().default('DRAFT'), // DRAFT | MENUNGGU_VERIFIKASI | PERLU_PERBAIKAN | TERVERIFIKASI | DISAHKAN | DIBUKA_KEMBALI
  aspectNotes: jsonb('aspect_notes').$type<Record<string, string>>().notNull().default({}),
  overallNote: text('overall_note').notNull().default(''),
  reopenReason: text('reopen_reason').notNull().default(''),
  reopenedBy: text('reopened_by').notNull().default(''),
  verifiedBy: text('verified_by').notNull().default(''),
  verifiedAt: timestamp('verified_at'),
  approvedBy: text('approved_by').notNull().default(''),
  approvedAt: timestamp('approved_at'),
  submittedAt: timestamp('submitted_at'),
  versionNumber: integer('version_number').notNull().default(1),
  scoreHistory: jsonb('score_history').$type<Array<Record<string, unknown>>>().notNull().default([]),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10. assessment_scores
export const assessmentScores = pgTable('assessment_scores', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => assessmentSessions.id, { onDelete: 'cascade' })
    .notNull(),
  indicatorId: integer('indicator_id')
    .references(() => assessmentIndicators.id, { onDelete: 'cascade' })
    .notNull(),
  aspectNumber: integer('aspect_number').notNull(),
  score: doublePrecision('score').notNull().default(0),
  assessorNote: text('assessor_note').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
});

// 11. assessment_results
export const assessmentResults = pgTable('assessment_results', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => assessmentSessions.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  aspectScores: jsonb('aspect_scores').$type<Record<string, number>>().notNull().default({}),
  finalScore: doublePrecision('final_score').notNull().default(0),
  category: text('category').notNull().default('Cukup'), // Sangat Baik | Baik | Cukup | Kurang | Sangat Kurang
  overallNote: text('overall_note').notNull().default(''),
  followUpSummary: text('follow_up_summary').notNull().default(''),
  isPublished: boolean('is_published').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  calculatedAt: timestamp('calculated_at').defaultNow().notNull(),
});

// Competency Bank by Profession Group (Modul 5)
export const competencyBank = pgTable('competency_bank', {
  id: serial('id').primaryKey(),
  professionGroup: text('profession_group').notNull(),
  competencyType: text('competency_type').notNull(), // Teknis | Perilaku | Manajerial | Soal Pengetahuan
  code: text('code').notNull(),
  title: text('title').notNull(),
  indicatorText: text('indicator_text').notNull(),
  targetLevel: integer('target_level').notNull().default(80),
  questionOptions: jsonb('question_options').$type<string[]>().notNull().default([]),
  correctAnswerIndex: integer('correct_answer_index'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. competency_assessments
export const competencyAssessments = pgTable('competency_assessments', {
  id: serial('id').primaryKey(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  professionGroup: text('profession_group').notNull(),
  assessorName: text('assessor_name').notNull().default(''),
  technicalScore: doublePrecision('technical_score').notNull().default(0),
  behavioralScore: doublePrecision('behavioral_score').notNull().default(0),
  managerialScore: doublePrecision('managerial_score').notNull().default(0),
  knowledgeTestScore: doublePrecision('knowledge_test_score').notNull().default(0),
  practiceScore: doublePrecision('practice_score').notNull().default(0),
  competencyMatrix: jsonb('competency_matrix')
    .$type<
      Array<{
        competencyName: string;
        competencyType: string;
        requiredLevel: number;
        possessedLevel: number;
        assessmentScore: number;
        gap: number;
        trainingNeed: string;
      }>
    >()
    .notNull()
    .default([]),
  strengthsNote: text('strengths_note').notNull().default(''),
  gapsNote: text('gaps_note').notNull().default(''),
  trainingNeeds: text('training_needs').notNull().default(''),
  evidenceFileName: text('evidence_file_name').notNull().default(''),
  evidenceDataUrl: text('evidence_data_url').notNull().default(''),
  status: text('status').notNull().default('DRAFT'), // DRAFT | SELESAI | TERVERIFIKASI
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 13. training_records
export const trainingRecords = pgTable('training_records', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  organizer: text('organizer').notNull().default('RSUD Cicalengka'),
  trainingType: text('training_type').notNull().default('Pelatihan'), // Pelatihan | Seminar | Workshop
  year: integer('year').notNull().default(2026),
  startDate: text('start_date').notNull().default('2026-06-01'),
  endDate: text('end_date').notNull().default('2026-06-02'),
  hours: integer('hours').notNull().default(8),
  certificateNumber: text('certificate_number').notNull().default(''),
  fileName: text('file_name').notNull().default(''),
  fileDataUrl: text('file_data_url').notNull().default(''),
  verificationStatus: text('verification_status').notNull().default('MENUNGGU_VERIFIKASI'), // MENUNGGU_VERIFIKASI | TERVERIFIKASI | DITOLAK
  verifiedBy: text('verified_by').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. employee_documents (18 jenis dokumen kepegawaian)
export const employeeDocuments = pgTable('employee_documents', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').notNull(),
  docLabel: text('doc_label').notNull(),
  isRequired: boolean('is_required').notNull().default(true),
  fileName: text('file_name').notNull().default(''),
  fileMime: text('file_mime').notNull().default(''),
  fileSize: integer('file_size').notNull().default(0),
  fileDataUrl: text('file_data_url').notNull().default(''),
  status: text('status').notNull().default('BELUM_LENGKAP'), // BELUM_LENGKAP | MENUNGGU_VERIFIKASI | TERVERIFIKASI | DITOLAK
  deficiencyNote: text('deficiency_note').notNull().default(''),
  uploadedAt: timestamp('uploaded_at'),
  verifiedBy: text('verified_by').notNull().default(''),
  verifiedAt: timestamp('verified_at'),
  history: jsonb('history').$type<Array<{ date: string; action: string; actor: string; note?: string }>>().notNull().default([]),
  isDemo: boolean('is_demo').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. integrity_pledges (Pakta Integritas & Komitmen Kinerja 2027)
export const integrityPledges = pgTable('integrity_pledges', {
  id: serial('id').primaryKey(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  year: integer('year').notNull().default(2027),
  commitmentsChecked: jsonb('commitments_checked').$type<number[]>().notNull().default([]),
  signedAt: text('signed_at').notNull().default(''),
  employeeSignatureData: text('employee_signature_data').notNull().default(''),
  officialName: text('official_name').notNull().default(''),
  officialTitle: text('official_title').notNull().default(''),
  officialSignatureData: text('official_signature_data').notNull().default(''),
  status: text('status').notNull().default('BELUM_TANDATANGAN'), // BELUM_TANDATANGAN | SUDAH_TANDATANGAN | TERVERIFIKASI
  verifiedBy: text('verified_by').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. performance_records (Evaluasi Kinerja 2026: SASIKAP, e-Kinerja, SKUM, Angka Kredit JF)
export const performanceRecords = pgTable('performance_records', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  year: integer('year').notNull().default(2026),
  isFunctionalPosition: boolean('is_functional_position').notNull().default(false),
  sasikapStatus: text('sasikap_status').notNull().default('Belum Diisi'),
  ekinerjaStatus: text('ekinerja_status').notNull().default('Belum Diisi'),
  supervisorEvalStatus: text('supervisor_eval_status').notNull().default('Belum Diisi'),
  finalizationStatus: text('finalization_status').notNull().default('Belum Diisi'),
  printoutStatus: text('printout_status').notNull().default('Belum Diisi'),
  submissionStatus: text('submission_status').notNull().default('Belum Diisi'),
  skumUpdateStatus: text('skum_update_status').notNull().default('Belum Diisi'),
  skumPrintStatus: text('skum_print_status').notNull().default('Belum Diisi'),
  skumCompleteStatus: text('skum_complete_status').notNull().default('Belum Diisi'),
  jfSkAppointment: text('jf_sk_appointment').notNull().default('Belum Diisi'),
  jfSkPromotion: text('jf_sk_promotion').notNull().default('Belum Diisi'),
  jfLastPak: text('jf_last_pak').notNull().default('Belum Diisi'),
  jfPerformanceDoc: text('jf_performance_doc').notNull().default('Belum Diisi'),
  jfCreditConversion: text('jf_credit_conversion').notNull().default('Belum Diisi'),
  jfOtherDocs: text('jf_other_docs').notNull().default('Belum Diisi'),
  pakValue: doublePrecision('pak_value').notNull().default(0),
  predicate2026: text('predicate_2026').notNull().default('Baik'),
  overallStatus: text('overall_status').notNull().default('Belum Diisi'), // Belum Diisi | Dalam Proses | Sudah Diisi | Sudah Dinilai | Sudah Final | Sudah Diserahkan | Terverifikasi
  notes: text('notes').notNull().default(''),
  verifiedBy: text('verified_by').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 17. recommendations
export const recommendations = pgTable('recommendations', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').references(() => assessmentSessions.id, { onDelete: 'set null' }),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  periodId: integer('period_id')
    .references(() => assessmentPeriods.id, { onDelete: 'cascade' })
    .notNull(),
  categories: jsonb('categories').$type<string[]>().notNull().default([]),
  strengths: text('strengths').notNull().default(''),
  weaknesses: text('weaknesses').notNull().default(''),
  competenciesToImprove: text('competencies_to_improve').notNull().default(''),
  trainingPlan: text('training_plan').notNull().default(''),
  improvementTarget: text('improvement_target').notNull().default(''),
  evaluationTimeframe: text('evaluation_timeframe').notNull().default('3 Bulan'),
  coachPersonInCharge: text('coach_person_in_charge').notNull().default(''),
  bludRecommendation: text('blud_recommendation').notNull().default(''), // DIREKOMENDASIKAN_DIPERPANJANG | TIDAK_DIREKOMENDASIKAN | EVALUASI_LANJUT
  bludConsiderations: jsonb('blud_considerations').$type<Record<string, string>>().notNull().default({}),
  directorNote: text('director_note').notNull().default(''),
  createdBy: text('created_by').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. follow_up_actions
export const followUpActions = pgTable('follow_up_actions', {
  id: serial('id').primaryKey(),
  recommendationId: integer('recommendation_id')
    .references(() => recommendations.id, { onDelete: 'cascade' })
    .notNull(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  actionTitle: text('action_title').notNull(),
  targetDate: text('target_date').notNull().default('2027-06-30'),
  picName: text('pic_name').notNull().default(''),
  status: text('status').notNull().default('DIRENCANAKAN'), // DIRENCANAKAN | BERJALAN | SELESAI
  progressNote: text('progress_note').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 19. approvals
export const approvals = pgTable('approvals', {
  id: serial('id').primaryKey(),
  entityType: text('entity_type').notNull(), // ASSESSMENT_SESSION | RECOMMENDATION | BLUD_EVALUATION | INSTRUMENT
  entityId: integer('entity_id').notNull(),
  approverUserId: integer('approver_user_id').references(() => users.id),
  approverName: text('approver_name').notNull(),
  approverRole: text('approver_role').notNull(),
  action: text('action').notNull(), // DISETUJUI | DIKEMBALIKAN | ARAHAN
  notes: text('notes').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. quality_indicators (4 Indikator Mutu Unit Kepegawaian 2027)
export const qualityIndicators = pgTable('quality_indicators', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  targetPercentage: doublePrecision('target_percentage').notNull(),
  targetOperator: text('target_operator').notNull().default('EQ_100'), // EQ_100 | GTE_60
  numeratorDesc: text('numerator_desc').notNull(),
  denominatorDesc: text('denominator_desc').notNull(),
  collectionPeriod: text('collection_period').notNull(),
  picName: text('pic_name').notNull().default('Kepala Subbagian Kepegawaian'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. quality_indicator_records
export const qualityIndicatorRecords = pgTable('quality_indicator_records', {
  id: serial('id').primaryKey(),
  indicatorId: integer('indicator_id')
    .references(() => qualityIndicators.id, { onDelete: 'cascade' })
    .notNull(),
  year: integer('year').notNull().default(2027),
  month: integer('month').notNull(), // 1..12
  periodLabel: text('period_label').notNull(),
  numerator: integer('numerator').notNull().default(0),
  denominator: integer('denominator').notNull().default(0),
  achievementRate: doublePrecision('achievement_rate'), // null when denominator === 0 (N/A)
  targetMet: boolean('target_met'), // null when denominator === 0
  evidenceName: text('evidence_name').notNull().default(''),
  evidenceDataUrl: text('evidence_data_url').notNull().default(''),
  evaluationNote: text('evaluation_note').notNull().default(''),
  picName: text('pic_name').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 22. audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  userEmail: text('user_email').notNull(),
  userRole: text('user_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  reason: text('reason').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// System & Template Settings
export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
