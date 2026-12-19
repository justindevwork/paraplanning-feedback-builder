import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Eraser,
  FileText,
  FolderSync,
  Info,
  Plus,
  Shuffle,
  X,
} from 'lucide-react';
import type {
  ArchivedStudyScores,
  BatchWeekTopicTemplates,
  CarryoverCandidate,
  CaseCardData,
  CaseOrigin,
  CommentItem,
  RubricVariationIndices,
  StudyCarryoverCandidate,
  StudyTopicItem,
  TraineeProfile,
  WeekSnapshot,
  WorkspaceTab,
} from './types';
import {
  buildCompactWeekSnapshot,
  buildTopicsFromTemplate,
  canonicalizeBatchName,
  createId,
  exportTraineesBackup,
  extractTemplateRowsFromTopics,
  getBatchWeekTemplateKey,
  getCarryoverCandidates,
  getStudyCarryoverCandidates,
  hydrateCasesFromSnapshot,
  hydrateStudyTopicsFromSnapshot,
  hydrateTrainerFeedbackFromSnapshot,
  loadActiveBatch,
  loadBatches,
  loadStudyTemplates,
  loadTrainees,
  mergeBatchLists,
  mergeBatchTemplateIntoTopics,
  parseImportedBackup,
  saveActiveBatch,
  saveBatches,
  saveStudyTemplates,
  saveTrainees,
  serializeBackupPayload,
  upsertWeekInRollingHistoryWithArchive,
} from './lib/storage';
import {
  clearSavedFileHandle,
  createNewSyncFile,
  isEmbeddedIframe,
  isFileSystemAccessSupported,
  isIframeSecurityError,
  isPickerAbortError,
  loadSavedFileHandle,
  pickExistingSyncFile,
  queryHandlePermission,
  readTextFromHandle,
  requestHandlePermission,
  saveFileHandle,
  writeTextToHandle,
  type LocalFileHandle,
  type LocalFileSyncStatus,
} from './lib/localFileSync';
import {
  generateRuleBasedOverallSummary,
  pickFreshVariationIndices,
} from './lib/rubricPhrasing';
import { computeStudyScoreMetrics, formatAveragePercent } from './lib/studyScores';
import {
  generateStudyOverallSummary,
  getStudySummaryBucketKey,
  pickFreshStudySummaryIndex,
} from './lib/studySummaryPhrasing';
import { cleanCommentsLocally } from './lib/docxParser';
import {
  buildEmailSubject,
  copyEmailToClipboard,
  downloadEmlDraft,
  sortCasesForEmail,
} from './lib/emailBuilder';
import { HeaderBar } from './components/HeaderBar';
import { TraineeMetadataBar } from './components/TraineeMetadataBar';
import { CaseCard } from './components/CaseCard';
import { EmailPreviewPanel } from './components/EmailPreviewPanel';
import { RollingMemoryDrawer } from './components/RollingMemoryDrawer';
import { UnfinishedCasePicker } from './components/UnfinishedCasePicker';
import { StudyProgressWorkspace } from './components/StudyProgressWorkspace';

interface ToastState {
  id: number;
  message: string;
  variant: 'success' | 'error' | 'info';
}

interface TraineeSessionDraft {
  activeTab: WorkspaceTab;
  recipientName: string;
  trainerName: string;
  currentWeek: number;
  weekEndingDate: string;
  cases: CaseCardData[];
  studyTopics: StudyTopicItem[];
  trainerFeedback: CommentItem[];
  studySummaryVariationIndex: number;
  excludeStudyInMixed: boolean;
  excludeSoaInMixed: boolean;
  customSummaryTemplate: string | null;
  isDirty: boolean;
}

