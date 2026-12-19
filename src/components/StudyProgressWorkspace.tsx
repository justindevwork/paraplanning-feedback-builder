import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  FolderPlus,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import type {
  ArchivedStudyScores,
  CommentItem,
  DraftStatus,
  StudyCarryoverCandidate,
  StudyScoreSummaryMetrics,
  StudyTopicItem,
} from '../types';
import {
  clampScore,
  deriveAutoTopicStatus,
  formatAveragePercent,
  formatPreviousWeeksLabel,
  groupStudyTopicsByModule,
  parsePastedTrainerFeedback,
} from '../lib/studyScores';
import { createId } from '../lib/storage';
import { UnfinishedStudyTopicPicker } from './UnfinishedStudyTopicPicker';

interface StudyProgressWorkspaceProps {
  selectedBatch: string;
  currentWeek: number;
  topics: StudyTopicItem[];
  metrics: StudyScoreSummaryMetrics;
  archivedStudyScores?: ArchivedStudyScores;
  carryoverCandidates: StudyCarryoverCandidate[];
  batchTemplateCount: number;
  trainerFeedback: CommentItem[];
  onAddTopic: (topic: StudyTopicItem) => void;
  onUpdateTopic: (topic: StudyTopicItem) => void;
  onRemoveTopic: (topicId: string) => void;
  onRenameModule: (oldModuleKey: string, newModuleName: string) => void;
  onCarryOverCandidate: (candidate: StudyCarryoverCandidate) => void;
  onCarryOverAllCandidates: () => void;
  onAddBlankPreviousTopic: () => void;
  onSyncFromBatchTemplate: () => void;
  onCopyTopicsToBatchTemplate: () => void;
  onChangeTrainerFeedback: (items: CommentItem[]) => void;
  onNotify: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

const STATUS_OPTIONS: DraftStatus[] = ['Completed', 'In Progress', 'Not Started'];

function getStatusClasses(status: DraftStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-[#dcfce7] text-[#166534] border-emerald-200 font-semibold';
    case 'In Progress':
      return 'bg-[#fef3c7] text-[#92400e] border-amber-200 font-semibold';
    case 'Not Started':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 font-medium';
  }
}

interface StatusDropdownProps {
  value: DraftStatus;
  topicLabel: string;
  onChange: (nextStatus: DraftStatus) => void;
}

const StatusDropdown: React.FC<StatusDropdownProps> = ({ value, topicLabel, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        aria-label={`Status for ${topicLabel}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-1 px-2 py-1 text-[11px] border rounded whitespace-nowrap cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#102a43] transition-colors ${getStatusClasses(
          value
        )}`}
      >
        <span>{value}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={`Select status for ${topicLabel}`}
          className="absolute right-0 mt-1 w-32 z-30 bg-white border border-slate-200 rounded-md shadow-lg p-1 space-y-1"
        >
          {STATUS_OPTIONS.map((option) => {
            const isSelected = option === value;
            return (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 text-[11px] border rounded text-left whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90 ${getStatusClasses(
                  option
                )}`}
              >
                <span>{option}</span>
                {isSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const StudyProgressWorkspace: React.FC<StudyProgressWorkspaceProps> = ({
  selectedBatch,
  currentWeek,
  topics,
  metrics,
  archivedStudyScores,
  carryoverCandidates,
  batchTemplateCount,
  trainerFeedback,
  onAddTopic,
  onUpdateTopic,
  onRemoveTopic,
  onRenameModule,
  onCarryOverCandidate,
  onCarryOverAllCandidates,
  onAddBlankPreviousTopic,
  onSyncFromBatchTemplate,
  onCopyTopicsToBatchTemplate,
  onChangeTrainerFeedback,
  onNotify,
}) => {
  const [newModuleName, setNewModuleName] = useState('');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newHasQuiz, setNewHasQuiz] = useState(true);
  const [newHasActivity, setNewHasActivity] = useState(true);

  const [isPasteFeedbackOpen, setIsPasteFeedbackOpen] = useState(false);
  const [rawFeedbackPaste, setRawFeedbackPaste] = useState('');

  const groupedModules = useMemo(() => groupStudyTopicsByModule(topics), [topics]);

  const existingModuleNames = useMemo(
    () => groupedModules.map((g) => g.moduleName),
    [groupedModules]
  );

  const handleQuickAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = newTopicTitle.trim();
    const cleanedModule =
      newModuleName.trim() ||
      existingModuleNames[existingModuleNames.length - 1] ||
      'General Curriculum';

    if (!cleanedTitle) {
      onNotify('Enter a topic title to add it to this week.', 'info');
      return;
    }

    onAddTopic({
      id: createId('topic'),
      origin: 'current',
      period: 'current',
      periodWeekNumber: currentWeek,
      moduleName: cleanedModule,
      title: cleanedTitle,
      hasQuiz: newHasQuiz,
      quizScore: null,
      hasActivity: newHasActivity,
      activityScore: null,
      status: 'In Progress',
    });

    setNewModuleName(cleanedModule);
    setNewTopicTitle('');
  };

  const handleAddTopicToModule = (moduleName: string) => {
    onAddTopic({
      id: createId('topic'),
      origin: 'current',
      period: 'current',
      periodWeekNumber: currentWeek,
      moduleName,
      title: '',
      hasQuiz: true,
      quizScore: null,
      hasActivity: true,
      activityScore: null,
      status: 'In Progress',
    });
  };

  const handleScoreInputChange = (
    topic: StudyTopicItem,
    field: 'quizScore' | 'activityScore',
    rawValue: string
  ) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      const nextTopic: StudyTopicItem = { ...topic, [field]: null };
      nextTopic.status = deriveAutoTopicStatus(nextTopic);
      onUpdateTopic(nextTopic);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed)) return;
    const nextTopic: StudyTopicItem = { ...topic, [field]: clampScore(parsed) };
    nextTopic.status = deriveAutoTopicStatus(nextTopic);
    onUpdateTopic(nextTopic);
  };

  const handleToggleComponent = (
    topic: StudyTopicItem,
    component: 'quiz' | 'activity',
    checked: boolean
  ) => {
    const nextTopic: StudyTopicItem =
      component === 'quiz'
        ? { ...topic, hasQuiz: checked, quizScore: checked ? topic.quizScore : null }
        : { ...topic, hasActivity: checked, activityScore: checked ? topic.activityScore : null };
    nextTopic.status = deriveAutoTopicStatus(nextTopic);
    onUpdateTopic(nextTopic);
  };

  const handleAddFeedbackRow = () => {
    onChangeTrainerFeedback([...trainerFeedback, { id: createId('fb'), text: '' }]);
  };

  const handleUpdateFeedbackRow = (id: string, text: string) => {
    onChangeTrainerFeedback(
      trainerFeedback.map((item) => (item.id === id ? { ...item, text } : item))
    );
  };

  const handleRemoveFeedbackRow = (id: string) => {
    onChangeTrainerFeedback(trainerFeedback.filter((item) => item.id !== id));
  };

  const handleCleanAndSplitFeedback = () => {
    const cleaned = parsePastedTrainerFeedback(rawFeedbackPaste);
    if (cleaned.length === 0) {
      onNotify('Paste at least one feedback line or bullet item first.', 'info');
      return;
    }

    const existingNonEmpty = trainerFeedback.filter((item) => item.text.trim().length > 0);
    const existingSet = new Set(existingNonEmpty.map((item) => item.text.trim().toLowerCase()));
    const additions: CommentItem[] = [];

    for (const line of cleaned) {
      if (!existingSet.has(line.toLowerCase())) {
        existingSet.add(line.toLowerCase());
        additions.push({ id: createId('fb'), text: line });
      }
    }

    onChangeTrainerFeedback([...existingNonEmpty, ...additions]);
    setRawFeedbackPaste('');
    setIsPasteFeedbackOpen(false);
    onNotify(
      `Cleaned and added ${additions.length} feedback item${additions.length === 1 ? '' : 's'}.`,
      'success'
    );
  };

  const currentTopicsCount = topics.filter((t) => t.period === 'current').length;
  const archivedCount = archivedStudyScores?.count ?? 0;

  return (
    <div className="space-y-4">
      {/* Section Header + Batch Template Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#102a43]">
            Self-Paced Study Progress ({topics.length}{' '}
            {topics.length === 1 ? 'topic' : 'topics'})
          </h2>
          <p className="text-xs text-slate-500">
            Week {currentWeek} topic titles &amp; Quiz/Activity toggles auto-reuse across trainees in{' '}
            {selectedBatch}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {batchTemplateCount > 0 && (
            <button
              type="button"
              onClick={onSyncFromBatchTemplate}
              title={`Pull Week ${currentWeek} topics from ${selectedBatch} without overwriting entered scores`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {topics.length === 0
                  ? `Load ${selectedBatch} Wk ${currentWeek} (${batchTemplateCount})`
                  : `Sync from ${selectedBatch} (${batchTemplateCount})`}
              </span>
            </button>
          )}

          {currentTopicsCount > 0 && (
            <button
              type="button"
              onClick={onCopyTopicsToBatchTemplate}
              title={`Save current Week ${currentWeek} topic titles as the shared ${selectedBatch} template`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save as Batch Table</span>
            </button>
          )}
        </div>
      </div>

      {/* Carry Over Unfinished Topics Picker */}
      <UnfinishedStudyTopicPicker
        currentWeek={currentWeek}
        candidates={carryoverCandidates}
        onSelectCandidate={onCarryOverCandidate}
        onSelectAllCandidates={onCarryOverAllCandidates}
        onAddBlankPreviousTopic={onAddBlankPreviousTopic}
      />

      {/* Quick Add Module & Topic Bar */}
      <form
        onSubmit={handleQuickAddTopic}
        className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <label
              htmlFor="study-module-input"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Module Group
            </label>
            <input
              id="study-module-input"
              type="text"
              list="existing-study-modules"
              value={newModuleName}
              onChange={(e) => setNewModuleName(e.target.value)}
              placeholder="e.g. Clear & Concise Advice"
              className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
            />
            <datalist id="existing-study-modules">
              {existingModuleNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-7">
            <label
              htmlFor="study-topic-input"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Topic Title (Week {currentWeek})
            </label>
            <input
              id="study-topic-input"
              type="text"
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              placeholder="e.g. Benefits of the Recommendation"
              className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newHasQuiz}
                onChange={(e) => setNewHasQuiz(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer"
              />
              <span>Has Quiz</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newHasActivity}
                onChange={(e) => setNewHasActivity(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer"
              />
              <span>Has Activity</span>
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Topic</span>
          </button>
        </div>
      </form>

      {/* Module-Grouped Topic & Score Table */}
      {groupedModules.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-lg p-6 text-center space-y-2.5">
          <FolderPlus className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-slate-800">
              No Week {currentWeek} study topics added yet
            </p>
            <p className="text-xs text-slate-500 mt-0.5 max-w-md mx-auto">
              Add topics above (grouped by module) to build a compact Quiz &amp; Activity progress
              table. Once entered for one trainee, the same topic list automatically pre-fills for
              the rest of {selectedBatch}.
            </p>
          </div>
          {batchTemplateCount > 0 && (
            <button
              type="button"
              onClick={onSyncFromBatchTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Load {selectedBatch} Week {currentWeek} Topics ({batchTemplateCount})
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedModules.map((group) => (
            <div
              key={group.moduleKey}
              className="bg-white border border-slate-200 rounded-lg"
            >
              {/* Module Header Band */}
              <div className="px-3.5 py-2 bg-[#eef3f8] border-b border-slate-200 rounded-t-lg flex items-center justify-between gap-2">
                <input
                  type="text"
                  aria-label="Module group name"
                  value={group.moduleName}
                  onChange={(e) => onRenameModule(group.moduleKey, e.target.value)}
                  className="flex-1 min-w-0 bg-transparent text-xs font-bold text-[#102a43] focus:outline-none focus:bg-white focus:px-2 focus:py-0.5 focus:rounded border border-transparent focus:border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => handleAddTopicToModule(group.moduleName)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#102a43] hover:bg-white/80 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Add Topic</span>
                </button>
              </div>

              {/* Column Subheader (Desktop) */}
              <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_88px_88px_112px_28px] gap-2 px-3.5 py-1.5 bg-slate-50/70 border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <div>Period &amp; Topic</div>
                <div className="text-center">Quiz (%)</div>
                <div className="text-center">Activity (%)</div>
                <div>Status</div>
                <div className="text-right"></div>
              </div>

              {/* Topic Rows */}
              <div className="divide-y divide-slate-100">
                {group.topics.map((topic) => (
                  <div
                    key={topic.id}
                    className="px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_88px_88px_112px_28px] gap-2.5 sm:gap-2 items-center"
                  >
                    {/* Period + Topic Title */}
                    <div className="flex items-center gap-2 min-w-0">
                      {topic.period === 'previous' ? (
                        <div className="flex items-center shrink-0">
                          <label className="sr-only" htmlFor={`wk-${topic.id}`}>
                            Previous week number
                          </label>
                          <select
                            id={`wk-${topic.id}`}
                            value={topic.periodWeekNumber}
                            onChange={(e) =>
                              onUpdateTopic({
                                ...topic,
                                periodWeekNumber: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="font-mono tabular-nums text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded px-1.5 py-1 focus:outline-none focus:border-[#102a43] cursor-pointer"
                            title="Carried-over previous week number"
                          >
                            {Array.from(
                              { length: Math.max(1, currentWeek - 1) },
                              (_, idx) => idx + 1
                            ).map((wk) => (
                              <option key={wk} value={wk}>
                                Wk {wk}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
                          Wk {topic.periodWeekNumber}
                        </span>
                      )}

                      <input
                        type="text"
                        aria-label="Topic title"
                        value={topic.title}
                        onChange={(e) => onUpdateTopic({ ...topic, title: e.target.value })}
                        placeholder="Topic title..."
                        className="flex-1 min-w-0 px-2 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-200 hover:border-slate-300 focus:border-[#102a43] rounded focus:outline-none"
                      />
                    </div>

                    {/* Quiz Toggle + Score */}
                    <div className="flex items-center justify-between sm:justify-center gap-1.5">
                      <span className="sm:hidden text-[11px] font-medium text-slate-500">Quiz</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Topic ${topic.title || 'row'} has quiz`}
                          checked={topic.hasQuiz}
                          onChange={(e) => handleToggleComponent(topic, 'quiz', e.target.checked)}
                          title={topic.hasQuiz ? 'Quiz included' : 'No quiz for this topic'}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer shrink-0"
                        />
                        {topic.hasQuiz ? (
                          <div className="relative w-16">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              aria-label={`Quiz score for ${topic.title || 'topic'}`}
                              value={topic.quizScore === null ? '' : topic.quizScore}
                              onChange={(e) =>
                                handleScoreInputChange(topic, 'quizScore', e.target.value)
                              }
                              placeholder="—"
                              className="w-full pl-1.5 pr-4 py-1 text-xs font-mono tabular-nums text-right text-slate-900 bg-white border border-slate-200 focus:border-[#102a43] rounded focus:outline-none"
                            />
                            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none">
                              %
                            </span>
                          </div>
                        ) : (
                          <span className="w-16 text-center text-[11px] text-slate-400">N/A</span>
                        )}
                      </div>
                    </div>

                    {/* Activity Toggle + Score */}
                    <div className="flex items-center justify-between sm:justify-center gap-1.5">
                      <span className="sm:hidden text-[11px] font-medium text-slate-500">
                        Activity
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Topic ${topic.title || 'row'} has activity`}
                          checked={topic.hasActivity}
                          onChange={(e) =>
                            handleToggleComponent(topic, 'activity', e.target.checked)
                          }
                          title={
                            topic.hasActivity ? 'Activity included' : 'No activity for this topic'
                          }
                          className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer shrink-0"
                        />
                        {topic.hasActivity ? (
                          <div className="relative w-16">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              aria-label={`Activity score for ${topic.title || 'topic'}`}
                              value={topic.activityScore === null ? '' : topic.activityScore}
                              onChange={(e) =>
                                handleScoreInputChange(topic, 'activityScore', e.target.value)
                              }
                              placeholder="—"
                              className="w-full pl-1.5 pr-4 py-1 text-xs font-mono tabular-nums text-right text-slate-900 bg-white border border-slate-200 focus:border-[#102a43] rounded focus:outline-none"
                            />
                            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none">
                              %
                            </span>
                          </div>
                        ) : (
                          <span className="w-16 text-center text-[11px] text-slate-400">N/A</span>
                        )}
                      </div>
                    </div>

                    {/* Status Dropdown (Color-Accurate Options) */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="sm:hidden text-[11px] font-medium text-slate-500">
                        Status
                      </span>
                      <StatusDropdown
                        value={topic.status}
                        topicLabel={topic.title || 'topic'}
                        onChange={(nextStatus) =>
                          onUpdateTopic({
                            ...topic,
                            status: nextStatus,
                          })
                        }
                      />
                    </div>

                    {/* Remove Button */}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onRemoveTopic(topic.id)}
                        title="Remove topic"
                        aria-label={`Remove ${topic.title || 'topic'}`}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Score Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#102a43]">Score Summary</h3>
          {metrics.tier && (
            <span className="text-[11px] font-medium text-slate-500">
              Tier:{' '}
              <strong
                className={
                  metrics.tier === 'Strong'
                    ? 'text-emerald-700'
                    : metrics.tier === 'On Track'
                    ? 'text-[#102a43]'
                    : 'text-amber-800'
                }
              >
                {metrics.tier}
              </strong>{' '}
              ({metrics.tier === 'Strong' ? '95%+' : metrics.tier === 'On Track' ? '85–94.99%' : '<85%'})
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Previous Week(s) Average */}
          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-md">
            <p className="text-[11px] font-medium text-slate-500 truncate">
              {formatPreviousWeeksLabel(metrics.previousWeekNumbers)}
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
              {metrics.previousWeekAverage !== null
                ? formatAveragePercent(metrics.previousWeekAverage)
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {metrics.previousWeekScoredCount > 0
                ? `${metrics.previousWeekScoredCount} scored item${
                    metrics.previousWeekScoredCount === 1 ? '' : 's'
                  }`
                : 'No carried-over scores'}
            </p>
          </div>

          {/* Current Week Average */}
          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-md">
            <p className="text-[11px] font-medium text-slate-500 truncate">
              Current Week Average (Week {currentWeek})
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#102a43] mt-1">
              {metrics.currentWeekAverage !== null
                ? formatAveragePercent(metrics.currentWeekAverage)
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {metrics.currentWeekScoredCount > 0
                ? `${metrics.currentWeekScoredCount} scored item${
                    metrics.currentWeekScoredCount === 1 ? '' : 's'
                  }`
                : 'Pending scores'}
            </p>
          </div>

          {/* Overall Average (Lifetime Exact) */}
          <div className="p-3 bg-[#f0f4f8] border border-slate-200 rounded-md">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] font-medium text-slate-600">Overall Average</p>
              {metrics.trend !== 'Baseline' && metrics.overallAverage !== null && (
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                    metrics.trend === 'Improving'
                      ? 'text-emerald-700'
                      : metrics.trend === 'Dipping'
                      ? 'text-amber-800'
                      : 'text-slate-600'
                  }`}
                >
                  {metrics.trend === 'Improving' && (
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                  )}
                  {metrics.trend === 'Dipping' && (
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                  )}
                  {metrics.trend === 'Steady' && <Minus className="w-3 h-3" aria-hidden="true" />}
                  <span>{metrics.trend}</span>
                </span>
              )}
            </div>
            <p className="text-base font-bold font-mono tabular-nums text-[#102a43] mt-1">
              {metrics.overallAverage !== null
                ? formatAveragePercent(metrics.overallAverage)
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {metrics.overallScoredCount > 0
                ? `${metrics.overallScoredCount} total scored${
                    archivedCount > 0 ? ` (${archivedCount} archived)` : ''
                  }`
                : 'First scored week'}
            </p>
          </div>
        </div>
      </div>

      {/* Trainer Feedback Section (Manual + Paste & Clean List) */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-[#102a43]">
              Trainer Feedback ({trainerFeedback.filter((f) => f.text.trim()).length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Add individual bullets or paste a raw list to auto-clean and split into items
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPasteFeedbackOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isPasteFeedbackOpen ? 'Hide Paste Box' : 'Paste & Split List'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddFeedbackRow}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Item</span>
            </button>
          </div>
        </div>

        {isPasteFeedbackOpen && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
            <label
              htmlFor="paste-trainer-feedback"
              className="block text-[11px] font-semibold text-[#102a43]"
            >
              Paste bulleted or numbered trainer notes
            </label>
            <textarea
              id="paste-trainer-feedback"
              rows={4}
              value={rawFeedbackPaste}
              onChange={(e) => setRawFeedbackPaste(e.target.value)}
              placeholder={`• Made strong progress through the SoA Legal Requirements module\n• Achieved 100% in all but one assessment this week\n• Active and participative during debrief sessions`}
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRawFeedbackPaste('');
                  setIsPasteFeedbackOpen(false);
                }}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCleanAndSplitFeedback}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors cursor-pointer"
              >
                Clean &amp; Split into Items
              </button>
            </div>
          </div>
        )}

        {trainerFeedback.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-1">
            No trainer feedback bullets yet. Click &ldquo;Add Item&rdquo; or &ldquo;Paste &amp;
            Split List&rdquo; above.
          </p>
        ) : (
          <div className="space-y-2">
            {trainerFeedback.map((item, idx) => (
              <div key={item.id} className="flex items-start gap-2">
                <span className="text-xs font-mono text-slate-400 pt-1.5 w-4 shrink-0 text-right tabular-nums">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  aria-label={`Trainer feedback item ${idx + 1}`}
                  value={item.text}
                  onChange={(e) => handleUpdateFeedbackRow(item.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && idx === trainerFeedback.length - 1) {
                      e.preventDefault();
                      handleAddFeedbackRow();
                    }
                  }}
                  placeholder="Enter trainer observation..."
                  className="flex-1 px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 hover:border-slate-300 focus:border-[#102a43] rounded-md focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveFeedbackRow(item.id)}
                  aria-label={`Delete feedback item ${idx + 1}`}
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
