import type {
  ArchivedStudyScores,
  CompactStudyTopicSnapshot,
  DraftStatus,
  StudyScoreSummaryMetrics,
  StudyScoreTier,
  StudyScoreTrend,
  StudyTopicItem,
  WeekSnapshot,
} from '../types';
import { cleanTextLine } from './docxParser';

export const STRONG_SCORE_THRESHOLD = 95;
export const ON_TRACK_SCORE_THRESHOLD = 85;
export const TREND_THRESHOLD_POINTS = 0.5;

/**
 * Automatically updates topic status based on the ticked Quiz and/or Activity boxes (both forward and backward):
 * - Applies ONLY when at least one of Quiz or Activity is ticked.
 * - If all ticked boxes have a score > 0 -> Completed.
 * - Otherwise (partial or no scores in ticked boxes, including clearing a score or entering 0) -> In Progress.
 * - Not Started is never auto-selected; it remains strictly a manual override via the Status dropdown.
 */
export function deriveAutoTopicStatus(topic: {
  hasQuiz: boolean;
  quizScore: number | null;
  hasActivity: boolean;
  activityScore: number | null;
  status: DraftStatus;
}): DraftStatus {
  const { hasQuiz, quizScore, hasActivity, activityScore, status } = topic;
  if (!hasQuiz && !hasActivity) return status;

  const quizScored =
    hasQuiz && typeof quizScore === 'number' && Number.isFinite(quizScore) && quizScore > 0;
  const activityScored =
    hasActivity &&
    typeof activityScore === 'number' &&
    Number.isFinite(activityScore) &&
    activityScore > 0;

  const allTickedScored = (!hasQuiz || quizScored) && (!hasActivity || activityScored);
  return allTickedScored ? 'Completed' : 'In Progress';
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value * 100) / 100));
}

