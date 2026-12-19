import type {
  CaseCardData,
  DurationUnit,
  PacingRating,
  RubricLevel,
  RubricVariationIndices,
  WeekSnapshot,
} from '../types';

export const VARIATIONS_PER_BUCKET = 10;

const TECHNICAL_BANK: Record<RubricLevel, string[]> = {
  Strong: [
    'Demonstrated strong technical accuracy across strategy modelling, calculations, and compliance disclosures, requiring minimal technical revision.',
    'Applied sound paraplanning technical knowledge throughout the advice document, with figures, legislative references, and strategy assumptions accurately aligned.',
    'Produced a technically robust draft with accurate product comparisons, projections, and regulatory requirements clearly addressed.',
    'Maintained a high standard of technical precision across strategy recommendations and supporting calculations, leaving only minor refinements.',
    'Handled the technical mechanics of the advice confidently, with superannuation, tax, and cashflow figures cross-checked accurately prior to submission.',
    'Delivered an accurate and well-substantiated technical build, reflecting solid command of advice rules and product parameters.',
    'Strategy rationale, quantitative projections, and compliance notes were consistently accurate, allowing review to focus purely on light polish.',
    'Executed complex modelling and legislative checks reliably throughout the draft, showing strong technical maturity for this stage of training.',
    'All core calculations, fee comparisons, and strategy disclosures were thoroughly verified, resulting in a highly dependable technical first draft.',
    'Showed strong technical discipline across every advice section, accurately translating adviser strategy instructions into compliant documentation.',
  ],
  'On Track': [
    'Technical accuracy is tracking well overall, with core strategy concepts sound and a few targeted refinements identified during review.',
    'Demonstrated solid progress on the technical components of the case, with standard review adjustments noted to further sharpen accuracy.',
    'Core advice logic and calculations were generally sound, with constructive technical feedback provided on specific details for the revised draft.',
    'Technical execution is progressing steadily in line with expectations, with minor calculation and compliance points highlighted to reinforce consistency.',
    'Applied the underlying strategy framework well, with a handful of technical clarifications noted to strengthen precision across supporting tables.',
    'Delivered a dependable technical foundation on this case, with routine review notes addressing finer legislative and product details.',
    'Strategy modelling and product comparisons were broadly accurate, with targeted feedback shared to help catch smaller technical nuances earlier.',
    'Technical understanding continues to build steadily, requiring only modest review adjustments to align projections and disclosure wording.',
    'Handled the primary advice calculations well, with constructive pointers provided on double-checking secondary assumptions before submission.',
    'Progressing reliably across technical requirements, with clear review guidance provided to tighten accuracy on the final revision.',
  ],
  'Needs Focus': [
    'Technical accuracy remains an active coaching priority on this case, with targeted guidance provided on core strategy checks and figure verification before submission.',
    'Several technical adjustments were required during review; focusing on structured pre-submission checks of calculations and legislative rules will help lift consistency.',
    'Additional review support was needed to align the technical recommendations and supporting numbers, making technical verification a key focus area for upcoming drafts.',
    'Highlighted key technical areas to strengthen on this strategy, with clear feedback provided to support stronger independent verification on the next case.',
    'Some core calculation and compliance details required rework during review; walking through a quick technical checklist before handover will help tighten accuracy.',
    'Technical precision on this strategy needs closer attention, particularly around cross-checking modelling outputs against the advice strategy summary.',
    'Provided focused coaching on the technical mechanics of this case so key legislative thresholds and product comparisons are verified earlier in the build.',
    'A number of technical edits were needed to reach client-ready accuracy, so we will prioritise structured number reconciliation on next week’s draft.',
    'Review identified recurring technical details to reinforce, with practical examples shared to build stronger accuracy across similar strategies.',
    'Strengthening technical verification prior to review remains our main priority, with clear guidance given on validating figures and compliance disclosures.',
  ],
};

