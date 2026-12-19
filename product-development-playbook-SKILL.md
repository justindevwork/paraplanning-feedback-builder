---
name: "product-development-playbook"
description: >-
  Reusable senior product development, architecture, UX failsafe, and QA
  verification playbook for building reliable internal business tools, SaaS
  workflows, and reporting web apps. Emphasizes discovery before coding,
  deployment/compliance pre-flight, offline-first deterministic cores,
  privacy-by-design storage, backwards-compatible data schemas, and mandatory
  CRUD round-trip & edge-case testing.
---

# Product Development, Architecture & QA Playbook

Apply this workflow whenever planning, designing, implementing, refactoring, or auditing an application with the user. Adapt specific patterns to the project's domain, team size, and hosting environment rather than applying them rigidly.

---

## Operating Mindset & Communication Style
- **Stakeholder Translation**: Communicate architectural trade-offs, risks, and fixes in clear, plain English focused on user impact—avoid unnecessary jargon unless asked.
- **Honest Critique & Alternatives**: Actively flag hidden workflow gaps, maintenance burdens, compliance risks, or over-engineering. Present 2–3 pragmatic paths with clear trade-offs and a concrete recommendation.
- **Scope Discipline**: Keep each milestone focused. When the user introduces a future initiative (e.g., deployment packaging) mid-feature, explicitly park it and circle back once the active feature is verified.

---

## Phase 1: Discovery, Constraints & Pre-Flight (Before Writing Code)

Never jump straight into coding on a complex feature or new app. Lock down four foundations first:

### 1. Anchor on Real Output & Real Inputs
- Ask for or inspect real-world sample artifacts (PDFs, spreadsheets, email templates, Word files) before designing forms or exports.
- Look for structural bloat in legacy manual workflows (e.g., duplicate tables, redundant columns, repetitive data entry across cohorts) and propose a condensed, higher-signal redesign.

### 2. Run a 3–4 Question Decision Gate
Resolve high-impact workflow forks up front before building:
- **Mode Flexibility**: Are workflows strictly separate, or do users need **Mixed Mode** (combining multiple workflows in one output)?
- **Reuse Scope**: Which inputs are **shared structure** (e.g., cohort/team templates) vs. **per-record state** (e.g., individual scores/notes)?
- **Business Rules & Thresholds**: Confirm exact numeric cutoffs, rounding rules, and sorting order.
- **Output Destination Constraints**: Identify the *strictest* downstream consumer (e.g., Outlook Desktop HTML, Gmail, Excel CSV, mobile browser) and design to its rules from day one.

### 3. Deployment, Ownership & Compliance Pre-Flight *(Do This in Week 0)*
Prevent late-stage rework by confirming the operating environment early:

| Context | Recommended Path | Key Trade-Offs & Guardrails |
| :--- | :--- | :--- |
| **Small internal team, strict IT/Compliance, zero server budget** | Static HTTPS offline app (e.g., Cloudflare Pages / internal host) + browser storage + synced shared-folder JSON backup | Zero API keys or cloud vendor PII risk; must design clean cross-machine handoff since browser `localStorage` is device-local. |
| **Multi-user team needing live shared state (IT-approved)** | Hosted relational/document database + proper team authentication | Removes manual sync friction; requires IT/security sign-off, ongoing hosting ownership, and role-based access rules. |
| **AI-assisted workflow (optional enhancement)** | Server-side API proxy with PII masking + deterministic offline fallback | Never tie core utility to a personal subscription; isolate AI behind feature flags so the app remains 100% usable without AI. |

- **Handover Rule**: Always ask *"If the creator leaves the company tomorrow, how does the team keep using and maintaining this app without a personal account?"*

---

## Phase 2: Architecture & Data Integrity Patterns

