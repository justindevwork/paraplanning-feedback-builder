import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Eraser,
  FileText,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CaseCardData,
  DraftStatus,
  DurationUnit,
  PacingRating,
  RubricLevel,
} from '../types';
import {
  cleanCommentsLocally,
  deriveCaseTitleFromFilename,
  extractDocxFeedback,
  sanitizePastedNotes,
} from '../lib/docxParser';
import { createId } from '../lib/storage';
import { formatPeriodLabel } from '../lib/emailBuilder';

interface CaseCardProps {
  caseData: CaseCardData;
  caseIndex: number;
  currentWeek: number;
  canRemove: boolean;
  onChange: (updated: CaseCardData) => void;
  onRemove: (id: string) => void;
  onNotify: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

const DRAFT_STATUSES: DraftStatus[] = ['Completed', 'In Progress', 'Not Started'];
const RUBRIC_LEVELS: RubricLevel[] = ['Strong', 'On Track', 'Needs Focus'];
const PACING_RATINGS: PacingRating[] = [
  'Ahead of Target',
  'On Track',
  'Slightly Over Target',
  'Extended Timeline',
];

export const CaseCard: React.FC<CaseCardProps> = ({
  caseData,
  caseIndex,
  currentWeek,
  canRemove,
  onChange,
  onRemove,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingDocx, setIsParsingDocx] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteBuffer, setPasteBuffer] = useState('');
  const [polishError, setPolishError] = useState<string | null>(null);

  const update = (patch: Partial<CaseCardData>) => {
    onChange({ ...caseData, ...patch });
  };

