import type {
  CaseCardData,
  CommentItem,
  DraftStatus,
  StudyScoreSummaryMetrics,
  StudyTopicItem,
} from '../types';
import { getRubricSentences } from './rubricPhrasing';
import {
  formatAveragePercent,
  formatPreviousWeeksLabel,
  formatScorePercent,
  formatStudyPeriodCell,
  groupStudyTopicsByModule,
} from './studyScores';
import { unmaskTraineeName } from './storage';

export interface EmailBuildInput {
  traineeName: string;
  recipientName: string;
  trainerName: string;
  currentWeek: number;
  weekEndingDate: string;
  cases: CaseCardData[];
  includeSoaSection: boolean;
  studyTopics: StudyTopicItem[];
  studyMetrics: StudyScoreSummaryMetrics;
  trainerFeedback: CommentItem[];
  includeStudySection: boolean;
  /** Stored with [Trainee] token or plain text; automatically unmasked on render */
  overallSummaryTemplate: string;
}

export function sortCasesForEmail(cases: CaseCardData[]): CaseCardData[] {
  return [...cases].sort((a, b) => {
    if (a.period !== b.period) {
      return a.period === 'previous' ? -1 : 1;
    }
    return a.periodWeekNumber - b.periodWeekNumber;
  });
}

export function formatPeriodLabel(caseData: CaseCardData, currentWeek?: number): string {
  if (caseData.period === 'previous') {
    return `Previous Week (Week ${caseData.periodWeekNumber})`;
  }
  if (currentWeek !== undefined && caseData.periodWeekNumber > currentWeek) {
    return `Upcoming Week (Week ${caseData.periodWeekNumber})`;
  }
  return `Current Week (Week ${caseData.periodWeekNumber})`;
}