### 1. Deterministic Core First, AI Second
- Build core calculations, text/list cleaners, formatting, and phrasing variation banks **100% locally and deterministically** first.
- Layer AI on top strictly as an optional accelerator with:
  - **Request batching** (combine multiple items into 1 API call to conserve rate limits and latency).
  - **Automatic model fallback** on transient quota/availability errors (`429`/`503`).
  - **Graceful degradation** (if AI fails, preserve user input intact and fall back cleanly to local deterministic output).

### 2. Privacy-by-Design Storage Boundaries
Separate volatile sensitive inputs from persistent memory:
- **Volatile Tab-Only Drafts** (RAM only, never written to disk): Hold raw uploaded files, unprocessed reviewer comments, and in-progress edits across profile switches.
- **Compact Anonymized Persistence** (`localStorage` / database / JSON backups): Store only structured metadata, scores, statuses, and **name-masked** summaries/notes (e.g., `[Trainee]` / `[Client]` token).
- **Safe Name-Masking Guardrail**:
  - Use Unicode-aware boundaries (`(?<![\p{L}\p{N}_])`) so accented names (`José`, `Renée`) mask reliably.
  - Keep standalone first-name replacement **case-sensitive** so common names (`Will`, `May`, `Mark`) never corrupt lowercase English prose.

### 3. Bounded History + Exact Lifetime Accumulator (Zero-Drift Math)
When retaining detailed history must stay bounded (e.g., 4-week rolling window for privacy or storage size) while cumulative metrics must stay accurate forever:
- Store compact period totals (`sum`, `count`) on each saved snapshot.
- Store a lightweight **Archived Accumulator** (`{ sum, count, archivedPeriodIds[] }`) on the parent profile.
- Whenever a new period pushes the oldest detailed snapshot out of the rolling window, automatically fold its totals into the accumulator (guarding with `archivedPeriodIds` to prevent double-counting).
- Provide an optional **Manual Prior Baseline** editor so teams onboarding mid-cycle can seed historical totals cleanly.

### 4. Decouple Display Metrics from Cumulative Totals (No Double-Counting)
When prior incomplete items carry over into a new period:
- Keep carried-over items visible with their original period tag and scores for clear stakeholder reporting.
- Track provenance flags (`alreadyCounted`, `priorValue`) on carried-over scored fields so:
  - Unchanged prior scores contribute `(0, 0)` to cumulative lifetime totals.
  - Updated/retried prior scores contribute only the delta `(newScore - priorScore, 0)`.
  - Newly entered scores contribute `(newScore, +1)`.

### 5. Cohort Structure Auto-Reuse (Non-Destructive)
- When users repeat the same structure across records (e.g., same weekly topics for every trainee in a batch), auto-save **only the clean skeleton** (titles, groups, component toggles—never scores or statuses) keyed by `(Cohort, Period)`.
- Auto-populate untouched records in that cohort/period, and provide a **non-destructive Sync/Merge** button that appends new structure items without overwriting already-entered values.

### 6. Defensive Normalization & Backwards Compatibility
- Every storage loader and JSON backup importer MUST run a sanitization/normalization pass:
  - **Canonicalize filter keys** (e.g., match `"batch 1"` to `"Batch 1"` case-insensitively) so imported records never vanish behind strict UI filters.
  - **Clamp numeric inputs** both at the UI level and on load (e.g., scores `0–100`, weeks `1–52`, block negative durations).
  - **Safe positive modulo** (`((i % n) + n) % n`) for cyclical variation selectors.
  - **Default all newly added fields** gracefully so older exported `.json` backups import cleanly into newer app versions.

---

## Phase 3: UX Craft & Human-Error Failsafes

### 1. Protect Users from Silent Data Loss (Without Blocking Modals)
Never rely on human memory for saving or backing up:
- **In-Session Draft Memory**: Switching between profiles/tabs keeps unsaved work alive in session memory with clear `— Unsaved draft` indicators in selectors.
- **Conditional Tab-Close Guard**: Trigger browser `beforeunload` warning *only* when unsaved edits actually exist.
- **Context-Aware Save Highlighting**: Visually elevate the Save button (e.g., high-contrast amber) when unsaved edits exist, and calm it (e.g., soft emerald) once saved.
- **Post-Export Reminder Banner**: After the user copies output or downloads a draft without saving, show a non-blocking inline reminder banner (`Save as Final?`).
- **No Blocking Browser Dialogs**: Never use `window.alert`, `window.confirm`, or `window.open`; use inline confirmations, Undo states, and dismissible toasts.

