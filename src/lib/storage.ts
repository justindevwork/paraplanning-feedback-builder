import type {
  ArchivedStudyScores,
  BatchWeekTopicTemplates,
  CarryoverCandidate,
  CaseCardData,
  CommentItem,
  CompactCaseSnapshot,
  CompactStudyTopicSnapshot,
  DraftStatus,
  ExportBackupPayload,
  StudyCarryoverCandidate,
  StudyScoreSummaryMetrics,
  StudyTopicItem,
  StudyTopicTemplateRow,
  TraineeProfile,
  WeekSnapshot,
} from '../types';
import { clampScore, computeSnapshotFallbackNetTotals } from './studyScores';

const STORAGE_KEY = 'paraplanning_progress_builder_v1';
const BATCHES_STORAGE_KEY = 'paraplanning_batches_v1';
const ACTIVE_BATCH_STORAGE_KEY = 'paraplanning_active_batch_v1';
const STUDY_TEMPLATES_STORAGE_KEY = 'paraplanning_study_templates_v1';
const DEFAULT_BATCH = 'Batch 1';
const MAX_ROLLING_WEEKS = 4;

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function maskTraineeName(text: string, traineeName: string): string {
  const trimmed = traineeName.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Unicode-aware boundaries support accented names (e.g. José, Renée) and initials
  let masked = text.replace(
    new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu'),
    '[Trainee]'
  );
  const firstName = trimmed.split(/\s+/)[0];
  if (firstName && firstName.length >= 2 && firstName.toLowerCase() !== trimmed.toLowerCase()) {
    const escapedFirst = firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Case-sensitive for standalone first name so common words like "will" or "may" stay untouched
    masked = masked.replace(
      new RegExp(`(?<![\\p{L}\\p{N}_])${escapedFirst}(?![\\p{L}\\p{N}_])`, 'gu'),
      '[Trainee]'
    );
  }
  return masked;
}

export function unmaskTraineeName(text: string, traineeName: string): string {
  const displayName = traineeName.trim() || 'the trainee';
  return text.replace(/\[Trainee\]/gi, displayName);
}

function getDefaultSeedTrainees(): TraineeProfile[] {
  return [
    {
      id: 'trainee_jordan_taylor',
      name: 'Jordan Taylor',
      batch: DEFAULT_BATCH,
      defaultRecipientName: 'Claire Henderson',
      defaultTrainerName: 'Marcus Reid',
      history: [
        {
          weekNumber: 3,
          weekEndingDate: '2026-11-27',
          savedAt: '2026-11-27T16:30:00.000Z',
          cases: [
            {
              title: 'Superannuation Consolidation & TTR Strategy SoA',
              period: 'current',
              periodWeekNumber: 3,
              firstDraft: 'Completed',
              revisedDraft: 'Completed',
              includeRubrics: true,
              technicalAccuracy: 'Strong',
              formatting: 'Strong',
              turnaroundDuration: '5',
              turnaroundUnit: 'hours',
              turnaroundPacing: 'On Track',
              urgentClientWork: false,
              variationIndices: { technical: 2, formatting: 2, turnaround: 2 },
            },
            {
              title: 'Debt Recycling & Investment Portfolio SoA',
              period: 'current',
              periodWeekNumber: 3,
              firstDraft: 'Completed',
              revisedDraft: 'In Progress',
              includeRubrics: true,
              technicalAccuracy: 'On Track',
              formatting: 'On Track',
              turnaroundDuration: '1.5',
              turnaroundUnit: 'days',
              turnaroundPacing: 'Slightly Over Target',
              urgentClientWork: true,
              urgentWorkNote: 'urgent fee disclosure updates',
              variationIndices: { technical: 2, formatting: 2, turnaround: 0 },
            },
          ],
          overallSummary:
            '[Trainee] demonstrated strong technical accuracy and clean formatting across Week 3 strategies while balancing urgent client priorities effectively. Finalising the carried-over revised draft early next week will maintain solid delivery momentum.',
        },
        {
          weekNumber: 2,
          weekEndingDate: '2026-11-20',
          savedAt: '2026-11-20T16:15:00.000Z',
          cases: [
            {
              title: 'Family Protection & Income Insurance SoA',
              period: 'current',
              periodWeekNumber: 2,
              firstDraft: 'Completed',
              revisedDraft: 'Completed',
              includeRubrics: true,
              technicalAccuracy: 'On Track',
              formatting: 'Strong',
              turnaroundDuration: '6',
              turnaroundUnit: 'hours',
              turnaroundPacing: 'On Track',
              urgentClientWork: false,
              variationIndices: { technical: 1, formatting: 1, turnaround: 1 },
            },
          ],
          overallSummary:
            '[Trainee] showed steady improvement in advice presentation and completed both draft stages on schedule in Week 2. Continued attention to technical fee and premium cross-checks will build further confidence.',
        },
        {
          weekNumber: 1,
          weekEndingDate: '2026-11-13',
          savedAt: '2026-11-13T17:00:00.000Z',
          cases: [
            {
              title: 'Superannuation Rollover & Investment Switch RoA',
              period: 'current',
              periodWeekNumber: 1,
              firstDraft: 'Completed',
              revisedDraft: 'Completed',
              includeRubrics: true,
              technicalAccuracy: 'On Track',
              formatting: 'Needs Focus',
              turnaroundDuration: '6.5',
              turnaroundUnit: 'hours',
              turnaroundPacing: 'On Track',
              urgentClientWork: false,
              variationIndices: { technical: 0, formatting: 0, turnaround: 0 },
            },
          ],
          overallSummary:
            '[Trainee] made a solid start in Week 1, delivering compliant strategy work within target timeframes. Tightening template alignment and table consistency will be the main focus heading into Week 2.',
        },
      ],
    },
  ];
}

