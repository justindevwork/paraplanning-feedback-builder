import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Copy,
  FileDown,
  Pencil,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import type {
  CaseCardData,
  CommentItem,
  RubricVariationIndices,
  StudyScoreSummaryMetrics,
  StudyTopicItem,
  WeekSnapshot,
} from '../types';
import {
  buildEmailSubject,
  formatPeriodLabel,
  formatWeekEndingDisplay,
  getStatusCellStyle,
  sortCasesForEmail,
} from '../lib/emailBuilder';
import {
  getRecentVariationUsage,
  getRubricSentences,
  type RenderedRubricItem,
} from '../lib/rubricPhrasing';
import {
  formatAveragePercent,
  formatPreviousWeeksLabel,
  formatScorePercent,
  formatStudyPeriodCell,
  groupStudyTopicsByModule,
} from '../lib/studyScores';
import type { RenderedStudySummary } from '../lib/studySummaryPhrasing';
import { unmaskTraineeName } from '../lib/storage';

interface EmailPreviewPanelProps {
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
  renderedStudySummary: RenderedStudySummary;
  rollingHistory: WeekSnapshot[];
  overallSummaryTemplate: string;
  isSummaryCustom: boolean;
  copiedRecently: boolean;
  savedRecently: boolean;
  hasUnsavedChanges: boolean;
  isCurrentWeekSaved: boolean;
  postCopyPromptAction: 'copy' | 'eml' | null;
  onShuffleRubric: (caseId: string, field: keyof RubricVariationIndices) => void;
  onEditRubricText: (caseId: string, field: keyof RubricVariationIndices, text: string) => void;
  onResetRubricText: (caseId: string, field: keyof RubricVariationIndices) => void;
  onShuffleStudySummary: () => void;
  onResetOverallSummaryToAuto: () => void;
  onChangeOverallSummary: (nextTemplate: string) => void;
  onCopyRichText: () => void;
  onCopySubject: () => void;
  onSaveWeekToMemory: () => void;
  onDismissPostCopyPrompt: () => void;
  onDownloadEml: () => void;
}

