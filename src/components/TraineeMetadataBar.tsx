import React, { useEffect, useState } from 'react';
import { FolderPlus, Plus, Trash2, UserPlus, X } from 'lucide-react';
import type { TraineeProfile } from '../types';
import { getNextSuggestedBatchName } from '../lib/storage';

interface TraineeMetadataBarProps {
  batches: string[];
  selectedBatch: string;
  traineesInBatch: TraineeProfile[];
  selectedTraineeId: string;
  unsavedTraineeIds: Set<string>;
  unsavedBatches: Set<string>;
  recipientName: string;
  trainerName: string;
  currentWeek: number;
  weekEndingDate: string;
  onSelectBatch: (batch: string) => void;
  onCreateBatch: (batchName: string) => void;
  onDeleteBatch: (batchName: string) => void;
  onSelectTrainee: (traineeId: string) => void;
  onCreateTrainee: (name: string, recipientName: string, trainerName: string) => void;
  onDeleteTrainee: (traineeId: string) => void;
  onChangeRecipientName: (value: string) => void;
  onChangeTrainerName: (value: string) => void;
  onChangeCurrentWeek: (value: number) => void;
  onChangeWeekEndingDate: (value: string) => void;
  onOpenMemory: () => void;
}

export const TraineeMetadataBar: React.FC<TraineeMetadataBarProps> = ({
  batches,
  selectedBatch,
  traineesInBatch,
  selectedTraineeId,
  unsavedTraineeIds,
  unsavedBatches,
  recipientName,
  trainerName,
  currentWeek,
  weekEndingDate,
  onSelectBatch,
  onCreateBatch,
  onDeleteBatch,
  onSelectTrainee,
  onCreateTrainee,
  onDeleteTrainee,
  onChangeRecipientName,
  onChangeTrainerName,
  onChangeCurrentWeek,
  onChangeWeekEndingDate,
  onOpenMemory,
}) => {
  const [isAddingBatch, setIsAddingBatch] = useState(false);
  const [newBatchName, setNewBatchName] = useState('');
  const [isAddingTrainee, setIsAddingTrainee] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRecipient, setNewRecipient] = useState(recipientName);
  const [newTrainer, setNewTrainer] = useState(trainerName);
  const [confirmDeleteTrainee, setConfirmDeleteTrainee] = useState(false);
  const [weekDraft, setWeekDraft] = useState<string>(String(currentWeek));

  useEffect(() => {
    setWeekDraft(String(currentWeek));
  }, [currentWeek]);

  const selectedTrainee = traineesInBatch.find((t) => t.id === selectedTraineeId);
  const historyCount = selectedTrainee?.history.length ?? 0;
  const canDeleteEmptyBatch = batches.length > 1 && traineesInBatch.length === 0;

  const openNewBatchForm = () => {
    setNewBatchName(getNextSuggestedBatchName(batches));
    setIsAddingBatch(true);
    setIsAddingTrainee(false);
    setConfirmDeleteTrainee(false);
  };

  const openNewTraineeForm = () => {
    setNewRecipient(recipientName);
    setNewTrainer(trainerName);
    setIsAddingTrainee(true);
    setIsAddingBatch(false);
    setConfirmDeleteTrainee(false);
  };

  const handleCreateBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBatchName.trim();
    if (!trimmed) return;
    onCreateBatch(trimmed);
    setNewBatchName('');
    setIsAddingBatch(false);
  };

  const handleCreateTraineeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateTrainee(trimmed, newRecipient.trim(), newTrainer.trim());
    setNewName('');
    setIsAddingTrainee(false);
  };

  return (
    <section
      aria-label="Training batch, trainee, and weekly email details"
      className="bg-white border border-slate-200 rounded-lg p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-[#102a43]">Trainee &amp; Week Details</h2>
          <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-700">{selectedBatch}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {selectedTrainee
                ? `${historyCount} of 4 weeks stored in rolling memory`
                : 'No trainee selected yet'}
            </span>
            {selectedTrainee && unsavedTraineeIds.has(selectedTrainee.id) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#b45309]">Unsaved draft</span>
              </>
            )}
            {selectedTrainee && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenMemory}
                  className="text-[#102a43] hover:underline font-medium cursor-pointer"
                >
                  Inspect history
                </button>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isAddingBatch && (
            <button
              type="button"
              onClick={openNewBatchForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-[#102a43] hover:text-[#102a43] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Batch</span>
            </button>
          )}
          {!isAddingTrainee && (
            <button
              type="button"
              onClick={openNewTraineeForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#102a43] bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Trainee</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline New Batch Form */}
      {isAddingBatch && (
        <form
          onSubmit={handleCreateBatchSubmit}
          className="mb-4 p-4 bg-slate-50 border border-slate-200 rounded-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#102a43] inline-flex items-center gap-1.5">
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Create New Training Batch
            </span>
            <button
              type="button"
              onClick={() => setIsAddingBatch(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded cursor-pointer"
              aria-label="Cancel new batch"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 mb-1">Batch Name</label>
              <input
                type="text"
                required
                value={newBatchName}
                onChange={(e) => setNewBatchName(e.target.value)}
                placeholder="e.g. Batch 2"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                autoFocus
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddingBatch(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Create Batch
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Inline New Trainee Form */}
      {isAddingTrainee && (
        <form
          onSubmit={handleCreateTraineeSubmit}
          className="mb-4 p-4 bg-slate-50 border border-slate-200 rounded-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#102a43] inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Add New Trainee to {selectedBatch}
            </span>
            <button
              type="button"
              onClick={() => setIsAddingTrainee(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded cursor-pointer"
              aria-label="Cancel new trainee"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Trainee Full Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Alex Morgan"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Default Recipient / Manager
              </label>
              <input
                type="text"
                value={newRecipient}
                onChange={(e) => setNewRecipient(e.target.value)}
                placeholder="e.g. Sarah Jenkins"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Default Trainer Name
              </label>
              <input
                type="text"
                value={newTrainer}
                onChange={(e) => setNewTrainer(e.target.value)}
                placeholder="e.g. Marcus Reid"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 mt-3">
            <button
              type="button"
              onClick={() => setIsAddingTrainee(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors cursor-pointer"
            >
              Create Profile
            </button>
          </div>
        </form>
      )}

      {/* Row 1: Batch -> Trainee Profile -> Current Week # */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
        <div className="sm:col-span-4">
          <label htmlFor="batch-select" className="block text-xs font-medium text-slate-600 mb-1">
            Training Batch
          </label>
          <div className="flex items-center gap-1.5">
            <select
              id="batch-select"
              value={selectedBatch}
              onChange={(e) => {
                setConfirmDeleteTrainee(false);
                onSelectBatch(e.target.value);
              }}
              className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
            >
              {batches.map((b) => (
                <option key={b} value={b}>
                  {b}
                  {unsavedBatches.has(b) ? ' (Unsaved draft)' : ''}
                </option>
              ))}
            </select>
            {canDeleteEmptyBatch && (
              <button
                type="button"
                onClick={() => onDeleteBatch(selectedBatch)}
                title={`Remove empty ${selectedBatch}`}
                aria-label={`Remove empty ${selectedBatch}`}
                className="p-2 text-slate-400 hover:text-red-600 border border-slate-200 hover:border-red-200 rounded-md transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="sm:col-span-5">
          <label
            htmlFor="trainee-select"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            Trainee Profile
          </label>

          {traineesInBatch.length === 0 ? (
            <button
              type="button"
              onClick={openNewTraineeForm}
              className="w-full px-3 py-2 text-xs font-semibold text-[#102a43] bg-[#f0f5fa] hover:bg-[#e3edf7] border border-dashed border-[#b4c8dd] rounded-md transition-colors text-left inline-flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate">No trainees in {selectedBatch} yet</span>
              <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add first
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <select
                id="trainee-select"
                value={selectedTraineeId}
                onChange={(e) => {
                  setConfirmDeleteTrainee(false);
                  onSelectTrainee(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
              >
                {traineesInBatch.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {unsavedTraineeIds.has(t.id) ? ' — Unsaved draft' : ''}
                  </option>
                ))}
              </select>

              {!confirmDeleteTrainee ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrainee(true)}
                  title="Remove selected trainee"
                  aria-label="Remove selected trainee"
                  className="p-2 text-slate-400 hover:text-red-600 border border-slate-200 hover:border-red-200 rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTrainee(selectedTraineeId);
                      setConfirmDeleteTrainee(false);
                    }}
                    className="px-2.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrainee(false)}
                    className="px-2 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="current-week-input"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            Current Week #
          </label>
          <input
            id="current-week-input"
            type="number"
            min={1}
            max={52}
            value={weekDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setWeekDraft(raw);
              if (raw.trim() === '') return;
              const parsed = parseInt(raw, 10);
              if (!Number.isNaN(parsed)) {
                const clamped = Math.min(52, Math.max(1, parsed));
                onChangeCurrentWeek(clamped);
              }
            }}
            onBlur={() => {
              const parsed = parseInt(weekDraft, 10);
              const clamped = Number.isNaN(parsed) ? 1 : Math.min(52, Math.max(1, parsed));
              setWeekDraft(String(clamped));
              if (clamped !== currentWeek) {
                onChangeCurrentWeek(clamped);
              }
            }}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
          />
        </div>

        {/* Row 2: Recipient / Manager, Trainer Name, Week Ending Date */}
        <div className="sm:col-span-4">
          <label
            htmlFor="recipient-name-input"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            Recipient / Manager
          </label>
          <input
            id="recipient-name-input"
            type="text"
            value={recipientName}
            onChange={(e) => onChangeRecipientName(e.target.value)}
            placeholder="e.g. Claire Henderson"
            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
          />
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="trainer-name-input"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            Trainer Name
          </label>
          <input
            id="trainer-name-input"
            type="text"
            value={trainerName}
            onChange={(e) => onChangeTrainerName(e.target.value)}
            placeholder="e.g. Marcus Reid"
            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
          />
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="week-ending-input"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            Week Ending Date
          </label>
          <input
            id="week-ending-input"
            type="date"
            value={weekEndingDate}
            onChange={(e) => onChangeWeekEndingDate(e.target.value)}
            className="w-full px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#102a43] focus:ring-1 focus:ring-[#102a43]"
          />
        </div>
      </div>
    </section>
  );
};
