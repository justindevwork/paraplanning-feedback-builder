import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  FilePlus2,
  FolderOpen,
  FolderSync,
  History,
  Loader2,
  RefreshCw,
  Save,
  Unlink,
  Upload,
} from 'lucide-react';
import type { LocalFileSyncStatus } from '../lib/localFileSync';

interface HeaderBarProps {
  savedWeekCount: number;
  fileSyncSupported: boolean;
  isEmbeddedPreview: boolean;
  syncStatus: LocalFileSyncStatus;
  syncFileName: string | null;
  lastSyncedAt: string | null;
  syncError: string | null;
  onOpenMemory: () => void;
  onCreateSyncFile: () => void;
  onOpenSyncFile: () => void;
  onReconnectSyncFile: () => void;
  onSaveSyncFileNow: () => void;
  onReloadFromSyncFile: () => void;
  onDisconnectSyncFile: () => void;
  onExportHistory: () => void;
  onImportHistoryFile: (file: File) => void;
}

function formatSyncTime(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return null;
  }
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  savedWeekCount,
  fileSyncSupported,
  isEmbeddedPreview,
  syncStatus,
  syncFileName,
  lastSyncedAt,
  syncError,
  onOpenMemory,
  onCreateSyncFile,
  onOpenSyncFile,
  onReconnectSyncFile,
  onSaveSyncFileNow,
  onReloadFromSyncFile,
  onDisconnectSyncFile,
  onExportHistory,
  onImportHistoryFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportHistoryFile(file);
    }
    e.target.value = '';
  };

  const formattedLastSync = formatSyncTime(lastSyncedAt);

  const renderSyncTriggerIcon = () => {
    if (syncStatus === 'saving') {
      return <Loader2 className="w-3.5 h-3.5 animate-spin text-[#102a43]" aria-hidden="true" />;
    }
    if (syncStatus === 'connected') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />;
    }
    if (syncStatus === 'needs-reconnect' || syncStatus === 'error') {
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />;
    }
    return <FolderSync className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />;
  };

  const syncTriggerLabel =
    syncStatus === 'connected' && syncFileName
      ? syncFileName
      : syncStatus === 'saving'
      ? 'Saving file...'
      : syncStatus === 'needs-reconnect' && syncFileName
      ? `Reconnect: ${syncFileName}`
      : syncStatus === 'error'
      ? 'File Sync Paused'
      : 'Local File Sync';

  const triggerClasses =
    syncStatus === 'connected'
      ? 'text-emerald-900 bg-emerald-50 border-emerald-200 hover:bg-emerald-100/80'
      : syncStatus === 'needs-reconnect' || syncStatus === 'error'
      ? 'text-amber-950 bg-amber-50 border-amber-300 hover:bg-amber-100/80'
      : 'text-slate-700 bg-slate-50 border-slate-200 hover:bg-slate-100 hover:text-[#102a43]';

  return (
    <header className="bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-30">
      <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-6">
        <h1 className="text-[17px] font-bold tracking-tight text-[#102a43] whitespace-nowrap shrink-0">
          Paraplanning Weekly Progress Builder
        </h1>

        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onOpenMemory}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#102a43] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43] rounded py-1"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Rolling Memory ({savedWeekCount}/4)</span>
          </button>

          <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />

          {/* Local File Sync & Backup Popover */}
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-expanded={isMenuOpen}
              aria-haspopup="dialog"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43] max-w-[230px] ${triggerClasses}`}
            >
              {renderSyncTriggerIcon()}
              <span className="truncate">{syncTriggerLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
            </button>

            {isMenuOpen && (
              <div
                role="dialog"
                aria-label="Local file sync and backup"
                className="absolute right-0 mt-2 w-[340px] bg-white border border-slate-200 rounded-lg shadow-lg z-50 overflow-hidden"
              >
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <p className="text-xs font-semibold text-[#102a43]">
                    Direct Local / OneDrive File Sync
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Reads and auto-saves directly to a <span className="font-mono">.json</span>{' '}
                    file in your company OneDrive, SharePoint, or local folder. Zero data goes to
                    any cloud database.
                  </p>
                </div>

                <div className="p-3.5 space-y-3">
                  {/* Reconnect State */}
                  {syncStatus === 'needs-reconnect' && syncFileName && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md space-y-2">
                      <p className="text-[11px] text-amber-950 leading-snug">
                        Remembered file <strong className="font-semibold">{syncFileName}</strong>.
                        Click once to re-authorize browser access and load your latest trainees.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onReconnectSyncFile();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors cursor-pointer"
                      >
                        <FolderSync className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reconnect &amp; Load File</span>
                      </button>
                    </div>
                  )}

                  {/* Connected / Saving State */}
                  {(syncStatus === 'connected' || syncStatus === 'saving') && syncFileName && (
                    <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-emerald-950 truncate">
                            {syncFileName}
                          </p>
                          <p className="text-[11px] text-emerald-800 mt-0.5">
                            {syncStatus === 'saving'
                              ? 'Writing changes to disk...'
                              : formattedLastSync
                              ? `Auto-sync active · Last saved ${formattedLastSync}`
                              : 'Auto-sync active'}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={onSaveSyncFileNow}
                          disabled={syncStatus === 'saving'}
                          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-[#102a43] rounded transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3 h-3" aria-hidden="true" />
                          <span>Save Now</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onReloadFromSyncFile();
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-[#102a43] rounded transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Reload File</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Sync Error Banner */}
                  {syncError && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md">
                      <p className="text-[11px] text-amber-950 leading-snug">{syncError}</p>
                    </div>
                  )}

                  {/* Unsupported browser or embedded iframe note */}
                  {!fileSyncSupported ? (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
                      <p className="text-[11px] text-slate-700 leading-snug">
                        Direct folder auto-sync requires <strong>Chrome</strong> or{' '}
                        <strong>Edge</strong> on desktop. Use manual Export / Import below in this
                        browser.
                      </p>
                    </div>
                  ) : isEmbeddedPreview ? (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
                      <p className="text-[11px] text-slate-700 leading-snug">
                        Browser security blocks direct file pickers inside embedded previews. Open
                        the published URL in its own Chrome or Edge tab to link a live OneDrive or
                        local folder file.
                      </p>
                    </div>
                  ) : null}

                  {/* Link / Switch File Actions */}
                  {fileSyncSupported && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenSyncFile();
                        }}
                        className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-md transition-colors cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#102a43] shrink-0" aria-hidden="true" />
                        <span className="text-left">
                          {syncFileName ? 'Switch to Another Sync File...' : 'Open Existing Sync File...'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onCreateSyncFile();
                        }}
                        className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-md transition-colors cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-[#102a43] shrink-0" aria-hidden="true" />
                        <span className="text-left">Create New Sync File in Folder...</span>
                      </button>

                      {syncFileName && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onDisconnectSyncFile();
                          }}
                          className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Unlink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Disconnect Linked File</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Manual Backup Fallback */}
                  <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      Manual Backup (Works Everywhere)
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onExportHistory();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:text-[#102a43] rounded-md transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Export .json</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:text-[#102a43] rounded-md transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Import .json</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import history JSON file"
          />
        </div>
      </div>
    </header>
  );
};