function normalizeDraftStatus(val: unknown, fallback: DraftStatus): DraftStatus {
  if (val === 'Completed' || val === 'In Progress' || val === 'Not Started') {
    return val;
  }
  return fallback;
}

function normalizeNullableScore(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return clampScore(val);
  }
  return null;
}

function normalizeArchivedStudyScores(raw: unknown): ArchivedStudyScores | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const sum = typeof obj.sum === 'number' && Number.isFinite(obj.sum) ? Math.max(0, obj.sum) : 0;
  const count =
    typeof obj.count === 'number' && Number.isFinite(obj.count)
      ? Math.max(0, Math.floor(obj.count))
      : 0;
  const archivedWeeks = Array.isArray(obj.archivedWeeks)
    ? Array.from(
        new Set(
          obj.archivedWeeks.filter(
            (w): w is number => typeof w === 'number' && Number.isFinite(w) && w >= 1
          )
        )
      ).sort((a, b) => a - b)
    : [];

  if (count === 0 && archivedWeeks.length === 0) return undefined;
  return { sum, count, archivedWeeks };
}

function normalizeSnapshot(snap: WeekSnapshot): WeekSnapshot {
  const safeCases = Array.isArray(snap.cases)
    ? snap.cases
        .filter((c): c is CompactCaseSnapshot => Boolean(c && typeof c === 'object'))
        .map((c) => {
          const rawPacing = c.turnaroundPacing as string | undefined;
          const normalizedPacing =
            rawPacing === 'Over Target' ? ('Slightly Over Target' as const) : c.turnaroundPacing;
          return {
            ...c,
            title: typeof c.title === 'string' && c.title.trim() ? c.title.trim() : 'Untitled Case',
            period: c.period === 'previous' ? ('previous' as const) : ('current' as const),
            periodWeekNumber:
              typeof c.periodWeekNumber === 'number' && c.periodWeekNumber >= 1
                ? c.periodWeekNumber
                : snap.weekNumber,
            firstDraft: normalizeDraftStatus(c.firstDraft, 'In Progress'),
            revisedDraft: normalizeDraftStatus(c.revisedDraft, 'Not Started'),
            includeRubrics: Boolean(c.includeRubrics),
            turnaroundPacing: normalizedPacing,
          };
        })
    : [];

  const safeStudyTopics: CompactStudyTopicSnapshot[] | undefined = Array.isArray(snap.studyTopics)
    ? snap.studyTopics
        .filter((t): t is CompactStudyTopicSnapshot => Boolean(t && typeof t === 'object'))
        .map((t) => ({
          period: t.period === 'previous' ? ('previous' as const) : ('current' as const),
          periodWeekNumber:
            typeof t.periodWeekNumber === 'number' && t.periodWeekNumber >= 1
              ? t.periodWeekNumber
              : snap.weekNumber,
          moduleName:
            typeof t.moduleName === 'string' && t.moduleName.trim()
              ? t.moduleName.trim()
              : 'General Curriculum',
          title:
            typeof t.title === 'string' && t.title.trim() ? t.title.trim() : 'Untitled Topic',
          hasQuiz: Boolean(t.hasQuiz),
          quizScore: Boolean(t.hasQuiz) ? normalizeNullableScore(t.quizScore) : null,
          hasActivity: Boolean(t.hasActivity),
          activityScore: Boolean(t.hasActivity) ? normalizeNullableScore(t.activityScore) : null,
          status: normalizeDraftStatus(t.status, 'In Progress'),
        }))
    : undefined;

  const safeTotals =
    snap.studyScoreTotals && typeof snap.studyScoreTotals === 'object'
      ? {
          currentWeekSum: Number.isFinite(snap.studyScoreTotals.currentWeekSum)
            ? snap.studyScoreTotals.currentWeekSum
            : 0,
          currentWeekCount: Number.isFinite(snap.studyScoreTotals.currentWeekCount)
            ? Math.max(0, Math.floor(snap.studyScoreTotals.currentWeekCount))
            : 0,
          previousWeeksSum: Number.isFinite(snap.studyScoreTotals.previousWeeksSum)
            ? snap.studyScoreTotals.previousWeeksSum
            : 0,
          previousWeeksCount: Number.isFinite(snap.studyScoreTotals.previousWeeksCount)
            ? Math.max(0, Math.floor(snap.studyScoreTotals.previousWeeksCount))
            : 0,
          netSum: Number.isFinite(snap.studyScoreTotals.netSum)
            ? snap.studyScoreTotals.netSum
            : 0,
          netCount: Number.isFinite(snap.studyScoreTotals.netCount)
            ? Math.max(0, Math.floor(snap.studyScoreTotals.netCount))
            : 0,
        }
      : undefined;

  const safeTrainerFeedback = Array.isArray(snap.trainerFeedback)
    ? snap.trainerFeedback
        .filter((line): line is string => typeof line === 'string' && line.trim().length > 0)
        .map((line) => line.trim())
    : undefined;

  return {
    weekNumber: snap.weekNumber,
    weekEndingDate: typeof snap.weekEndingDate === 'string' ? snap.weekEndingDate : '',
    savedAt: typeof snap.savedAt === 'string' && snap.savedAt ? snap.savedAt : new Date().toISOString(),
    cases: safeCases,
    ...(safeStudyTopics && safeStudyTopics.length > 0 ? { studyTopics: safeStudyTopics } : {}),
    ...(safeTotals ? { studyScoreTotals: safeTotals } : {}),
    ...(typeof snap.studySummaryVariationIndex === 'number' &&
    Number.isFinite(snap.studySummaryVariationIndex)
      ? { studySummaryVariationIndex: Math.floor(snap.studySummaryVariationIndex) }
      : {}),
    ...(typeof snap.studySummaryBucketKey === 'string' && snap.studySummaryBucketKey
      ? { studySummaryBucketKey: snap.studySummaryBucketKey }
      : {}),
    ...(safeTrainerFeedback && safeTrainerFeedback.length > 0
      ? { trainerFeedback: safeTrainerFeedback }
      : {}),
    overallSummary: typeof snap.overallSummary === 'string' ? snap.overallSummary : '',
  };
}

