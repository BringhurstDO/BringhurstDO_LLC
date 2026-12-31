# LinkedIn reviewer preview

This login is for LinkedIn Community Management API review. It is not a second operator account.

## What the reviewer can do

- Sign in at `/ops/login`. Unauthenticated `/ops/accounts` redirects there so a cancelled browser prompt is not a blank page.
- Connect BringhurstDO Manager and select a Company Page they administer.
- Run the read-only connectivity check.
- Read the sample public caption on the Accounts page.

## What the reviewer cannot do

- Open production drafts, calendar, metrics, import, Studio, Meta, or X.
- Publish, reshare, or enable Company Page posting.
- Disconnect or inspect production LinkedIn accounts.

## Vercel environment

Set these on Production, then redeploy. Do not reuse the operator username.

- `OPS_REVIEWER_USERNAME`
- `OPS_REVIEWER_PASSWORD_SHA256` (SHA-256 hex of the reviewer password; generate with `node scripts/hash-ops-password.mjs`)

Keep `OPS_LINKEDIN_MANAGER_PUBLISH_ENABLED=false` until LinkedIn grants Standard Tier.

## Form text

Product: `https://www.bringhurstdo.com/ops/login?next=/ops/accounts`

Send the username and password through the LinkedIn form only. Rotate the password after review.
