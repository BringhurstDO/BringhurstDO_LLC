# Local Studio exchange v1

## Phase 9 · Product updates to an approved week

- Product agents queue public version 2 handoffs with `npm run ops:handoff -- <file>` (see `docs/marketing-handoff-producer.md`). Refresh the development Studio, or run `npm run ops:scan-studio` for the standalone preview.
- On opening, the Studio drafts each new handoff into the next open week (three ideas per week, up to four weeks ahead) as an unscheduled Draft. Unshipped work must stay described as in development. Drafts that break the claim rules, are too similar to existing copy or find no open slot are held, with a reason, under Product updates. Dismiss stops a handoff from being drafted; Restore undoes that.
- **Approve week** lists the week's Draft and Keep items with proposed times at each platform's default window. Skip frees a slot. Approving marks the included drafts Keep and records a local approval bound to the exact caption, media, platform and time. Any later edit expires it. **Download approved week** exports captions, New York posting times, embedded media and a content-bound approval digest. The Studio itself sends nothing.
- **Phase 10.** In Ops, open the content builder's full view and use **Studio approved week**. Ops recomputes every approval and refuses edited, past, carousel, unsupported or claim-failing posts. It shows already-imported posts and slot conflicts. After you confirm, it uploads media and saves the posts as approved, autopublish-enabled drafts at their approved date and window. To cancel, unapprove, switch off autopublish or delete the post in Ops.

## Phase 8 · Themela month-one writing desk

Open `.studio-review/inbox.html#month` in the usual browser profile or choose Four-week campaign in development. Revision 2 is in `.studio-review/themela-month-01-r2.md`; the annotated first sheet `.studio-review/themela-month-01.md` is kept unchanged. The draft has eight LinkedIn and four Instagram posts. Founder feedback moved the month away from labs and sodium, which the EHR already generates, toward presence, messy conversations, a coherent history and timeline, and attribution. Speaker distinction is described only as being explored. The clarification and contradiction highlighting review is described as being built and refined, with no performance claims; copy that mentions highlights, flags or speaker distinction without saying so is blocked. No post implies that a weak draft moves forward. Only the medication carousel uses pilot media. Posts 2, 4 and 10 list media to request from the Themela product Studio; rehearsal blocks Instagram until that media arrives. Check rights, availability, accessibility and clinical meaning yourself. The last post stands alone; it makes no claim that the others ran.

- **Writing desk** shows the current caption beside an alternative. Recommended, Brief, Discussion and Exercise assemble a public fact paragraph with authored openings, questions and review prompts. Adapt the public brief to try another verified paragraph. Offline layouts do not run a language model. Restore recommended copy returns the revision 2 text.
- **Rewrite on device** appears only when the browser reports an available LanguageModel. It uses the current caption, selected direction and public editorial guidance, not the temporary fact field, media, notes or account data. Confirm the exact text before each request. Availability, startup and generation have time limits. No downloads or hosted fallback are configured. Rejected output, timeouts and cancellation leave the current text intact. The checks cannot verify meaning or factual accuracy.
- **Use this version** changes the working caption and clears that post's selection. **Save working copy** explicitly stores public captions under `studio.themela.month.v2.working` on this origin (revision 1 edits remain under the v1 key) and profile. Selection, dates, pending briefs and suggestion previews are temporary. Save before leaving; use one tab. **Download review sheet** exports the current 12 proposals before any have been added to the weekly board. The Markdown sheet is a snapshot, not a synchronized record.
- **Add to weekly review** uses revision 2 keys `themela-month-v2-0` to `-11`, so it never collides with revision 1 entries, never creates approvals or posting dates, and does not replace existing entries. Once added, review and edit those drafts on the weekly board. Switching the start week does not create another campaign.

`npm run ops:check-writing` checks all layouts, copy rules and simulated on-device behavior. `npm run ops:check-studio -- ".studio-review/pilot.zip"` refreshes the offline preview and checks the browser flow in disposable profiles. `npm run ops:month-review` creates the revision 2 Markdown sheet only if absent; it refuses to overwrite an annotated copy. The old export command still produces the Phase 6 sheet.

## Phase 7 · Local publication rehearsal

Open the offline inbox or the development Studio. Mark a Themela draft Keep, then select Rehearsal. The mock calendar is isolated in the browser key studio.rehearsals.v1. No polling process, production scheduler, social credentials, connected accounts or automatic publication are involved. Times use the browser time zone and are stored as UTC instants. Use only one tab for editing. Approval is local simulation state, with no identity verification, secure audit trail or authorization for a live job.