function normalizeTraineeHistory(trainees: TraineeProfile[]): TraineeProfile[] {
  return trainees.map((t) => ({
    ...t,
    batch: typeof t.batch === 'string' && t.batch.trim() ? t.batch.trim() : DEFAULT_BATCH,
    history: (Array.isArray(t.history) ? t.history : [])
      .filter((snap): snap is WeekSnapshot =>
        Boolean(snap && typeof snap === 'object' && typeof snap.weekNumber === 'number')
      )
      .map(normalizeSnapshot),
    archivedStudyScores: normalizeArchivedStudyScores(t.archivedStudyScores),
  }));
}

export function canonicalizeBatchName(batchName: string, knownBatches: string[]): string {
  const cleaned = batchName.trim() || DEFAULT_BATCH;
  const match = knownBatches.find((b) => b.toLowerCase() === cleaned.toLowerCase());
  return match ?? cleaned;
}

export function sortBatchNames(batches: string[]): string[] {
  return [...batches].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );
}

export function mergeBatchLists(savedBatches: string[], trainees: TraineeProfile[]): string[] {
  const seen = new Map<string, string>();
  for (const name of savedBatches) {
    const cleaned = name.trim();
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.set(cleaned.toLowerCase(), cleaned);
    }
  }
  for (const trainee of trainees) {
    const cleaned = (trainee.batch || DEFAULT_BATCH).trim();
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.set(cleaned.toLowerCase(), cleaned);
    }
  }
  if (seen.size === 0) {
    seen.set(DEFAULT_BATCH.toLowerCase(), DEFAULT_BATCH);
  }
  return sortBatchNames(Array.from(seen.values()));
}