export function formatScorePercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1).replace(/\.0$/, '')}%`;
}

export function formatAveragePercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function getScoreTier(weeklyAverage: number | null): StudyScoreTier | null {
  if (weeklyAverage === null) return null;
  if (weeklyAverage >= STRONG_SCORE_THRESHOLD) return 'Strong';
  if (weeklyAverage >= ON_TRACK_SCORE_THRESHOLD) return 'On Track';
  return 'Needs Focus';
}

export function getScoreTrend(
  overallAverage: number | null,
  priorOverallAverage: number | null
): { trend: StudyScoreTrend; delta: number | null } {
  if (overallAverage === null || priorOverallAverage === null) {
    return { trend: 'Baseline', delta: null };
  }
  const delta = Math.round((overallAverage - priorOverallAverage) * 100) / 100;
  if (delta > TREND_THRESHOLD_POINTS) {
    return { trend: 'Improving', delta };
  }
  if (delta < -TREND_THRESHOLD_POINTS) {
    return { trend: 'Dipping', delta };
  }
  return { trend: 'Steady', delta };
}

/**
 * Fallback computation for legacy/imported snapshots that contain studyTopics without precomputed studyScoreTotals.
 */
export function computeSnapshotFallbackNetTotals(snap: WeekSnapshot): {
  sum: number;
  count: number;
} {
  if (snap.studyScoreTotals) {
    return {
      sum: snap.studyScoreTotals.netSum,
      count: snap.studyScoreTotals.netCount,
    };
  }
  const topics = snap.studyTopics ?? [];
  let sum = 0;
  let count = 0;
  for (const t of topics) {
    if (t.hasQuiz && typeof t.quizScore === 'number' && Number.isFinite(t.quizScore)) {
      sum += clampScore(t.quizScore);
      count += 1;
    }
    if (t.hasActivity && typeof t.activityScore === 'number' && Number.isFinite(t.activityScore)) {
      sum += clampScore(t.activityScore);
      count += 1;
    }
  }
  return { sum, count };
}

/**
 * Computes exact Previous Week(s) Average, Current Week Average, Cumulative Overall Average
 * (combining archived weeks beyond the 4-week rolling window + retained prior weeks + live current week),
 * and trend direction with zero double-counting of carried-over prior scores.
 */
export function computeStudyScoreMetrics(
  topics: StudyTopicItem[],
  currentWeek: number,
  rollingHistory: WeekSnapshot[],
  archivedStudyScores?: ArchivedStudyScores
): StudyScoreSummaryMetrics {
  let previousWeeksSum = 0;
  let previousWeekScoredCount = 0;
  const previousWeekSet = new Set<number>();

  let currentWeekSum = 0;
  let currentWeekScoredCount = 0;

  let weekNetSum = 0;
  let weekNetCount = 0;

  for (const topic of topics) {
    const isPrev = topic.period === 'previous';
    const hasValidQuiz =
      topic.hasQuiz && typeof topic.quizScore === 'number' && Number.isFinite(topic.quizScore);
    const hasValidActivity =
      topic.hasActivity &&
      typeof topic.activityScore === 'number' &&
      Number.isFinite(topic.activityScore);

    if (hasValidQuiz) {
      const score = clampScore(topic.quizScore as number);
      if (isPrev) {
        previousWeeksSum += score;
        previousWeekScoredCount += 1;
        previousWeekSet.add(topic.periodWeekNumber);
      } else {
        currentWeekSum += score;
        currentWeekScoredCount += 1;
      }

      if (isPrev && topic.carriedQuizAlreadyCounted) {
        const prior =
          typeof topic.priorQuizScore === 'number' && Number.isFinite(topic.priorQuizScore)
            ? clampScore(topic.priorQuizScore)
            : score;
        // Only apply delta if the trainer updated an already-counted carried score
        weekNetSum += score - prior;
      } else {
        weekNetSum += score;
        weekNetCount += 1;
      }
    }

    if (hasValidActivity) {
      const score = clampScore(topic.activityScore as number);
      if (isPrev) {
        previousWeeksSum += score;
        previousWeekScoredCount += 1;
        previousWeekSet.add(topic.periodWeekNumber);
      } else {
        currentWeekSum += score;
        currentWeekScoredCount += 1;
      }

      if (isPrev && topic.carriedActivityAlreadyCounted) {
        const prior =
          typeof topic.priorActivityScore === 'number' && Number.isFinite(topic.priorActivityScore)
            ? clampScore(topic.priorActivityScore)
            : score;
        weekNetSum += score - prior;
      } else {
        weekNetSum += score;
        weekNetCount += 1;
      }
    }
  }

  // Gather prior cumulative totals from archived weeks (older than 4-week cap) + retained history weeks (< currentWeek)
  const archivedWeeksSet = new Set(archivedStudyScores?.archivedWeeks ?? []);
  let priorSum =
    archivedStudyScores && Number.isFinite(archivedStudyScores.sum) ? archivedStudyScores.sum : 0;
  let priorCount =
    archivedStudyScores && Number.isFinite(archivedStudyScores.count)
      ? Math.max(0, Math.floor(archivedStudyScores.count))
      : 0;

  for (const snap of rollingHistory) {
    // Exclude active currentWeek (recalculated live) and any future weeks if trainer steps back
    if (snap.weekNumber >= currentWeek) continue;
    if (archivedWeeksSet.has(snap.weekNumber)) continue;
    const totals = computeSnapshotFallbackNetTotals(snap);
    priorSum += totals.sum;
    priorCount += totals.count;
  }

  const previousWeekAverage =
    previousWeekScoredCount > 0 ? previousWeeksSum / previousWeekScoredCount : null;
  const currentWeekAverage =
    currentWeekScoredCount > 0 ? currentWeekSum / currentWeekScoredCount : null;

  const reportWeeklyAverage = currentWeekAverage ?? previousWeekAverage;
  const priorOverallAverage = priorCount > 0 ? priorSum / priorCount : null;

  const combinedCount = priorCount + weekNetCount;
  const combinedSum = priorSum + weekNetSum;
  const overallAverage = combinedCount > 0 ? combinedSum / combinedCount : null;

  const { trend, delta } = getScoreTrend(overallAverage, priorOverallAverage);
  const tier = getScoreTier(reportWeeklyAverage);

  return {
    previousWeekAverage,
    previousWeekScoredCount,
    previousWeekNumbers: Array.from(previousWeekSet).sort((a, b) => a - b),
    currentWeekAverage,
    currentWeekScoredCount,
    reportWeeklyAverage,
    priorOverallAverage,
    priorOverallCount: priorCount,
    overallAverage,
    overallScoredCount: combinedCount,
    overallTrendDelta: delta,
    trend,
    tier,
    weekNetSum,
    weekNetCount,
    currentWeekSum,
    previousWeeksSum,
  };
}

export interface GroupedStudyModule {
  moduleKey: string;
  moduleName: string;
  topics: StudyTopicItem[];
}

/**
 * Groups study topics into clean Module Header bands for the condensed Outlook/Gmail table.
 * Preserves module order (placing modules with earlier-week items first, then current-week order)
 * and sorts topics within each module from oldest week to current week.
 */
export function groupStudyTopicsByModule(topics: StudyTopicItem[]): GroupedStudyModule[] {
  const map = new Map<string, GroupedStudyModule>();
  const order: string[] = [];

  for (const topic of topics) {
    const cleanModule = topic.moduleName.trim() || 'General Curriculum';
    const key = cleanModule.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.topics.push(topic);
    } else {
      map.set(key, {
        moduleKey: key,
        moduleName: cleanModule,
        topics: [topic],
      });
      order.push(key);
    }
  }

  const groups = order.map((key) => {
    const group = map.get(key)!;
    const sortedTopics = [...group.topics].sort((a, b) => {
      if (a.period !== b.period) {
        return a.period === 'previous' ? -1 : 1;
      }
      return a.periodWeekNumber - b.periodWeekNumber;
    });
    return { ...group, topics: sortedTopics };
  });

  // Keep modules that contain carried-over previous-week items before purely new current-week modules
  groups.sort((a, b) => {
    const aHasPrev = a.topics.some((t) => t.period === 'previous');
    const bHasPrev = b.topics.some((t) => t.period === 'previous');
    if (aHasPrev !== bHasPrev) {
      return aHasPrev ? -1 : 1;
    }
    return 0;
  });

  return groups;
}

export function formatStudyPeriodCell(topic: StudyTopicItem | CompactStudyTopicSnapshot): string {
  if (topic.period === 'previous') {
    return `Week ${topic.periodWeekNumber} (Prev.)`;
  }
  return `Week ${topic.periodWeekNumber}`;
}

export function formatPreviousWeeksLabel(weekNumbers: number[]): string {
  if (weekNumbers.length === 0) return 'Previous Week Average';
  if (weekNumbers.length === 1) return `Previous Week Average (Week ${weekNumbers[0]})`;
  return `Previous Weeks Average (Weeks ${weekNumbers.join(', ')})`;
}

/**
 * Cleans and splits pasted Trainer Feedback (bulleted, numbered, inline bullet-separated,
 * or multi-line notes) into separate, crisp, deduplicated feedback items.
 */
export function parsePastedTrainerFeedback(rawText: string): string[] {
  if (!rawText.trim()) return [];

  // Normalize line breaks and split inline bullet characters (e.g. "• Item 1 • Item 2")
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\s+[\u2022\u25CF\u25AA\u25E6\u2023]\s+/g, '\n');

  const rawLines = normalized.split('\n');
  const seen = new Set<string>();
  const items: string[] = [];

  for (const rawLine of rawLines) {
    let line = cleanTextLine(rawLine);
    if (!line) continue;

    // Strip common bullet symbols, checkboxes, and list numbering prefixes
    line = line
      .replace(/^[\u2022\u00B7\u25AA\u25AB\u25E6\u25CF\u25CB\u2023\u2043\-*+>]+\s*/g, '')
      .replace(/^\[[ xX]?\]\s*/g, '')
      .replace(/^\(?\d{1,3}[.)]\s+/g, '')
      .replace(/^[a-zA-Z][.)]\s+/g, '')
      .trim();

    if (!line) continue;

    // Capitalize leading letter and ensure clean terminal punctuation
    line = line.charAt(0).toUpperCase() + line.slice(1);
    if (!/[.!?]$/.test(line)) {
      line = `${line}.`;
    }

    const dedupeKey = line.toLowerCase();
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      items.push(line);
    }
  }

  return items;
}
