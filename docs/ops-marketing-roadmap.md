# BringhurstDO Marketing Studio · 12-phase roadmap

**Current milestone — Marketing Phase 8, Themela month-one writing and review.** Cursor owns this local implementation. Phase 9 is planned. This document records scope and acceptance criteria. It grants no permission to start another phase or take live actions.

Use **Marketing Phase N** for this expansion. The [original Ops roadmap](ops-roadmap.md) tracks the underlying console, including its own 8A–8D scheduling features and platform phases. Keep those identifiers intact. See [Studio implementation notes](ops-studio-review.md) for behavior and [Cursor handoff](CURSOR_HANDOFF.md) for continuity.

## Operating scope

- Themela Health is the only active marketing brand. Start with three distinct ideas per week. Adaptations of the same idea count once.
- SyncSafety is paused. BringhurstDO may manually share project posts and research. Neither needs recurring campaigns or gap alerts. Preserve their histories, account mappings and existing schedules.
- Product teams verify release facts and produce synthetic media. Ops accepts public handoffs, manages editorial decisions and eventually distributes approved work. Keep raw development material, private data and internal evidence outside marketing inputs.
- A working caption, a weekly Keep decision, a rehearsal and a live approval are separate states. No transition implicitly approves publication.

## Milestones and completion evidence

“Local” means the feature exists in the working tree. It does not establish deployment, editorial acceptance or live provider behavior.

| Marketing phase | Milestone | State | Evidence or acceptance test |
|---|---|---|---|
| 1 | Package intake | Local | The pilot imports six drafts and nine assets. Invalid archives and approval fields fail closed. |
| 2 | Studio inbox and media library | Local | Browser review preserves media order, alt text, revision history and repeat-import behavior. |
| 3 | Weekly review | Local | Batch Keep, Revise, Skip and Reset persist. Week moves leave posting dates untouched. |
| 4 | Reserve and reuse | Local | The 13-week reserve supports posted history, duplicate warnings, platform drafts and local media references. |
| 5 | Editorial planning | Local | Rank eligible history, identify coverage gaps and prepare unscheduled drafts. Real model inference remains unverified. |
| 6 | Studio coordination and campaign assembly | Local | Validated folder handoffs and a four-week, 12-post pilot retain original source keys and media. |
| 7 | Publication readiness rehearsal | Local | A changed caption, media, destination or time invalidates simulated approval. Requests export locally. |
| 8 | Themela writing desk and month-one review | Revision 2 checks passed · founder review pending | Verified all 12 source keys, four layouts, explicit save, reload, export and unscheduled weekly transfer. Revision 2 reflects founder feedback. |
| 9 | Workflow automation and Studio coordination | Steps 1–4 local · checks passed | Demonstrate a repeatable, local handoff-to-review cycle with retries, revisions and no duplicate work. |
| 10 | Controlled production publishing | Bridge built and checked locally · live pilot not started | Validate a selected destination end to end, then conduct an explicitly approved, limited live pilot with cancellation and recovery. |
| 11 | Performance and campaign learning | Planned | Reconcile campaign outcomes to provider evidence and explain recommendations without inventing missing data. |
| 12 | Operational reliability and maintenance | Planned | Demonstrate recovery, alerts, content freshness and sustained review-time targets. Move to maintenance. |

## Phase 8 ownership and closeout

Cursor's work is in [the month screen](../app/ops/_components/studio-month.tsx), [Themela writing](../lib/ops/themela-writing.ts), [writing checks](../scripts/check-studio-writing.ts) and [browser checks](../scripts/check-studio-inbox.mjs). Preserve the original Phase 6 copy, pilot digest, order and source keys. The four layouts are Recommended, Brief, Discussion and Exercise. They provide 48 variants across 12 proposals, not 48 independent posts.

- Confirm the eight LinkedIn and four Instagram drafts, including five media associations, against the pilot. Verify restored copy, explicit saving, reloading, export and transfer to weekly review without approval or scheduling.
- The operator reviews voice, fictional labels, accessibility, rights, product availability and claim accuracy. Record requested revisions separately from public copy.
- Optional model behavior has simulated coverage. Real inference quality remains unknown. Offline review can proceed without installing a model. A provider or model change needs its own decision.

**Local evidence · 2026-12-22.** Disposable offline Edge restored all 12 original captions. Posts 2 and 10 require an explicit demo label before saving or exporting; the original wording remains available. The test compared saved and exported copy with all four weekly groups, including five ordered media associations, and found no approvals, scheduling fields, rehearsal entries or Ops packages. The [handoff](CURSOR_HANDOFF.md) records the checks and outstanding founder review. Passing automated checks does not complete that review.