const FORMATTING_BANK: Record<RubricLevel, string[]> = {
  Strong: [
    'Presentation and formatting were polished and client-ready, with clean template alignment, consistent tables, and clear visual hierarchy throughout.',
    'Delivered a well-structured, professionally presented document that adhered closely to house style guidelines and required negligible formatting adjustments.',
    'Document layout, typography, and summary tables were consistently clean and easy to read, reflecting strong attention to presentation detail.',
    'Formatting and presentation met a high client-facing standard, with tidy spacing, clear headings, and consistent styling across all sections.',
    'Presented the advice document with crisp visual consistency, clean page breaks, and well-aligned financial summary tables.',
    'Strong attention to document craft was evident throughout, with headings, bullet structure, and branding elements neatly applied.',
    'The draft arrived cleanly formatted and well-organised, making the review process smooth and keeping revision effort minimal.',
    'Maintained impressive presentation quality from cover to appendix, with tables, numbering, and spacing aligned seamlessly to template standards.',
    'Produced an executive-ready layout that communicated financial comparisons clearly without visual clutter or styling inconsistencies.',
    'House style and template formatting were followed accurately across every section, delivering a genuinely client-ready aesthetic.',
  ],
  'On Track': [
    'Document presentation is progressing nicely and follows the advice template well, with a handful of minor layout and spacing tidy-ups noted.',
    'Formatting was clear and well-organised overall, with small presentation refinements highlighted to bring the final draft to full client-ready polish.',
    'Maintained good structure and readability across the document, with minor consistency checks on tables and headings flagged for the revision.',
    'Presentation standards are on track, with light formatting adjustments identified to keep styling uniform across longer advice sections.',
    'Template usage is steady and readable overall, with a few small spacing and alignment tweaks noted for the final polish.',
    'Layout and section flow worked well for the client narrative, with minor table alignment and font consistency points highlighted during review.',
    'Document structure was clean and easy to follow, requiring only light visual tidy-ups before final sign-off.',
    'Formatting continues to develop reliably, with targeted tips shared on tightening page breaks and keeping table widths consistent.',
    'Presented the core sections neatly, with a quick final proofreading pass recommended to catch occasional spacing variations.',
    'Overall styling aligns well with house guidelines, with a few minor presentation enhancements noted for the revised draft.',
  ],
  'Needs Focus': [
    'Formatting and presentation require closer attention on this draft, particularly around template consistency, table alignment, and final visual proofreading.',
    'Additional formatting polish was needed before client readiness; building a quick final layout review into the workflow will help tighten presentation quality.',
    'Several spacing, styling, and template alignment points were noted during review, making presentation consistency a key focus for the next submission.',
    'Encouraged a more thorough visual check prior to handover to catch minor formatting inconsistencies and keep tables aligned with house standards.',
    'Document presentation needed notable tidy-up across tables and headings; dedicating ten minutes to a final style sweep before submission will make a big difference.',
    'Layout and page-break consistency remain a coaching focus, with specific house-style examples flagged to guide cleaner formatting next week.',
    'Review highlighted several styling and numbering inconsistencies that can be avoided with a brief pre-submission formatting checklist.',
    'Presentation polish fell slightly short of client-ready standards on this draft, so we will focus on tighter template adherence going forward.',
    'Table alignment and spacing required manual rework during review; slowing down for a structured visual scan before handover will lift consistency quickly.',
    'Formatting consistency is an active focus area for upcoming cases, particularly ensuring headings, fonts, and summary tables match the master template.',
  ],
};

export function formatDurationLabel(duration: string, unit: DurationUnit): string {
  const cleaned = duration.trim();
  if (!cleaned) return '';
  const num = Number(cleaned);
  if (!Number.isNaN(num)) {
    if (num <= 0) return '';
    const singular = num === 1;
    const unitLabel = unit === 'hours' ? (singular ? 'hour' : 'hours') : singular ? 'day' : 'days';
    return `${cleaned} ${unitLabel}`;
  }
  return `${cleaned} ${unit}`;
}

function formatUrgentDetail(note: string): string {
  return note.trim().replace(/[.]+$/, '');
}

export function getTurnaroundBucketKey(
  pacing: PacingRating,
  urgentClientWork: boolean
): string {
  if ((pacing === 'Ahead of Target' || pacing === 'On Track') && urgentClientWork) {
    return 'on-track-urgent';
  }
  return `${pacing}::${urgentClientWork ? 'urgent' : 'standard'}`;
}

