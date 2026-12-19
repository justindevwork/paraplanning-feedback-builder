import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, History, Plus } from 'lucide-react';
import type { CarryoverCandidate } from '../types';

interface UnfinishedCasePickerProps {
  currentWeek: number;
  candidates: CarryoverCandidate[];
  onSelectCandidate: (candidate: CarryoverCandidate) => void;
  onSelectAllCandidates: () => void;
  onAddBlankPreviousCase: () => void;
}

export const UnfinishedCasePicker: React.FC<UnfinishedCasePickerProps> = ({
  currentWeek,
  candidates,
  onSelectCandidate,
  onSelectAllCandidates,
  onAddBlankPreviousCase,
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
            <span>Add Unfinished Case{count > 0 ? ` (${count})` : ''}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          <p className="text-xs text-slate-500 truncate">
            {count > 0
              ? `${count} open case${count === 1 ? '' : 's'} from prior weeks in memory`
              : currentWeek <= 1
              ? 'No prior weeks yet in Week 1'
              : 'All saved prior-week cases are completed'}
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
              Unfinished Cases in Rolling Memory
            </span>
            <span className="text-[11px] text-slate-500">
              Oldest week first · Week # locked on carryover
            </span>
          </div>

          {count === 0 ? (
            <div className="px-4 py-4 text-xs text-slate-500">
              {currentWeek <= 1
                ? 'Carryover becomes available once prior weeks are saved in rolling memory.'
                : 'No unfinished cases remain across saved weeks. Every prior case has both First Draft and Revised Draft marked Completed.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto workspace-scroll">
              {candidates.map((candidate) => {
                const isEarlyStartNowCurrent = candidate.fromWeekNumber >= currentWeek;
                return (
                  <button
                    key={`${candidate.fromWeekNumber}-${candidate.caseData.title}`}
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
                          {isEarlyStartNowCurrent
                            ? `Started early · Week ${candidate.fromWeekNumber}`
                            : `Week ${candidate.fromWeekNumber}`}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {candidate.caseData.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>First Draft: {candidate.caseData.firstDraft}</span>
                        <span aria-hidden="true">·</span>
                        <span>Revised Draft: {candidate.caseData.revisedDraft}</span>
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
                  onAddBlankPreviousCase();
                  setIsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#102a43] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add blank previous-week case</span>
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                Blank previous-week cases are available from Week 2 onward
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
