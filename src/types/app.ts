export type MenuId =
  | 'dashboard'
  | 'employees'
  | 'units'
  | 'documents'
  | 'assessment'
  | 'competency'
  | 'performance2026'
  | 'sasikap'
  | 'skum'
  | 'angka_kredit'
  | 'training'
  | 'integrity'
  | 'blud'
  | 'recommendations'
  | 'quality'
  | 'monitoring'
  | 'recap'
  | 'reports'
  | 'users'
  | 'audit'
  | 'settings';

export interface AuthUserContext {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  roleCode: string;
  actualRoleCode: string;
  employeeId: number | null;
  unitId: number | null;
  divisionScope: string;
  effectiveUnitId: number | null;
  effectiveDivisionScope: string;
  effectiveEmployeeId: number | null;
}

export interface RoleDef {
  id: number;
  code: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface OrganizationalUnit {
  id: number;
  code: string;
  name: string;
  category: string;
  parentDivision: string;
  headName: string;
  headTitle: string;
  isActive: boolean;
}

export interface PositionItem {
  id: number;
  code: string;
  title: string;
  professionGroup: string;
  positionType: string;
  description: string;
  requiredCompetencies: string[];
}

export interface Employee {
  id: number;
  nik: string;
  nipNrp: string;
  fullNameWithTitle: string;
  birthPlace: string;
  birthDate: string;
  gender: string;
  lastEducation: string;
  educationMajor: string;
  positionId: number | null;
  positionTitle: string;
  positionType: string;
  professionGroup: string;
  rankGrade: string;
  employmentStatus: string;
  unitId: number | null;
  unitName: string;
  divisionName: string;
  startWorkDate: string;
  tenureMonths: number;
  contractNumber: string;
  contractStartDate: string;
  contractEndDate: string;
  supervisorName: string;
  supervisorPosition: string;
  maritalStatus: string;
  childrenCount: number;
  email: string;
  phone: string;
  isActive: boolean;
}

export interface EmployeeDocument {
  id: number;
  employeeId: number;
  docType: string;
  docLabel: string;
  isRequired: boolean;
  fileName: string;
  fileMime: string;
  fileSize: number;
  status: 'BELUM_LENGKAP' | 'MENUNGGU_VERIFIKASI' | 'TERVERIFIKASI' | 'DITOLAK';
  deficiencyNote: string;
  uploadedAt: string | null;
  verifiedBy: string;
  verifiedAt: string | null;
  history: Array<{ date: string; action: string; actor: string; note?: string }>;
}

export interface AssessmentPeriod {
  id: number;
  year: number;
  title: string;
  circularNumber: string;
  circularDate: string;
  scheduleNote: string;
  status: string;
  aspectWeights: Record<string, number>;
  selfAssessmentEnabled: boolean;
}

export interface AssessmentIndicator {
  id: number;
  instrumentId: number;
  aspectNumber: number;
  indicatorNumber: number;
  indicatorText: string;
  maxScore: number;
  sortOrder: number;
}

export interface AssessmentInstrument {
  id: number;
  periodId: number;
  aspectNumber: number;
  aspectName: string;
  description: string;
  weight: number;
  isApproved: boolean;
  indicators: AssessmentIndicator[];
}

export interface AssessmentSession {
  id: number;
  periodId: number;
  employeeId: number;
  assessorName: string;
  assessorRole: string;
  sessionType: 'ATASAN' | 'MANDIRI';
  status: string;
  aspectNotes: Record<string, string>;
  overallNote: string;
  reopenReason: string;
  reopenedBy: string;
  verifiedBy: string;
  approvedBy: string;
  versionNumber: number;
  scoreHistory: Array<Record<string, unknown>>;
  employee: Employee | null;
  scores: Array<{ id: number; indicatorId: number; aspectNumber: number; score: number; assessorNote: string }>;
  result: {
    id: number;
    aspectScores: Record<string, number>;
    finalScore: number;
    category: string;
    overallNote: string;
    followUpSummary: string;
    isPublished: boolean;
    hiddenUntilPublished?: boolean;
  } | null;
}

export interface ReportTemplate {
  headerTop: string;
  headerMain: string;
  headerAddress: string;
  circularNumber: string;
  circularDate: string;
  directorName: string;
  directorNip: string;
  hrHeadName: string;
  hrHeadNip: string;
}