**Revision 2 · 2026-12-22.** Founder feedback replaced the lab-led month with presence, messy conversations, history and timeline coherence, and attribution. The highlighting review and speaker distinction appear only as work being built or refined. Disposable offline Edge restored all 12 revision 2 captions, found one pilot media post and three Studio media requests, and verified 12 `themela-month-v2-*` drafts with no approval or scheduling state.

## Phase 9 · Connect the existing pieces

**First task when authorized:** trace one public Themela handoff and one returned media revision through the existing scanner, planner, writing desk, reserve and weekly board. Document the missing transitions before modifying code.

| Reuse | Add only the missing behavior |
|---|---|
| [Folder scanner](../lib/ops/studio-intake.ts) and [library](../lib/ops/studio-library.ts) | Track received, confirmed, revised, rejected and consumed handoffs across refreshes. Surface failures with safe, actionable explanations. |
| [Ranker and gap planner](../lib/ops/studio-planning.ts) plus Phase 8 writing | Prepare proposed weekly replenishment from confirmed inputs. Preserve operator edits. Leave gaps visible when sources are insufficient. |
| [Media requests and rehearsal](../lib/ops/studio-rehearsal.ts) plus ZIP intake | Link request, returned package and revision. Route changed assets through fresh review. Agree on any exchange changes with Studio before altering v1. |
| Weekly board and existing campaign keys | Show what changed since the last review. Keep previously reviewed versions accessible. Do not create a second queue. |

### Gap analysis · 2026-12-23

Operator direction: product work in Cursor and Codex should produce marketing material without manual authoring. Ops ingests, packages and schedules it. One weekly batch approval is the only human step. Nothing publishes without it.

Traced the [example Themela handoff](themela-public-handoff.json) and the pilot ZIP through the working tree. No live systems were contacted.

| Stage | Exists | Missing transition |
|---|---|---|
| Produce | Handoff schema and Studio ZIP format, both validated. | Nothing writes them. `studio-intake/` is empty; only the test scan created it. No product repo emits a handoff when work ships. |
| Ingest | `scanHandoffs` reads `studio-intake/*.public.json` on the development route or `npm run ops:scan-studio`. ZIPs are dropped in by hand. | No handoff lifecycle (received, confirmed, revised, rejected, consumed). Confirmation and ZIP import are manual and per-browser. |
| Draft | Offline planner templates, Phase 8 copy rules and an optional on-device model. Server Ops also has Gemini drafting. | Planner drafts only when the operator clicks Prepare. The copy rules do not apply to handoff drafts or server drafts. |
| Store | Studio data lives in browser IndexedDB and localStorage. Server Ops stores packages in Postgres. | **Main gap.** Studio drafts reach server Ops only through the single-post editor, which rejects dates, autopublish and media for Studio drafts. Studio media never leaves the browser. |
| Approve | Server Ops has per-draft approval, dates, schedule buckets and per-draft autopublish opt-in. | No weekly batch approval. Studio Keep and rehearsal approval are local only and cannot authorize anything. |
| Publish | The server runner publishes LinkedIn, X, Facebook and Instagram drafts that are approved, opted in and due. It needs Postgres and hosted media (`assetLocation`). | Instagram and Facebook are already in the runner, so the 8C document's "Still forbidden" list is out of date. |

**Proposed order.** Each step must pass its own local test before the next begins.

1. **Producer contract.** A repository-local command used by Cursor or Codex writes a public handoff after a release. It holds release facts, claim restrictions and a status for each feature: shipped, in development or exploring. It contains no code, logs or internal notes. A product Studio ZIP may follow. Copy rules reject wording that states more than the declared status allows.
2. **Handoff lifecycle.** Add stable handoff identity, states, repeat-scan idempotency and visible rejections to the existing scanner and library. No second queue.
3. **Automatic weekly proposal.** When confirmed handoffs exist, the existing planner prepares the week's missing drafts automatically, under the same copy rules. Operator edits are never overwritten.
4. **Weekly batch approval (local).** One screen approves, edits or skips the week. Approval binds the exact caption, media, platform, account and time, reusing the rehearsal signature.
5. **Server bridge (Phase 10, separate authorization).** Move approved weeks and their media into Postgres and hosted storage, then let the existing runner publish. This requires production access, credentials and deployment decisions.

Steps 1–4 are local Phase 9 work. Step 5 is Phase 10.