export const EmailPreviewPanel: React.FC<EmailPreviewPanelProps> = ({
  traineeName,
  recipientName,
  trainerName,
  currentWeek,
  weekEndingDate,
  cases,
  includeSoaSection,
  studyTopics,
  studyMetrics,
  trainerFeedback,
  includeStudySection,
  renderedStudySummary,
  rollingHistory,
  overallSummaryTemplate,
  isSummaryCustom,
  copiedRecently,
  savedRecently,
  hasUnsavedChanges,
  isCurrentWeekSaved,
  postCopyPromptAction,
  onShuffleRubric,
  onEditRubricText,
  onResetRubricText,
  onShuffleStudySummary,
  onResetOverallSummaryToAuto,
  onChangeOverallSummary,
  onCopyRichText,
  onCopySubject,
  onSaveWeekToMemory,
  onDismissPostCopyPrompt,
  onDownloadEml,
}) => {
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [editingRubricKey, setEditingRubricKey] = useState<string | null>(null);

  const recentUsage = useMemo(
    () => getRecentVariationUsage(rollingHistory, currentWeek),
    [rollingHistory, currentWeek]
  );

  const groupedStudyModules = useMemo(
    () => groupStudyTopicsByModule(studyTopics),
    [studyTopics]
  );

  const nonEmptyTrainerFeedback = useMemo(
    () => trainerFeedback.map((f) => f.text.trim()).filter(Boolean),
    [trainerFeedback]
  );

  const renderRubricBullet = (
    caseId: string,
    field: keyof RubricVariationIndices,
    boldPrefix: string,
    item: RenderedRubricItem
  ) => {
    const editKey = `${caseId}::${field}`;
    const isEditing = editingRubricKey === editKey;

    return (
      <li key={field} className="pr-1">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex-1 min-w-0">
            <strong className="font-semibold text-slate-950">{boldPrefix}</strong>{' '}
            {isEditing ? (
              <div className="mt-1.5 space-y-1.5">
                <textarea
                  rows={2}
                  value={item.text}
                  onChange={(e) => onEditRubricText(caseId, field, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[13px] leading-snug text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                  autoFocus
                />
                <div className="flex items-center justify-end gap-2">
                  {item.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetRubricText(caseId, field);
                        setEditingRubricKey(null);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#102a43] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Revert to template</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingRubricKey(null)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <span>{item.text}</span>
            )}
          </div>

          {!isEditing && (
            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              {item.isCustom ? (
                <span className="text-[11px] text-slate-400 mr-1 whitespace-nowrap">Edited</span>
              ) : item.usedInWeek !== null ? (
                <span
                  className="text-[11px] font-medium text-amber-700 mr-1 whitespace-nowrap tabular-nums"
                  title={`This exact phrasing was used in Week ${item.usedInWeek}`}
                >
                  Used in Wk {item.usedInWeek}
                </span>
              ) : null}

              {item.isCustom && (
                <button
                  type="button"
                  onClick={() => onResetRubricText(caseId, field)}
                  title="Revert to phrasing bank"
                  aria-label={`Revert ${boldPrefix} phrasing`}
                  className="p-1 text-slate-400 hover:text-[#102a43] hover:bg-slate-100 rounded transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setEditingRubricKey(editKey)}
                title="Customize this sentence"
                aria-label={`Edit ${boldPrefix} phrasing`}
                className="p-1 text-slate-400 hover:text-[#102a43] hover:bg-slate-100 rounded transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onShuffleRubric(caseId, field)}
                title={`Shuffle phrasing (${item.index + 1}/${item.count})`}
                aria-label={`Shuffle ${boldPrefix} phrasing`}
                className="p-1 text-slate-400 hover:text-[#102a43] hover:bg-slate-100 rounded transition-colors cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </li>
    );
  };

  const sortedCases = sortCasesForEmail(cases);
  const traineeDisplay = traineeName.trim() || 'the trainee';
  const recipientDisplay = recipientName.trim() || 'Team';
  const subject = buildEmailSubject(traineeDisplay, currentWeek);
  const weekEndingFormatted = formatWeekEndingDisplay(weekEndingDate);
  const renderedSummary = unmaskTraineeName(overallSummaryTemplate, traineeDisplay);
  const isMixedMode = includeStudySection && includeSoaSection;

  const summaryStatusLabel = isSummaryCustom
    ? 'Custom edited'
    : includeStudySection
    ? `${renderedStudySummary.tier ?? 'Pending'} · ${renderedStudySummary.trend} (${
        renderedStudySummary.index + 1
      }/${renderedStudySummary.count})`
    : 'Rule-based summary';

  return (
    <section aria-label="Live email preview" className="flex flex-col h-full">
      {/* Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onCopyRichText}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43]"
        >
          {copiedRecently ? (
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            {copiedRecently ? 'Copied Rich Text!' : 'Copy for Outlook / Gmail (Rich Text)'}
          </span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onSaveWeekToMemory}
            title={`Save Week ${currentWeek} scores, statuses, and summary to Rolling Memory`}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
              savedRecently
                ? 'bg-emerald-700 text-white focus-visible:outline-emerald-700'
                : hasUnsavedChanges
                ? 'bg-[#b45309] hover:bg-[#92400e] text-white ring-2 ring-[#f59e0b]/35 focus-visible:outline-[#b45309]'
                : isCurrentWeekSaved
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 focus-visible:outline-emerald-700'
                : 'bg-amber-50 hover:bg-amber-100 text-[#92400e] border border-amber-300 focus-visible:outline-[#b45309]'
            }`}
          >
            {savedRecently ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {savedRecently
                ? `Saved Week ${currentWeek}`
                : hasUnsavedChanges
                ? isCurrentWeekSaved
                  ? `Update Week ${currentWeek} in Memory`
                  : `Save Week ${currentWeek} to Memory`
                : isCurrentWeekSaved
                ? `Week ${currentWeek} Saved`
                : `Save Week ${currentWeek} to Memory`}
            </span>
          </button>

          <button
            type="button"
            onClick={onDownloadEml}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download .eml</span>
          </button>
        </div>
      </div>

      {/* Post-Copy / Post-Download Failsafe Save Reminder */}
      {postCopyPromptAction && (hasUnsavedChanges || !isCurrentWeekSaved) && (
        <div
          role="region"
          aria-label="Save final feedback reminder"
          className="mb-4 px-4 py-3 bg-amber-50 border border-amber-300 rounded-lg flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle
              className="w-4 h-4 text-[#b45309] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-950">
                {postCopyPromptAction === 'copy'
                  ? `Email copied — save Week ${currentWeek} as final before closing?`
                  : `.eml draft downloaded — save Week ${currentWeek} as final before closing?`}
              </p>
              <p className="text-[11px] text-amber-900/80 mt-0.5">
                Locking Week {currentWeek} into Rolling Memory for {traineeDisplay} keeps next
                week&apos;s unfinished carryover, running overall average, and trajectory accurate.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDismissPostCopyPrompt}
              className="px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:text-amber-950 hover:underline cursor-pointer"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={onSaveWeekToMemory}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#b45309] hover:bg-[#92400e] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Week {currentWeek} as Final</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Email Canvas */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex-1 flex flex-col">
        {/* Subject Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="text-xs font-medium text-slate-500 shrink-0">Subject:</span>
            <span className="text-sm font-semibold text-slate-900 truncate">{subject}</span>
          </div>
          <button
            type="button"
            onClick={onCopySubject}
            title="Copy subject line"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#102a43] shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Copy subject</span>
          </button>
        </div>

        {/* Formatted Email Body */}
        <div className="p-6 md:p-7 text-[14px] leading-[1.6] text-slate-900 space-y-5">
          {/* 1. Greeting & Intro */}
          <div className="space-y-3">
            <p className="m-0">Hi {recipientDisplay},</p>
            <p className="m-0 text-slate-800">
              Please find below the Week <span className="tabular-nums">{currentWeek}</span>{' '}
              paraplanning training progress update for{' '}
              <strong className="font-semibold text-slate-950">{traineeDisplay}</strong>
              {weekEndingFormatted ? ` (week ending ${weekEndingFormatted})` : ''}.
            </p>
          </div>

          {/* 2. Self-Paced Study Progress & Scores Section */}
          {includeStudySection && (
            <div className="space-y-4">
              <h3 className="text-[15px] font-bold text-[#102a43] m-0">
                {isMixedMode
                  ? 'Self-Paced Study Progress & Assessment Scores'
                  : 'Curriculum Progress & Assessment Scores'}
              </h3>

              {groupedStudyModules.length > 0 && (
                <div className="overflow-x-auto">
                  <table
                    className="w-full border-collapse text-[13px]"
                    style={{ borderCollapse: 'collapse' }}
                  >
                    <thead>
                      <tr>
                        <th
                          className="text-left font-semibold px-2.5 py-2 whitespace-nowrap"
                          style={{
                            backgroundColor: '#102a43',
                            color: '#ffffff',
                            border: '1px solid #102a43',
                          }}
                        >
                          Period
                        </th>
                        <th
                          className="text-left font-semibold px-3 py-2"
                          style={{
                            backgroundColor: '#102a43',
                            color: '#ffffff',
                            border: '1px solid #102a43',
                          }}
                        >
                          Topic
                        </th>
                        <th
                          className="text-center font-semibold px-2.5 py-2 whitespace-nowrap"
                          style={{
                            backgroundColor: '#102a43',
                            color: '#ffffff',
                            border: '1px solid #102a43',
                          }}
                        >
                          Quiz
                        </th>
                        <th
                          className="text-center font-semibold px-2.5 py-2 whitespace-nowrap"
                          style={{
                            backgroundColor: '#102a43',
                            color: '#ffffff',
                            border: '1px solid #102a43',
                          }}
                        >
                          Activity
                        </th>
                        <th
                          className="text-center font-semibold px-2.5 py-2 whitespace-nowrap"
                          style={{
                            backgroundColor: '#102a43',
                            color: '#ffffff',
                            border: '1px solid #102a43',
                          }}
                        >
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupedStudyModules.map((group) => (
                        <React.Fragment key={group.moduleKey}>
                          <tr>
                            <td
                              colSpan={5}
                              className="px-3 py-2 font-bold text-[#102a43] text-[13px]"
                              style={{
                                backgroundColor: '#eef3f8',
                                border: '1px solid #cbd5e1',
                              }}
                            >
                              {group.moduleName}
                            </td>
                          </tr>
                          {group.topics.map((t) => {
                            const statusStyle = getStatusCellStyle(t.status);
                            return (
                              <tr key={t.id}>
                                <td
                                  className="px-2.5 py-2 text-[12px] text-slate-600 whitespace-nowrap tabular-nums"
                                  style={{
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                  }}
                                >
                                  {formatStudyPeriodCell(t)}
                                </td>
                                <td
                                  className="px-3 py-2 text-slate-900"
                                  style={{
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                  }}
                                >
                                  {t.title.trim() || 'Untitled Topic'}
                                </td>
                                <td
                                  className="px-2.5 py-2 text-center whitespace-nowrap tabular-nums"
                                  style={{
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                  }}
                                >
                                  {!t.hasQuiz ? (
                                    <span className="text-slate-400">&mdash;</span>
                                  ) : t.quizScore === null ? (
                                    <span className="text-slate-500 italic text-xs">Pending</span>
                                  ) : (
                                    <span className="font-semibold text-slate-900">
                                      {formatScorePercent(t.quizScore)}
                                    </span>
                                  )}
                                </td>
                                <td
                                  className="px-2.5 py-2 text-center whitespace-nowrap tabular-nums"
                                  style={{
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                  }}
                                >
                                  {!t.hasActivity ? (
                                    <span className="text-slate-400">&mdash;</span>
                                  ) : t.activityScore === null ? (
                                    <span className="text-slate-500 italic text-xs">Pending</span>
                                  ) : (
                                    <span className="font-semibold text-slate-900">
                                      {formatScorePercent(t.activityScore)}
                                    </span>
                                  )}
                                </td>
                                <td
                                  className="px-2.5 py-2 text-center whitespace-nowrap text-xs"
                                  style={{
                                    border: '1px solid #cbd5e1',
                                    color: statusStyle.color,
                                    backgroundColor: statusStyle.backgroundColor,
                                    fontWeight: statusStyle.fontWeight,
                                  }}
                                >
                                  {t.status}
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Score Summary Block */}
              <div className="space-y-1.5">
                <p className="text-[14px] font-bold text-[#102a43] m-0">Score Summary</p>
                <ul className="list-disc pl-5 space-y-1 text-slate-800 m-0 tabular-nums">
                  {studyMetrics.previousWeekAverage !== null && (
                    <li>
                      <strong className="font-semibold text-slate-950">
                        {formatPreviousWeeksLabel(studyMetrics.previousWeekNumbers)}:
                      </strong>{' '}
                      {formatAveragePercent(studyMetrics.previousWeekAverage)}
                    </li>
                  )}
                  <li>
                    <strong className="font-semibold text-slate-950">
                      Current Week Average (Week {currentWeek}):
                    </strong>{' '}
                    {studyMetrics.currentWeekAverage !== null ? (
                      formatAveragePercent(studyMetrics.currentWeekAverage)
                    ) : (
                      <span className="text-slate-500 italic">Pending</span>
                    )}
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-950">Overall Average:</strong>{' '}
                    {studyMetrics.overallAverage !== null ? (
                      <>
                        {formatAveragePercent(studyMetrics.overallAverage)}
                        {studyMetrics.trend !== 'Baseline' ? ` (${studyMetrics.trend})` : ''}
                      </>
                    ) : (
                      <span className="text-slate-500 italic">Pending</span>
                    )}
                  </li>
                </ul>
              </div>

              {/* Trainer Feedback Block */}
              {nonEmptyTrainerFeedback.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[14px] font-bold text-[#102a43] m-0">Trainer Feedback</p>
                  <ul className="list-disc pl-5 space-y-1.5 text-slate-800 m-0">
                    {nonEmptyTrainerFeedback.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* 3. SoA Writing Case Progress Section */}
          {includeSoaSection && (
            <div className={isMixedMode ? 'pt-2 space-y-5' : 'space-y-5'}>
              {isMixedMode && (
                <h3 className="text-[15px] font-bold text-[#102a43] m-0">
                  SoA Writing Case Progress
                </h3>
              )}

              {/* Master Case Progress Overview Table */}
              <div className="overflow-x-auto">
                <table
                  className="w-full border-collapse text-[13px]"
                  style={{ borderCollapse: 'collapse' }}
                >
                  <thead>
                    <tr>
                      <th
                        className="text-left font-semibold px-3 py-2.5"
                        style={{
                          backgroundColor: '#102a43',
                          color: '#ffffff',
                          border: '1px solid #102a43',
                        }}
                      >
                        Period
                      </th>
                      <th
                        className="text-left font-semibold px-3 py-2.5"
                        style={{
                          backgroundColor: '#102a43',
                          color: '#ffffff',
                          border: '1px solid #102a43',
                        }}
                      >
                        Case Title
                      </th>
                      <th
                        className="text-center font-semibold px-3 py-2.5 whitespace-nowrap"
                        style={{
                          backgroundColor: '#102a43',
                          color: '#ffffff',
                          border: '1px solid #102a43',
                        }}
                      >
                        First Draft
                      </th>
                      <th
                        className="text-center font-semibold px-3 py-2.5 whitespace-nowrap"
                        style={{
                          backgroundColor: '#102a43',
                          color: '#ffffff',
                          border: '1px solid #102a43',
                        }}
                      >
                        Revised Draft
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedCases.map((c) => {
                      const firstStyle = getStatusCellStyle(c.firstDraft);
                      const revisedStyle = getStatusCellStyle(c.revisedDraft);
                      return (
                        <tr key={c.id}>
                          <td
                            className="px-3 py-2 text-slate-700 whitespace-nowrap tabular-nums"
                            style={{ border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}
                          >
                            {formatPeriodLabel(c, currentWeek)}
                          </td>
                          <td
                            className="px-3 py-2 font-semibold text-slate-900"
                            style={{ border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}
                          >
                            {c.title.trim() || 'Untitled Case'}
                          </td>
                          <td
                            className="px-3 py-2 text-center whitespace-nowrap"
                            style={{
                              border: '1px solid #cbd5e1',
                              color: firstStyle.color,
                              backgroundColor: firstStyle.backgroundColor,
                              fontWeight: firstStyle.fontWeight,
                            }}
                          >
                            {c.firstDraft}
                          </td>
                          <td
                            className="px-3 py-2 text-center whitespace-nowrap"
                            style={{
                              border: '1px solid #cbd5e1',
                              color: revisedStyle.color,
                              backgroundColor: revisedStyle.backgroundColor,
                              fontWeight: revisedStyle.fontWeight,
                            }}
                          >
                            {c.revisedDraft}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Qualitative Feedback Sections (Per Case) */}
              <div className="space-y-6">
                {sortedCases.map((c) => {
                  const heading = `${formatPeriodLabel(c, currentWeek)}: ${c.title.trim() || 'Untitled Case'}`;
                  const rubrics = c.includeRubrics ? getRubricSentences(c, recentUsage) : null;
                  const nonEmptyComments = c.comments.map((cm) => cm.text.trim()).filter(Boolean);

                  return (
                    <div key={c.id} className="space-y-2.5">
                      <h3 className="text-[15px] font-bold text-[#102a43] m-0">
                        {heading}
                      </h3>

                      {rubrics && (
                        <div className="space-y-1.5">
                          <p className="text-[13px] font-bold text-[#1e3a5f] m-0">
                            Core Competency Summary
                          </p>
                          <ul className="list-disc pl-5 space-y-2 text-slate-800 m-0">
                            {renderRubricBullet(
                              c.id,
                              'technical',
                              `Technical Accuracy (${c.technicalAccuracy}):`,
                              rubrics.technical
                            )}
                            {renderRubricBullet(
                              c.id,
                              'formatting',
                              `Formatting & Presentation (${c.formatting}):`,
                              rubrics.formatting
                            )}
                            {renderRubricBullet(
                              c.id,
                              'turnaround',
                              `Turnaround Time (${c.turnaroundPacing}):`,
                              rubrics.turnaround
                            )}
                          </ul>
                        </div>
                      )}

                      {nonEmptyComments.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[13px] font-bold text-[#1e3a5f] m-0">
                            Specific Case Feedback
                          </p>
                          <ul className="list-disc pl-5 space-y-1.5 text-slate-800 m-0">
                            {nonEmptyComments.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!rubrics && nonEmptyComments.length === 0 && (
                        <p className="text-xs text-slate-500 italic m-0">
                          No additional qualitative notes recorded for this case.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Overall Summary / Overall Progress */}
          <div className="pt-2 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[15px] font-bold text-[#102a43] m-0">
                  {includeStudySection ? 'Overall Summary' : 'Overall Progress'}
                </h3>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {summaryStatusLabel}
                </span>
                {includeStudySection &&
                  !isSummaryCustom &&
                  renderedStudySummary.usedInWeek !== null && (
                    <span
                      className="text-[11px] font-medium text-amber-700 tabular-nums"
                      title={`This exact summary phrasing was used in Week ${renderedStudySummary.usedInWeek}`}
                    >
                      · Used in Wk {renderedStudySummary.usedInWeek}
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {includeStudySection && (
                  <button
                    type="button"
                    onClick={onShuffleStudySummary}
                    title={`Shuffle score-based summary (${renderedStudySummary.index + 1}/${renderedStudySummary.count})`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-[#102a43] rounded hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Shuffle className="w-3 h-3" aria-hidden="true" />
                    <span>Shuffle ({renderedStudySummary.index + 1}/10)</span>
                  </button>
                )}

                {isSummaryCustom && (
                  <button
                    type="button"
                    onClick={onResetOverallSummaryToAuto}
                    title="Revert to automatic summary phrasing"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-[#102a43] rounded hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Auto</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsEditingSummary((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-[#102a43] rounded hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  <span>{isEditingSummary ? 'Done' : 'Edit'}</span>
                </button>
              </div>
            </div>

            {isEditingSummary ? (
              <textarea
                rows={3}
                value={renderedSummary}
                onChange={(e) => onChangeOverallSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
              />
            ) : (
              <p className="text-slate-800 m-0 leading-[1.6]">{renderedSummary}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