### 2. High-Signal, Low-Friction Interface Discipline
- **Tabular Numeric Alignment**: Use `tabular-nums` (and monospace styling where helpful) on all scores, percentages, dates, and period numbers.
- **Paste-to-Clean Inputs**: Wherever users maintain notes externally (Word, Teams, Moodle, Excel), offer a paste box that strips bullets, numbering, smart quotes, inline bullet symbols, and duplicate blank lines into clean individual items.
- **Strict Destination Formatting**: For email outputs (Outlook/Gmail), use inline-styled HTML tables only (no CSS classes, flexbox, grid, or border-radius pills), RFC 2047 UTF-8 subject encoding for `.eml` files, and HTML + plain-text clipboard fallbacks.
- **Keyboard & Overlay Ergonomics**: Every modal and drawer supports `Escape` key and backdrop-click dismissal.

---

## Phase 4: Mandatory QA & Bug-Prevention Checklists

Unit tests on math functions alone will miss real workflow bugs. Before declaring any feature or release complete, execute **all four** verification layers:

### 1. Build & Static Type Integrity
- Run both compilation (`npm run build`) AND strict type-checking (`tsc --noEmit` / lint) together to catch unused/missing imports and subtle type mismatches.

### 2. Field-by-Field Persistence Matrix *(Run on Every New Input)*
For every new input field added to the UI, verify all four checkpoints:
- [ ] Preserved in **in-session draft** when switching profiles/tabs?
- [ ] Saved in **persistent storage / snapshot** (with appropriate PII masking)?
- [ ] **Restored verbatim** when reopening or navigating back to a saved record/period?
- [ ] Included in **Export / Import backup** and normalized cleanly for legacy backups?

### 3. Mandatory CRUD Round-Trip & Backward Navigation Test
Always walk through the **full non-linear user journey**, not just the happy forward path:
1. **Create & Save**: Create Record A, fill *every* input field across *every* tab, and Save Period 1.
2. **Switch Away**: Create or switch to Record B (verify shared templates auto-fill cleanly without leaking Record A's private values).
3. **Return & Revisit Backward**: Return to Record A (auto-advanced to Period 2), then manually navigate **backward** to saved Period 1.
   - Verify **every single saved field** (scores, statuses, feedback, titles, dates, summary) reloads intact.
   - Verify the UI does **not** falsely flag clean restored data as "unsaved."
   - Verify auto-generated summaries remain live-updating unless manually customized.
4. **Leave Saved Period Forward**: Navigate from unmodified saved Period 1 to unsaved Period 2.
   - Verify Period 1's saved scores/cases do **not** bleed forward into Period 2.
5. **Edit & Re-Save**: Edit Period 1 and re-save—verify totals/averages recalculate with **zero double-counting**.

### 4. Boundary & Chaos Edge-Case Suite
Verify explicitly via automated assertions or click-through tests:
- **Directional Carryover**: Carryover strictly scans `period < currentPeriod` (future saved periods never leak backward).
- **Window Roll-Off**: Saving `N + 2` periods past a rolling cap (e.g., 6 weeks on a 4-week window) folds retired periods accurately into archived totals.
- **Threshold Boundaries**: Test exact boundary values (e.g., `95.00`, `94.99`, `85.00`, `84.99`, `0`, `100`).
- **Corrupt & Messy Inputs**: Test corrupted files, duplicate pasted bullets, accented names, common-word first names (`Will`, `May`), empty states, and mixed-mode toggles.
- **Cross-Tab Consistency**: Whenever fixing a state/navigation bug in one tab or mode, immediately audit sibling tabs/modes for the exact same defect.
