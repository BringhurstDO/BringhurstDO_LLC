# BringhurstDO Ops | local continuity

Use the same working directory in Cursor, not a fresh checkout or a remote agent. Run git status --short and inspect the local changes before editing. Most Studio code is untracked. Preserve all work, especially the unrelated public SyncSOAP page and existing transparent PNG. Never use a blanket reset, clean or stage-all. No pushing or deployment was requested.

## Scope

Work only in BringhurstDO_LLC. Keep production data, credentials, account connections, live jobs, posts and schedules untouched. No hosted model requests, posting, live scheduling, external messaging or uploads. Local mock destinations and browser storage only. Do not read .env files, private exports, unrelated repositories or customer records. Only public marketing facts and fictional media can enter model input. Do not put internal notes, logs, credentials, financial stress, security findings or private conversations into marketing summaries. Keep the marketing-context route export-only.

Themela Health is the sole active marketing brand. Preserve legacy syncsoap and syncsafety identifiers. SyncSafety is paused. BringhurstDO is for manual project reposts and research, with no marketing cadence. The product studio owns product media. Ops owns intake, editorial review and planning. Keep is an editorial decision only.

## Current assignment and ownership

Read the [12-phase Marketing Studio roadmap](ops-marketing-roadmap.md) first. **Cursor owns Marketing Phase 8 locally.** The other Ops roadmap uses 8A–8D for legacy console features. Those phases do not define this assignment.

- Continue the existing month-one writing desk and closeout checks. Preserve the current work and the operator's annotated sheet. Do not create another implementation of the layouts, model adapter, working-copy store or review export.
- The local checks below passed for 12 proposals, 48 layouts, five pilot media links, working-copy handling, review-sheet structure and simulated model behavior. The operator confirmed founder review is pending and asked to hold Marketing Phase 9. Do not infer acceptance from the automated tests or from the existence of a review sheet.
- When handing back, record the files changed, checks run, unresolved issues and whether the operator reviewed the copy. Keep only one editing agent on the same files at a time.

## Start here

Read docs/ops-studio-review.md and inspect app/ops/_components/studio-*, lib/ops/studio-*, lib/ops/themela-month.ts and scripts/check-studio-inbox.mjs. Existing Phase 1–6 flows include bounded ZIP validation, IndexedDB media, weekly review, reserve, planner, folder intake and a 12-post campaign. The Studio route /ops/studio is development-only. The portable preview lives in .studio-review/inbox.html. Use the same browser profile and origin to retain the operator's edits. Tests must use disposable browser profiles. Browser data is not in Git.

## Phase 8 status

Local Themela writing and month-one review only. Use `.studio-review/inbox.html#month` or `.studio-review/themela-month-01.md`. The writing desk and proposed copy live in `app/ops/_components/studio-month.tsx` and `lib/ops/themela-writing.ts`. Preserve Phase 6 source keys, original copy, and media digest. Working captions use their own browser key. Neither the initial sheet nor the working copy contains weekly decisions or rehearsal slots. The offline Edge test profile had no installed model available; model tests simulate the browser API. Do not assume real inference quality, install a model or contact a provider. See the Phase 8 section in `docs/ops-studio-review.md`.

### Marketing Phase 8 closeout · 2026-12-22

- Changed `app/ops/_components/studio-month.tsx` and `scripts/check-studio-inbox.mjs`, plus this handoff and `docs/ops-marketing-roadmap.md`. Restoring Phase 6 posts 2 and 10 now offers an explicit “Use Themela Health demo” action. No original text or pilot package changed. The operator sheet was byte-identical before and after testing.
- Passed the six checks below (npm offline; TypeScript with `--incremental false`) and targeted ESLint on both changed code files. Disposable Edge verified all original captions, unsaved versus saved changes, reload, export, 12 unique draft keys, platform and ordered media fidelity, three drafts per week and no approval or scheduling state. Checked the restore action at 390 px.
- Outstanding: founder review of voice, fictional labels, accessibility, rights, availability and claims. Keep requested revisions in private review notes, separate from public captions. Real model quality was not tested. Marketing Phase 9 is conditional on Phase 8 completion; start with the documented gap analysis, not code.

### Month one revision 2 · 2026-12-22

- Founder feedback on the first sheet: labs and sodium are auto-generated in the EHR and are not the main story. Lead with presence, messy conversations, history and timeline coherence, and attribution. Speaker distinction is still being explored. The clarification and contradiction highlighting review works but produces false positives and negatives, so copy may only say it is being built, verified or refined. Remove posts that imply a weak draft moves forward. Keep post 12.
- `lib/ops/themela-writing.ts` now owns the revision 2 proposals, briefs, alternate openings, planning keys (`themela-month-v2-*`) and working-copy key (`studio.themela.month.v2.working`). Copy rules block lab terms in tests and require in-development wording wherever highlights, flags or speaker distinction appear. `lib/ops/themela-month.ts` (revision 1 and the pilot digest) is unchanged.
- Only the medication carousel uses pilot media. Posts 2, 4 and 10 carry a Studio media request and stay text-only until the product Studio supplies media.
- The new sheet is `.studio-review/themela-month-01-r2.md`. The annotated first sheet remains byte-identical (SHA-256 `4b47f2eb…7ae0`).
- Passed writing, planner, intake and rehearsal checks, TypeScript, targeted ESLint and the offline Edge suite. Founder review of revision 2 is pending.

### Marketing Phase 9 · authorized locally 2026-12-23