- Writing review offers locally composed options and flags broad claims, missing demo context and possible voice issues. Confirm public use before optional on-device model rewriting. Applying copy returns it to Draft for review. No hosted inference is used.
- Request media from Themela Studio builds a separate JSON file from a manually confirmed public brief. The request includes version, kind, brand, proposed platform, format, publicBrief, syntheticOnly, deliverable and approvalRequired. The post, notes, accounts and review data are excluded. The file is not transmitted. The independent Studio must accept the request and produce a draft ZIP before it can return through normal intake.
- Check the preview, proposed platform and mock destination. Platform constraints are conservative local checks and do not verify provider support. A human checks feature availability, clinical meaning, accessibility, rights and links. The legacy rebrand caption needs current destination review.
- Approval requires future time, complete checks and matching media hashes. The snapshot covers revision, brand, source ID, editorial edit ID, exact text, ordered media hashes, alt text, dimensions, mock account, platform and UTC time. A changed source or superseding revision invalidates the entry. Cancel before changing a destination or time. The preview uses no real publication endpoint.
- The simulator blocks duplicate active placements of the same draft and conflicting destination/time pairs. It does not provide transactional cross-device guarantees. The existing live publisher is unchanged. Do not connect it without separate operator authorization and production controls.

Run npx tsx scripts/check-studio-rehearsal.ts with the original CLI pilot directory present, then npm run ops:check-studio -- ".studio-review/pilot.zip" for browser coverage.

## Phase 6 · Themela Health focus

Open Four-week campaign in Studio or open .studio-review/inbox.html#month. The editable plan has eight LinkedIn and four Instagram proposals. The first review week defaults to next Monday in Eastern time. The asset associations reference the exact original ZIP digest. The native app needs that ZIP in its own browser library. The standalone pilot seeds it in an empty profile. The recap presumes the earlier posts ran. Verify product availability, copy, rights, alt text and clinical meaning before any later publishing decision.

Selecting available drafts and adding them to review creates local unscheduled entries only. Editing a proposal clears its selection. Keep decisions, schedule settings and approval are never imported. Unsubmitted edits are temporary. The original twelve proposal keys prevent reruns even if you change the start week. Review saved entries through the weekly board. Updating the source ZIP retires media derivatives from active review. A new creative cycle needs new keys and explicit media review.

Twelve alternate openings are prewritten. If an installed browser language model reports available, a separate rewrite control appears. It requests public-use confirmation and uses the local brief allowlist and Themela voice guidance. No automatic download, hosted request or model fallback occurs. The fallback in this environment is the prewritten alternatives. Generate the standalone copy sheet with npx tsx scripts/export-themela-month.ts after creating the preview.

Weekly review defaults to Themela Health. Include other brands manually to see historical drafts. The planner is available only for Themela. The SyncSafety historical project key remains syncsafety. Its reserve creation is paused. BringhurstDO has no recurring quota and retains manual drafting for project reposts and research. Existing accounts, schedules and history are unchanged.

### Local folder exchange

Product agents may deliver only reviewed public Themela handoffs to the ignored studio-intake directory under the Ops project. Use the format below and a unique filename ending in .public.json. Write outside the matching suffix first, then rename when complete. Never place raw repository data here. No credentials or shared database are needed. The development /ops/studio page scans on each fresh page request. For the independent preview run npm run ops:scan-studio after a delivery, then refresh. The static preview contains a validated snapshot. No persistent background process runs.

The scanner considers up to 100 matching files at the root and excludes links, invalid fields, duplicate JSON keys, non-Themela submissions and oversized files. The browser receives only parsed handoffs and an exclusion count. Review Product updates and confirm before items can enter the planner. Automatic checks cannot certify public suitability. Run npm run ops:check-intake for scanner and campaign checks.

## Phase 5 editorial planner

Open Content reserve, select a brand and choose Editorial planner. The planner opens the first underfilled Monday–Sunday week in the next 13 weeks. The default is three ideas per week. Change the target for this planning session with Ideas per week. The counts here differ from the reserve counts. Multiple variants in one campaign count once, while independent Studio drafts count separately. Draft and Keep count toward coverage, Revise and Skip do not. A populated week does not imply publication approval.

### Product studio handoff

Each product agent owns its own review of changes. Supply only a small, publicly shareable JSON file following [the example](themela-public-handoff.json). Never submit code, internal notes, unverified release claims, identifiers, private business conversations, customer information, recordings, logs, credentials or security details. Use a single object and unique keys. This is a separate format from the media ZIP.