  const processDocxFile = async (file: File) => {
    setIsParsingDocx(true);
    setPolishError(null);
    try {
      const result = await extractDocxFeedback(file);
      const nextTitle = caseData.title.trim()
        ? caseData.title
        : deriveCaseTitleFromFilename(result.fileName);

      if (result.comments.length === 0) {
        update({
          title: nextTitle,
          uploadSourceInfo: `${result.fileName} · No comment bubbles or text found`,
        });
        onNotify(
          `Uploaded ${result.fileName}, but no comment bubbles or paragraphs were detected. You can paste raw Word notes below.`,
          'info'
        );
        setShowPasteBox(true);
      } else {
        const newCommentItems = result.comments.map((text) => ({
          id: createId('cmt'),
          text,
        }));
        const sourceDesc =
          result.source === 'comments'
            ? `Extracted ${result.comments.length} reviewer comment${result.comments.length === 1 ? '' : 's'} from ${result.fileName}`
            : `No comment bubbles in ${result.fileName} · Extracted ${result.comments.length} paragraph${result.comments.length === 1 ? '' : 's'}`;

        update({
          title: nextTitle,
          comments: newCommentItems,
          rawCommentsBackup: undefined,
          uploadSourceInfo: sourceDesc,
        });
        onNotify(sourceDesc, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read .docx file.';
      onNotify(msg, 'error');
    } finally {
      setIsParsingDocx(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processDocxFile(file);
    }
  };

  const handleAddPastedNotes = () => {
    const cleaned = sanitizePastedNotes(pasteBuffer);
    if (cleaned.length === 0) {
      onNotify('Paste at least one line of notes to extract.', 'info');
      return;
    }
    const appended = cleaned.map((text) => ({ id: createId('cmt'), text }));
    update({
      comments: [...caseData.comments, ...appended],
      uploadSourceInfo: caseData.uploadSourceInfo
        ? `${caseData.uploadSourceInfo} · +${cleaned.length} pasted`
        : `Added ${cleaned.length} cleaned note${cleaned.length === 1 ? '' : 's'} from paste`,
    });
    setPasteBuffer('');
    setShowPasteBox(false);
    onNotify(`Cleaned and added ${cleaned.length} note${cleaned.length === 1 ? '' : 's'}.`, 'success');
  };

  const handleCommentEdit = (id: string, value: string) => {
    update({
      comments: caseData.comments.map((c) => (c.id === id ? { ...c, text: value } : c)),
    });
  };

  const handleCommentDelete = (id: string) => {
    update({
      comments: caseData.comments.filter((c) => c.id !== id),
    });
  };

  const handleAddBlankComment = () => {
    update({
      comments: [...caseData.comments, { id: createId('cmt'), text: '' }],
    });
  };

  const handleQuickCleanLocal = () => {
    const nonEmpty = caseData.comments.map((c) => c.text.trim()).filter(Boolean);
    if (nonEmpty.length === 0) {
      setPolishError('Add or extract at least one comment before cleaning.');
      return;
    }

    setPolishError(null);
    const cleaned = cleanCommentsLocally(nonEmpty);
    update({
      rawCommentsBackup: caseData.rawCommentsBackup ?? nonEmpty,
      comments: cleaned.map((text) => ({ id: createId('cmt'), text })),
    });
    const removedCount = Math.max(0, nonEmpty.length - cleaned.length);
    onNotify(
      cleaned.length === 0
        ? 'Filtered out conversational filler notes locally. Use "Restore raw" if needed.'
        : `Cleaned ${cleaned.length} note${cleaned.length === 1 ? '' : 's'} locally${removedCount > 0 ? ` (${removedCount} filler/duplicate removed)` : ''}.`,
      'success'
    );
  };

  const handleRestoreRaw = () => {
    if (!caseData.rawCommentsBackup) return;
    update({
      comments: caseData.rawCommentsBackup.map((text) => ({ id: createId('cmt'), text })),
      rawCommentsBackup: undefined,
    });
    setPolishError(null);
  };

  const periodSummaryLabel = formatPeriodLabel(caseData, currentWeek);

  const isWeekLocked =
    caseData.origin === 'default-current' || caseData.origin === 'carried-over';

  const periodDisplayName =
    caseData.period === 'previous'
      ? 'Previous Week'
      : caseData.periodWeekNumber > currentWeek
      ? 'Upcoming Week'
      : 'Current Week';

  const weekLockTooltip =
    caseData.origin === 'default-current'
      ? 'Synced to Current Week # above'
      : 'Locked to original week in rolling memory';

  const selectableWeeks: number[] = [];
  if (caseData.origin === 'blank-previous') {
    const maxPrev = Math.max(1, currentWeek - 1);
    for (let w = 1; w <= maxPrev; w++) {
      selectableWeeks.push(w);
    }
  } else if (caseData.origin === 'added-current') {
    for (let w = currentWeek; w <= 52; w++) {
      selectableWeeks.push(w);
    }
  }

  return (
    <article className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Card Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/70 border-b border-slate-200">
        <button
          type="button"
          onClick={() => update({ isCollapsed: !caseData.isCollapsed })}
          className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#102a43] rounded"
          aria-expanded={!caseData.isCollapsed}
        >
          {caseData.isCollapsed ? (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-[#102a43] whitespace-nowrap">{periodSummaryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap">
                {caseData.comments.filter((c) => c.text.trim()).length} feedback note
                {caseData.comments.filter((c) => c.text.trim()).length === 1 ? '' : 's'}
              </span>
              {caseData.includeRubrics && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">Rubrics ON</span>
                </>
              )}
            </div>
            <h3 className="text-sm font-semibold text-slate-900 truncate mt-0.5">
              {caseData.title.trim() || `Case ${caseIndex + 1} (Untitled)`}
            </h3>
          </div>
        </button>

        {canRemove && (
          <button
            type="button"
            onClick={() => onRemove(caseData.id)}
            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
            title="Remove case"
            aria-label={`Remove ${caseData.title || `Case ${caseIndex + 1}`}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Card Body */}
      {!caseData.isCollapsed && (
        <div className="p-5 space-y-5">
          {/* 1. Period, Week # & Case Title */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
            <div className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-600 mb-1">Period</span>
              <div className="px-3 py-2 text-xs font-semibold text-[#102a43] bg-slate-50 border border-slate-200 rounded-md whitespace-nowrap">
                {periodDisplayName}
              </div>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor={`case-week-${caseData.id}`}
                className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1"
              >
                <span>Week #</span>
                {isWeekLocked && (
                  <Lock
                    className="w-3 h-3 text-slate-400"
                    aria-hidden="true"
                  />
                )}
              </label>

              {isWeekLocked ? (
                <div
                  id={`case-week-${caseData.id}`}
                  title={weekLockTooltip}
                  className="flex items-center justify-between px-3 py-2 text-sm font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-md select-none"
                >
                  <span>Week {caseData.periodWeekNumber}</span>
                  <span className="text-[11px] font-sans text-slate-400">Locked</span>
                </div>
              ) : (
                <select
                  id={`case-week-${caseData.id}`}
                  value={caseData.periodWeekNumber}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      update({ periodWeekNumber: parsed });
                    }
                  }}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                >
                  {selectableWeeks.map((weekNum) => (
                    <option key={weekNum} value={weekNum}>
                      Week {weekNum}
                      {caseData.origin === 'added-current'
                        ? weekNum === currentWeek
                          ? ' (Current)'
                          : ' (Upcoming)'
                        : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="sm:col-span-6">
              <label
                htmlFor={`case-title-${caseData.id}`}
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Case Title
              </label>
              <input
                id={`case-title-${caseData.id}`}
                type="text"
                value={caseData.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder="Auto-fills from .docx filename"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
              />
            </div>
          </div>

          {/* 2. Draft Progress Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">First Draft</label>
              <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-md gap-1">
                {DRAFT_STATUSES.map((status) => {
                  const active = caseData.firstDraft === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => update({ firstDraft: status })}
                      className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? status === 'Completed'
                            ? 'bg-[#dcfce7] text-[#166534] font-semibold'
                            : status === 'In Progress'
                            ? 'bg-[#fef3c7] text-[#92400e] font-semibold'
                            : 'bg-white text-slate-800 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {status}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Revised Draft
              </label>
              <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-md gap-1">
                {DRAFT_STATUSES.map((status) => {
                  const active = caseData.revisedDraft === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => update({ revisedDraft: status })}
                      className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? status === 'Completed'
                            ? 'bg-[#dcfce7] text-[#166534] font-semibold'
                            : status === 'In Progress'
                            ? 'bg-[#fef3c7] text-[#92400e] font-semibold'
                            : 'bg-white text-slate-800 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {status}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Word Document Upload (.docx) & Fallback Paste */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#102a43]">
                Case Feedback (.docx Reviewer Comments)
              </span>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#102a43] cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showPasteBox ? 'Hide paste box' : 'Paste raw Word notes'}</span>
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex items-center justify-between gap-3 px-4 py-3 border border-dashed rounded-md transition-colors cursor-pointer ${
                isDragging
                  ? 'border-[#102a43] bg-[#102a43]/5'
                  : 'border-slate-300 bg-slate-50/60 hover:border-[#102a43]/60 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {isParsingDocx ? (
                  <Loader2 className="w-4 h-4 text-[#102a43] animate-spin shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-[#102a43] shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 truncate">
                    {isParsingDocx
                      ? 'Unzipping .docx and reading word/comments.xml...'
                      : 'Drop a reviewed .docx file here or click to browse'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {caseData.uploadSourceInfo
                      ? caseData.uploadSourceInfo
                      : 'Reads comment bubbles locally in your browser · Never stored in memory'}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#102a43] bg-white border border-slate-200 rounded shrink-0 whitespace-nowrap">
                <Upload className="w-3 h-3" aria-hidden="true" />
                Browse .docx
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void processDocxFile(file);
                  }
                  e.target.value = '';
                }}
                className="hidden"
                aria-label="Upload reviewed Word document"
              />
            </div>

            {showPasteBox && (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={4}
                  value={pasteBuffer}
                  onChange={(e) => setPasteBuffer(e.target.value)}
                  placeholder="Paste raw Word review bullets or margin notes here (one note per line). Smart quotes, bullets, and extra spacing are cleaned automatically."
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPasteBuffer('');
                      setShowPasteBox(false);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddPastedNotes}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md cursor-pointer"
                  >
                    Clean &amp; Add Notes
                  </button>
                </div>
              </div>
            )}

            {/* Editable Single-Line Comment List */}
            {caseData.comments.length > 0 && (
              <div className="space-y-1.5">
                {caseData.comments.map((comment, idx) => (
                  <div key={comment.id} className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 w-5 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={comment.text}
                      onChange={(e) => handleCommentEdit(comment.id, e.target.value)}
                      placeholder="Enter single-sentence feedback note..."
                      className="flex-1 px-2.5 py-1.5 text-xs text-slate-800 bg-white border border-slate-200 rounded focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                    />
                    <button
                      type="button"
                      onClick={() => handleCommentDelete(comment.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                      aria-label={`Delete comment ${idx + 1}`}
                      title="Delete comment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {polishError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                {polishError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleAddBlankComment}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#102a43] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add feedback line</span>
                </button>
                {caseData.rawCommentsBackup && (
                  <button
                    type="button"
                    onClick={handleRestoreRaw}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Restore raw</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={caseData.comments.every((c) => !c.text.trim())}
                  onClick={handleQuickCleanLocal}
                  title="Strip conversational filler, redact common PII patterns, and normalize punctuation locally in your browser"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quick Clean (Local)</span>
                </button>
              </div>
            </div>
          </div>

          {/* 4. Toggleable Core Paraplanning Rubrics */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-[#102a43]">
                  Include full rubric summary?
                </span>
                <p className="text-[11px] text-slate-500">
                  Generates 3 deterministic competency bullets (shuffleable in live preview)
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={caseData.includeRubrics}
                onClick={() => update({ includeRubrics: !caseData.includeRubrics })}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43] ${
                  caseData.includeRubrics ? 'bg-[#102a43]' : 'bg-slate-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    caseData.includeRubrics ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {caseData.includeRubrics && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Technical Accuracy */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Technical Accuracy
                    </label>
                    <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-md gap-1">
                      {RUBRIC_LEVELS.map((level) => {
                        const active = caseData.technicalAccuracy === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => update({ technicalAccuracy: level })}
                            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-[#102a43] text-white font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Formatting & Presentation */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Formatting &amp; Presentation
                    </label>
                    <div className="grid grid-cols-3 p-1 bg-slate-100 rounded-md gap-1">
                      {RUBRIC_LEVELS.map((level) => {
                        const active = caseData.formatting === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => update({ formatting: level })}
                            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-[#102a43] text-white font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Turnaround Time */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <span className="block text-xs font-medium text-slate-600">Turnaround Time</span>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Pacing Rating
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 p-1 bg-slate-100 rounded-md gap-1">
                      {PACING_RATINGS.map((rating) => {
                        const active = caseData.turnaroundPacing === rating;
                        return (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => update({ turnaroundPacing: rating })}
                            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-[#102a43] text-white font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {rating}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label
                        htmlFor={`duration-${caseData.id}`}
                        className="block text-[11px] font-medium text-slate-500 mb-1"
                      >
                        Duration
                      </label>
                      <div className="flex">
                        <input
                          id={`duration-${caseData.id}`}
                          type="number"
                          step="0.5"
                          min="0"
                          value={caseData.turnaroundDuration}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (nextVal.trim().startsWith('-')) return;
                            update({ turnaroundDuration: nextVal });
                          }}
                          placeholder="e.g. 5"
                          className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-l-md focus:outline-none focus:border-[#102a43] focus:z-10"
                        />
                        <select
                          aria-label="Turnaround duration unit"
                          value={caseData.turnaroundUnit}
                          onChange={(e) =>
                            update({ turnaroundUnit: e.target.value as DurationUnit })
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-l-0 border-slate-300 rounded-r-md focus:outline-none focus:border-[#102a43]"
                        >
                          <option value="hours">hours</option>
                          <option value="days">days</option>
                        </select>
                      </div>
                    </div>

                    <div className="sm:col-span-7 flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs font-medium text-slate-600">
                        Urgent Client Work?
                      </span>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-md">
                        <button
                          type="button"
                          onClick={() => update({ urgentClientWork: false })}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                            !caseData.urgentClientWork
                              ? 'bg-white text-slate-900 shadow-xs font-semibold'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => update({ urgentClientWork: true })}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                            caseData.urgentClientWork
                              ? 'bg-[#102a43] text-white font-semibold'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Yes
                        </button>
                      </div>
                    </div>
                  </div>

                  {caseData.urgentClientWork && (
                    <div>
                      <input
                        type="text"
                        value={caseData.urgentWorkNote}
                        onChange={(e) => update({ urgentWorkNote: e.target.value })}
                        placeholder="Optional context (e.g. urgent SoA revisions)"
                        aria-label="Urgent client work context"
                        className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
};