export function getTurnaroundVariations(
  duration: string,
  unit: DurationUnit,
  pacing: PacingRating,
  urgentClientWork: boolean,
  urgentWorkNote: string
): string[] {
  const dur = formatDurationLabel(duration, unit);
  const durPhrase = dur ? dur : 'the expected timeframe';
  const note = formatUrgentDetail(urgentWorkNote);

  // Branch 1: Ahead / On Track + Urgent Client Work
  if ((pacing === 'Ahead of Target' || pacing === 'On Track') && urgentClientWork) {
    const pacingWord = pacing === 'Ahead of Target' ? 'ahead of target' : 'on schedule';
    const noteClause = note ? ` (including ${note})` : '';
    const noteWithClause = note ? ` alongside ${note}` : ' alongside urgent client priorities';

    return [
      `Completed the case ${pacingWord} in ${durPhrase} while effectively balancing urgent client priorities${noteClause}, demonstrating strong time management under pressure.`,
      `Delivered the draft in ${durPhrase} (${pacingWord}) despite stepping in to support urgent client work${noteClause}, reflecting commendable prioritisation and workflow discipline.`,
      `Maintained strong turnaround pacing, finishing in ${durPhrase}${noteWithClause} without compromising overall delivery timelines.`,
      `Turnaround time of ${durPhrase} remained ${pacingWord} even while managing urgent client tasks${noteClause}, which is a very positive indicator of workload adaptability.`,
      `Successfully absorbed urgent client requests${noteClause} while still completing this case ${pacingWord} in ${durPhrase}.`,
      `Navigated competing priorities smoothly, wrapping up the draft in ${durPhrase} (${pacingWord}) even with urgent client deliverables${noteClause} arising mid-week.`,
      `Showed dependable composure under shifting priorities, delivering this case ${pacingWord} in ${durPhrase}${noteWithClause}.`,
      `Kept delivery momentum intact at ${durPhrase} (${pacingWord}) despite stepping across to assist with urgent client work${noteClause}.`,
      `Managed a busy workload impressively, turning the case around in ${durPhrase} while accommodating urgent client priorities${noteClause}.`,
      `Strong scheduling discipline ensured the draft finished ${pacingWord} in ${durPhrase}, even alongside time-sensitive client work${noteClause}.`,
    ];
  }

  // Branch 2: Slightly Over Target + Urgent Client Work
  if (pacing === 'Slightly Over Target' && urgentClientWork) {
    const noteDetail = note ? ` (${note})` : '';
    const noteFor = note ? ` to accommodate ${note}` : ' to accommodate urgent client priorities';

    return [
      `Total turnaround was ${durPhrase} (slightly over target), which appropriately reflected time redirected toward urgent client work${noteDetail} rather than a pacing concern on the case itself.`,
      `While the draft ran slightly past target at ${durPhrase}, this was due to urgent client priorities${noteDetail} that rightly took precedence during the week.`,
      `Turnaround edged slightly past benchmark at ${durPhrase} solely because of competing urgent client tasks${noteDetail}; core case progression remained steady once work resumed.`,
      `The ${durPhrase} duration reflects minor reprioritisation${noteFor}, and the competing urgent workload was handled constructively.`,
      `Finished modestly beyond benchmark in ${durPhrase} after pausing briefly to assist with urgent client deliverables${noteDetail}, with good momentum maintained throughout.`,
      `The slight overrun to ${durPhrase} was entirely attributable to time-sensitive client tasks${noteDetail} rather than underlying drafting speed.`,
      `Although completion reached ${durPhrase}, stepping away to support urgent client work${noteDetail} was the right call and core case pace remained healthy.`,
      `Turnaround came in marginally past target at ${durPhrase} due to urgent client priorities${noteDetail}; workflow resumed smoothly as soon as those items closed.`,
      `A brief reprioritisation${noteFor} extended total turnaround slightly to ${durPhrase}, with no concern regarding day-to-day drafting pace.`,
      `Completed in ${durPhrase}, just past target, reflecting appropriate flexibility when urgent client work${noteDetail} needed immediate attention.`,
    ];
  }

  // Branch 3: Extended Timeline + Urgent Client Work
  if (pacing === 'Extended Timeline' && urgentClientWork) {
    const noteDetail = note ? ` (${note})` : '';
    const noteFor = note ? ` to support ${note}` : ' to support urgent client deliverables';

    return [
      `Turnaround extended to ${durPhrase} as substantial time was redirected toward urgent client work${noteDetail} that needed to take priority, rather than reflecting a core pacing concern.`,
      `Although the case ran on an extended timeline of ${durPhrase}, this was driven by competing urgent client priorities${noteDetail}, and steady progress resumed promptly once those tasks cleared.`,
      `The extended ${durPhrase} turnaround reflects necessary workload reprioritisation${noteFor}, with the trainee balancing those urgent client demands constructively.`,
      `Total completion time of ${durPhrase} extended well beyond the standard window purely due to urgent client tasks${noteDetail}; we remain comfortable with underlying drafting pace.`,
      `While end-to-end duration reached ${durPhrase}, significant capacity was appropriately diverted${noteFor}, so this does not indicate a pacing concern.`,
      `Competing time-sensitive client work${noteDetail} pushed overall completion to ${durPhrase}; once refocused on this file, case progression was steady and reliable.`,
      `An extended ${durPhrase} timeline was expected this week given the volume of urgent client priorities${noteDetail} handled alongside training work.`,
      `Total turnaround stretched to ${durPhrase} because urgent client tasks${noteDetail} rightly took precedence, and the trainee managed the context-switching professionally.`,
      `Duration extended to ${durPhrase} due to high-priority client commitments${noteDetail}; core drafting efficiency remained sound once uninterrupted time returned.`,
      `Although the file spanned ${durPhrase} overall, this timeline reflects necessary support${noteFor} rather than a drafting bottleneck.`,
    ];
  }

  // Branch 4: Slightly Over Target + No Urgent Client Work
  if (pacing === 'Slightly Over Target' && !urgentClientWork) {
    return [
      `Turnaround time of ${durPhrase} ran slightly over target on this case; next week's focus will be fine-tuning workflow pacing and flagging small blockers a little earlier.`,
      `The draft took ${durPhrase}, coming in slightly past benchmark—tightening time checkpoints across sections should comfortably bring future turnarounds back on target.`,
      `Completion time of ${durPhrase} was modestly over target, so we discussed practical pacing habits and earlier check-ins to keep upcoming drafts running smoothly.`,
      `At ${durPhrase}, turnaround edged slightly past the target window; minor workflow adjustments next week will help restore consistent on-target delivery.`,
      `Turnaround came in slightly above target at ${durPhrase}, largely from extra time spent refining complex sections; checking in earlier on tricky points will speed this up.`,
      `Finished marginally past benchmark in ${durPhrase}; setting brief section-level time targets should easily bring pacing back within the standard window.`,
      `Duration of ${durPhrase} was just over target, and we have shared practical sequencing tips to help trim small pockets of drafting time next week.`,
      `The case ran slightly over benchmark at ${durPhrase}—a constructive reminder to escalate technical questions promptly rather than spending too long troubleshooting alone.`,
      `Completed in ${durPhrase} (slightly over target), with simple pacing adjustments identified to keep upcoming advice builds firmly on schedule.`,
      `Turnaround nudged slightly past the target mark at ${durPhrase}; keeping momentum brisk through standard template sections will bring this comfortably back on track.`,
    ];
  }

  // Branch 5: Extended Timeline + No Urgent Client Work
  if (pacing === 'Extended Timeline' && !urgentClientWork) {
    return [
      `Turnaround extended to ${durPhrase} on this case, making workflow pacing a clear coaching priority next week—we will break drafts into timed milestones and encourage earlier check-ins on complex sections.`,
      `Completion took ${durPhrase}, running well beyond the target benchmark; we have agreed on structured time checkpoints and earlier escalation of technical questions to rebuild delivery momentum.`,
      `At ${durPhrase}, the case required an extended timeline; next week we will focus closely on time management and flagging roadblocks early so turnaround moves steadily back toward target.`,
      `The extended ${durPhrase} turnaround highlights pacing as a key development area—pairing clear stage targets with proactive mid-draft check-ins will help lift efficiency on upcoming cases.`,
      `Turnaround stretched to ${durPhrase} on this build, so we have mapped out a clearer step-by-step drafting cadence to reduce bottlenecks on the next file.`,
      `This case ran on an extended timeline of ${durPhrase}; focusing on earlier clarification of strategy queries and structured timeboxing will be our priority heading into next week.`,
      `Completion reached ${durPhrase}, exceeding standard turnaround expectations—we will work closely together on pacing milestones and quicker escalation when sections stall.`,
      `The ${durPhrase} duration signals that time management needs closer support; introducing mid-case progress check-ins next week will help keep drafting steady and predictable.`,
      `An extended turnaround of ${durPhrase} was noted on this file, and we have put practical time-blocking habits in place to help accelerate future drafts without losing accuracy.`,
      `With turnaround extending to ${durPhrase}, our main coaching focus next week is building a brisker drafting rhythm and raising technical questions much earlier in the process.`,
    ];
  }

  // Branch 6: Ahead of Target + No Urgent Client Work
  if (pacing === 'Ahead of Target') {
    return [
      `Completed the case ahead of target in ${durPhrase}, demonstrating confident workflow pacing and efficient execution.`,
      `Delivered the draft well within benchmark at ${durPhrase}, reflecting strong momentum and disciplined time management.`,
      `Turnaround time of ${durPhrase} came in ahead of target, allowing ample room for review and refinement.`,
      `Achieved an efficient turnaround of ${durPhrase} (ahead of target), showing growing speed and familiarity with the paraplanning workflow.`,
      `Wrapped up the advice build ahead of schedule in ${durPhrase}, maintaining crisp pace from initial data check through to handover.`,
      `Completed the draft swiftly in ${durPhrase}, comfortably beating target turnaround while keeping the workflow organised.`,
      `Strong efficiency was evident throughout, with the file delivered ahead of benchmark in ${durPhrase}.`,
      `Finished the case ahead of expectations in ${durPhrase}, giving the review stage valuable extra breathing room.`,
      `Turnaround of ${durPhrase} outpaced target benchmarks cleanly, underscoring growing fluency across advice templates and modelling tools.`,
      `Delivered an impressive ${durPhrase} turnaround (ahead of target), balancing brisk execution with steady workflow control.`,
    ];
  }

  // Branch 7: On Track + No Urgent Client Work
  return [
    `Completed the case on track in ${durPhrase}, maintaining steady workflow pacing aligned with target turnaround expectations.`,
    `Delivered the draft within the target timeframe at ${durPhrase}, reflecting reliable time management across the week.`,
    `Turnaround time of ${durPhrase} tracked well against benchmark expectations, supporting smooth review scheduling.`,
    `Maintained consistent pacing with a turnaround of ${durPhrase}, meeting target timeframes reliably.`,
    `Progressed smoothly through the drafting stages to deliver on schedule in ${durPhrase}.`,
    `Hit the target turnaround cleanly at ${durPhrase}, showing steady and predictable time management.`,
    `Completed the advice build within the expected window in ${durPhrase}, keeping the weekly schedule right on track.`,
    `Delivered the file reliably in ${durPhrase}, demonstrating well-paced execution across research, modelling, and write-up.`,
    `Turnaround of ${durPhrase} aligned closely with training benchmarks, ensuring timely handover for review.`,
    `Maintained a dependable drafting rhythm and finished on schedule in ${durPhrase}.`,
  ];
}