- Choose version 1 and the brand themela-health, syncsafe or bringhurstdo.
- Supply topic (up to 100 characters), publicSummary (1400), audience (120) and category (product-improvement, education, announcement or founder-perspective).
- suggestedAssets accepts linkedin-post, instagram-post, facebook-post, x-post, educational-carousel, product-demo and feature-graphic. Ops suggests a writing channel. The product studio owns dedicated media.
- Supply claimRestrictions as an array of up to eight public editorial constraints of 180 characters each. Set approvalRequired to true.
- Limit the UTF-8 JSON file to 16 KiB. Unknown properties, another brand, unsupported versions and flagged material are rejected. Review and confirm the displayed copy. The local handoff library holds up to 150 items per origin. Automatic checks do not certify content is public.

### Choosing and drafting

Use the source library to read a local history export before selecting the planner. Ranking excludes other brands. Scores add up to 30 points for age (one point per four days), up to 40 for topic matches (ten per distinct term of at least four characters) and up to 30 for performance (300 times clicks plus saves plus comments, divided by impressions plus 100). The latest dated snapshot with positive impressions and valid counts is used per published post. Missing metrics add no points. This heuristic estimates reuse priority, not outcome probability. The planner excludes unknown dates, future posts, posts less than 30 days old and 75 percent word overlap with the reserve from automatic history suggestions.

Prepare missing drafts uses confirmed product handoffs first, then ranked history, then kept Studio items. Previously planned sources are excluded. No source means an explicit gap. Existing revisions and rejections remain visible in the library. Duplicate prevention is scoped to each brand. A skipped or revised item may need a new source or manual revision. The planner uses rotating education, workflow and founder angles. Offline templates preserve the supplied public text or suggest a related discussion question. Review all claims and edit before saving. Changes to a proposal reset confirmation. Only selected items become unscheduled drafts. The browser database checks for repeated source keys on insertion, including retries. In-progress proposals are temporary until saved. Use the weekly board for final editorial decisions.

The optional browser LanguageModel adapter only runs after explicit confirmation and a separate rewrite click if availability reports available. It does not request a model download or contact configured hosted providers. Its input is limited to brand, topic, public summary, audience, public claim restrictions, angle and channel. Rewriting resets the review checkbox. The offline test profile did not expose a model. Model boundary tests use a simulated session. No hosted inference or real model inference was performed.

### Local checks

    npm run ops:check-planner
    npm run ops:check-studio -- "path/to/themela-review.zip"

The second command regenerates the ignored .studio-review/inbox.html preview and .studio-review/planner.png screenshot using synthetic history. Test metrics and review decisions are confined to a disposable browser profile.

## Phase 4 local reserve

Open Content reserve on /ops/studio or in the independent inbox.html preview. Select a brand and one of 13 Monday-based review weeks. Counts represent non-skipped drafts including platform variants. They do not indicate a posting commitment or 90 days of ready copy. The first ZIP contract remains Themela-only. BringhurstDO and SyncSafe support local text campaigns.

Start from a verified public update, a current Studio item or a posted draft. History reads this browser's Ops content packages and accepts individual or grouped Ops exports up to 4 MiB. File-based history is held in memory while the reserve is open. Only posted IDs matching the draft platform and source project are eligible. Historical text reflects the saved draft, which may differ from published copy. Verify it before reuse. Keep original source material outside private notes. There is no live timeline access, product repository inspection or AI request.

LinkedIn, Instagram, Facebook and X variations are editable local templates. The first sentence is used for X. Length warnings are editorial estimates. Check each channel, conditional claims and missing links before use. Exact matches to available posted copy or an existing same-channel campaign are blocked at reserve intake. A word-set overlap of at least 75 percent flags similar drafts. This does not catch every paraphrase or guard subsequent editing. Historical data remains unchanged. New campaign drafts start without a decision, account or publication date.

Choosing a Studio item copies its ordered media into the campaign. Importing a higher revision removes the older package and its derivatives from the active board and editor picker. They remain accessible for historical review. The local single-post editor accepts kept drafts and saves a reference to their Studio entry. Use View Studio media in the full saved-package view on the same browser origin. The reference does not embed media in exports or attach it to social network payloads. Keep the original ZIP. Campaign channels constrain editor handoff. Scheduling controls are disabled for linked drafts at creation. Other downstream tools are unchanged.

## Weekly review

The default board groups the most recent revision of each package by review week, Monday through Sunday in America/New_York, matching the Ops scorecard. The import week is used initially. Older local packages are assigned to the week when first viewed on this board. Use the arrows to find past or future weeks. Select drafts individually or select all visible after filtering. Keep, Revise, Skip and Reset apply only to the selected visible drafts. Reset returns the decision to Draft while preserving edits and notes. Moving to an adjacent week preserves the decision. These weeks have no effect on posting dates, account selection or approval.