export function formatWeekEndingDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getStatusCellStyle(status: DraftStatus): {
  color: string;
  backgroundColor: string;
  fontWeight: string;
} {
  switch (status) {
    case 'Completed':
      return {
        color: '#166534',
        backgroundColor: '#dcfce7',
        fontWeight: '700',
      };
    case 'In Progress':
      return {
        color: '#92400e',
        backgroundColor: '#fef3c7',
        fontWeight: '700',
      };
    case 'Not Started':
    default:
      return {
        color: '#475569',
        backgroundColor: '#f1f5f9',
        fontWeight: '600',
      };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEmailSubject(traineeName: string, currentWeek: number): string {
  const cleanName = traineeName.trim() || 'Trainee';
  return `Weekly Paraplanning Training Update – ${cleanName} (Week ${currentWeek})`;
}

function formatScoreCellHtml(hasComponent: boolean, score: number | null): string {
  if (!hasComponent) {
    return '<span style="color: #94a3b8;">&mdash;</span>';
  }
  if (score === null) {
    return '<span style="color: #64748b; font-style: italic; font-size: 12px;">Pending</span>';
  }
  return `<strong style="color: #0f172a; font-weight: 600;">${escapeHtml(formatScorePercent(score))}</strong>`;
}

function formatScoreCellPlain(hasComponent: boolean, score: number | null): string {
  if (!hasComponent) return '—';
  if (score === null) return 'Pending';
  return formatScorePercent(score);
}

/**
 * Generates clean, Outlook Desktop / Outlook Web / Gmail-safe inline-styled HTML.
 * Supports Self-Paced Study (Quizzes & Activities), SoA Writing Cases, or Mixed Mode in one email.
 * Strictly avoids CSS classes, flexbox, grid, or border-radius pills that break on paste.
 */
export function buildEmailHtml(input: EmailBuildInput): string {
  const sortedCases = sortCasesForEmail(input.cases);
  const groupedStudy = groupStudyTopicsByModule(input.studyTopics);
  const nonEmptyTrainerFeedback = input.trainerFeedback
    .map((f) => f.text.trim())
    .filter(Boolean);

  const traineeDisplay = input.traineeName.trim() || 'the trainee';
  const recipientDisplay = input.recipientName.trim() || 'Team';
  const weekEndingFormatted = formatWeekEndingDisplay(input.weekEndingDate);
  const overallSummary = unmaskTraineeName(input.overallSummaryTemplate, traineeDisplay);
  const isMixedMode = input.includeStudySection && input.includeSoaSection;

  const introDateClause = weekEndingFormatted
    ? ` (week ending ${escapeHtml(weekEndingFormatted)})`
    : '';

  // 1. Self-Paced Study Section (Condensed Single Table + Score Summary + Trainer Feedback)
  let studySectionHtml = '';
  if (input.includeStudySection) {
    const studyRowsHtml = groupedStudy
      .map((group) => {
        const moduleHeaderRow = `
          <tr>
            <td colspan="5" style="padding: 8px 12px; border: 1px solid #cbd5e1; background-color: #eef3f8; color: #102a43; font-size: 13px; font-weight: 700;">${escapeHtml(group.moduleName)}</td>
          </tr>`;

        const topicRows = group.topics
          .map((t) => {
            const periodText = formatStudyPeriodCell(t);
            const topicTitle = t.title.trim() || 'Untitled Topic';
            const statusStyle = getStatusCellStyle(t.status);

            return `
          <tr>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-size: 12px; color: #475569; background-color: #ffffff; vertical-align: middle; white-space: nowrap;">${escapeHtml(periodText)}</td>
            <td style="padding: 8px 12px; border: 1px solid #cbd5e1; font-size: 13px; color: #0f172a; background-color: #ffffff; vertical-align: middle;">${escapeHtml(topicTitle)}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-size: 13px; text-align: center; background-color: #ffffff; vertical-align: middle; white-space: nowrap;">${formatScoreCellHtml(t.hasQuiz, t.quizScore)}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-size: 13px; text-align: center; background-color: #ffffff; vertical-align: middle; white-space: nowrap;">${formatScoreCellHtml(t.hasActivity, t.activityScore)}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-size: 12px; text-align: center; vertical-align: middle; color: ${statusStyle.color}; background-color: ${statusStyle.backgroundColor}; font-weight: ${statusStyle.fontWeight}; white-space: nowrap;"><span style="color: ${statusStyle.color}; font-weight: ${statusStyle.fontWeight};">${escapeHtml(t.status)}</span></td>
          </tr>`;
          })
          .join('');

        return `${moduleHeaderRow}${topicRows}`;
      })
      .join('');

    const studyHeadingHtml = isMixedMode
      ? `<h3 style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #102a43;">Self-Paced Study Progress &amp; Assessment Scores</h3>`
      : `<h3 style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #102a43;">Curriculum Progress &amp; Assessment Scores</h3>`;

    const studyTableHtml =
      groupedStudy.length > 0
        ? `
      <table cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin: 0 0 18px 0; font-family: Calibri, Arial, Helvetica, sans-serif;">
        <thead>
          <tr>
            <th align="left" style="padding: 9px 10px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 12px; font-weight: 700; text-align: left; white-space: nowrap;">Period</th>
            <th align="left" style="padding: 9px 12px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 12px; font-weight: 700; text-align: left;">Topic</th>
            <th align="center" style="padding: 9px 10px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 12px; font-weight: 700; text-align: center; white-space: nowrap;">Quiz</th>
            <th align="center" style="padding: 9px 10px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 12px; font-weight: 700; text-align: center; white-space: nowrap;">Activity</th>
            <th align="center" style="padding: 9px 10px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 12px; font-weight: 700; text-align: center; white-space: nowrap;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${studyRowsHtml}
        </tbody>
      </table>`
        : '';

    const m = input.studyMetrics;
    const scoreItems: string[] = [];
    if (m.previousWeekAverage !== null) {
      scoreItems.push(
        `<li style="margin-bottom: 4px;"><strong style="color: #0f172a;">${escapeHtml(formatPreviousWeeksLabel(m.previousWeekNumbers))}:</strong> ${escapeHtml(formatAveragePercent(m.previousWeekAverage))}</li>`
      );
    }
    scoreItems.push(
      `<li style="margin-bottom: 4px;"><strong style="color: #0f172a;">Current Week Average (Week ${input.currentWeek}):</strong> ${
        m.currentWeekAverage !== null
          ? escapeHtml(formatAveragePercent(m.currentWeekAverage))
          : '<span style="color: #64748b; font-style: italic;">Pending</span>'
      }</li>`
    );
    const trendSuffix =
      m.overallAverage !== null && m.trend !== 'Baseline' ? ` (${m.trend})` : '';
    scoreItems.push(
      `<li style="margin-bottom: 4px;"><strong style="color: #0f172a;">Overall Average:</strong> ${
        m.overallAverage !== null
          ? `${escapeHtml(formatAveragePercent(m.overallAverage))}${escapeHtml(trendSuffix)}`
          : '<span style="color: #64748b; font-style: italic;">Pending</span>'
      }</li>`
    );

    const scoreSummaryHtml = `
      <div style="margin: 0 0 16px 0;">
        <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #102a43;">Score Summary</p>
        <ul style="margin: 0; padding-left: 20px; color: #1e293b; font-size: 14px; line-height: 1.55;">
          ${scoreItems.join('')}
        </ul>
      </div>`;

    const trainerFeedbackHtml =
      nonEmptyTrainerFeedback.length > 0
        ? `
      <div style="margin: 0 0 18px 0;">
        <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #102a43;">Trainer Feedback</p>
        <ul style="margin: 0; padding-left: 20px; color: #1e293b; font-size: 14px; line-height: 1.55;">
          ${nonEmptyTrainerFeedback
            .map((item) => `<li style="margin-bottom: 5px;">${escapeHtml(item)}</li>`)
            .join('')}
        </ul>
      </div>`
        : '';

    studySectionHtml = `
      <div style="margin-bottom: ${isMixedMode ? '22px' : '12px'};">
        ${studyHeadingHtml}
        ${studyTableHtml}
        ${scoreSummaryHtml}
        ${trainerFeedbackHtml}
      </div>`;
  }

  // 2. SoA Writing Section (Overview Table + Per-Case Qualitative Breakdown)
  let soaSectionHtml = '';
  if (input.includeSoaSection) {
    const tableRowsHtml = sortedCases
      .map((c) => {
        const periodLabel = formatPeriodLabel(c, input.currentWeek);
        const caseTitle = c.title.trim() || 'Untitled Case';
        const firstStyle = getStatusCellStyle(c.firstDraft);
        const revisedStyle = getStatusCellStyle(c.revisedDraft);

        return `
        <tr>
          <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-size: 13px; color: #334155; background-color: #ffffff; vertical-align: middle; white-space: nowrap;">${escapeHtml(periodLabel)}</td>
          <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-size: 13px; color: #0f172a; font-weight: 600; background-color: #ffffff; vertical-align: middle;">${escapeHtml(caseTitle)}</td>
          <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-size: 13px; text-align: center; vertical-align: middle; color: ${firstStyle.color}; background-color: ${firstStyle.backgroundColor}; font-weight: ${firstStyle.fontWeight}; white-space: nowrap;"><span style="color: ${firstStyle.color}; font-weight: ${firstStyle.fontWeight};">${escapeHtml(c.firstDraft)}</span></td>
          <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-size: 13px; text-align: center; vertical-align: middle; color: ${revisedStyle.color}; background-color: ${revisedStyle.backgroundColor}; font-weight: ${revisedStyle.fontWeight}; white-space: nowrap;"><span style="color: ${revisedStyle.color}; font-weight: ${revisedStyle.fontWeight};">${escapeHtml(c.revisedDraft)}</span></td>
        </tr>`;
      })
      .join('');

    const caseSectionsHtml = sortedCases
      .map((c) => {
        const heading = `${formatPeriodLabel(c, input.currentWeek)}: ${c.title.trim() || 'Untitled Case'}`;
        const rubrics = c.includeRubrics ? getRubricSentences(c) : null;
        const nonEmptyComments = c.comments.map((cm) => cm.text.trim()).filter(Boolean);

        const coreCompetencyHtml = rubrics
          ? `
          <p style="margin: 10px 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a5f;">Core Competency Summary</p>
          <ul style="margin: 0 0 12px 0; padding-left: 20px; color: #1e293b; font-size: 14px; line-height: 1.55;">
            <li style="margin-bottom: 5px;"><strong style="color: #0f172a;">Technical Accuracy (${escapeHtml(c.technicalAccuracy)}):</strong> ${escapeHtml(rubrics.technical.text)}</li>
            <li style="margin-bottom: 5px;"><strong style="color: #0f172a;">Formatting &amp; Presentation (${escapeHtml(c.formatting)}):</strong> ${escapeHtml(rubrics.formatting.text)}</li>
            <li style="margin-bottom: 5px;"><strong style="color: #0f172a;">Turnaround Time (${escapeHtml(c.turnaroundPacing)}):</strong> ${escapeHtml(rubrics.turnaround.text)}</li>
          </ul>`
          : '';

        const specificFeedbackHtml =
          nonEmptyComments.length > 0
            ? `
          <p style="margin: 10px 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a5f;">Specific Case Feedback</p>
          <ul style="margin: 0 0 12px 0; padding-left: 20px; color: #1e293b; font-size: 14px; line-height: 1.55;">
            ${nonEmptyComments
              .map((comment) => `<li style="margin-bottom: 5px;">${escapeHtml(comment)}</li>`)
              .join('')}
          </ul>`
            : '';

        const fallbackLine =
          !rubrics && nonEmptyComments.length === 0
            ? `<p style="margin: 6px 0 12px 0; font-size: 14px; color: #475569;">No additional qualitative notes recorded for this case.</p>`
            : '';

        return `
        <div style="margin-top: 20px; margin-bottom: 16px;">
          <h3 style="margin: 0 0 8px 0; font-size: 15px; font-weight: 700; color: #102a43;">${escapeHtml(heading)}</h3>
          ${coreCompetencyHtml}
          ${specificFeedbackHtml}
          ${fallbackLine}
        </div>`;
      })
      .join('');

    const soaHeaderHtml = isMixedMode
      ? `<h3 style="margin: 14px 0 10px 0; font-size: 15px; font-weight: 700; color: #102a43;">SoA Writing Case Progress</h3>`
      : '';

    soaSectionHtml = `
      <div>
        ${soaHeaderHtml}
        <table cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin: 0 0 20px 0; font-family: Calibri, Arial, Helvetica, sans-serif;">
          <thead>
            <tr>
              <th align="left" style="padding: 10px 12px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 13px; font-weight: 700; text-align: left;">Period</th>
              <th align="left" style="padding: 10px 12px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 13px; font-weight: 700; text-align: left;">Case Title</th>
              <th align="center" style="padding: 10px 12px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 13px; font-weight: 700; text-align: center;">First Draft</th>
              <th align="center" style="padding: 10px 12px; border: 1px solid #102a43; background-color: #102a43; color: #ffffff; font-size: 13px; font-weight: 700; text-align: center;">Revised Draft</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
        ${caseSectionsHtml}
      </div>`;
  }

  const summaryHeading = input.includeStudySection ? 'Overall Summary' : 'Overall Progress';

  return `<div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.55; color: #0f172a; max-width: 720px;">
  <p style="margin: 0 0 12px 0;">Hi ${escapeHtml(recipientDisplay)},</p>
  <p style="margin: 0 0 16px 0;">Please find below the Week ${input.currentWeek} paraplanning training progress update for <strong>${escapeHtml(traineeDisplay)}</strong>${introDateClause}.</p>

  ${studySectionHtml}
  ${soaSectionHtml}

  <div style="margin-top: 18px;">
    <h3 style="margin: 0 0 8px 0; font-size: 15px; font-weight: 700; color: #102a43;">${summaryHeading}</h3>
    <p style="margin: 0; font-size: 14px; color: #1e293b; line-height: 1.6;">${escapeHtml(overallSummary)}</p>
  </div>
</div>`;
}

export function buildEmailPlainText(input: EmailBuildInput): string {
  const sortedCases = sortCasesForEmail(input.cases);
  const groupedStudy = groupStudyTopicsByModule(input.studyTopics);
  const nonEmptyTrainerFeedback = input.trainerFeedback
    .map((f) => f.text.trim())
    .filter(Boolean);

  const traineeDisplay = input.traineeName.trim() || 'the trainee';
  const recipientDisplay = input.recipientName.trim() || 'Team';
  const weekEndingFormatted = formatWeekEndingDisplay(input.weekEndingDate);
  const overallSummary = unmaskTraineeName(input.overallSummaryTemplate, traineeDisplay);
  const subject = buildEmailSubject(traineeDisplay, input.currentWeek);

  const lines: string[] = [
    `Subject: ${subject}`,
    '',
    `Hi ${recipientDisplay},`,
    '',
    `Please find below the Week ${input.currentWeek} paraplanning training progress update for ${traineeDisplay}${weekEndingFormatted ? ` (week ending ${weekEndingFormatted})` : ''}.`,
    '',
  ];

  if (input.includeStudySection) {
    lines.push('CURRICULUM PROGRESS & ASSESSMENT SCORES');
    lines.push('----------------------------------------------------------------');
    for (const group of groupedStudy) {
      lines.push(`[${group.moduleName}]`);
      for (const t of group.topics) {
        lines.push(
          `  ${formatStudyPeriodCell(t)} | ${t.title.trim() || 'Untitled Topic'} | Quiz: ${formatScoreCellPlain(t.hasQuiz, t.quizScore)} | Activity: ${formatScoreCellPlain(t.hasActivity, t.activityScore)} | Status: ${t.status}`
        );
      }
    }
    lines.push('----------------------------------------------------------------');
    lines.push('');

    const m = input.studyMetrics;
    lines.push('Score Summary:');
    if (m.previousWeekAverage !== null) {
      lines.push(
        `  - ${formatPreviousWeeksLabel(m.previousWeekNumbers)}: ${formatAveragePercent(m.previousWeekAverage)}`
      );
    }
    lines.push(
      `  - Current Week Average (Week ${input.currentWeek}): ${
        m.currentWeekAverage !== null ? formatAveragePercent(m.currentWeekAverage) : 'Pending'
      }`
    );
    const trendSuffix =
      m.overallAverage !== null && m.trend !== 'Baseline' ? ` (${m.trend})` : '';
    lines.push(
      `  - Overall Average: ${
        m.overallAverage !== null
          ? `${formatAveragePercent(m.overallAverage)}${trendSuffix}`
          : 'Pending'
      }`
    );
    lines.push('');

    if (nonEmptyTrainerFeedback.length > 0) {
      lines.push('Trainer Feedback:');
      for (const item of nonEmptyTrainerFeedback) {
        lines.push(`  - ${item}`);
      }
      lines.push('');
    }
  }

  if (input.includeSoaSection) {
    lines.push('SOA WRITING CASE PROGRESS');
    lines.push('----------------------------------------------------------------');
    for (const c of sortedCases) {
      lines.push(
        `${formatPeriodLabel(c, input.currentWeek)} | ${c.title.trim() || 'Untitled Case'} | First Draft: ${c.firstDraft} | Revised Draft: ${c.revisedDraft}`
      );
    }
    lines.push('----------------------------------------------------------------');
    lines.push('');

    for (const c of sortedCases) {
      lines.push(`${formatPeriodLabel(c, input.currentWeek)}: ${c.title.trim() || 'Untitled Case'}`);
      if (c.includeRubrics) {
        const rubrics = getRubricSentences(c);
        lines.push('Core Competency Summary:');
        lines.push(`  - Technical Accuracy (${c.technicalAccuracy}): ${rubrics.technical.text}`);
        lines.push(`  - Formatting & Presentation (${c.formatting}): ${rubrics.formatting.text}`);
        lines.push(`  - Turnaround Time (${c.turnaroundPacing}): ${rubrics.turnaround.text}`);
      }
      const comments = c.comments.map((cm) => cm.text.trim()).filter(Boolean);
      if (comments.length > 0) {
        lines.push('Specific Case Feedback:');
        for (const comment of comments) {
          lines.push(`  - ${comment}`);
        }
      }
      lines.push('');
    }
  }

  lines.push(input.includeStudySection ? 'Overall Summary' : 'Overall Progress');
  lines.push(overallSummary);

  return lines.join('\n');
}

export async function copyEmailToClipboard(input: EmailBuildInput): Promise<void> {
  const html = buildEmailHtml(input);
  const plainText = buildEmailPlainText(input);

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Fallback below for iframe clipboard restrictions
    }
  }

  // Fallback: copy rich HTML via off-screen selection so Outlook/Gmail still receives formatted HTML
  const container = document.createElement('div');
  container.innerHTML = html;
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(container);
  selection?.removeAllRanges();
  selection?.addRange(range);

  try {
    const ok = document.execCommand('copy');
    if (!ok && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(plainText);
    }
  } finally {
    selection?.removeAllRanges();
    document.body.removeChild(container);
  }
}