export function getNextSuggestedBatchName(batches: string[]): string {
  let maxNum = 0;
  for (const name of batches) {
    const match = name.match(/\b(\d+)\b/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `Batch ${maxNum + 1}`;
}

export function loadBatches(trainees: TraineeProfile[]): string[] {
  try {
    const raw = window.localStorage.getItem(BATCHES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const savedList = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
    const merged = mergeBatchLists(savedList, trainees);
    saveBatches(merged);
    return merged;
  } catch {
    return mergeBatchLists([DEFAULT_BATCH], trainees);
  }
}

export function saveBatches(batches: string[]): void {
  try {
    window.localStorage.setItem(BATCHES_STORAGE_KEY, JSON.stringify(batches));
  } catch {
    // Storage full or restricted
  }
}

export function loadActiveBatch(availableBatches: string[]): string {
  try {
    const saved = window.localStorage.getItem(ACTIVE_BATCH_STORAGE_KEY);
    if (saved && availableBatches.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage read error
  }
  return availableBatches[availableBatches.length - 1] ?? DEFAULT_BATCH;
}

export function saveActiveBatch(batch: string): void {
  try {
    window.localStorage.setItem(ACTIVE_BATCH_STORAGE_KEY, batch);
  } catch {
    // Ignore storage write error
  }
}

export function loadTrainees(): TraineeProfile[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = getDefaultSeedTrainees();
      saveTrainees(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      const seed = getDefaultSeedTrainees();
      saveTrainees(seed);
      return seed;
    }
    return normalizeTraineeHistory(parsed as TraineeProfile[]);
  } catch {
    return getDefaultSeedTrainees();
  }
}

export function saveTrainees(trainees: TraineeProfile[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trainees));
  } catch {
    // Storage full or restricted
  }
}

/* ============================================================================
 * Batch-Week Curriculum Templates (Auto-Reuse Week X Topics Within Same Batch)
 * ========================================================================== */

export function getBatchWeekTemplateKey(batchName: string, weekNumber: number): string {
  return `${batchName.trim().toLowerCase()}::${weekNumber}`;
}

function normalizeStudyTemplates(raw: unknown): BatchWeekTopicTemplates {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: BatchWeekTopicTemplates = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(val)) continue;
    const rows: StudyTopicTemplateRow[] = [];
    for (const item of val) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const title = typeof obj.title === 'string' ? obj.title.trim() : '';
      const moduleName = typeof obj.moduleName === 'string' ? obj.moduleName.trim() : '';
      if (!title && !moduleName) continue;
      rows.push({
        moduleName: moduleName || 'General Curriculum',
        title,
        hasQuiz: Boolean(obj.hasQuiz),
        hasActivity: Boolean(obj.hasActivity),
      });
    }
    if (rows.length > 0) {
      result[key.toLowerCase()] = rows;
    }
  }
  return result;
}

