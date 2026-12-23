# Marketing handoff producer

Product repositories tell BringhurstDO Ops about public, marketable work by queueing a version 2 handoff. Ops turns handoffs into proposed drafts for the weekly review. A handoff never schedules or publishes anything. Only Themela Health handoffs are accepted while SyncSafety is paused.

Installed in `SyncSOAP` (the Themela repository) on 2026-12-23 with the operator's approval, with an added ban on compliance claims. Add the rule below to another product repository only with the operator's approval for that repository. Use `.cursor/rules/marketing-handoff.mdc` for Cursor and `AGENTS.md` for Codex.

## Rule text

```markdown
---
description: Queue a public marketing handoff for BringhurstDO Ops after user-visible work ships or reaches a demonstrable milestone.
alwaysApply: false
---
When a change in this repository is user-visible (a shipped feature, a demonstrable in-development capability or a public educational topic), offer to queue a marketing handoff. Do not queue one for refactors, fixes without user-visible effect, infrastructure, security work or anything the operator has not described publicly.

1. Write a temporary JSON file outside version control:
   {"version":2,"id":"<kebab-case, unique per release>","featureStatus":"shipped|in-development|exploring",
    "brand":"themela-health","topic":"<=100 chars","publicSummary":"<=1400 chars, plain public facts",
    "audience":"Outpatient clinicians","category":"product-improvement|education|announcement|founder-perspective",
    "suggestedAssets":["linkedin-post"],"claimRestrictions":["No quantified accuracy claims","No clinical outcome claims"],
    "approvalRequired":true}
2. Run: npm --prefix "C:\Users\aktwi\SyncApps\BringhurstDO_LLC" run ops:handoff -- <file>
3. Delete the temporary file. Report the command result.

Rules for the summary:
- Public facts only. No code, file names, logs, metrics, credentials, customer or patient data, internal notes, financial details or security findings.
- Match featureStatus. Unshipped work must say "building", "exploring", "refining", "in development" or "testing" in the summary.
- No accuracy, time-saving, outcome or availability claims. Examples must be fictional.
- If the command rejects the file, fix the stated field. Never retry with the same id after it is queued; a changed release gets a new id.
```

## What Ops does with it

`ops:handoff` validates the file with the same schema and public-copy rules as the Studio, refuses version 1, duplicate ids and repeated summaries, and writes `studio-intake/<id>.public.json` without overwriting. The file then appears under Product updates in the Studio. Weekly drafting and batch approval are the next Phase 9 steps.
