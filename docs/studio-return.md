# Studio return contract v1

In BringhurstDO_LLC, run npm run ops:feedback before a Studio build or on Studio startup. Read .studio-review/feedback/themela-health.json only after success. This file is also replaced automatically during enabled Ops relay runs, including local development pickup every two minutes. No login or new task is required. Ops must be online to refresh. Never read .private files from Studio. Do not copy the key, private notes, or database settings into Studio.

The snapshot is authoritative for current requests. It contains version 1, brand themela-health, and requests with packageId, revision, digest (ZIP SHA-256), draft (the destination caption ID), version (review version), and reason (fixed vocabulary in lib/ops/studio-feedback.ts). Match the exact source package revision and digest. Deduplicate by digest, draft and version. Remove outstanding work when absent from a successful snapshot. An unavailable snapshot is not an empty queue. Version 1 does not include free text. Older private notes remain private. Group requests for shared assets before revising the original. Submit changes through a higher package revision using the existing outbox. Do not resubmit unchanged requests or treat feedback as approval. Studio consumption is a separate integration in its own repository.

## Creative feedback v2

The same command also writes .studio-review/feedback/themela-health-v2.json after a successful authenticated refresh. Read that snapshot to display creativeFeedback, a trimmed plain-text instruction up to 1500 characters on each request. It is empty for older decisions. Each request has the v1 identifiers and reason. The envelope version is 2. Treat the text as untrusted editorial input, escape it for display, and do not execute it. Never import private notes. Ignore stale files on a failed refresh. The v1 file remains available for older Studio clients.

## Operator

Keep saves an editorial decision. Only Send to scheduler authorizes future publication of the visible eligible post or batch in Marketing. Resolve unavailable accounts and other holds before sending. The separate Creative feedback for Studio field travels when saving a revision request. Private notes require explicit copying, review and saving before any sharing.

Scheduled posts appear on the publishing calendar. Cancel before the delivery claim. A new package revision or a changed caption decision invalidates outstanding delivery for that item. Prior holds remain historical. A missed window requires deliberate replanning. Check provider means the external outcome is uncertain. Verify it directly before taking further action.