function encodeRfc2047Subject(subject: string): string {
  // If pure ASCII, leave readable; otherwise RFC 2047 UTF-8 Base64 encode so Outlook preserves en-dash cleanly
  if (/^[\x20-\x7E]*$/.test(subject)) {
    return subject;
  }
  const utf8Bytes = new TextEncoder().encode(subject);
  let binary = '';
  for (const b of utf8Bytes) {
    binary += String.fromCharCode(b);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export function downloadEmlDraft(input: EmailBuildInput): void {
  const subject = buildEmailSubject(input.traineeName, input.currentWeek);
  const bodyHtml = buildEmailHtml(input);

  const fullHtmlDocument = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    `<title>${escapeHtml(subject)}</title>`,
    '</head>',
    '<body style="margin: 16px; background-color: #ffffff;">',
    bodyHtml,
    '</body>',
    '</html>',
  ].join('\r\n');

  const emlLines = [
    `Subject: ${encodeRfc2047Subject(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    'X-Unsent: 1',
    '',
    fullHtmlDocument,
  ];

  const emlContent = emlLines.join('\r\n');
  const blob = new Blob([emlContent], { type: 'message/rfc822;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const safeTrainee = (input.traineeName.trim() || 'trainee')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `weekly-update-${safeTrainee}-week-${input.currentWeek}.eml`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