Review the caption, video, image, alt text or ordered carousel on each card. Package review still shows a single item in detail, including historical revisions. The same browser stores both views' decisions. A new revision requires a fresh decision. The local editor receives the caption and a media reference. The board does not set any publishing fields. Browser storage can be cleared, and batches save per draft. Check the saved count if storage fails. Use a single editing tab.

## Native inbox

In development, open /ops/studio in Edge on localhost. Drop a trusted Studio ZIP or use the file chooser. The browser checks the archive, verifies asset hashes, decodes PNGs and loads the first video frame. Use the CLI below for a full FFmpeg decode. Neither intake path verifies clinical accuracy, ownership or release status.

Review the slides in order and mark each item Keep, Revise or Skip. Editing copy returns it to Draft. A revision note marks it Revise. The browser stores immutable package data and media in IndexedDB and decisions in localStorage. These stay on one browser origin and profile. Keep a backup of the original ZIP. Clearing site data removes the library. Use one editing tab at a time.

For direct transfer, open /ops/content/new on the same origin in development with local-browser storage, select Single post and Find kept captions. Only the newest revision of each package is eligible. Select a caption and confirm it is public. The editor clears destinations, media, scheduling and autopublish. The old JSON importer remains available. Revision notes stay outside the editor. SyncSOAP destination mappings have not changed.

Run the browser integration test with the original pilot ZIP.

    npm run ops:check-studio -- "path/to/themela-review.zip"

The test uses Python for minimal ZIP fixtures and offline Edge with a disposable profile. It builds .studio-review/inbox.html with the supplied sample and two adjacent JS and CSS files. Open this file to review independently of the application. File URLs use separate browser storage. The test exercises direct editor transfer on an intercepted, same-origin local fixture with network access disabled. It does not test authenticated Next routing or live account behavior.

## Original CLI and standalone review

Run from the Ops root with Python 3.11+, FFmpeg on PATH or STUDIO_FFMPEG set to its executable, and the installed Node dependencies. Only process trusted synthetic Studio exports. Hashes do not authenticate the author or establish publication rights.

    python -B scripts/studio_import.py "path/to/themela-review.zip"
    python -B scripts/check_studio.py "path/to/themela-review.zip"
    node scripts/check-studio-preview.mjs --builder

Open the printed index.html in Edge. The third command expects the imported pilot at revision 1, Edge, Playwright and esbuild. It uses an offline disposable browser, blocked account requests, a fictional offline target and local storage. The importer needs no Next server, application environment, shared filesystem with Studio, database or credentials.

## Editorial flow

Review each draft and its alt text, including every numbered slide. Check availability, clinical meaning, claims, brand, links and rights. Keep enables caption download. Editing resets Keep. Revision notes mark Revise and stay local. Review history uses browser storage keyed by archive digest. File URL persistence varies by browser and profile. Keep is an editorial preference only.

Load the caption JSON through Single post in /ops/content/new in development with local-browser storage only. Confirm the copy. This populates unsaved text and clears destinations, schedules, automatic publishing and media. Do not use live accounts for the pilot. Existing account checks on the normal page remain unchanged. The offline test blocks them. The legacy syncsoap source still has historical URLs. Verify before any future distribution.

## Integration decisions

Manual import validation covers metrics and other existing JSON records. Neither that schema nor the marketing-context export is a ZIP inbox. The package builder needs a destination and stores one media location per draft. The Instagram catalog references existing assets. Series planning proposes dates. The calendar and scheduled runner consume platform drafts with explicit approval and timing. LinkedIn, X and Meta connections, publish logs and metrics live outside the review store. No migration or scheduler entry is needed here.

The local library holds validated original files plus a review page per brand, package and revision. Exact ZIP replay is a no-op. Different bytes require a higher revision. Diffs list changed, added and removed IDs. Never edit imported files in place. Keep a single writer. Browser edits do not modify the manifest. The pilot accepts flat lowercase filenames, regular stored or deflated entries, up to 32 assets and 32 drafts, 64 MiB compressed, 96 MiB expanded and 32 MiB per media file. MP4 must decode from a pipe. Use fast-start exports.

## Studio feedback

Keep v1 stable. Agree on portable IDs, deterministic archive bytes on retries and fast-start H.264 MP4. For a future version consider explicit locales, accessible video transcripts, availability and rights review flags, alternate crops and stable asset grouping. Ops needs ordered media associations and approval tied to exact content, destination and time before live enablement. Confirm the relaunch and lab workflow are public before using those captions. No AI calls or automated source inspection belong in this importer.
