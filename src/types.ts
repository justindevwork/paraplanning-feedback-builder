export type CasePeriod = 'current' | 'previous';

export type CaseOrigin =
  | 'default-current'
  | 'added-current'
  | 'carried-over'
  | 'blank-previous';

export type WorkspaceTab = 'study' | 'soa';

export type StudyTopicOrigin = 'current' | 'carried-over' | 'manual-previous';

export type DraftStatus = 'Completed' | 'In Progress' | 'Not Started';

export type RubricLevel = 'Strong' | 'On Track' | 'Needs Focus';

export type StudyScoreTier = 'Strong' | 'On Track' | 'Needs Focus';

export type StudyScoreTrend = 'Improving' | 'Steady' | 'Dipping' | 'Baseline';

export type PacingRating =
  | 'Ahead of Target'
  | 'On Track'
  | 'Slightly Over Target'
  | 'Extended Timeline';

export type DurationUnit = 'hours' | 'days';

export interface CommentItem {
  id: string;
  text: string;
}

export interface RubricVariationIndices {
  technical: number;
  formatting: number;
  turnaround: number;
}

export interface CaseCardData {
  id: string;
  origin: CaseOrigin;
  period: CasePeriod;
  periodWeekNumber: number;
  title: string;
  firstDraft: DraftStatus;
  revisedDraft: DraftStatus;
  includeRubrics: boolean;
  technicalAccuracy: RubricLevel;
  formatting: RubricLevel;
  turnaroundDuration: string;
  turnaroundUnit: DurationUnit;
  turnaroundPacing: PacingRating;
  urgentClientWork: boolean;
  urgentWorkNote: string;
  comments: CommentItem[];
  rawCommentsBackup?: string[];
  uploadSourceInfo?: string;
  variationIndices: RubricVariationIndices;
  customRubricText?: Partial<Record<keyof RubricVariationIndices, string>>;
  isCollapsed?: boolean;
}

export interface StudyTopicItem {
  id: string;
  origin: StudyTopicOrigin;
  period: CasePeriod;
  periodWeekNumber: number;
  moduleName: string;
  title: string;
  hasQuiz: boolean;
  quizScore: number | null;
  hasActivity: boolean;
  activityScore: number | null;
  status: DraftStatus;
  /** Tracks whether a carried-over quiz score was already counted in an earlier saved week */
  carriedQuizAlreadyCounted?: boolean;
  priorQuizScore?: number | null;
  /** Tracks whether a carried-over activity score was already counted in an earlier saved week */
  carriedActivityAlreadyCounted?: boolean;
  priorActivityScore?: number | null;
}

export interface CompactStudyTopicSnapshot {
  period: CasePeriod;
  periodWeekNumber: number;
  moduleName: string;
  title: string;
  hasQuiz: boolean;
  quizScore: number | null;
  hasActivity: boolean;
  activityScore: number | null;
  status: DraftStatus;
}

export interface WeekStudyScoreTotals {
  currentWeekSum: number;
  currentWeekCount: number;
  previousWeeksSum: number;
  previousWeeksCount: number;
  /** Net new score sum contributed by this week (deduplicated against carried-over prior scores) */
  netSum: number;
  /** Net new scored assessment count contributed by this week */
  netCount: number;
}

/** Tiny cumulative accumulator on TraineeProfile so weeks older than the 4-week rolling window remain mathematically exact */
export interface ArchivedStudyScores {
  sum: number;
  count: number;
  archivedWeeks: number[];
}

export interface StudyTopicTemplateRow {
  moduleName: string;
  title: string;
  hasQuiz: boolean;
  hasActivity: boolean;
}

/** Keyed by `${batchName.toLowerCase()}::${weekNumber}` */
export type BatchWeekTopicTemplates = Record<string, StudyTopicTemplateRow[]>;

/** Compact anonymized case metadata stored in rolling 4-week localStorage memory. Never stores raw Word text. */
export interface CompactCaseSnapshot {
  title: string;
  period: CasePeriod;
  periodWeekNumber: number;
  firstDraft: DraftStatus;
  revisedDraft: DraftStatus;
  includeRubrics: boolean;
  technicalAccuracy?: RubricLevel;
  formatting?: RubricLevel;
  turnaroundDuration?: string;
  turnaroundUnit?: DurationUnit;
  turnaroundPacing?: PacingRating;
  urgentClientWork?: boolean;
  urgentWorkNote?: string;
  variationIndices?: RubricVariationIndices;
}

export interface WeekSnapshot {
  weekNumber: number;
  weekEndingDate: string;
  savedAt: string;
  cases: CompactCaseSnapshot[];
  /** Optional compact self-paced study topics stored in rolling 4-week memory */
  studyTopics?: CompactStudyTopicSnapshot[];
  /** Optional net score totals for accurate lifetime overall average calculation */
  studyScoreTotals?: WeekStudyScoreTotals;
  /** Anti-repeat tracker for 10-variation study Overall Summary bank */
  studySummaryVariationIndex?: number;
  studySummaryBucketKey?: string;
  /** Stored using [Trainee] token to keep local memory anonymized. */
  trainerFeedback?: string[];
  /** Stored using [Trainee] token to keep local memory anonymized. */
  overallSummary: string;
}

export interface TraineeProfile {
  id: string;
  name: string;
  batch: string;
  defaultRecipientName: string;
  defaultTrainerName: string;
  history: WeekSnapshot[];
  /** Cumulative score totals folded from weeks older than the 4-week rolling window (or manual baseline) */
  archivedStudyScores?: ArchivedStudyScores;
}

export interface CarryoverCandidate {
  fromWeekNumber: number;
  caseData: CompactCaseSnapshot;
}

export interface StudyCarryoverCandidate {
  fromWeekNumber: number;
  topicData: CompactStudyTopicSnapshot;
}

export interface StudyScoreSummaryMetrics {
  previousWeekAverage: number | null;
  previousWeekScoredCount: number;
  previousWeekNumbers: number[];
  currentWeekAverage: number | null;
  currentWeekScoredCount: number;
  /** Weekly average used for summary tier evaluation (Current Week avg, falling back to Previous Week avg if only carried-over scores exist) */
  reportWeeklyAverage: number | null;
  priorOverallAverage: number | null;
  priorOverallCount: number;
  overallAverage: number | null;
  overallScoredCount: number;
  overallTrendDelta: number | null;
  trend: StudyScoreTrend;
  tier: StudyScoreTier | null;
  weekNetSum: number;
  weekNetCount: number;
  currentWeekSum: number;
  previousWeeksSum: number;
}

export interface ExportBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  batches?: string[];
  trainees: TraineeProfile[];
  studyTemplates?: BatchWeekTopicTemplates;
}