function getFridayDateString(): string {
  const now = new Date();
  const day = now.getDay();
  const diffToFriday = day <= 5 ? 5 - day : 6;
  const friday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToFriday);
  const yyyy = friday.getFullYear();
  const mm = String(friday.getMonth() + 1).padStart(2, '0');
  const dd = String(friday.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function createEmptyCaseCard(
  currentWeek: number,
  origin: CaseOrigin = 'default-current',
  periodWeekNumber?: number,
  rollingHistory: WeekSnapshot[] = [],
  existingCases: CaseCardData[] = []
): CaseCardData {
  const isPrevious = origin === 'blank-previous' || origin === 'carried-over';
  const period = isPrevious ? 'previous' : 'current';
  const defaultRatings = {
    technicalAccuracy: 'On Track' as const,
    formatting: 'On Track' as const,
    turnaroundPacing: 'On Track' as const,
    urgentClientWork: false,
  };
  return {
    id: createId('case'),
    origin,
    period,
    periodWeekNumber:
      periodWeekNumber ?? (isPrevious ? Math.max(1, currentWeek - 1) : currentWeek),
    title: '',
    firstDraft: 'Completed',
    revisedDraft: 'In Progress',
    includeRubrics: !isPrevious,
    ...defaultRatings,
    turnaroundDuration: '5',
    turnaroundUnit: 'hours',
    urgentWorkNote: '',
    comments: [],
    variationIndices: pickFreshVariationIndices(
      currentWeek,
      defaultRatings,
      rollingHistory,
      existingCases
    ),
    isCollapsed: false,
  };
}

function createStarterCaseForSeed(
  currentWeek: number,
  rollingHistory: WeekSnapshot[]
): CaseCardData {
  const starterRatings = {
    technicalAccuracy: 'Strong' as const,
    formatting: 'Strong' as const,
    turnaroundPacing: 'Ahead of Target' as const,
    urgentClientWork: false,
  };
  return {
    id: createId('case'),
    origin: 'default-current',
    period: 'current',
    periodWeekNumber: currentWeek,
    title: 'Retirement Income Stream & Centrelink Modelling SoA',
    firstDraft: 'Completed',
    revisedDraft: 'Completed',
    includeRubrics: true,
    ...starterRatings,
    turnaroundDuration: '4.5',
    turnaroundUnit: 'hours',
    urgentWorkNote: '',
    comments: [
      {
        id: createId('cmt'),
        text: 'Updated the Age Pension assets test projection table to reflect the revised account-based pension drawdown rate.',
      },
      {
        id: createId('cmt'),
        text: 'Clarified the ongoing adviser service fee comparison in the product replacement section for cleaner client readability.',
      },
    ],
    variationIndices: pickFreshVariationIndices(currentWeek, starterRatings, rollingHistory, []),
    isCollapsed: false,
  };
}

function hasMeaningfulSoaCases(cases: CaseCardData[]): boolean {
  return (
    cases.length > 1 ||
    cases.some(
      (c) =>
        c.title.trim().length > 0 ||
        c.comments.some((cm) => cm.text.trim().length > 0) ||
        c.origin === 'carried-over' ||
        c.origin === 'blank-previous'
    )
  );
}

function hasMeaningfulStudyContent(
  topics: StudyTopicItem[],
  feedback: CommentItem[]
): boolean {
  return topics.length > 0 || feedback.some((f) => f.text.trim().length > 0);
}

function pickDefaultTabForTrainee(
  target: TraineeProfile | undefined,
  nextWeek: number,
  templates: BatchWeekTopicTemplates
): WorkspaceTab {
  if (!target) return 'study';
  const batchTemplate = templates[getBatchWeekTemplateKey(target.batch, nextWeek)];
  if (batchTemplate && batchTemplate.length > 0) return 'study';

  const latestSnap = [...target.history].sort((a, b) => b.weekNumber - a.weekNumber)[0];
  if (latestSnap) {
    if ((latestSnap.studyTopics?.length ?? 0) > 0 && latestSnap.cases.length === 0) {
      return 'study';
    }
    if (latestSnap.cases.length > 0) {
      return 'soa';
    }
  }
  return 'study';
}

export default function App() {
  const [trainees, setTrainees] = useState<TraineeProfile[]>(() => loadTrainees());
  const [batches, setBatches] = useState<string[]>(() => loadBatches(trainees));
  const [selectedBatch, setSelectedBatch] = useState<string>(() => loadActiveBatch(batches));
  const [studyTemplates, setStudyTemplates] = useState<BatchWeekTopicTemplates>(() =>
    loadStudyTemplates()
  );

  const initialBatchTrainees = trainees.filter((t) => t.batch === selectedBatch);
  const initialTrainee = initialBatchTrainees[0];
  const initialWeek = initialTrainee?.history.length
    ? Math.max(...initialTrainee.history.map((h) => h.weekNumber)) + 1
    : 1;

  const initialTemplateRows = initialTrainee
    ? studyTemplates[getBatchWeekTemplateKey(initialTrainee.batch, initialWeek)] ?? []
    : [];

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() =>
    pickDefaultTabForTrainee(initialTrainee, initialWeek, studyTemplates)
  );
  const [selectedTraineeId, setSelectedTraineeId] = useState<string>(initialTrainee?.id ?? '');
  const [recipientName, setRecipientName] = useState<string>(
    initialTrainee?.defaultRecipientName ?? ''
  );
  const [trainerName, setTrainerName] = useState<string>(initialTrainee?.defaultTrainerName ?? '');
  const [currentWeek, setCurrentWeek] = useState<number>(initialWeek);
  const [weekEndingDate, setWeekEndingDate] = useState<string>(() => getFridayDateString());

  const [cases, setCases] = useState<CaseCardData[]>(() =>
    initialTrainee?.id === 'trainee_jordan_taylor'
      ? [createStarterCaseForSeed(initialWeek, initialTrainee.history)]
      : [
          createEmptyCaseCard(
            initialWeek,
            'default-current',
            initialWeek,
            initialTrainee?.history ?? []
          ),
        ]
  );

  const [studyTopics, setStudyTopics] = useState<StudyTopicItem[]>(() =>
    initialTemplateRows.length > 0
      ? buildTopicsFromTemplate(initialTemplateRows, initialWeek)
      : []
  );
  const [trainerFeedback, setTrainerFeedback] = useState<CommentItem[]>([]);
  const [studySummaryVariationIndex, setStudySummaryVariationIndex] = useState<number>(() =>
    Math.max(0, initialWeek - 1)
  );
  const [excludeStudyInMixed, setExcludeStudyInMixed] = useState<boolean>(false);
  const [excludeSoaInMixed, setExcludeSoaInMixed] = useState<boolean>(false);

  // Overall summary state: null means live rule-based / score-based summary tracks inputs automatically
  const [customSummaryTemplate, setCustomSummaryTemplate] = useState<string | null>(null);

  const [isMemoryOpen, setIsMemoryOpen] = useState<boolean>(false);
  const [copiedRecently, setCopiedRecently] = useState<boolean>(false);
  const [savedRecently, setSavedRecently] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Temporary tab-only in-session drafts per trainee (never stored to localStorage for client privacy)
  const [sessionDrafts, setSessionDrafts] = useState<Record<string, TraineeSessionDraft>>({});
  const [isCurrentDraftDirty, setIsCurrentDraftDirty] = useState<boolean>(false);
  const [postCopyPromptAction, setPostCopyPromptAction] = useState<'copy' | 'eml' | null>(null);

  // Direct local / OneDrive JSON file sync (File System Access API + IndexedDB handle persistence)
  const fileSyncSupported = useMemo(() => isFileSystemAccessSupported(), []);
  const isEmbeddedPreview = useMemo(() => isEmbeddedIframe(), []);
  const [syncFileHandle, setSyncFileHandle] = useState<LocalFileHandle | null>(null);
  const [syncStatus, setSyncStatus] = useState<LocalFileSyncStatus>('disconnected');
  const [syncFileName, setSyncFileName] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [reconnectBannerDismissed, setReconnectBannerDismissed] = useState<boolean>(false);

  const lastSyncedJsonRef = useRef<string | null>(null);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const syncDataRef = useRef({ trainees, batches, studyTemplates });
  syncDataRef.current = { trainees, batches, studyTemplates };

  const buildSyncComparableJson = (
    t: TraineeProfile[],
    b: string[],
    st: BatchWeekTopicTemplates
  ) => JSON.stringify({ batches: mergeBatchLists(b, t), trainees: t, studyTemplates: st });

  const traineesInBatch = useMemo(
    () => trainees.filter((t) => t.batch === selectedBatch),
    [trainees, selectedBatch]
  );

  const selectedTrainee = useMemo(
    () => traineesInBatch.find((t) => t.id === selectedTraineeId) ?? traineesInBatch[0],
    [traineesInBatch, selectedTraineeId]
  );

  const isCurrentWeekSaved = useMemo(
    () => Boolean(selectedTrainee?.history.some((snap) => snap.weekNumber === currentWeek)),
    [selectedTrainee, currentWeek]
  );

  const unsavedTraineeIds = useMemo(() => {
    const ids = new Set<string>(
      Object.entries(sessionDrafts)
        .filter(([, draft]) => draft.isDirty)
        .map(([id]) => id)
    );
    if (selectedTrainee && isCurrentDraftDirty) {
      ids.add(selectedTrainee.id);
    }
    return ids;
  }, [sessionDrafts, selectedTrainee, isCurrentDraftDirty]);

  const unsavedBatches = useMemo(() => {
    const set = new Set<string>();
    for (const trainee of trainees) {
      if (unsavedTraineeIds.has(trainee.id)) {
        set.add(trainee.batch);
      }
    }
    return set;
  }, [trainees, unsavedTraineeIds]);

  useEffect(() => {
    saveTrainees(trainees);
  }, [trainees]);

  useEffect(() => {
    saveBatches(batches);
  }, [batches]);

  useEffect(() => {
    saveActiveBatch(selectedBatch);
  }, [selectedBatch]);

  useEffect(() => {
    saveStudyTemplates(studyTemplates);
  }, [studyTemplates]);

  // Queue sequential writes to the linked local/OneDrive JSON file so concurrent edits never collide
  const writeCurrentDataToHandle = (handle: LocalFileHandle, silent = false): Promise<boolean> => {
    const task = writeQueueRef.current.then(async () => {
      setSyncStatus('saving');
      try {
        const { trainees: t, batches: b, studyTemplates: st } = syncDataRef.current;
        const json = serializeBackupPayload(t, b, st);
        await writeTextToHandle(handle, json);
        lastSyncedJsonRef.current = buildSyncComparableJson(t, b, st);
        setSyncStatus('connected');
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to write to the linked file. Check folder permissions or reconnect.';
        setSyncStatus('error');
        setSyncError(msg);
        if (!silent) {
          showToast('Could not save to the linked file. Check Local File Sync.', 'error');
        }
        throw err;
      }
    });

    writeQueueRef.current = task.catch(() => undefined);
    return task.then(
      () => true,
      () => false
    );
  };

  // Auto-sync trainee profiles, batches, and templates whenever saved state diverges from last synced file
  useEffect(() => {
    if (!syncFileHandle || (syncStatus !== 'connected' && syncStatus !== 'saving')) return;
    const comparable = buildSyncComparableJson(trainees, batches, studyTemplates);
    if (comparable === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      void writeCurrentDataToHandle(syncFileHandle, true);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [trainees, batches, studyTemplates, syncFileHandle, syncStatus]);

  // Smart tab-close guard: only warns if at least one trainee has unsaved edits in this session
  useEffect(() => {
    if (unsavedTraineeIds.size === 0) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [unsavedTraineeIds.size]);

  const showToast = (message: string, variant: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, message, variant });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  };

  // Study Metrics (exact per-week & lifetime cumulative average)
  const studyMetrics = useMemo(
    () =>
      computeStudyScoreMetrics(
        studyTopics,
        currentWeek,
        selectedTrainee?.history ?? [],
        selectedTrainee?.archivedStudyScores
      ),
    [studyTopics, currentWeek, selectedTrainee?.history, selectedTrainee?.archivedStudyScores]
  );

  // Determine which email sections are active (Study, SoA, or Mixed Mode)
  const hasStudyData = useMemo(
    () => hasMeaningfulStudyContent(studyTopics, trainerFeedback),
    [studyTopics, trainerFeedback]
  );
  const hasSoaData = useMemo(() => hasMeaningfulSoaCases(cases), [cases]);
  const bothSectionsPopulated = hasStudyData && hasSoaData;

  const includeStudySection = bothSectionsPopulated
    ? !excludeStudyInMixed
    : hasStudyData
    ? true
    : activeTab === 'study' && !hasSoaData;

  const includeSoaSection = bothSectionsPopulated
    ? !excludeSoaInMixed
    : hasSoaData
    ? true
    : !hasStudyData && activeTab === 'soa';

  // Auto-pick fresh non-repeating variation index when score tier/trend bucket changes
  const studyBucketKey = useMemo(() => getStudySummaryBucketKey(studyMetrics), [studyMetrics]);

  useEffect(() => {
    if (!selectedTrainee) return;
    const savedSnap = selectedTrainee.history.find((h) => h.weekNumber === currentWeek);
    if (
      savedSnap &&
      typeof savedSnap.studySummaryVariationIndex === 'number' &&
      savedSnap.studySummaryBucketKey === studyBucketKey
    ) {
      setStudySummaryVariationIndex(savedSnap.studySummaryVariationIndex);
      return;
    }
    const fresh = pickFreshStudySummaryIndex(
      currentWeek,
      studyBucketKey,
      selectedTrainee.history
    );
    setStudySummaryVariationIndex(fresh);
  }, [selectedTrainee?.id, currentWeek, studyBucketKey]);

  const renderedStudySummary = useMemo(
    () =>
      generateStudyOverallSummary(
        currentWeek,
        studyMetrics,
        studySummaryVariationIndex,
        selectedTrainee?.history ?? [],
        includeSoaSection ? cases : []
      ),
    [
      currentWeek,
      studyMetrics,
      studySummaryVariationIndex,
      selectedTrainee?.history,
      includeSoaSection,
      cases,
    ]
  );

  const ruleBasedSoaSummaryTemplate = useMemo(
    () =>
      generateRuleBasedOverallSummary(
        currentWeek,
        cases,
        selectedTrainee?.history ?? []
      ),
    [currentWeek, cases, selectedTrainee?.history]
  );

  const autoSummaryTemplate = includeStudySection
    ? renderedStudySummary.text
    : ruleBasedSoaSummaryTemplate;

  const effectiveSummaryTemplate = customSummaryTemplate ?? autoSummaryTemplate;

  const sortedCases = useMemo(() => sortCasesForEmail(cases), [cases]);

  const carryoverCandidates = useMemo(
    () => getCarryoverCandidates(selectedTrainee, currentWeek, cases),
    [selectedTrainee, currentWeek, cases]
  );

  const studyCarryoverCandidates = useMemo(
    () => getStudyCarryoverCandidates(selectedTrainee, currentWeek, studyTopics),
    [selectedTrainee, currentWeek, studyTopics]
  );

  const currentBatchTemplateKey = getBatchWeekTemplateKey(selectedBatch, currentWeek);
  const currentBatchTemplateRows = studyTemplates[currentBatchTemplateKey] ?? [];

  // Auto-sync Current Week topic structure to Batch-Week template whenever topics change
  const syncBatchTemplateFromTopics = (
    nextTopics: StudyTopicItem[],
    batchName: string = selectedBatch,
    weekNum: number = currentWeek
  ) => {
    const rows = extractTemplateRowsFromTopics(nextTopics);
    if (rows.length === 0) return;
    const key = getBatchWeekTemplateKey(batchName, weekNum);
    setStudyTemplates((prev) => ({
      ...prev,
      [key]: rows,
    }));
  };

  const captureCurrentDraft = (
    baseDrafts: Record<string, TraineeSessionDraft> = sessionDrafts
  ): Record<string, TraineeSessionDraft> => {
    if (!selectedTrainee || !isCurrentDraftDirty) {
      return baseDrafts;
    }
    const updated: Record<string, TraineeSessionDraft> = {
      ...baseDrafts,
      [selectedTrainee.id]: {
        activeTab,
        recipientName,
        trainerName,
        currentWeek,
        weekEndingDate,
        cases,
        studyTopics,
        trainerFeedback,
        studySummaryVariationIndex,
        excludeStudyInMixed,
        excludeSoaInMixed,
        customSummaryTemplate,
        isDirty: true,
      },
    };
    setSessionDrafts(updated);
    return updated;
  };

  const loadTraineeIntoWorkspace = (
    target: TraineeProfile | undefined,
    draftsSnapshot: Record<string, TraineeSessionDraft> = sessionDrafts,
    templatesSnapshot: BatchWeekTopicTemplates = studyTemplates
  ) => {
    setPostCopyPromptAction(null);

    if (!target) {
      setSelectedTraineeId('');
      setCurrentWeek(1);
      setActiveTab('study');
      setCases([createEmptyCaseCard(1, 'default-current', 1, [])]);
      setStudyTopics([]);
      setTrainerFeedback([]);
      setStudySummaryVariationIndex(0);
      setExcludeStudyInMixed(false);
      setExcludeSoaInMixed(false);
      setCustomSummaryTemplate(null);
      setIsCurrentDraftDirty(false);
      return;
    }

    const savedDraft = draftsSnapshot[target.id];
    if (savedDraft) {
      setSelectedTraineeId(target.id);
      setActiveTab(savedDraft.activeTab);
      setRecipientName(savedDraft.recipientName);
      setTrainerName(savedDraft.trainerName);
      setCurrentWeek(savedDraft.currentWeek);
      setWeekEndingDate(savedDraft.weekEndingDate);
      setCases(savedDraft.cases);
      setStudyTopics(savedDraft.studyTopics);
      setTrainerFeedback(savedDraft.trainerFeedback);
      setStudySummaryVariationIndex(savedDraft.studySummaryVariationIndex);
      setExcludeStudyInMixed(savedDraft.excludeStudyInMixed);
      setExcludeSoaInMixed(savedDraft.excludeSoaInMixed);
      setCustomSummaryTemplate(savedDraft.customSummaryTemplate);
      setIsCurrentDraftDirty(savedDraft.isDirty);
      return;
    }

    setSelectedTraineeId(target.id);
    setRecipientName(target.defaultRecipientName);
    setTrainerName(target.defaultTrainerName);
    const nextWeek = target.history.length
      ? Math.max(...target.history.map((h) => h.weekNumber)) + 1
      : 1;
    setCurrentWeek(nextWeek);
    setCases([createEmptyCaseCard(nextWeek, 'default-current', nextWeek, target.history)]);

    // Auto-reuse Week X topics within the same batch if a template exists
    const templateKey = getBatchWeekTemplateKey(target.batch, nextWeek);
    const batchTemplate = templatesSnapshot[templateKey] ?? [];
    if (batchTemplate.length > 0) {
      setStudyTopics(buildTopicsFromTemplate(batchTemplate, nextWeek));
      setActiveTab('study');
      showToast(
        `Auto-loaded ${batchTemplate.length} Week ${nextWeek} topic${
          batchTemplate.length === 1 ? '' : 's'
        } from ${target.batch}.`,
        'info'
      );
    } else {
      setStudyTopics([]);
      setActiveTab(pickDefaultTabForTrainee(target, nextWeek, templatesSnapshot));
    }

    setTrainerFeedback([]);
    setStudySummaryVariationIndex(Math.max(0, nextWeek - 1));
    setExcludeStudyInMixed(false);
    setExcludeSoaInMixed(false);
    setCustomSummaryTemplate(null);
    setIsCurrentDraftDirty(false);
  };

  const handleSelectBatch = (batchName: string) => {
    const nextDrafts = captureCurrentDraft();
    setSelectedBatch(batchName);
    const matching = trainees.filter((t) => t.batch === batchName);
    loadTraineeIntoWorkspace(matching[0], nextDrafts);
  };

  const handleCreateBatch = (rawBatchName: string) => {
    const cleaned = rawBatchName.trim();
    if (!cleaned) return;
    const existing = batches.find((b) => b.toLowerCase() === cleaned.toLowerCase());
    if (existing) {
      handleSelectBatch(existing);
      showToast(`Switched to existing ${existing}.`, 'info');
      return;
    }
    const nextDrafts = captureCurrentDraft();
    const nextBatches = mergeBatchLists([...batches, cleaned], trainees);
    setBatches(nextBatches);
    setSelectedBatch(cleaned);
    loadTraineeIntoWorkspace(undefined, nextDrafts);
    showToast(`Created ${cleaned}. Add trainee profiles to begin tracking this batch.`, 'success');
  };

  const handleDeleteBatch = (batchName: string) => {
    const hasTrainees = trainees.some((t) => t.batch === batchName);
    if (hasTrainees || batches.length <= 1) return;
    const nextDrafts = captureCurrentDraft();
    const remaining = batches.filter((b) => b !== batchName);
    const fallbackBatch = remaining[remaining.length - 1];
    setBatches(remaining);
    setSelectedBatch(fallbackBatch);
    const matching = trainees.filter((t) => t.batch === fallbackBatch);
    loadTraineeIntoWorkspace(matching[0], nextDrafts);
    showToast(`Removed empty ${batchName}.`, 'info');
  };

  const handleSelectTrainee = (traineeId: string) => {
    if (traineeId === selectedTrainee?.id) return;
    const next = traineesInBatch.find((t) => t.id === traineeId);
    if (!next) return;
    const nextDrafts = captureCurrentDraft();
    loadTraineeIntoWorkspace(next, nextDrafts);
  };

  const handleCreateTrainee = (name: string, defaultRecipient: string, defaultTrainer: string) => {
    captureCurrentDraft();
    const created: TraineeProfile = {
      id: createId('trainee'),
      name,
      batch: selectedBatch,
      defaultRecipientName: defaultRecipient,
      defaultTrainerName: defaultTrainer,
      history: [],
    };
    setTrainees((prev) => [...prev, created]);
    setSelectedTraineeId(created.id);
    setRecipientName(defaultRecipient);
    setTrainerName(defaultTrainer);
    setCurrentWeek(1);
    setCases([createEmptyCaseCard(1, 'default-current', 1, [])]);

    // Auto-reuse Week 1 batch topics if already defined for this batch
    const week1Template = studyTemplates[getBatchWeekTemplateKey(selectedBatch, 1)] ?? [];
    if (week1Template.length > 0) {
      setStudyTopics(buildTopicsFromTemplate(week1Template, 1));
      setActiveTab('study');
      showToast(
        `Added ${name} to ${selectedBatch} and auto-loaded ${week1Template.length} Week 1 topics.`,
        'success'
      );
    } else {
      setStudyTopics([]);
      setActiveTab('study');
      showToast(`Added ${name} to ${selectedBatch}.`, 'success');
    }

    setTrainerFeedback([]);
    setStudySummaryVariationIndex(0);
    setExcludeStudyInMixed(false);
    setExcludeSoaInMixed(false);
    setCustomSummaryTemplate(null);
    setIsCurrentDraftDirty(false);
    setPostCopyPromptAction(null);
  };

  const handleDeleteTrainee = (traineeId: string) => {
    const nextDrafts = { ...sessionDrafts };
    delete nextDrafts[traineeId];
    setSessionDrafts(nextDrafts);
    const remaining = trainees.filter((t) => t.id !== traineeId);
    setTrainees(remaining);
    const remainingInBatch = remaining.filter((t) => t.batch === selectedBatch);
    loadTraineeIntoWorkspace(remainingInBatch[0], nextDrafts);
    showToast('Trainee profile removed.', 'info');
  };

  const handleChangeRecipientName = (val: string) => {
    setRecipientName(val);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  const handleChangeTrainerName = (val: string) => {
    setTrainerName(val);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  const handleChangeWeekEndingDate = (val: string) => {
    setWeekEndingDate(val);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  const handleChangeCurrentWeek = (nextWeek: number) => {
    const safeWeek = Math.min(52, Math.max(1, Math.floor(nextWeek) || 1));
    if (safeWeek === currentWeek) return;

    const wasViewingUnmodifiedSavedWeek = isCurrentWeekSaved && !isCurrentDraftDirty;
    setCurrentWeek(safeWeek);
    setPostCopyPromptAction(null);

    // 1. If the target week already exists in Rolling Memory for this trainee, hydrate BOTH Study & SoA data
    const savedSnap = selectedTrainee?.history.find((snap) => snap.weekNumber === safeWeek);
    if (savedSnap && selectedTrainee) {
      if (savedSnap.weekEndingDate) {
        setWeekEndingDate(savedSnap.weekEndingDate);
      }

      const restoredTopics = hydrateStudyTopicsFromSnapshot(savedSnap, selectedTrainee.history);
      const restoredFeedback = hydrateTrainerFeedbackFromSnapshot(savedSnap, selectedTrainee.name);
      const restoredCases = hydrateCasesFromSnapshot(savedSnap);

      setStudyTopics(restoredTopics);
      setTrainerFeedback(restoredFeedback);
      setCases(
        restoredCases.length > 0
          ? restoredCases
          : [createEmptyCaseCard(safeWeek, 'default-current', safeWeek, selectedTrainee.history)]
      );

      const restoredVarIndex =
        typeof savedSnap.studySummaryVariationIndex === 'number'
          ? savedSnap.studySummaryVariationIndex
          : Math.max(0, safeWeek - 1);
      setStudySummaryVariationIndex(restoredVarIndex);

      const hasSavedStudy = restoredTopics.length > 0 || restoredFeedback.length > 0;
      const hasSavedSoa = restoredCases.length > 0;

      // Keep summary live/auto-updating if the saved text matches the auto-generated phrasing;
      // otherwise restore the trainer's custom summary verbatim.
      const restoredMetrics = computeStudyScoreMetrics(
        restoredTopics,
        safeWeek,
        selectedTrainee.history,
        selectedTrainee.archivedStudyScores
      );
      const expectedAutoSummary = hasSavedStudy
        ? generateStudyOverallSummary(
            safeWeek,
            restoredMetrics,
            restoredVarIndex,
            selectedTrainee.history,
            hasSavedSoa ? restoredCases : []
          ).text.trim()
        : generateRuleBasedOverallSummary(safeWeek, restoredCases, selectedTrainee.history).trim();

      const savedSummaryTrimmed = (savedSnap.overallSummary || '').trim();
      setCustomSummaryTemplate(
        savedSummaryTrimmed && savedSummaryTrimmed !== expectedAutoSummary
          ? savedSnap.overallSummary
          : null
      );
      setExcludeStudyInMixed(false);
      setExcludeSoaInMixed(false);
      setIsCurrentDraftDirty(false);

      if (hasSavedStudy && !hasSavedSoa) {
        setActiveTab('study');
      } else if (hasSavedSoa && !hasSavedStudy) {
        setActiveTab('soa');
      }

      showToast(
        `Loaded saved Week ${safeWeek} data for ${selectedTrainee.name} from Rolling Memory.`,
        'info'
      );
      return;
    }

    // 2. If leaving an unmodified saved week for an unsaved week, start a fresh workspace so old scores/cases never leak forward
    if (wasViewingUnmodifiedSavedWeek) {
      const targetTemplate = studyTemplates[getBatchWeekTemplateKey(selectedBatch, safeWeek)] ?? [];
      setCases([
        createEmptyCaseCard(
          safeWeek,
          'default-current',
          safeWeek,
          selectedTrainee?.history ?? []
        ),
      ]);
      if (targetTemplate.length > 0) {
        setStudyTopics(buildTopicsFromTemplate(targetTemplate, safeWeek));
        showToast(
          `Auto-loaded ${targetTemplate.length} Week ${safeWeek} topic${
            targetTemplate.length === 1 ? '' : 's'
          } from ${selectedBatch}.`,
          'info'
        );
      } else {
        setStudyTopics([]);
      }
      setTrainerFeedback([]);
      setCustomSummaryTemplate(null);
      setExcludeStudyInMixed(false);
      setExcludeSoaInMixed(false);
      setIsCurrentDraftDirty(false);
      return;
    }

    // 3. Otherwise (editing an unsaved week), preserve active draft and resync week numbers
    if (selectedTrainee) setIsCurrentDraftDirty(true);

    // Resync SoA cases
    setCases((prev) =>
      prev.map((c) => {
        if (c.origin === 'default-current') {
          return { ...c, period: 'current', periodWeekNumber: safeWeek };
        }
        if (c.origin === 'added-current') {
          return {
            ...c,
            period: 'current',
            periodWeekNumber: Math.max(safeWeek, c.periodWeekNumber),
          };
        }
        if (c.origin === 'carried-over') {
          return {
            ...c,
            period: c.periodWeekNumber < safeWeek ? 'previous' : 'current',
          };
        }
        if (c.origin === 'blank-previous') {
          if (safeWeek <= 1) {
            return {
              ...c,
              origin: 'added-current',
              period: 'current',
              periodWeekNumber: 1,
            };
          }
          const maxPrev = safeWeek - 1;
          return {
            ...c,
            period: 'previous',
            periodWeekNumber: Math.min(maxPrev, Math.max(1, c.periodWeekNumber)),
          };
        }
        return c;
      })
    );

    // Resync Study Topics & auto-populate from batch template if no current-week topics exist yet
    setStudyTopics((prev) => {
      const resynced = prev.map((t) => {
        if (t.origin === 'current') {
          return { ...t, period: 'current' as const, periodWeekNumber: safeWeek };
        }
        if (t.origin === 'carried-over') {
          return {
            ...t,
            period: t.periodWeekNumber < safeWeek ? ('previous' as const) : ('current' as const),
          };
        }
        if (safeWeek <= 1) {
          return {
            ...t,
            origin: 'current' as const,
            period: 'current' as const,
            periodWeekNumber: 1,
          };
        }
        return {
          ...t,
          period: 'previous' as const,
          periodWeekNumber: Math.min(safeWeek - 1, Math.max(1, t.periodWeekNumber)),
        };
      });

      const hasCurrentTopics = resynced.some((t) => t.period === 'current');
      const targetTemplate = studyTemplates[getBatchWeekTemplateKey(selectedBatch, safeWeek)] ?? [];
      if (!hasCurrentTopics && targetTemplate.length > 0) {
        showToast(
          `Auto-loaded ${targetTemplate.length} Week ${safeWeek} topic${
            targetTemplate.length === 1 ? '' : 's'
          } from ${selectedBatch}.`,
          'info'
        );
        return [...resynced, ...buildTopicsFromTemplate(targetTemplate, safeWeek)];
      }
      return resynced;
    });
  };

  /* -------------------- Study Topic Handlers -------------------- */
  const handleAddStudyTopic = (topic: StudyTopicItem) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => {
      const next = [...prev, topic];
      if (topic.period === 'current') {
        syncBatchTemplateFromTopics(next);
      }
      return next;
    });
  };

  const handleUpdateStudyTopic = (updated: StudyTopicItem) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => {
      const next = prev.map((t) => (t.id === updated.id ? updated : t));
      if (updated.period === 'current') {
        syncBatchTemplateFromTopics(next);
      }
      return next;
    });
  };

  const handleRemoveStudyTopic = (topicId: string) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => {
      const target = prev.find((t) => t.id === topicId);
      const next = prev.filter((t) => t.id !== topicId);
      if (target?.period === 'current') {
        const rows = extractTemplateRowsFromTopics(next);
        if (rows.length > 0) {
          syncBatchTemplateFromTopics(next);
        }
      }
      return next;
    });
  };

  const handleRenameStudyModule = (oldModuleKey: string, newModuleName: string) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => {
      const next = prev.map((t) => {
        const key = (t.moduleName.trim() || 'General Curriculum').toLowerCase();
        return key === oldModuleKey ? { ...t, moduleName: newModuleName } : t;
      });
      syncBatchTemplateFromTopics(next);
      return next;
    });
  };

  const buildCarriedStudyTopic = (candidate: StudyCarryoverCandidate): StudyTopicItem => {
    const t = candidate.topicData;
    const isNowCurrent = candidate.fromWeekNumber >= currentWeek;
    return {
      id: createId('topic'),
      origin: 'carried-over',
      period: isNowCurrent ? 'current' : 'previous',
      periodWeekNumber: candidate.fromWeekNumber,
      moduleName: t.moduleName,
      title: t.title,
      hasQuiz: t.hasQuiz,
      quizScore: t.quizScore,
      carriedQuizAlreadyCounted: t.hasQuiz && t.quizScore !== null,
      priorQuizScore: t.quizScore,
      hasActivity: t.hasActivity,
      activityScore: t.activityScore,
      carriedActivityAlreadyCounted: t.hasActivity && t.activityScore !== null,
      priorActivityScore: t.activityScore,
      status: t.status,
    };
  };

  const handleCarryOverStudyCandidate = (candidate: StudyCarryoverCandidate) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => [buildCarriedStudyTopic(candidate), ...prev]);
    showToast(
      `Carried over "${candidate.topicData.title}" from Week ${candidate.fromWeekNumber}.`,
      'success'
    );
  };

  const handleCarryOverAllStudyCandidates = () => {
    if (studyCarryoverCandidates.length === 0) return;
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    const carried = studyCarryoverCandidates.map(buildCarriedStudyTopic);
    setStudyTopics((prev) => [...carried, ...prev]);
    showToast(
      `Carried over ${carried.length} incomplete topic${carried.length === 1 ? '' : 's'} from memory.`,
      'success'
    );
  };

  const handleAddBlankPreviousStudyTopic = () => {
    if (currentWeek <= 1) return;
    const prevWeek = Math.max(1, currentWeek - 1);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setStudyTopics((prev) => [
      {
        id: createId('topic'),
        origin: 'manual-previous',
        period: 'previous',
        periodWeekNumber: prevWeek,
        moduleName: prev[0]?.moduleName || 'Previous Week Topics',
        title: '',
        hasQuiz: true,
        quizScore: null,
        hasActivity: true,
        activityScore: null,
        status: 'In Progress',
      },
      ...prev,
    ]);
    showToast(`Added blank Previous Week (Week ${prevWeek}) study topic.`, 'info');
  };

  const handleSyncFromBatchTemplate = () => {
    if (currentBatchTemplateRows.length === 0) return;
    const { merged, addedCount } = mergeBatchTemplateIntoTopics(
      studyTopics,
      currentBatchTemplateRows,
      currentWeek
    );
    if (addedCount === 0) {
      showToast(`All ${selectedBatch} Week ${currentWeek} topics are already in this table.`, 'info');
      return;
    }
    setStudyTopics(merged);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    showToast(
      `Synced ${addedCount} Week ${currentWeek} topic${addedCount === 1 ? '' : 's'} from ${selectedBatch}.`,
      'success'
    );
  };

  const handleCopyTopicsToBatchTemplate = () => {
    const rows = extractTemplateRowsFromTopics(studyTopics);
    if (rows.length === 0) {
      showToast('Add at least one Current Week topic with a title first.', 'info');
      return;
    }
    const key = getBatchWeekTemplateKey(selectedBatch, currentWeek);
    setStudyTemplates((prev) => ({
      ...prev,
      [key]: rows,
    }));
    showToast(
      `Saved ${rows.length} topic${rows.length === 1 ? '' : 's'} as the ${selectedBatch} Week ${currentWeek} shared template.`,
      'success'
    );
  };

  const handleChangeTrainerFeedback = (items: CommentItem[]) => {
    setTrainerFeedback(items);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  const handleShuffleStudySummary = () => {
    setStudySummaryVariationIndex((prev) => prev + 1);
    setCustomSummaryTemplate(null);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  const handleResetOverallSummaryToAuto = () => {
    setCustomSummaryTemplate(null);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
  };

  /* -------------------- SoA Case Handlers -------------------- */
  const handleUpdateCase = (updated: CaseCardData) => {
    const history = selectedTrainee?.history ?? [];
    const existing = cases.find((c) => c.id === updated.id);
    if (existing) {
      const { isCollapsed: _oldCollapsed, ...oldRest } = existing;
      const { isCollapsed: _newCollapsed, ...newRest } = updated;
      if (JSON.stringify(oldRest) !== JSON.stringify(newRest) && selectedTrainee) {
        setIsCurrentDraftDirty(true);
      }
    }
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== updated.id) return c;

        const techChanged = c.technicalAccuracy !== updated.technicalAccuracy;
        const fmtChanged = c.formatting !== updated.formatting;
        const turnChanged =
          c.turnaroundPacing !== updated.turnaroundPacing ||
          c.urgentClientWork !== updated.urgentClientWork;

        if (!techChanged && !fmtChanged && !turnChanged) {
          return updated;
        }

        const otherCases = prev.filter((item) => item.id !== updated.id);
        const fresh = pickFreshVariationIndices(
          currentWeek,
          {
            technicalAccuracy: updated.technicalAccuracy,
            formatting: updated.formatting,
            turnaroundPacing: updated.turnaroundPacing,
            urgentClientWork: updated.urgentClientWork,
          },
          history,
          otherCases
        );

        const nextCustom = updated.customRubricText ? { ...updated.customRubricText } : undefined;
        if (nextCustom) {
          if (techChanged) delete nextCustom.technical;
          if (fmtChanged) delete nextCustom.formatting;
          if (turnChanged) delete nextCustom.turnaround;
        }

        return {
          ...updated,
          variationIndices: {
            technical: techChanged ? fresh.technical : updated.variationIndices.technical,
            formatting: fmtChanged ? fresh.formatting : updated.variationIndices.formatting,
            turnaround: turnChanged ? fresh.turnaround : updated.variationIndices.turnaround,
          },
          customRubricText: nextCustom,
        };
      })
    );
  };

  const handleRemoveCase = (id: string) => {
    if (cases.length <= 1) return;
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddNewCurrentCase = () => {
    const history = selectedTrainee?.history ?? [];
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) => [
      ...prev,
      createEmptyCaseCard(currentWeek, 'added-current', currentWeek, history, prev),
    ]);
  };

  const handleAddBlankPreviousCase = () => {
    if (currentWeek <= 1) return;
    const prevWeek = Math.max(1, currentWeek - 1);
    const history = selectedTrainee?.history ?? [];
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) => [
      createEmptyCaseCard(currentWeek, 'blank-previous', prevWeek, history, prev),
      ...prev,
    ]);
    showToast(`Added blank Previous Week (Week ${prevWeek}) case card.`, 'info');
  };

  const buildCarriedCard = (
    candidate: CarryoverCandidate,
    existingCases: CaseCardData[]
  ): CaseCardData => {
    const isNowCurrentOrUpcoming = candidate.fromWeekNumber >= currentWeek;
    const ratings = {
      technicalAccuracy: candidate.caseData.technicalAccuracy ?? ('On Track' as const),
      formatting: candidate.caseData.formatting ?? ('On Track' as const),
      turnaroundPacing: candidate.caseData.turnaroundPacing ?? ('On Track' as const),
      urgentClientWork: Boolean(candidate.caseData.urgentClientWork),
    };
    return {
      id: createId('case'),
      origin: 'carried-over',
      period: isNowCurrentOrUpcoming ? 'current' : 'previous',
      periodWeekNumber: candidate.fromWeekNumber,
      title: candidate.caseData.title,
      firstDraft: candidate.caseData.firstDraft,
      revisedDraft: candidate.caseData.revisedDraft,
      includeRubrics: isNowCurrentOrUpcoming,
      ...ratings,
      turnaroundDuration: candidate.caseData.turnaroundDuration ?? '4',
      turnaroundUnit: candidate.caseData.turnaroundUnit ?? 'hours',
      urgentWorkNote: candidate.caseData.urgentWorkNote ?? '',
      comments: [],
      variationIndices: pickFreshVariationIndices(
        currentWeek,
        ratings,
        selectedTrainee?.history ?? [],
        existingCases
      ),
      isCollapsed: false,
    };
  };

  const handleCarryOverCandidate = (candidate: CarryoverCandidate) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) => [buildCarriedCard(candidate, prev), ...prev]);
    showToast(
      `Carried over "${candidate.caseData.title}" from Week ${candidate.fromWeekNumber}.`,
      'success'
    );
  };

  const handleCarryOverAllCandidates = () => {
    if (carryoverCandidates.length === 0) return;
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) => {
      const next = [...prev];
      const carriedCards: CaseCardData[] = [];
      for (const candidate of carryoverCandidates) {
        const card = buildCarriedCard(candidate, [...carriedCards, ...next]);
        carriedCards.push(card);
      }
      return [...carriedCards, ...next];
    });
    showToast(
      `Carried over ${carryoverCandidates.length} unfinished case${
        carryoverCandidates.length === 1 ? '' : 's'
      } from memory.`,
      'success'
    );
  };

  const handleShuffleRubric = (caseId: string, field: keyof RubricVariationIndices) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const nextCustom = c.customRubricText ? { ...c.customRubricText } : undefined;
        if (nextCustom) {
          delete nextCustom[field];
        }
        return {
          ...c,
          variationIndices: {
            ...c.variationIndices,
            [field]: c.variationIndices[field] + 1,
          },
          customRubricText: nextCustom,
        };
      })
    );
  };

  const handleEditRubricText = (
    caseId: string,
    field: keyof RubricVariationIndices,
    text: string
  ) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? {
              ...c,
              customRubricText: {
                ...(c.customRubricText ?? {}),
                [field]: text,
              },
            }
          : c
      )
    );
  };

  const handleResetRubricText = (caseId: string, field: keyof RubricVariationIndices) => {
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId || !c.customRubricText) return c;
        const nextCustom = { ...c.customRubricText };
        delete nextCustom[field];
        return { ...c, customRubricText: nextCustom };
      })
    );
  };

  const handleQuickCleanAllCommentsLocal = () => {
    let cleanedCasesCount = 0;
    const nextCases = cases.map((c) => {
      const nonEmpty = c.comments.map((cm) => cm.text.trim()).filter(Boolean);
      if (nonEmpty.length === 0 || c.rawCommentsBackup) return c;
      cleanedCasesCount += 1;
      const cleaned = cleanCommentsLocally(nonEmpty);
      return {
        ...c,
        rawCommentsBackup: nonEmpty,
        comments: cleaned.map((text) => ({ id: createId('cmt'), text })),
      };
    });

    if (cleanedCasesCount === 0) {
      showToast('No uncleaned case comments to clean.', 'info');
      return;
    }

    setCases(nextCases);
    if (selectedTrainee) setIsCurrentDraftDirty(true);
    showToast(
      `Cleaned comments locally across ${cleanedCasesCount} case${
        cleanedCasesCount === 1 ? '' : 's'
      }.`,
      'success'
    );
  };

  const handleSaveWeekToMemory = () => {
    if (!selectedTrainee) {
      showToast(`Add a trainee profile in ${selectedBatch} first to save weekly memory.`, 'info');
      return;
    }

    const casesToSave = includeSoaSection ? sortedCases : [];
    const topicsToSave = includeStudySection ? studyTopics : [];

    const snapshot = buildCompactWeekSnapshot(
      currentWeek,
      weekEndingDate,
      casesToSave,
      effectiveSummaryTemplate,
      selectedTrainee.name,
      includeStudySection
        ? {
            studyTopics: topicsToSave,
            metrics: studyMetrics,
            trainerFeedback,
            summaryVariationIndex: renderedStudySummary.index,
            summaryBucketKey: renderedStudySummary.bucketKey,
          }
        : undefined
    );

    setTrainees((prev) =>
      prev.map((t) => {
        if (t.id !== selectedTrainee.id) return t;
        const { history: nextHistory, archivedStudyScores: nextArchived } =
          upsertWeekInRollingHistoryWithArchive(t.history, snapshot, t.archivedStudyScores);
        return {
          ...t,
          defaultRecipientName: recipientName.trim() || t.defaultRecipientName,
          defaultTrainerName: trainerName.trim() || t.defaultTrainerName,
          history: nextHistory,
          archivedStudyScores: nextArchived,
        };
      })
    );

    if (includeStudySection) {
      syncBatchTemplateFromTopics(studyTopics);
    }

    setIsCurrentDraftDirty(false);
    setPostCopyPromptAction(null);
    setSessionDrafts((prev) => {
      if (!(selectedTrainee.id in prev)) return prev;
      const next = { ...prev };
      delete next[selectedTrainee.id];
      return next;
    });

    setSavedRecently(true);
    window.setTimeout(() => setSavedRecently(false), 2400);
    showToast(
      `Saved Week ${currentWeek} as final for ${selectedTrainee.name} (${selectedTrainee.batch}).`,
      'success'
    );
  };

  const handleDeleteSnapshot = (weekNumber: number) => {
    if (!selectedTrainee) return;
    setTrainees((prev) =>
      prev.map((t) =>
        t.id === selectedTrainee.id
          ? { ...t, history: t.history.filter((h) => h.weekNumber !== weekNumber) }
          : t
      )
    );
    showToast(`Removed Week ${weekNumber} from rolling memory.`, 'info');
  };

  const handleUpdateArchivedStudyScores = (archived: ArchivedStudyScores | undefined) => {
    if (!selectedTrainee) return;
    setTrainees((prev) =>
      prev.map((t) =>
        t.id === selectedTrainee.id ? { ...t, archivedStudyScores: archived } : t
      )
    );
    showToast(
      archived ? 'Updated archived lifetime study score baseline.' : 'Cleared archived score baseline.',
      'info'
    );
  };

  const emailBuildInput = useMemo(
    () => ({
      traineeName: selectedTrainee?.name ?? '',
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
      overallSummaryTemplate: effectiveSummaryTemplate,
    }),
    [
      selectedTrainee?.name,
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
      effectiveSummaryTemplate,
    ]
  );

  const handleCopyRichText = async () => {
    try {
      await copyEmailToClipboard(emailBuildInput);
      setCopiedRecently(true);
      window.setTimeout(() => setCopiedRecently(false), 2400);
      if (selectedTrainee && (isCurrentDraftDirty || !isCurrentWeekSaved)) {
        setPostCopyPromptAction('copy');
      }
      showToast('Copied rich text email for Outlook / Gmail.', 'success');
    } catch {
      showToast('Clipboard access was blocked. Try downloading the .eml draft instead.', 'error');
    }
  };

  const handleCopySubject = async () => {
    const subject = buildEmailSubject(selectedTrainee?.name ?? '', currentWeek);
    try {
      await navigator.clipboard.writeText(subject);
      showToast('Copied email subject line.', 'success');
    } catch {
      showToast('Unable to copy subject line.', 'error');
    }
  };

  const handleDownloadEml = () => {
    downloadEmlDraft(emailBuildInput);
    if (selectedTrainee && (isCurrentDraftDirty || !isCurrentWeekSaved)) {
      setPostCopyPromptAction('eml');
    }
    showToast('Downloaded .eml draft ready to open in Outlook.', 'success');
  };

  const handleExportHistory = () => {
    exportTraineesBackup(trainees, batches, studyTemplates);
    showToast('Exported all batches, study templates, and trainee history (.json).', 'success');
  };

  const handleImportHistoryFile = async (file: File) => {
    try {
      const text = await file.text();
      const {
        trainees: importedTrainees,
        batches: importedBatches,
        studyTemplates: importedTemplates,
      } = parseImportedBackup(text);

      const mergedBatches = mergeBatchLists([...batches, ...importedBatches], [
        ...trainees,
        ...importedTrainees,
      ]);

      const canonicalImported = importedTrainees.map((inc) => ({
        ...inc,
        batch: canonicalizeBatchName(inc.batch, mergedBatches),
      }));

      const mergedTrainees = [...trainees];
      for (const inc of canonicalImported) {
        const idx = mergedTrainees.findIndex(
          (t) =>
            t.id === inc.id ||
            (t.batch.toLowerCase() === inc.batch.toLowerCase() &&
              t.name.toLowerCase() === inc.name.toLowerCase())
        );
        if (idx >= 0) {
          mergedTrainees[idx] = inc;
        } else {
          mergedTrainees.push(inc);
        }
      }

      const mergedTemplates: BatchWeekTopicTemplates = {
        ...studyTemplates,
        ...importedTemplates,
      };

      setTrainees(mergedTrainees);
      setBatches(mergedBatches);
      setStudyTemplates(mergedTemplates);

      const nextDrafts = captureCurrentDraft();
      const firstImported = canonicalImported[0];
      if (firstImported) {
        setSelectedBatch(firstImported.batch);
        loadTraineeIntoWorkspace(firstImported, nextDrafts, mergedTemplates);
      } else if (importedBatches[0]) {
        const canonicalFirstBatch = canonicalizeBatchName(importedBatches[0], mergedBatches);
        setSelectedBatch(canonicalFirstBatch);
        loadTraineeIntoWorkspace(undefined, nextDrafts, mergedTemplates);
      }

      showToast(
        `Imported ${canonicalImported.length} trainee profile${
          canonicalImported.length === 1 ? '' : 's'
        } across ${importedBatches.length} batch${importedBatches.length === 1 ? '' : 'es'}.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse backup JSON file.';
      showToast(msg, 'error');
    }
  };

  const applySyncFileContents = async (
    handle: LocalFileHandle,
    silent = false
  ): Promise<boolean> => {
    const rawText = await readTextFromHandle(handle);
    if (!rawText.trim()) {
      setSyncFileHandle(handle);
      setSyncFileName(handle.name);
      setSyncError(null);
      setReconnectBannerDismissed(false);
      await saveFileHandle(handle);
      const wrote = await writeCurrentDataToHandle(handle, silent);
      if (wrote && !silent) {
        showToast(`Initialized and linked "${handle.name}" for automatic syncing.`, 'success');
      }
      return wrote;
    }

    const {
      trainees: fileTrainees,
      batches: fileBatches,
      studyTemplates: fileTemplates,
    } = parseImportedBackup(rawText);

    lastSyncedJsonRef.current = buildSyncComparableJson(fileTrainees, fileBatches, fileTemplates);
    setTrainees(fileTrainees);
    setBatches(fileBatches);
    setStudyTemplates(fileTemplates);
    setSessionDrafts({});

    const nextBatch = fileBatches.includes(selectedBatch)
      ? selectedBatch
      : fileBatches[0] ?? 'Batch 1';
    const nextBatchTrainees = fileTrainees.filter((t) => t.batch === nextBatch);
    const firstTrainee = nextBatchTrainees[0] ?? fileTrainees[0];

    setSelectedBatch(firstTrainee?.batch ?? nextBatch);
    loadTraineeIntoWorkspace(firstTrainee, {}, fileTemplates);

    setSyncFileHandle(handle);
    setSyncFileName(handle.name);
    setSyncStatus('connected');
    setLastSyncedAt(new Date().toISOString());
    setSyncError(null);
    setReconnectBannerDismissed(false);
    await saveFileHandle(handle);

    if (!silent) {
      showToast(
        `Linked "${handle.name}" (${fileTrainees.length} trainee${
          fileTrainees.length === 1 ? '' : 's'
        } loaded — auto-sync active).`,
        'success'
      );
    }
    return true;
  };

  // On mount, check IndexedDB for a previously linked OneDrive/local sync file
  const initialSyncCheckDoneRef = useRef(false);
  useEffect(() => {
    if (initialSyncCheckDoneRef.current || !fileSyncSupported) return;
    initialSyncCheckDoneRef.current = true;

    let cancelled = false;
    void (async () => {
      const remembered = await loadSavedFileHandle();
      if (!remembered || cancelled) return;

      const perm = await queryHandlePermission(remembered, 'readwrite');
      if (cancelled) return;

      if (perm === 'granted') {
        try {
          await applySyncFileContents(remembered, true);
        } catch {
          if (!cancelled) {
            setSyncFileHandle(remembered);
            setSyncFileName(remembered.name);
            setSyncStatus('needs-reconnect');
          }
        }
      } else {
        setSyncFileHandle(remembered);
        setSyncFileName(remembered.name);
        setSyncStatus('needs-reconnect');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fileSyncSupported]);

  const handleOpenSyncFile = async () => {
    setSyncError(null);
    try {
      const handle = await pickExistingSyncFile();
      const granted = await requestHandlePermission(handle, 'readwrite');
      if (!granted) {
        const msg = 'Read/write permission is required to auto-sync changes to this file.';
        setSyncError(msg);
        showToast(msg, 'error');
        return;
      }
      await applySyncFileContents(handle, false);
    } catch (err) {
      if (isPickerAbortError(err)) return;
      if (isIframeSecurityError(err)) {
        const msg =
          'Open the published app in its own Chrome or Edge tab to link a local/OneDrive file.';
        setSyncError(msg);
        showToast(msg, 'info');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to open the selected sync file.';
      setSyncError(msg);
      showToast(msg, 'error');
    }
  };

  const handleCreateSyncFile = async () => {
    setSyncError(null);
    try {
      const handle = await createNewSyncFile('paraplanning-trainee-data.json');
      const granted = await requestHandlePermission(handle, 'readwrite');
      if (!granted) {
        const msg = 'Write permission is required to save to the new sync file.';
        setSyncError(msg);
        showToast(msg, 'error');
        return;
      }
      setSyncFileHandle(handle);
      setSyncFileName(handle.name);
      setReconnectBannerDismissed(false);
      await saveFileHandle(handle);
      const ok = await writeCurrentDataToHandle(handle, false);
      if (ok) {
        showToast(
          `Created "${handle.name}" — changes now auto-save directly to this file.`,
          'success'
        );
      }
    } catch (err) {
      if (isPickerAbortError(err)) return;
      if (isIframeSecurityError(err)) {
        const msg =
          'Open the published app in its own Chrome or Edge tab to create a local/OneDrive sync file.';
        setSyncError(msg);
        showToast(msg, 'info');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to create sync file.';
      setSyncError(msg);
      showToast(msg, 'error');
    }
  };

  const handleReconnectSyncFile = async () => {
    if (!syncFileHandle) return;
    setSyncError(null);
    try {
      const granted = await requestHandlePermission(syncFileHandle, 'readwrite');
      if (!granted) {
        const msg = 'Browser permission was declined. Click Reconnect again to allow file access.';
        setSyncError(msg);
        showToast(msg, 'error');
        return;
      }
      await applySyncFileContents(syncFileHandle, false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reconnect to the remembered file. Try opening it again.';
      setSyncError(msg);
      setSyncStatus('error');
      showToast(msg, 'error');
    }
  };

  const handleSaveSyncFileNow = async () => {
    if (!syncFileHandle) return;
    const ok = await writeCurrentDataToHandle(syncFileHandle, false);
    if (ok) {
      showToast(`Saved all trainees and history to "${syncFileHandle.name}".`, 'success');
    }
  };

  const handleReloadFromSyncFile = async () => {
    if (!syncFileHandle) return;
    setSyncError(null);
    try {
      await applySyncFileContents(syncFileHandle, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reload data from the linked file.';
      setSyncError(msg);
      showToast(msg, 'error');
    }
  };

  const handleDisconnectSyncFile = async () => {
    await clearSavedFileHandle();
    lastSyncedJsonRef.current = null;
    setSyncFileHandle(null);
    setSyncFileName(null);
    setSyncStatus('disconnected');
    setLastSyncedAt(null);
    setSyncError(null);
    setReconnectBannerDismissed(false);
    showToast('Disconnected local sync file. Your data remains in this browser.', 'info');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fb] text-slate-900">
      <HeaderBar
        savedWeekCount={selectedTrainee?.history.length ?? 0}
        fileSyncSupported={fileSyncSupported}
        isEmbeddedPreview={isEmbeddedPreview}
        syncStatus={syncStatus}
        syncFileName={syncFileName}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onOpenMemory={() => setIsMemoryOpen(true)}
        onCreateSyncFile={() => void handleCreateSyncFile()}
        onOpenSyncFile={() => void handleOpenSyncFile()}
        onReconnectSyncFile={() => void handleReconnectSyncFile()}
        onSaveSyncFileNow={() => void handleSaveSyncFileNow()}
        onReloadFromSyncFile={() => void handleReloadFromSyncFile()}
        onDisconnectSyncFile={() => void handleDisconnectSyncFile()}
        onExportHistory={handleExportHistory}
        onImportHistoryFile={(file) => void handleImportHistoryFile(file)}
      />

      {syncStatus === 'needs-reconnect' && syncFileName && !reconnectBannerDismissed && (
        <div
          role="region"
          aria-label="Reconnect local sync file"
          className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5"
        >
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FolderSync className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
              <p className="text-xs text-amber-950">
                Linked local file <strong className="font-semibold">{syncFileName}</strong> is ready
                to reconnect—click once to load your saved trainees and resume automatic OneDrive /
                folder syncing.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleReconnectSyncFile()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#102a43] hover:bg-[#1b3a5c] rounded-md transition-colors cursor-pointer"
              >
                <FolderSync className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reconnect &amp; Load</span>
              </button>
              <button
                type="button"
                onClick={() => setReconnectBannerDismissed(true)}
                aria-label="Dismiss reconnect banner"
                className="p-1 text-amber-800 hover:text-amber-950 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Input Workspace */}
          <div className="lg:col-span-6 space-y-5">
            <TraineeMetadataBar
              batches={batches}
              selectedBatch={selectedBatch}
              traineesInBatch={traineesInBatch}
              selectedTraineeId={selectedTrainee?.id ?? ''}
              unsavedTraineeIds={unsavedTraineeIds}
              unsavedBatches={unsavedBatches}
              recipientName={recipientName}
              trainerName={trainerName}
              currentWeek={currentWeek}
              weekEndingDate={weekEndingDate}
              onSelectBatch={handleSelectBatch}
              onCreateBatch={handleCreateBatch}
              onDeleteBatch={handleDeleteBatch}
              onSelectTrainee={handleSelectTrainee}
              onCreateTrainee={handleCreateTrainee}
              onDeleteTrainee={handleDeleteTrainee}
              onChangeRecipientName={handleChangeRecipientName}
              onChangeTrainerName={handleChangeTrainerName}
              onChangeCurrentWeek={handleChangeCurrentWeek}
              onChangeWeekEndingDate={handleChangeWeekEndingDate}
              onOpenMemory={() => setIsMemoryOpen(true)}
            />

            {/* Mode Tab Switcher: Quizzes & Activities vs SoA Writing Cases (Supports Mixed Mode) */}
            <div className="bg-white border border-slate-200 rounded-lg p-1.5 space-y-2">
              <div
                role="tablist"
                aria-label="Weekly report feedback mode"
                className="grid grid-cols-2 gap-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'study'}
                  onClick={() => setActiveTab('study')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeTab === 'study'
                      ? 'bg-[#102a43] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Quizzes &amp; Activities</span>
                  {studyTopics.length > 0 && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        activeTab === 'study' ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      ({studyTopics.length}
                      {studyMetrics.currentWeekAverage !== null
                        ? ` · ${formatAveragePercent(studyMetrics.currentWeekAverage)}`
                        : ''}
                      )
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'soa'}
                  onClick={() => setActiveTab('soa')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeTab === 'soa'
                      ? 'bg-[#102a43] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">SoA Writing Cases</span>
                  {hasSoaData && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        activeTab === 'soa' ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      ({cases.length})
                    </span>
                  )}
                </button>
              </div>

              {bothSectionsPopulated && (
                <div className="px-2.5 py-1.5 bg-[#f8fafc] border-t border-slate-100 rounded-b flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="font-medium text-[#102a43]">
                    Mixed-mode email: include sections
                  </span>
                  <div className="flex items-center gap-3.5">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!excludeStudyInMixed}
                        onChange={(e) => {
                          if (!e.target.checked && excludeSoaInMixed) return;
                          setExcludeStudyInMixed(!e.target.checked);
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer"
                      />
                      <span>Quizzes &amp; Activities</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!excludeSoaInMixed}
                        onChange={(e) => {
                          if (!e.target.checked && excludeStudyInMixed) return;
                          setExcludeSoaInMixed(!e.target.checked);
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-[#102a43] focus:ring-[#102a43] cursor-pointer"
                      />
                      <span>SoA Writing</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Active Workspace Tab Panel */}
            {activeTab === 'study' ? (
              <StudyProgressWorkspace
                selectedBatch={selectedBatch}
                currentWeek={currentWeek}
                topics={studyTopics}
                metrics={studyMetrics}
                archivedStudyScores={selectedTrainee?.archivedStudyScores}
                carryoverCandidates={studyCarryoverCandidates}
                batchTemplateCount={currentBatchTemplateRows.length}
                trainerFeedback={trainerFeedback}
                onAddTopic={handleAddStudyTopic}
                onUpdateTopic={handleUpdateStudyTopic}
                onRemoveTopic={handleRemoveStudyTopic}
                onRenameModule={handleRenameStudyModule}
                onCarryOverCandidate={handleCarryOverStudyCandidate}
                onCarryOverAllCandidates={handleCarryOverAllStudyCandidates}
                onAddBlankPreviousTopic={handleAddBlankPreviousStudyTopic}
                onSyncFromBatchTemplate={handleSyncFromBatchTemplate}
                onCopyTopicsToBatchTemplate={handleCopyTopicsToBatchTemplate}
                onChangeTrainerFeedback={handleChangeTrainerFeedback}
                onNotify={showToast}
              />
            ) : (
              /* SoA Case Reviews Section */
              <div className="space-y-3.5 pt-1">
                <div>
                  <h2 className="text-sm font-semibold text-[#102a43]">
                    Case Reviews ({cases.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    One .docx upload per card · Automatically ordered from oldest week to current
                    week
                  </p>
                </div>

                {/* Top Control: Carry over unfinished cases from any prior week in memory */}
                <UnfinishedCasePicker
                  currentWeek={currentWeek}
                  candidates={carryoverCandidates}
                  onSelectCandidate={handleCarryOverCandidate}
                  onSelectAllCandidates={handleCarryOverAllCandidates}
                  onAddBlankPreviousCase={handleAddBlankPreviousCase}
                />

                {/* Repeatable Case Cards (Oldest Week -> Current Week -> Upcoming Week) */}
                <div className="space-y-4">
                  {sortedCases.map((caseItem, index) => (
                    <CaseCard
                      key={caseItem.id}
                      caseData={caseItem}
                      caseIndex={index}
                      currentWeek={currentWeek}
                      canRemove={cases.length > 1}
                      onChange={handleUpdateCase}
                      onRemove={handleRemoveCase}
                      onNotify={showToast}
                    />
                  ))}
                </div>

                {/* Bottom Control: Add another Current or Upcoming Week case directly below */}
                <button
                  type="button"
                  onClick={handleAddNewCurrentCase}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#102a43] bg-white border border-dashed border-slate-300 hover:border-[#102a43] hover:bg-slate-50 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a43]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add New Case (Week {currentWeek}+)</span>
                </button>
              </div>
            )}

            {/* Bottom Generate / Save Week Action Bar */}
            <div
              className={`rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 border transition-colors ${
                isCurrentDraftDirty
                  ? 'bg-amber-50/70 border-amber-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <p className="text-xs text-slate-600">
                {isCurrentDraftDirty ? (
                  <span className="font-medium text-amber-950">
                    Unsaved edits for Week {currentWeek} — save to lock into Rolling Memory.
                  </span>
                ) : includeStudySection && !includeSoaSection ? (
                  <>
                    Overall Summary auto-adapts across 10 phrasings by score tier &amp; trend.
                  </>
                ) : (
                  <>100% local processing — zero trainee or client data leaves your browser.</>
                )}
              </p>
              <div className="flex items-center gap-2.5 flex-wrap">
                {includeSoaSection ? (
                  <button
                    type="button"
                    disabled={cases.every(
                      (c) => Boolean(c.rawCommentsBackup) || c.comments.every((cm) => !cm.text.trim())
                    )}
                    onClick={handleQuickCleanAllCommentsLocal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Quick Clean All Comments</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleShuffleStudySummary}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#102a43] bg-[#e8eef5] hover:bg-[#dce6f2] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Shuffle Summary ({renderedStudySummary.index + 1}/10)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveWeekToMemory}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    savedRecently
                      ? 'bg-emerald-700 text-white focus-visible:outline-emerald-700'
                      : isCurrentDraftDirty
                      ? 'bg-[#b45309] hover:bg-[#92400e] text-white ring-2 ring-[#f59e0b]/35 focus-visible:outline-[#b45309]'
                      : isCurrentWeekSaved
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 focus-visible:outline-emerald-700'
                      : 'bg-amber-50 hover:bg-amber-100 text-[#92400e] border border-amber-300 focus-visible:outline-[#b45309]'
                  }`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {savedRecently
                      ? `Saved Week ${currentWeek}`
                      : isCurrentDraftDirty
                      ? isCurrentWeekSaved
                        ? `Update Week ${currentWeek}`
                        : `Save Week ${currentWeek}`
                      : isCurrentWeekSaved
                      ? `Week ${currentWeek} Saved`
                      : `Save Week ${currentWeek}`}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Live Email Preview */}
          <div className="lg:col-span-6 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto workspace-scroll">
            <EmailPreviewPanel
              traineeName={selectedTrainee?.name ?? ''}
              recipientName={recipientName}
              trainerName={trainerName}
              currentWeek={currentWeek}
              weekEndingDate={weekEndingDate}
              cases={cases}
              includeSoaSection={includeSoaSection}
              studyTopics={studyTopics}
              studyMetrics={studyMetrics}
              trainerFeedback={trainerFeedback}
              includeStudySection={includeStudySection}
              renderedStudySummary={renderedStudySummary}
              rollingHistory={selectedTrainee?.history ?? []}
              overallSummaryTemplate={effectiveSummaryTemplate}
              isSummaryCustom={customSummaryTemplate !== null}
              copiedRecently={copiedRecently}
              savedRecently={savedRecently}
              hasUnsavedChanges={isCurrentDraftDirty}
              isCurrentWeekSaved={isCurrentWeekSaved}
              postCopyPromptAction={postCopyPromptAction}
              onShuffleRubric={handleShuffleRubric}
              onEditRubricText={handleEditRubricText}
              onResetRubricText={handleResetRubricText}
              onShuffleStudySummary={handleShuffleStudySummary}
              onResetOverallSummaryToAuto={handleResetOverallSummaryToAuto}
              onChangeOverallSummary={(val) => {
                setCustomSummaryTemplate(val);
                if (selectedTrainee) setIsCurrentDraftDirty(true);
              }}
              onCopyRichText={() => void handleCopyRichText()}
              onCopySubject={() => void handleCopySubject()}
              onSaveWeekToMemory={handleSaveWeekToMemory}
              onDismissPostCopyPrompt={() => setPostCopyPromptAction(null)}
              onDownloadEml={handleDownloadEml}
            />
          </div>
        </div>
      </main>

      <RollingMemoryDrawer
        isOpen={isMemoryOpen}
        trainee={selectedTrainee}
        onClose={() => setIsMemoryOpen(false)}
        onDeleteSnapshot={handleDeleteSnapshot}
        onUpdateArchivedStudyScores={handleUpdateArchivedStudyScores}
      />

      {/* Toast Confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#102a43] text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg flex items-center gap-2.5 border border-slate-700"
        >
          {toast.variant === 'success' && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          {toast.variant === 'error' && (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          )}
          {toast.variant === 'info' && (
            <Info className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