export function loadStudyTemplates(): BatchWeekTopicTemplates {
  try {
    const raw = window.localStorage.getItem(STUDY_TEMPLATES_STORAGE_KEY);
    if (!raw) return {};
    return normalizeStudyTemplates(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveStudyTemplates(templates: BatchWeekTopicTemplates): void {
  try {
    window.localStorage.setItem(STUDY_TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
  } catch {
    // Ignore storage full or restricted
  }
}

/**
 * Extracts ONLY Current Week topic structure (module, title, quiz/activity toggles — never scores or statuses)
 * so it can be shared cleanly across all trainees in the same batch for Week X.
 */
export function extractTemplateRowsFromTopics(topics: StudyTopicItem[]): StudyTopicTemplateRow[] {
  return topics
    .filter((t) => t.period === 'current' && (t.title.trim().length > 0 || t.moduleName.trim().length > 0))
    .map((t) => ({
      moduleName: t.moduleName.trim() || 'General Curriculum',
      title: t.title.trim(),
      hasQuiz: t.hasQuiz,
      hasActivity: t.hasActivity,
    }));
}

export function buildTopicsFromTemplate(
  rows: StudyTopicTemplateRow[],
  weekNumber: number
): StudyTopicItem[] {
  return rows.map((row) => ({
    id: createId('topic'),
    origin: 'current',
    period: 'current',
    periodWeekNumber: weekNumber,
    moduleName: row.moduleName,
    title: row.title,
    hasQuiz: row.hasQuiz,
    quizScore: null,
    hasActivity: row.hasActivity,
    activityScore: null,
    status: 'In Progress',
  }));
}

/**
 * Non-destructively merges a batch template into an existing trainee's Week X topics.
 * Preserves all entered scores, statuses, and carried-over topics; appends any new template rows
 * not yet present (matched by module + topic title).
 */
export function mergeBatchTemplateIntoTopics(
  existingTopics: StudyTopicItem[],
  templateRows: StudyTopicTemplateRow[],
  weekNumber: number
): { merged: StudyTopicItem[]; addedCount: number } {
  const existingKeys = new Set(
    existingTopics
      .filter((t) => t.period === 'current')
      .map((t) => `${t.moduleName.trim().toLowerCase()}::${t.title.trim().toLowerCase()}`)
  );

  const additions: StudyTopicItem[] = [];
  for (const row of templateRows) {
    const key = `${row.moduleName.trim().toLowerCase()}::${row.title.trim().toLowerCase()}`;
    if (!row.title.trim() || existingKeys.has(key)) continue;
    existingKeys.add(key);
    additions.push({
      id: createId('topic'),
      origin: 'current',
      period: 'current',
      periodWeekNumber: weekNumber,
      moduleName: row.moduleName,
      title: row.title,
      hasQuiz: row.hasQuiz,
      quizScore: null,
      hasActivity: row.hasActivity,
      activityScore: null,
      status: 'In Progress',
    });
  }

  return {
    merged: [...existingTopics, ...additions],
    addedCount: additions.length,
  };
}

/**
 * Strips raw Word text and comments completely, keeping ONLY compact anonymized snapshot fields,
 * including optional Study Topics and exact weekly net score totals.
 */
export function buildCompactWeekSnapshot(
  weekNumber: number,
  weekEndingDate: string,
  cases: CaseCardData[],
  overallSummaryRendered: string,
  traineeName: string,
  studyOptions?: {
    studyTopics: StudyTopicItem[];
    metrics: StudyScoreSummaryMetrics;
    trainerFeedback?: CommentItem[];
    summaryVariationIndex?: number;
    summaryBucketKey?: string;
  }
): WeekSnapshot {
  const compactCases: CompactCaseSnapshot[] = cases.map((c) => ({
    title: c.title.trim() || 'Untitled Case',
    period: c.period,
    periodWeekNumber: c.periodWeekNumber,
    firstDraft: c.firstDraft,
    revisedDraft: c.revisedDraft,
    includeRubrics: c.includeRubrics,
    ...(c.includeRubrics
      ? {
          technicalAccuracy: c.technicalAccuracy,
          formatting: c.formatting,
          turnaroundDuration: c.turnaroundDuration.trim() || undefined,
          turnaroundUnit: c.turnaroundUnit,
          turnaroundPacing: c.turnaroundPacing,
          urgentClientWork: c.urgentClientWork,
          urgentWorkNote: c.urgentClientWork ? c.urgentWorkNote.trim() || undefined : undefined,
          variationIndices: {
            technical: ((c.variationIndices.technical % 10) + 10) % 10,
            formatting: ((c.variationIndices.formatting % 10) + 10) % 10,
            turnaround: ((c.variationIndices.turnaround % 10) + 10) % 10,
          },
        }
      : {}),
  }));

  const validTopics = (studyOptions?.studyTopics ?? []).filter(
    (t) => t.title.trim().length > 0 || t.quizScore !== null || t.activityScore !== null
  );

  const compactStudyTopics: CompactStudyTopicSnapshot[] = validTopics.map((t) => ({
    period: t.period,
    periodWeekNumber: t.periodWeekNumber,
    moduleName: t.moduleName.trim() || 'General Curriculum',
    title: t.title.trim() || 'Untitled Topic',
    hasQuiz: t.hasQuiz,
    quizScore: t.hasQuiz && t.quizScore !== null ? clampScore(t.quizScore) : null,
    hasActivity: t.hasActivity,
    activityScore: t.hasActivity && t.activityScore !== null ? clampScore(t.activityScore) : null,
    status: t.status,
  }));

  const maskedTrainerFeedback = (studyOptions?.trainerFeedback ?? [])
    .map((f) => f.text.trim())
    .filter(Boolean)
    .map((text) => maskTraineeName(text, traineeName));

  const hasStudyTotals =
    studyOptions &&
    (studyOptions.metrics.currentWeekScoredCount > 0 ||
      studyOptions.metrics.previousWeekScoredCount > 0 ||
      studyOptions.metrics.weekNetCount > 0 ||
      studyOptions.metrics.weekNetSum !== 0);

  return {
    weekNumber,
    weekEndingDate,
    savedAt: new Date().toISOString(),
    cases: compactCases,
    ...(compactStudyTopics.length > 0 ? { studyTopics: compactStudyTopics } : {}),
    ...(hasStudyTotals && studyOptions
      ? {
          studyScoreTotals: {
            currentWeekSum: studyOptions.metrics.currentWeekSum,
            currentWeekCount: studyOptions.metrics.currentWeekScoredCount,
            previousWeeksSum: studyOptions.metrics.previousWeeksSum,
            previousWeeksCount: studyOptions.metrics.previousWeekScoredCount,
            netSum: studyOptions.metrics.weekNetSum,
            netCount: studyOptions.metrics.weekNetCount,
          },
        }
      : {}),
    ...(typeof studyOptions?.summaryVariationIndex === 'number'
      ? { studySummaryVariationIndex: studyOptions.summaryVariationIndex }
      : {}),
    ...(studyOptions?.summaryBucketKey
      ? { studySummaryBucketKey: studyOptions.summaryBucketKey }
      : {}),
    ...(maskedTrainerFeedback.length > 0 ? { trainerFeedback: maskedTrainerFeedback } : {}),
    overallSummary: maskTraineeName(overallSummaryRendered.trim(), traineeName),
  };
}

/**
 * Reconstructs editable StudyTopicItem[] from a saved WeekSnapshot in Rolling Memory.
 * For carried-over previous-week rows, inspects earlier saved snapshots (< snap.weekNumber)
 * so previously counted scores are properly flagged and never double-counted.
 */
export function hydrateStudyTopicsFromSnapshot(
  snap: WeekSnapshot,
  rollingHistory: WeekSnapshot[]
): StudyTopicItem[] {
  const savedTopics = snap.studyTopics ?? [];
  if (savedTopics.length === 0) return [];

  const priorTopicScoreMap = new Map<
    string,
    { quizScore: number | null; activityScore: number | null }
  >();
  const earlierSnaps = [...rollingHistory]
    .filter((h) => h.weekNumber < snap.weekNumber)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  for (const prevSnap of earlierSnaps) {
    for (const pt of prevSnap.studyTopics ?? []) {
      const originWeek = pt.periodWeekNumber || prevSnap.weekNumber;
      const key = `${originWeek}::${(pt.moduleName || 'General Curriculum').trim().toLowerCase()}::${pt.title.trim().toLowerCase()}`;
      priorTopicScoreMap.set(key, {
        quizScore: pt.hasQuiz ? pt.quizScore : null,
        activityScore: pt.hasActivity ? pt.activityScore : null,
      });
    }
  }

  return savedTopics.map((t) => {
    const isPrev = t.period === 'previous';
    const key = `${t.periodWeekNumber}::${(t.moduleName || 'General Curriculum').trim().toLowerCase()}::${t.title.trim().toLowerCase()}`;
    const prior = isPrev ? priorTopicScoreMap.get(key) : undefined;

    return {
      id: createId('topic'),
      origin: isPrev ? (prior ? 'carried-over' : 'manual-previous') : 'current',
      period: t.period,
      periodWeekNumber: t.periodWeekNumber,
      moduleName: t.moduleName,
      title: t.title,
      hasQuiz: t.hasQuiz,
      quizScore: t.hasQuiz ? t.quizScore : null,
      hasActivity: t.hasActivity,
      activityScore: t.hasActivity ? t.activityScore : null,
      status: t.status,
      ...(prior && prior.quizScore !== null
        ? { carriedQuizAlreadyCounted: true, priorQuizScore: prior.quizScore }
        : {}),
      ...(prior && prior.activityScore !== null
        ? { carriedActivityAlreadyCounted: true, priorActivityScore: prior.activityScore }
        : {}),
    };
  });
}

/**
 * Reconstructs editable Trainer Feedback items from a saved WeekSnapshot, unmasking [Trainee].
 */
export function hydrateTrainerFeedbackFromSnapshot(
  snap: WeekSnapshot,
  traineeName: string
): CommentItem[] {
  return (snap.trainerFeedback ?? []).map((line) => ({
    id: createId('fb'),
    text: unmaskTraineeName(line, traineeName),
  }));
}

/**
 * Reconstructs editable CaseCardData[] from a saved WeekSnapshot in Rolling Memory.
 * Preserves titles, periods, draft statuses, rubrics, turnaround metrics, urgent notes, and variation indices.
 */
export function hydrateCasesFromSnapshot(snap: WeekSnapshot): CaseCardData[] {
  let seenCurrent = false;
  return snap.cases.map((c) => {
    const isPrev = c.period === 'previous';
    const origin = isPrev
      ? ('carried-over' as const)
      : !seenCurrent
      ? ((seenCurrent = true), ('default-current' as const))
      : ('added-current' as const);

    return {
      id: createId('case'),
      origin,
      period: c.period,
      periodWeekNumber: c.periodWeekNumber,
      title: c.title,
      firstDraft: c.firstDraft,
      revisedDraft: c.revisedDraft,
      includeRubrics: c.includeRubrics,
      technicalAccuracy: c.technicalAccuracy ?? 'On Track',
      formatting: c.formatting ?? 'On Track',
      turnaroundDuration: c.turnaroundDuration ?? '5',
      turnaroundUnit: c.turnaroundUnit ?? 'hours',
      turnaroundPacing: c.turnaroundPacing ?? 'On Track',
      urgentClientWork: Boolean(c.urgentClientWork),
      urgentWorkNote: c.urgentWorkNote ?? '',
      comments: [],
      variationIndices: c.variationIndices
        ? {
            technical: c.variationIndices.technical,
            formatting: c.variationIndices.formatting,
            turnaround: c.variationIndices.turnaround,
          }
        : { technical: 0, formatting: 0, turnaround: 0 },
      isCollapsed: false,
    };
  });
}

/**
 * Upserts a week snapshot into the 4-week rolling window. Whenever an older week rolls off the
 * 4-week detailed history cap, its net study score sum and count are automatically folded into
 * `archivedStudyScores` so lifetime Overall Average stays 100% mathematically accurate forever.
 */
export function upsertWeekInRollingHistoryWithArchive(
  existingHistory: WeekSnapshot[],
  newSnapshot: WeekSnapshot,
  existingArchived?: ArchivedStudyScores
): { history: WeekSnapshot[]; archivedStudyScores?: ArchivedStudyScores } {
  const filtered = existingHistory.filter((snap) => snap.weekNumber !== newSnapshot.weekNumber);
  const merged = [newSnapshot, ...filtered];
  merged.sort((a, b) => b.weekNumber - a.weekNumber);

  const kept = merged.slice(0, MAX_ROLLING_WEEKS);
  const rolledOff = merged.slice(MAX_ROLLING_WEEKS);

  let nextArchived: ArchivedStudyScores | undefined = existingArchived
    ? {
        sum: existingArchived.sum,
        count: existingArchived.count,
        archivedWeeks: [...existingArchived.archivedWeeks],
      }
    : undefined;

  for (const oldSnap of rolledOff) {
    const totals = computeSnapshotFallbackNetTotals(oldSnap);
    if (totals.count === 0 && totals.sum === 0) continue;
    if (!nextArchived) {
      nextArchived = { sum: 0, count: 0, archivedWeeks: [] };
    }
    if (!nextArchived.archivedWeeks.includes(oldSnap.weekNumber)) {
      nextArchived.sum += totals.sum;
      nextArchived.count += totals.count;
      nextArchived.archivedWeeks.push(oldSnap.weekNumber);
    }
  }

  if (nextArchived) {
    nextArchived.archivedWeeks.sort((a, b) => a - b);
    if (nextArchived.count === 0 && nextArchived.archivedWeeks.length === 0) {
      nextArchived = undefined;
    }
  }

  return {
    history: kept,
    archivedStudyScores: nextArchived,
  };
}

export function upsertWeekInRollingHistory(
  existingHistory: WeekSnapshot[],
  newSnapshot: WeekSnapshot
): WeekSnapshot[] {
  return upsertWeekInRollingHistoryWithArchive(existingHistory, newSnapshot).history;
}

/**
 * Scans all prior saved weeks in rolling memory (oldest to newest) to determine
 * the latest known status of each SoA case. Returns any case whose latest First Draft
 * or Revised Draft is not "Completed" and that is not already in activeCases.
 */
export function getCarryoverCandidates(
  trainee: TraineeProfile | undefined,
  currentWeekNumber: number,
  activeCases: CaseCardData[]
): CarryoverCandidate[] {
  if (!trainee || trainee.history.length === 0) return [];

  // Strictly scan prior weeks (< currentWeekNumber) so future weeks never leak into earlier weeks
  const snapshotsToScan = [...trainee.history]
    .filter((snap) => snap.weekNumber < currentWeekNumber)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  if (snapshotsToScan.length === 0) return [];

  const latestCaseByKey = new Map<string, CarryoverCandidate>();

  for (const snapshot of snapshotsToScan) {
    for (const c of snapshot.cases) {
      const normalizedTitle = c.title.trim().toLowerCase();
      if (!normalizedTitle) continue;
      const originWeek = c.periodWeekNumber || snapshot.weekNumber;
      const key = `${originWeek}::${normalizedTitle}`;
      latestCaseByKey.set(key, {
        fromWeekNumber: originWeek,
        caseData: c,
      });
    }
  }

  const activeKeys = new Set(
    activeCases.map((c) => `${c.periodWeekNumber}::${c.title.trim().toLowerCase()}`)
  );

  const openCandidates: CarryoverCandidate[] = [];
  for (const [key, candidate] of latestCaseByKey.entries()) {
    const isBothCompleted =
      candidate.caseData.firstDraft === 'Completed' &&
      candidate.caseData.revisedDraft === 'Completed';
    if (!isBothCompleted && !activeKeys.has(key)) {
      openCandidates.push(candidate);
    }
  }

  openCandidates.sort((a, b) => a.fromWeekNumber - b.fromWeekNumber);
  return openCandidates;
}

/**
 * Scans all prior saved weeks in rolling memory (oldest to newest) to determine
 * the latest known status of each self-paced study topic. Returns any topic whose latest
 * status is NOT "Completed" and that is not already in activeTopics.
 */
export function getStudyCarryoverCandidates(
  trainee: TraineeProfile | undefined,
  currentWeekNumber: number,
  activeTopics: StudyTopicItem[]
): StudyCarryoverCandidate[] {
  if (!trainee || trainee.history.length === 0) return [];

  const snapshotsToScan = [...trainee.history]
    .filter((snap) => snap.weekNumber < currentWeekNumber)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  if (snapshotsToScan.length === 0) return [];

  const latestTopicByKey = new Map<string, StudyCarryoverCandidate>();

  for (const snapshot of snapshotsToScan) {
    for (const topic of snapshot.studyTopics ?? []) {
      const normalizedTitle = topic.title.trim().toLowerCase();
      if (!normalizedTitle) continue;
      const normalizedModule = (topic.moduleName || 'General Curriculum').trim().toLowerCase();
      const originWeek = topic.periodWeekNumber || snapshot.weekNumber;
      const key = `${originWeek}::${normalizedModule}::${normalizedTitle}`;
      latestTopicByKey.set(key, {
        fromWeekNumber: originWeek,
        topicData: topic,
      });
    }
  }

  const activeKeys = new Set(
    activeTopics.map(
      (t) =>
        `${t.periodWeekNumber}::${(t.moduleName || 'General Curriculum').trim().toLowerCase()}::${t.title.trim().toLowerCase()}`
    )
  );

  const openCandidates: StudyCarryoverCandidate[] = [];
  for (const [key, candidate] of latestTopicByKey.entries()) {
    if (candidate.topicData.status !== 'Completed' && !activeKeys.has(key)) {
      openCandidates.push(candidate);
    }
  }

  openCandidates.sort((a, b) => a.fromWeekNumber - b.fromWeekNumber);
  return openCandidates;
}

export function serializeBackupPayload(
  trainees: TraineeProfile[],
  batches: string[],
  studyTemplates?: BatchWeekTopicTemplates
): string {
  const payload: ExportBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    batches: mergeBatchLists(batches, trainees),
    trainees,
    ...(studyTemplates && Object.keys(studyTemplates).length > 0 ? { studyTemplates } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportTraineesBackup(
  trainees: TraineeProfile[],
  batches: string[],
  studyTemplates?: BatchWeekTopicTemplates
): void {
  const json = serializeBackupPayload(trainees, batches, studyTemplates);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `paraplanning-history-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ImportedBackupResult {
  trainees: TraineeProfile[];
  batches: string[];
  studyTemplates: BatchWeekTopicTemplates;
}

export function parseImportedBackup(rawJson: string): ImportedBackupResult {
  const parsed = JSON.parse(rawJson) as unknown;

  let list: unknown[] = [];
  let rawBatches: string[] = [];
  let rawTemplates: unknown = undefined;

  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'trainees' in parsed &&
    Array.isArray((parsed as { trainees: unknown }).trainees)
  ) {
    const obj = parsed as { trainees: unknown[]; batches?: unknown; studyTemplates?: unknown };
    list = obj.trainees;
    rawTemplates = obj.studyTemplates;
    if (Array.isArray(obj.batches)) {
      rawBatches = obj.batches.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0
      );
    }
  } else {
    throw new Error('Invalid backup format: expected a trainees array.');
  }

  const sanitized: TraineeProfile[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;

    const rawHistory = Array.isArray(obj.history) ? obj.history : [];
    const validHistory: WeekSnapshot[] = rawHistory
      .filter((h): h is WeekSnapshot =>
        Boolean(h && typeof h === 'object' && typeof (h as WeekSnapshot).weekNumber === 'number')
      )
      .sort((a, b) => b.weekNumber - a.weekNumber)
      .slice(0, MAX_ROLLING_WEEKS);

    sanitized.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : createId('trainee'),
      name,
      batch:
        typeof obj.batch === 'string' && obj.batch.trim() ? obj.batch.trim() : DEFAULT_BATCH,
      defaultRecipientName:
        typeof obj.defaultRecipientName === 'string' ? obj.defaultRecipientName : '',
      defaultTrainerName: typeof obj.defaultTrainerName === 'string' ? obj.defaultTrainerName : '',
      history: validHistory,
      archivedStudyScores: normalizeArchivedStudyScores(obj.archivedStudyScores),
    });
  }

  if (sanitized.length === 0 && rawBatches.length === 0) {
    throw new Error('No valid trainee profiles were found in the imported file.');
  }

  const normalizedTrainees = normalizeTraineeHistory(sanitized);
  const mergedBatches = mergeBatchLists(rawBatches, normalizedTrainees);
  const canonicalTrainees = normalizedTrainees.map((t) => ({
    ...t,
    batch: canonicalizeBatchName(t.batch, mergedBatches),
  }));

  return {
    trainees: canonicalTrainees,
    batches: mergedBatches,
    studyTemplates: normalizeStudyTemplates(rawTemplates),
  };
}