**Local evidence · 2026-12-23.** A disposable offline Edge profile was given two version 2 handoffs, one shipped and one in development. Opening the Studio drafted both into next week once; a reload drafted nothing more. Product updates showed both as drafted. Weekly approval approved both in one pass at different default times and exported an approved-week file containing captions, times, media fingerprints and approval digests, with no local ids, mock accounts or notes. Editing one caption on the weekly board expired only that approval. Node checks cover shared claim rules, lifecycle states, proposal placement, held reasons, posting times and the export. Not covered: real product handoffs, real model drafting, and anything server-side.

**Exit test.** Replay a handoff and a returned ZIP, interrupt and resume the cycle, then introduce a new revision and an invalid file. Expect one active proposal per intended source, preserved human edits, visible unresolved work, no stale approval, no live jobs and no writes to another repository. Do not add a second month editor, template engine, ranking system or scheduler.

## Phase 10 · Controlled production publishing

Reuse the existing platform clients, calendar, publishing logs and scheduled runner. Inventory verified destinations, permissions, current Themela URLs, supported formats and external prerequisites. Keep unsupported formats on a manual export path. Resolve browser-only media into durable approved assets before any live use.

**Local build · 2026-12-23.** Authorized by the operator; nothing was deployed and no provider, database or upload was contacted. [Studio week](../lib/ops/studio-week.ts) defines approved-week version 2. Each post's approval is a SHA-256 over brand, platform, time, caption and media (hash, type, alt text, size). The Ops builder recomputes it, so anything changed after approval is refused. Times are New York wall-clock posting windows, matching the runner. Ops also refuses past times (the runner would otherwise catch up overdue posts), carousels (the runner publishes one asset), Instagram without media, claim-rule failures and captions that publishing sanitization would alter. [Import](../app/ops/_components/studio-week-import.tsx) uploads media through the existing upload route, then adds records through the builder's normal full-list save. Saving only the new records would have pruned every other package. Imported drafts are approved, opted into autopublish and dated, with deterministic ids, so retries never duplicate. A re-approved edit for an occupied slot is refused until the earlier record is archived or deleted. Cancelling means unapproving, switching off autopublish or deleting in Ops; checks run the real runner eligibility function against all of these.

**Live pilot, still requires the operator.** Deploy; confirm `OPS_STORAGE_MODE=database`, Blob upload, `OPS_AUTOPUBLISH_ENABLED` and `CRON_SECRET`; connect the chosen account; import one approved text post for LinkedIn a day ahead; watch the run record and post; then cancel a second post and confirm it is skipped. The Themela publication targets are still named and handled as SyncSOAP accounts (`@SyncSOAP`, `syncsoap`). Confirm those accounts now represent Themela Health before any post goes live.

Verify exact approval binding to authenticated operator, brand, caption, ordered media and alt text, platform, account and time. Test edits, concurrent retries, cancellations, failure recovery and rollback against isolated fixtures. Require a separate operator decision for production access, deployment and the specific live pilot. Reconcile provider receipts and check unrelated schedules before expanding. A rehearsal cannot authorize a live job.

## Phase 11 · Performance and campaign learning

Extend [existing social performance reporting](../lib/ops/social-performance.ts), UTM links and snapshot imports. Separate impressions, meaningful engagement, qualified visits, demo requests and pilot inquiries. Attribute only what the data supports. Report missing coverage and freshness. Compare recommendations with a baseline and let the operator accept or decline proposed changes. Keep tracking outside clinical workflows.

## Phase 12 · Operational reliability and maintenance

Test an isolated restore of media, drafts, revisions and decisions. Exercise connection-expiry alerts, failed jobs, duplicate prevention, stale claims and withdrawal of superseded assets. Document recovery ownership and exception handling. Review monthly results before adding new features.

## Operating targets

These are targets, not measured results. Measure them for four consecutive weeks before declaring steady operation.

- **Founder workload** — 20–30 minutes per week including copy, media, decisions and performance review. Record active review minutes and unresolved revisions.
- **Reserve** — 30 days of editorially retained material and 60 additional days of proposed coverage. At three ideas per week, plan roughly 13 retained and 26 further ideas. Count unique topics and surface stale items.
- **Editorial control** — Zero unauthorized publications and zero private inputs to marketing AI. Investigate any exception immediately.
- **Reporting** — Weekly coverage and review-time summary, plus a monthly outcomes review. Avoid attributing business outcomes to unverified clicks.

Update this roadmap and the handoff together when ownership, evidence or phase boundaries change.
