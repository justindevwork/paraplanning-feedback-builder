import React, { useEffect, useState } from 'react';
import { Calculator, Trash2, X } from 'lucide-react';
import type { ArchivedStudyScores, TraineeProfile } from '../types';
import { unmaskTraineeName } from '../lib/storage';
import { formatWeekEndingDisplay } from '../lib/emailBuilder';
import { formatAveragePercent, formatScorePercent } from '../lib/studyScores';

interface RollingMemoryDrawerProps {
  isOpen: boolean;
  trainee: TraineeProfile | undefined;
  onClose: () => void;
  onDeleteSnapshot: (weekNumber: number) => void;
  onUpdateArchivedStudyScores: (archived: ArchivedStudyScores | undefined) => void;
}

export const RollingMemoryDrawer: React.FC<RollingMemoryDrawerProps> = ({
  isOpen,
  trainee,
  onClose,
  onDeleteSnapshot,
  onUpdateArchivedStudyScores,
}) => {
  const [isEditingBaseline, setIsEditingBaseline] = useState(false);
  const [baselineAvgInput, setBaselineAvgInput] = useState('');
  const [baselineCountInput, setBaselineCountInput] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditingBaseline(false);
    }
  }, [isOpen, trainee?.id]);

  if (!isOpen) return null;

  const history = trainee ? [...trainee.history].sort((a, b) => b.weekNumber - a.weekNumber) : [];
  const archived = trainee?.archivedStudyScores;
  const archivedAverage =
    archived && archived.count > 0 ? archived.sum / archived.count : null;

  const openBaselineEditor = () => {
    setBaselineAvgInput(archivedAverage !== null ? archivedAverage.toFixed(2) : '');
    setBaselineCountInput(archived && archived.count > 0 ? String(archived.count) : '');
    setIsEditingBaseline(true);
  };

  const handleSaveBaseline = (e: React.FormEvent) => {
    e.preventDefault();
    const avg = Number(baselineAvgInput);
    const count = Math.floor(Number(baselineCountInput));
    if (!Number.isFinite(avg) || avg < 0 || avg > 100 || !Number.isFinite(count) || count <= 0) {
      return;
    }
    onUpdateArchivedStudyScores({
      sum: Math.round(avg * count * 100) / 100,
      count,
      archivedWeeks: archived?.archivedWeeks ?? [],
    });
    setIsEditingBaseline(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30"
      role="dialog"
      aria-modal="true"
      aria-label="Trainee rolling 4-week memory"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#102a43]">
              Rolling 4-Week Memory
              {trainee ? ` — ${trainee.name} (${trainee.batch})` : ''}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compact anonymized ratings, scores &amp; summaries only · No raw Word text stored
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
            aria-label="Close rolling memory panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 workspace-scroll">
          {/* Lifetime Archived Study Score Accumulator (for weeks older than 4-week rolling cap) */}
          {trainee && (
            <div className="border border-slate-200 rounded-lg p-4 bg-[#f8fafc] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Calculator className="w-4 h-4 text-[#102a43] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-xs font-bold text-[#102a43]">
                      Archived Study Score Totals (Beyond 4-Week Window)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Weeks older than 4 weeks automatically fold their score totals here so
                      Overall Average stays exact without keeping older topic details.
                    </p>
                  </div>
                </div>
                {!isEditingBaseline && (
                  <button
                    type="button"
                    onClick={openBaselineEditor}
                    className="text-[11px] font-semibold text-[#102a43] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {archived && archived.count > 0 ? 'Edit' : 'Set baseline'}
                  </button>
                )}
              </div>

              {!isEditingBaseline ? (
                archived && archived.count > 0 && archivedAverage !== null ? (
                  <div className="flex items-center justify-between gap-3 pt-1 text-xs tabular-nums">
                    <span className="text-slate-700">
                      Archived Avg:{' '}
                      <strong className="font-mono text-[#102a43]">
                        {formatAveragePercent(archivedAverage)}
                      </strong>{' '}
                      across <strong className="font-mono">{archived.count}</strong> scored items
                      {archived.archivedWeeks.length > 0
                        ? ` (Weeks ${archived.archivedWeeks.join(', ')})`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateArchivedStudyScores(undefined)}
                      className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 italic">
                    No archived weeks yet. Starting mid-program? Click &ldquo;Set baseline&rdquo; to
                    enter prior weeks&apos; average and assessment count.
                  </p>
                )
              ) : (
                <form onSubmit={handleSaveBaseline} className="pt-1 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="archived-avg-input"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Prior Average (%)
                      </label>
                      <input
                        id="archived-avg-input"
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        required
                        value={baselineAvgInput}
                        onChange={(e) => setBaselineAvgInput(e.target.value)}
                        placeholder="e.g. 97.50"
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-[#102a43]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="archived-count-input"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Prior Scored Items
                      </label>
                      <input
                        id="archived-count-input"
                        type="number"
                        min={1}
                        step="1"
                        required
                        value={baselineCountInput}
                        onChange={(e) => setBaselineCountInput(e.target.value)}
                        placeholder="e.g. 24"
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-[#102a43]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingBaseline(false)}
                      className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded cursor-pointer"
                    >
                      Save Baseline
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {history.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">No saved weeks yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Click &ldquo;Save Week to Memory&rdquo; once you finish a weekly update. The latest
                4 weeks are kept to guide unfinished carryover, running averages, and trajectory.
              </p>
            </div>
          ) : (
            history.map((snap) => {
              const studyTopics = snap.studyTopics ?? [];
              const studyAvg =
                snap.studyScoreTotals && snap.studyScoreTotals.currentWeekCount > 0
                  ? snap.studyScoreTotals.currentWeekSum / snap.studyScoreTotals.currentWeekCount
                  : snap.studyScoreTotals && snap.studyScoreTotals.netCount > 0
                  ? snap.studyScoreTotals.netSum / snap.studyScoreTotals.netCount
                  : null;

              return (
                <div
                  key={snap.weekNumber}
                  className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#102a43] tabular-nums">
                          Week {snap.weekNumber}
                        </h3>
                        {studyAvg !== null && (
                          <span className="text-xs font-mono font-semibold text-emerald-800 tabular-nums">
                            · Study Avg {formatAveragePercent(studyAvg)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {snap.weekEndingDate
                          ? `Week ending ${formatWeekEndingDisplay(snap.weekEndingDate)}`
                          : `Saved ${snap.savedAt.slice(0, 10)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.weekNumber)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors cursor-pointer"
                      title={`Delete Week ${snap.weekNumber} snapshot`}
                      aria-label={`Delete Week ${snap.weekNumber} snapshot`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Saved Study Topics */}
                  {studyTopics.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Quizzes &amp; Activities ({studyTopics.length})
                      </p>
                      <div className="divide-y divide-slate-100">
                        {studyTopics.map((t, idx) => (
                          <div
                            key={`${snap.weekNumber}-study-${idx}`}
                            className="py-1.5 text-xs flex items-baseline justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800">{t.title}</span>
                              <span className="text-[11px] text-slate-400 ml-1.5">
                                ({t.moduleName})
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-600 whitespace-nowrap tabular-nums">
                              {t.hasQuiz
                                ? `Q:${t.quizScore !== null ? formatScorePercent(t.quizScore) : '—'}`
                                : ''}
                              {t.hasQuiz && t.hasActivity ? ' · ' : ''}
                              {t.hasActivity
                                ? `A:${t.activityScore !== null ? formatScorePercent(t.activityScore) : '—'}`
                                : ''}
                              {' · '}
                              {t.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Saved SoA Cases */}
                  {snap.cases.length > 0 && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                      {studyTopics.length > 0 && (
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 pt-1 pb-1">
                          SoA Writing Cases ({snap.cases.length})
                        </p>
                      )}
                      {snap.cases.map((c, idx) => (
                        <div key={`${snap.weekNumber}-${idx}`} className="py-2 text-xs space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-slate-800">{c.title}</span>
                            <span className="text-[11px] text-slate-500 whitespace-nowrap">
                              1st: {c.firstDraft} · Rev: {c.revisedDraft}
                            </span>
                          </div>
                          {c.includeRubrics && (
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
                              <span>Tech: {c.technicalAccuracy}</span>
                              <span aria-hidden="true">·</span>
                              <span>Format: {c.formatting}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Pacing: {c.turnaroundPacing}
                                {c.turnaroundDuration
                                  ? ` (${c.turnaroundDuration} ${c.turnaroundUnit})`
                                  : ''}
                              </span>
                              {c.urgentClientWork && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#102a43] font-medium">
                                    Urgent client work
                                    {c.urgentWorkNote ? ` (${c.urgentWorkNote})` : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {snap.overallSummary && (
                    <p className="text-xs text-slate-700 leading-relaxed pt-2 border-t border-slate-100">
                      {unmaskTraineeName(snap.overallSummary, trainee?.name || 'Trainee')}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
