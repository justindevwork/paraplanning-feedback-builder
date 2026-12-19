import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, History, Plus } from 'lucide-react';
import type { StudyCarryoverCandidate } from '../types';
import { formatScorePercent } from '../lib/studyScores';

interface UnfinishedStudyTopicPickerProps {
  currentWeek: number;
  candidates: StudyCarryoverCandidate[];
  onSelectCandidate: (candidate: StudyCarryoverCandidate) => void;
  onSelectAllCandidates: () => void;
  onAddBlankPreviousTopic: () => void;
}

export const UnfinishedStudyTopicPicker: React.FC<UnfinishedStudyTopicPickerProps> = ({
  currentWeek,
  candidates,
  onSelectCandidate,
  onSelectAllCandidates,
  onAddBlankPreviousTopic,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const count = candidates.length;
  const canAddBlankPrevious = currentWeek > 1;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border border-slate-200 rounded-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-haspopup="menu"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43]"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Carry Over Unfinished Topics{count > 0 ? ` (${count})` : ''}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          <p className="text-xs text-slate-500 truncate">
            {count > 0
              ? `${count} incomplete topic${count === 1 ? '' : 's'} from prior weeks in memory`
              : currentWeek <= 1
              ? 'No prior weeks yet in Week 1'
              : 'All saved prior-week study topics are completed'}
          </p>
        </div>

        {count > 1 && (
          <button
            type="button"
            onClick={() => {
              onSelectAllCandidates();
              setIsOpen(false);
            }}
            className="text-xs font-medium text-[#102a43] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Carry over all ({count})
          </button>
        )}
      </div>

      {isOpen && (
        <div
          role="menu"
          className="absolute left-0 right-0 mt-1.5 z-20 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden"
        >
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#102a43]">
              Unfinished Study Topics in Rolling Memory
            </span>
            <span className="text-[11px] text-slate-500">
              Oldest week first · Prior scores never double-counted
            </span>
          </div>

          {count === 0 ? (
            <div className="px-4 py-4 text-xs text-slate-500">
              {currentWeek <= 1
                ? 'Topic carryover becomes available once prior weeks are saved in rolling memory.'
                : 'No incomplete study topics remain across saved weeks.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto workspace-scroll">
              {candidates.map((candidate) => {
                const t = candidate.topicData;
                const quizDisplay = !t.hasQuiz
                  ? 'No Quiz'
                  : t.quizScore !== null
                  ? `Quiz ${formatScorePercent(t.quizScore)}`
                  : 'Quiz Pending';
                const actDisplay = !t.hasActivity
                  ? 'No Activity'
                  : t.activityScore !== null
                  ? `Activity ${formatScorePercent(t.activityScore)}`
                  : 'Activity Pending';

                return (
                  <button
                    key={`${candidate.fromWeekNumber}-${t.moduleName}-${t.title}`}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectCandidate(candidate);
                      setIsOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono tabular-nums font-semibold text-[#102a43] whitespace-nowrap">
                          Week {candidate.fromWeekNumber}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 truncate">
                          {t.moduleName}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5 truncate">
                        {t.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>{quizDisplay}</span>
                        <span aria-hidden="true">·</span>
                        <span>{actDisplay}</span>
                        <span aria-hidden="true">·</span>
                        <span>Status: {t.status}</span>
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#102a43] shrink-0 whitespace-nowrap pt-0.5">
                      Carry over
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between gap-2">
            {canAddBlankPrevious ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddBlankPreviousTopic();
                  setIsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#102a43] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add blank previous-week topic</span>
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                Blank previous-week topics are available from Week 2 onward
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