export interface RecentVariationUsage {
  /** Maps "Level::index" -> most recent weekNumber where that technical phrase was used */
  technical: Map<string, number>;
  /** Maps "Level::index" -> most recent weekNumber where that formatting phrase was used */
  formatting: Map<string, number>;
  /** Maps "turnaroundBucket::index" -> most recent weekNumber where that turnaround phrase was used */
  turnaround: Map<string, number>;
}

/**
 * Inspects prior weeks in the 4-week rolling memory (excluding the active currentWeek)
 * to record which phrasing variations were recently used per rating bucket.
 */
export function getRecentVariationUsage(
  rollingHistory: WeekSnapshot[],
  currentWeek: number
): RecentVariationUsage {
  const usage: RecentVariationUsage = {
    technical: new Map(),
    formatting: new Map(),
    turnaround: new Map(),
  };

  // Process oldest -> newest so newer weeks win as "most recent week used"
  const priorSnapshots = [...rollingHistory]
    .filter((snap) => snap.weekNumber !== currentWeek)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  for (const snap of priorSnapshots) {
    for (const c of snap.cases) {
      if (!c.includeRubrics || !c.variationIndices) continue;

      if (c.technicalAccuracy) {
        const idx =
          ((c.variationIndices.technical % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET;
        usage.technical.set(`${c.technicalAccuracy}::${idx}`, snap.weekNumber);
      }

      if (c.formatting) {
        const idx =
          ((c.variationIndices.formatting % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET;
        usage.formatting.set(`${c.formatting}::${idx}`, snap.weekNumber);
      }

      if (c.turnaroundPacing) {
        const bucket = getTurnaroundBucketKey(c.turnaroundPacing, Boolean(c.urgentClientWork));
        const idx =
          ((c.variationIndices.turnaround % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET;
        usage.turnaround.set(`${bucket}::${idx}`, snap.weekNumber);
      }
    }
  }

  return usage;
}

export function pickFreshIndexForBucket(
  seedOffset: number,
  bucketKey: string,
  recentMap: Map<string, number>,
  inWorkspaceUsedIndices: Set<number>
): number {
  const start =
    ((seedOffset % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) % VARIATIONS_PER_BUCKET;

  // Pass 1: avoid both rolling memory AND other cards in this week's workspace
  for (let step = 0; step < VARIATIONS_PER_BUCKET; step++) {
    const candidate = (start + step) % VARIATIONS_PER_BUCKET;
    if (!recentMap.has(`${bucketKey}::${candidate}`) && !inWorkspaceUsedIndices.has(candidate)) {
      return candidate;
    }
  }

  // Pass 2: avoid rolling memory even if another card in workspace uses it
  for (let step = 0; step < VARIATIONS_PER_BUCKET; step++) {
    const candidate = (start + step) % VARIATIONS_PER_BUCKET;
    if (!recentMap.has(`${bucketKey}::${candidate}`)) {
      return candidate;
    }
  }

  return start;
}

export function pickFreshVariationIndices(
  currentWeek: number,
  ratings: {
    technicalAccuracy: RubricLevel;
    formatting: RubricLevel;
    turnaroundPacing: PacingRating;
    urgentClientWork: boolean;
  },
  rollingHistory: WeekSnapshot[],
  otherCasesInWorkspace: CaseCardData[] = []
): RubricVariationIndices {
  const recentUsage = getRecentVariationUsage(rollingHistory, currentWeek);
  const baseSeed = Math.max(0, currentWeek - 1) + otherCasesInWorkspace.length;

  const workspaceTech = new Set<number>();
  const workspaceFmt = new Set<number>();
  const workspaceTurn = new Set<number>();
  const targetTurnBucket = getTurnaroundBucketKey(
    ratings.turnaroundPacing,
    ratings.urgentClientWork
  );

  for (const other of otherCasesInWorkspace) {
    if (!other.includeRubrics) continue;
    if (other.technicalAccuracy === ratings.technicalAccuracy) {
      workspaceTech.add(
        ((other.variationIndices.technical % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET
      );
    }
    if (other.formatting === ratings.formatting) {
      workspaceFmt.add(
        ((other.variationIndices.formatting % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET
      );
    }
    if (
      getTurnaroundBucketKey(other.turnaroundPacing, other.urgentClientWork) === targetTurnBucket
    ) {
      workspaceTurn.add(
        ((other.variationIndices.turnaround % VARIATIONS_PER_BUCKET) + VARIATIONS_PER_BUCKET) %
          VARIATIONS_PER_BUCKET
      );
    }
  }

  return {
    technical: pickFreshIndexForBucket(
      baseSeed,
      ratings.technicalAccuracy,
      recentUsage.technical,
      workspaceTech
    ),
    formatting: pickFreshIndexForBucket(
      baseSeed,
      ratings.formatting,
      recentUsage.formatting,
      workspaceFmt
    ),
    turnaround: pickFreshIndexForBucket(
      baseSeed,
      targetTurnBucket,
      recentUsage.turnaround,
      workspaceTurn
    ),
  };
}

export interface RenderedRubricItem {
  text: string;
  count: number;
  index: number;
  isCustom: boolean;
  usedInWeek: number | null;
}

export interface RenderedRubricBullets {
  technical: RenderedRubricItem;
  formatting: RenderedRubricItem;
  turnaround: RenderedRubricItem;
}

export function getRubricSentences(
  caseData: CaseCardData,
  recentUsage?: RecentVariationUsage
): RenderedRubricBullets {
  const techList = TECHNICAL_BANK[caseData.technicalAccuracy];
  const fmtList = FORMATTING_BANK[caseData.formatting];
  const turnList = getTurnaroundVariations(
    caseData.turnaroundDuration,
    caseData.turnaroundUnit,
    caseData.turnaroundPacing,
    caseData.urgentClientWork,
    caseData.urgentWorkNote
  );

  const techIndex =
    ((caseData.variationIndices.technical % techList.length) + techList.length) % techList.length;
  const fmtIndex =
    ((caseData.variationIndices.formatting % fmtList.length) + fmtList.length) % fmtList.length;
  const turnIndex =
    ((caseData.variationIndices.turnaround % turnList.length) + turnList.length) % turnList.length;

  const customTech = caseData.customRubricText?.technical;
  const customFmt = caseData.customRubricText?.formatting;
  const customTurn = caseData.customRubricText?.turnaround;

  const turnBucket = getTurnaroundBucketKey(caseData.turnaroundPacing, caseData.urgentClientWork);

  return {
    technical: {
      text: customTech !== undefined ? customTech : techList[techIndex],
      count: techList.length,
      index: techIndex,
      isCustom: customTech !== undefined,
      usedInWeek:
        customTech !== undefined
          ? null
          : recentUsage?.technical.get(`${caseData.technicalAccuracy}::${techIndex}`) ?? null,
    },
    formatting: {
      text: customFmt !== undefined ? customFmt : fmtList[fmtIndex],
      count: fmtList.length,
      index: fmtIndex,
      isCustom: customFmt !== undefined,
      usedInWeek:
        customFmt !== undefined
          ? null
          : recentUsage?.formatting.get(`${caseData.formatting}::${fmtIndex}`) ?? null,
    },
    turnaround: {
      text: customTurn !== undefined ? customTurn : turnList[turnIndex],
      count: turnList.length,
      index: turnIndex,
      isCustom: customTurn !== undefined,
      usedInWeek:
        customTurn !== undefined
          ? null
          : recentUsage?.turnaround.get(`${turnBucket}::${turnIndex}`) ?? null,
    },
  };
}

/**
 * Deterministic rule-based fallback for Overall Progress (1-2 sentences).
 * Uses the [Trainee] token so it behaves identically to the AI summary and masks cleanly in storage.
 */
export function generateRuleBasedOverallSummary(
  currentWeek: number,
  cases: CaseCardData[],
  rollingHistory: WeekSnapshot[]
): string {
  const rubricCases = cases.filter((c) => c.includeRubrics);
  const completedAll = cases.length > 0 && cases.every((c) => c.revisedDraft === 'Completed');
  const hasUrgent = rubricCases.some((c) => c.urgentClientWork);

  const techScores = rubricCases.map((c) => c.technicalAccuracy);
  const fmtScores = rubricCases.map((c) => c.formatting);
  const pacingScores = rubricCases.map((c) => c.turnaroundPacing);

  const strongTech = techScores.includes('Strong');
  const focusTech = techScores.includes('Needs Focus');
  const strongFmt = fmtScores.includes('Strong');
  const focusFmt = fmtScores.includes('Needs Focus');
  const overTargetNoUrgent = rubricCases.some(
    (c) =>
      (c.turnaroundPacing === 'Slightly Over Target' ||
        c.turnaroundPacing === 'Extended Timeline') &&
      !c.urgentClientWork
  );
  const aheadPacing = pacingScores.includes('Ahead of Target');

  const priorCount = rollingHistory.filter((h) => h.weekNumber !== currentWeek).length;
  const intro =
    priorCount > 0
      ? `[Trainee] maintained positive momentum in Week ${currentWeek}`
      : `[Trainee] made a constructive start in Week ${currentWeek}`;

  const strengths: string[] = [];
  if (strongTech) strengths.push('strong technical accuracy');
  if (strongFmt) strengths.push('clean, client-ready formatting');
  if (aheadPacing) strengths.push('efficient turnaround pacing');
  if (hasUrgent) strengths.push('composed handling of urgent client priorities');

  const sentence1 =
    strengths.length > 0
      ? `${intro}, demonstrating ${strengths.slice(0, 2).join(' and ')} across this week's assigned advice work.`
      : `${intro}, progressing steadily through the assigned case workload${completedAll ? ' with all draft stages completed' : ''}.`;

  const focusAreas: string[] = [];
  if (focusTech) focusAreas.push('pre-submission technical verification');
  if (focusFmt) focusAreas.push('template formatting consistency');
  if (overTargetNoUrgent) focusAreas.push('workflow pacing and early flagging of blockers');

  let sentence2: string;
  if (focusAreas.length > 0) {
    sentence2 = `Heading into Week ${currentWeek + 1}, the primary coaching focus will be strengthening ${focusAreas.join(' and ')} to build further consistency.`;
  } else if (!completedAll) {
    sentence2 = `Closing out any remaining draft revisions early next week will keep training progression firmly on track.`;
  } else {
    sentence2 = `Overall consistency across drafting and revision stages puts [Trainee] in a strong position heading into Week ${currentWeek + 1}.`;
  }

  return `${sentence1} ${sentence2}`;
}