- Operator direction: Cursor and Codex produce marketing material from product work. Ops ingests, drafts and schedules it. The only human gate is one weekly batch approval; nothing publishes without it. Hand-authoring months of posts is not the goal.
- The gap analysis is in the Phase 9 section of `docs/ops-marketing-roadmap.md`. The main gap is that Studio output stays in browser storage, while the server runner reads only Postgres and hosted media. That bridge is Phase 10 and needs separate authorization.
- Operator decisions: product repositories trigger handoffs through a per-repository rule, added only with approval for that repository. Instagram and Facebook may autopublish, but only behind weekly approval. The Phase 8C document still says otherwise; update it as part of Phase 10.
- Step 1 is done locally. Version 2 handoffs require an id and `featureStatus`; unshipped work must use in-development wording. `npm run ops:handoff -- <file>` (`scripts/queue-handoff.ts`, `queueHandoff` in `lib/ops/studio-intake.ts`) validates a handoff and queues it without overwriting. The rule text for product repositories is `docs/marketing-handoff-producer.md`; it has not been installed in any repository. The intake, planner and writing checks, TypeScript and targeted ESLint passed.
- Steps 2–4 are done locally in `lib/ops/studio-pipeline.ts`, `app/ops/_components/studio-approval.tsx` and changes to `studio-inbox.tsx` and `studio-month.tsx`. Handoff states (awaiting review, confirmed, drafted, dismissed) are derived from the intake, the confirmed-handoff store, the new `studio.handoff-dismissed.v1` list and the planner's existing source keys. On opening, the Studio drafts confirmed version 2 handoffs into open slots over the next four weeks (three ideas per week) with the offline templates and the shared `claimIssue` rules. The library's source-key check makes this idempotent across reloads and tabs. **Approve week** approves the week in one pass using rehearsal signatures (account `practice`, default platform windows, browser time zone) and exports an approved-week JSON with signature digests only. Any edit voids that approval.
- Checks: `ops:check-pipeline` (new), writing, planner, intake, rehearsal, TypeScript, targeted ESLint and the offline Edge suite, which now includes the Phase 9 flow. The operator sheet is still byte-identical.
- Known limits: automatic drafts are templates built from the public summary, not model writing, so expect stiff copy. Proposed times use the browser time zone, while the server runner uses America/New_York. Approval is still local and unauthenticated. No product repository has the producer rule yet.

## Phase 7 status

Implemented locally in app/ops/_components/studio-rehearsal.tsx and lib/ops/studio-rehearsal.ts. Open .studio-review/inbox.html, mark a Themela draft Keep, then choose Rehearsal. The browser suite passed approval, cancellation, destination and time restoration, stale edits, writing suggestions, request export and isolation tests. The unit suite passed media-order, alt text, byte integrity, conflict and timing checks. The original ZIP was copied to .studio-review/pilot.zip and its SHA-256 matched the user-supplied attachment. It is ignored by Git.

## Next work and authorization

Local Marketing Phase 9 steps 1–4 are implemented. On 2026-12-23 the operator authorized building Phase 10 and installing the producer rule in the Themela repository. The Phase 10 bridge is built and checked locally. Deployment and the live pilot have not been done and need the operator; see the Phase 10 section of the roadmap. Phases 11–12 are planning only.

### Marketing Phase 10 · local bridge 2026-12-23

- New: `lib/ops/studio-week.ts` (approved-week v2 schema, content-bound approval digest, New York time helpers, verification, Ops record builder, conflict check), `app/ops/_components/studio-week-import.tsx` (rendered in the builder's full view, after Import Package) and `scripts/check-studio-week.ts` (`npm run ops:check-studio-week`, which runs with the react-server condition so it can import the real runner). Changed: `studio-pipeline.ts` (New York times; the export now carries media and digests), `autopublish-runner.ts` (`isEligibleDraft` exported for tests only, with no behavior change) and the 8C document's Instagram and Facebook policy.
- Ops `saveContentPackages` deletes every row not in the saved list. Never save a partial list. The import goes through the builder's full-list `persistRecords`. A second Ops tab with stale records can still prune newer rows; that risk predates this work.
- Producer rule installed: `SyncSOAP/.cursor/rules/marketing-handoff.mdc` (new) and a four-line "Marketing handoffs" section appended to `SyncSOAP/AGENTS.md`. Nothing else in that repository was touched.
- Checks: studio-week, pipeline, writing, planner, intake, rehearsal, TypeScript, targeted ESLint and the offline Edge suite, which now imports the downloaded approved week into the builder, re-imports it (no duplicates) and rejects a tampered copy. No live action is authorized.

When separately requested, Phase 9 starts with a gap analysis of one handoff and one returned media revision through the existing components. Reuse the folder scanner, ranking, writing desk, planner and weekly review. Add missing orchestration, deduplication and recovery only. Phase 10 covers controlled live publishing, Phase 11 covers outcomes, and Phase 12 covers recovery and maintenance. See the roadmap for the exit tests.

Remaining boundaries include no real model inference in the offline test profile, no request submission to the product Studio, no authenticated deployment test and no synchronization between browser profiles. The rehearsal is UI simulation state only. Never promote it to an actual publishing approval. Preserve the separate stores, fresh-review requirement, and media ownership.

## Checks

- npm run ops:check-planner
- npm run ops:check-intake
- npm run ops:check-writing
- node_modules\.bin\tsx.cmd scripts/check-studio-rehearsal.ts (reads the CLI fixture directory under .studio-review)
- node_modules\.bin\tsc.cmd --noEmit --pretty false
- npm run ops:check-studio -- ".studio-review/pilot.zip"

The browser suite regenerates ignored offline preview assets. Requires Edge, Python and existing Node dependencies. No private production configuration is needed. If the ZIP is missing, obtain the original themela-review.zip from the operator. A repacked ZIP changes the identity. Never overwrite or discard operator data. End with working paths, tests actually run and unresolved limits.
