export type DashboardView =
  | 'dashboard'
  | 'pbd2025'
  | 'takwim'
  | 'carta'
  | 'panitia'
  | 'buku'
  | 'guru'
  | 'eopr'
  | 'rpm2035'
  | 'admin';

export type AdminMenuId =
  | 'overview'
  | 'teachers'
  | 'pbd'
  | 'uasa'
  | 'takwim'
  | 'gallery'
  | 'organization'
  | 'settings';

export interface AdminSession {
  uid: string;
  email: string;
  displayName?: string;
  emailVerified: boolean;
  customClaims: {
    admin?: boolean;
    role?: string;
  };
  issuedAt: number;
  expiresAt: number;
}

export interface TakwimEvent {
  date: Date;
  program: string;
  unit: string;
  catatan: string;
  startTime?: string;
  endTime?: string;
  status?: string;
}

export interface ProgramActivity {
  date: Date;
  bidang: string;
  unit: string;
  program: string;
  imageUrls: string[];
  startTime?: string;
  endTime?: string;
  status?: string;
}

export type ScheduleQueryType = 'general' | 'busy' | 'focus';

export type DataSyncStatus = 'live' | 'cached-stale' | 'error';

export type EngineUsed = 'internal' | 'gemini' | 'internal-fallback';

export type EngineStatusLabel =
  | 'ENJIN ANALISIS DALAMAN — AKTIF'
  | 'GEMINI AI — AKTIF'
  | 'MOD ANALISIS DALAMAN';

export interface DensityThresholdsConfig {
  highDailyCount: number;
  highWeeklyCount: number;
  highMonthlyCount: number;
  lowMonthlyCount: number;
}

export interface HybridEngineConfig {
  geminiEnabled: boolean;
  geminiBlocked: boolean;
  geminiBlockedCode?: string;
  geminiBlockedReason?: string;
  geminiBlockedAt?: string;
  densityThresholds: DensityThresholdsConfig;
}

export interface AnalysisSections {
  ringkasan: string;
  penemuan: string[];
  cadangan: string[];
  keutamaan: string[];
  sumber: string;
}

export interface HybridInsightMetadata {
  takwimRecordsTotal: number;
  programRecordsTotal: number;
  duplicatesRemoved: number;
  invalidDatesIgnored: number;
  analyzedAtKL: string;
  dataStatus: DataSyncStatus;
  lastDataUpdatedKL: string | null;
}

export interface HybridInsightResult {
  queryType: ScheduleQueryType;
  engineUsed: EngineUsed;
  statusLabel: EngineStatusLabel;
  sections: AnalysisSections;
  formattedText: string;
  metadata: HybridInsightMetadata;
  diagnosticNote?: string;
}

export interface HybridDiagnosticEntry {
  timestampKL: string;
  queryType: ScheduleQueryType;
  engineAttempted: 'internal' | 'gemini';
  outcome: 'success' | 'fallback' | 'skipped-blocked' | 'skipped-disabled';
  httpStatus?: number;
  code?: string;
  detail: string;
}

export interface PanitiaStatus {
  name: string;
  focus: string;
  status: 'Selesai' | 'Dalam Proses' | 'Perlu Tindakan';
}

export interface TeacherRecord {
  nama: string;
  gred: string;
  jawatan: string;
  opsyen: string;
}

export interface PBDRecord {
  subjek: string;
  kelas: string;
  tp1: number;
  tp2: number;
  tp3: number;
  tp4: number;
  tp5: number;
  tp6: number;
  total: number;
}
