# BringhurstDO Manager — Company Page integration

## Production rollout on 2026-12-31

Migration 0005 ran in a production transaction. The rollout verified both
tables and the unique index with Company Page publishing disabled. The
temporary migration step was removed from subsequent builds. The production
callback and Blob hostname were checked in Vercel. LinkedIn consent, Page
association and read-only connectivity still require operator verification
at https://www.bringhurstdo.com/ops/accounts#linkedin. Keep publishing off
during Development Tier testing.

## Operator setup

The personal integration remains on the existing `LINKEDIN_CLIENT_ID`,
`LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`, `LINKEDIN_API_VERSION` and
member entry in `LINKEDIN_ACCOUNTS`. Never replace those values with the
Manager application credentials. Legacy organization entries do not authorize
posting; they retain their historical account IDs and must be independently
connected through Manager.

In LinkedIn Developer Portal, select **BringhurstDO Manager**, Auth tab, add
these exact authorized redirect URLs (no trailing slash):

- Development: `https://localhost:3002/ops/api/social/linkedin/callback`.
  The repo uses port 3002. Start local Next with HTTPS (for example,
  `npm run dev -- --experimental-https`), trust the local development
  certificate, and open the exact localhost origin; LinkedIn documents HTTPS.
  Portal acceptance and a real callback still need operator verification.
- Production: `https://www.bringhurstdo.com/ops/api/social/linkedin/callback`.
  This is the canonical callback in the original Phase 7A documentation.
  Confirm the existing deployment uses this exact origin before deployment.

The two apps may have the same callback path. Signed state binds the selected
Ops account to the OAuth client ID, exact redirect URI, nonce and expiry before
code exchange; the Manager callback also requires the established Ops session.

Configure the Manager app's **server-only** values in an untracked local
`.env.local` for a dedicated nonproduction database, or the hosting provider's
encrypted environment configuration after approval. Never paste the secret into
chat, source, a Studio package, client props or `NEXT_PUBLIC_*`. Do not rotate
the existing `OPS_SOCIAL_TOKEN_SECRET` unintentionally (it encrypts already
stored personal tokens).

| Environment variable | Value / purpose |
| --- | --- |
| OPS_LINKEDIN_ENABLED | Existing master switch; true for enabled OAuth |
| OPS_LINKEDIN_MANAGER_ENABLED | true only when ready for Company Page OAuth |
| LINKEDIN_MANAGER_CLIENT_ID | BringhurstDO Manager Client ID |
| LINKEDIN_MANAGER_CLIENT_SECRET | BringhurstDO Manager Client Secret |
| LINKEDIN_MANAGER_REDIRECT_URI | One exact URL above, matched to environment |
| LINKEDIN_MANAGER_API_VERSION | 202609 (separate from existing personal version; confirm supported version prior to launch) |
| LINKEDIN_MANAGER_ACCESS_TIER | development until LinkedIn explicitly grants Standard |
| OPS_LINKEDIN_MANAGER_PUBLISH_ENABLED | false until operator approves Standard Tier operation |
| LINKEDIN_MANAGER_MEDIA_HOST | Exact hostname of the existing approved public Ops Blob store; no wildcard or URL path |
| OPS_SOCIAL_TOKEN_SECRET | Existing encryption/state secret, server-only |
| OPS_STORAGE_MODE | database |
| DATABASE_URL | Dedicated nonproduction DB for local verification; production value only after approved migration |
| OPS_BASIC_AUTH_USERNAME / OPS_BASIC_AUTH_PASSWORD_SHA256 | Existing authenticated Ops access |
| OPS_AUTOPUBLISH_ENABLED / OPS_AUTOPUBLISH_TIMEZONE / CRON_SECRET | Existing scheduler gate; America/New_York; leave scheduler disabled during setup |
| OPS_PUBLIC_ORIGIN | Existing canonical public origin used for first-party media |

After verifying against a dedicated test database, apply
`db/migrations/0005_ops_linkedin_manager.sql` via the existing migration runner
only with the operator's explicit migration/deployment decision. It adds
a partial unique organization index and schedule/attempt tables; it does not
delete accounts, content packages, review decisions, existing publish logs or
personal tokens.

Open authenticated `/ops/accounts`: choose the intended brand, Connect,
authorize with the actual eligible LinkedIn member, Discover eligible Pages,
inspect Page name, vanity name, role and URN, then explicitly confirm
association. Page mappings are independent; a Page cannot be assigned to two
Manager accounts and a different identity requires explicit disconnect first.
Use **Test connectivity (read only)**. There is no post call in this operation.
Disconnect removes the local encrypted connection and pending selection;
revocation of the app's LinkedIn authorization itself is available from the
member's LinkedIn settings. A fresh OAuth association invalidates old
schedule bindings even if the same Page is chosen. A pending selection is
usable for ten minutes. The public Account panel reports scopes, expiration
and a warning during the final 14 days.

| Destination | Stable Ops account ID |
| --- | --- |
| BringhurstDO LLC | account-bringhurstdo-linkedin |
| Themela Health (formerly SyncSOAP) | account-syncsoap-linkedin |
| SyncSafety | account-syncsafety-linkedin |
| Personal profile (existing integration) | account-founder-linkedin |

Company Pages request only `w_organization_social`, `r_organization_social`,
`rw_organization_admin`: write organic posts and upload media; read published
post receipts; enumerate and verify approved Page roles. Do not request member
posting, profile, follower, or feed scopes from Manager. Per LinkedIn docs,
ADMINISTRATOR and CONTENT_ADMIN may write organic posts; DSC-only roles are
not sufficient for organic publishing. Company media upload is conservatively
restricted to ADMINISTRATOR (media API docs specify ADMIN or DSC permission).
The discovery code currently accepts ordinary `urn:li:organization:<id>`
Pages. The legacy registry lists SyncSOAP/SyncSafety as showcase pages; verify
the provider actually returns an ordinary organization URN for each. A
`organizationBrand` or otherwise unsupported identity is blocked (not
silently substituted with the parent Page). Connection testing is read-only.

Refresh: LinkedIn issues 60-day access tokens; some approved Marketing
Developer Platform apps receive programmatic refresh tokens. Manager does not
store or use refresh tokens until eligibility has been separately established;
reauthorize before expiry. Existing personal refresh behavior is unchanged.
A callback must confirm the required granted scopes.

## Editorial and delivery

- Studio → Exchange → hosted Ops draft → independent destination caption
  review → explicit Send to scheduler remains unchanged. Creative feedback v2
  is not modified. Studio receives no social credentials or publishing rights.
- The Company LinkedIn offer now checks actual approved Page ACL, selected
  organization identity, scope, expiry, Manager client fingerprint,
  authorization generation and the Standard Tier switch. At send time and at
  dispatch, the existing Studio schedule token ties the exact caption, media
  SHA-256, alt text, revision, time and destination to the approval. Existing
  carousel alternatives remain on the explicit manual/release-hold path.
- For ordinary calendar drafts, choose the exact media in Company Page post
  media (text, single image/MP4, ordered multiple image URLs, or titled PDF);
  use only approved first-party media. Click Approve and schedule to save a
  separate server-side schedule fingerprint. Editing copy, assets, scheduled
  time, destination, approval status or reauthorizing changes the fingerprint.
  A preexisting legacy approval cannot trigger Manager publishing. Company
  publication is limited to the scheduled 15-minute slot: no catch-up.
- The older one-click publish and reshare routes cannot send Company posts.
  Personal publishing remains on the existing route and account. Company
  resharing would need a separate scheduled authorization workflow.
- Media validation checks type signatures and bounded size, strict approved
  media host and no redirects, exact byte hashes, input identity, ordered
  assets, required PDF title, image alternative text length, and media
  processing status. This does not fully parse video codecs/duration, GIF
  frame counts, image pixel dimensions or PDF page counts; LinkedIn may
  reject these formats and there is no fallback to text. No image or text
  auto-substitution. Multi-image/PDF require already hosted approved assets;
  PDF upload to Ops itself is not added. Conservative limits: 8 MiB/image,
  50 MiB MP4, 20 MiB PDF, 50 MiB combined multi-image.
- Every Company attempt reserves an immutable package/draft key in Postgres
  before the non-idempotent Posts API call. A failed/uncertain receipt,
  timeout, interruption, or duplicate never releases that key for automatic
  retry. Provider post IDs and URLs are recorded; the Account panel lists
  attempts and can query a **known** post URN via the read API, checking
  that author and post ID match (no publication). If there is no known ID,
  inspect the actual Page manually. The check does not automatically rewrite
  Studio or general calendar records after a lost write; manual recovery is
  required and resending is blocked. A duplicate Studio revision with the
  same stable package/draft identity is likewise blocked.

## API and tier findings (verified official documentation)

- [Community Management overview](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)
- [Increasing Access](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access):
  Development is for integration/testing, 500 app calls/24h, 100 per member/24h,
  no BATCH_GET, no social-action webhooks, and core use case integration within
  12 months of provisioning. Standard intended for live production, application
  approval discretionary. There is no per-format tier restriction identified
  in the documented organic Posts matrix; provider approval and roles still
  apply. Company live Posts calls remain disabled in Development Tier by design.
  A later explicitly authorized test-only workflow may be needed for LinkedIn's
  Standard Tier screencast; do not fake or misrepresent a real publication.
- [App review](https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review):
  approved commercial use by a registered legal organization, verified business
  email, organization, site/domain, Page super-admin verification, privacy
  policy and complete use case. Standard application in My Apps > Products:
  working integration, company/product/use-case overview, test credentials,
  high-quality downloadable screen recording demonstrating each use case.
  Narration recommended. Access is discretionary, not automatic.
- [OAuth authorization code flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow),
  [programmatic refresh](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens).
- [Organization ACL](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/organization-access-control-by-role),
  [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api),
  [Post schema](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/post-api-schema),
  [Images](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api),
  [MultiImage](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api),
  [Videos](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api),
  [Documents](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/documents-api):
  organic text, single image, 2–20 ordered images, native video and a document
  post are documented. Sponsored carousel object is not organic, and is not
  implemented. The PDF document post is the organic document carousel equivalent.
  API version headers and single-resource reads are used (no batch calls or
  webhooks). Other document types, video caption file upload, sponsored media,
  automatically generated PDFs and Studio multi-asset dispatch remain out of scope.

## Verification and remaining work

Run `npm run ops:check-linkedin-manager` (fake OAuth credentials, mocked API
responses and mocked Neon transport; no live calls). Also run existing
`check-autopublish-scheduling.ts`, `check-publishable-copy.ts`,
`check-hashtag-pipeline.ts`, `check-studio-delivery.ts`, `check-delivery.ts`,
`check-studio-held.ts`, `check-social-media-normalization.ts`,
and `check-media-upload.ts` through `node --conditions=react-server --import tsx scripts/<name>`.
Run `npx tsc --noEmit` and targeted lint. The migration and exact SQL statements were tested locally in an isolated,
throwaway PostgreSQL WASM instance. Verify again against a separate native
Postgres/Neon test database for network/concurrent client behavior, exercise UI and test actual OAuth /
Page role scope response without creating a post, then request Standard.
Actual provider media ingestion, posting, receipt retrieval and quota
behavior are not live-verified; do not claim otherwise. No real data or
production credentials were provided or inspected.

Future organization analytics: verified organization URN + isolated
connection + read permission support per-post readback; use organization-level
statistics through the existing reporting architecture after authorization and
review. Additional follower or other analytics scopes should only be requested
when implemented. No analytics polling or collection was activated.

### Local verification results (2026-12-31)

- PASS: Manager mock suite, including callback account/app/state/timestamp
  rejection, authenticated successful callback, encrypted pending storage,
  Page role discovery, explicit association, negative selection, read-only
  connectivity, expiry/missing grants, destination isolation, image/video/PDF
  client upload and text/single/multi/video/document Posts payloads, personal
  profile mock regression, scheduled Studio service with exact approved
  caption/media, changed-caption rejection and durable mock duplicate guard.
- PASS: existing autopublish scheduling, publishable copy, social metadata,
  Studio delivery/creative feedback v2, offline delivery, held review, social
  media normalization and upload policy scripts.
- PASS: isolated PostgreSQL WASM migration and actual SQL checks (idempotent migration, legacy records preserved, unique Page mapping, remap rejection, concurrent reservation, uncertain and historical duplicate protection). Reproduce with a temporary install of @electric-sql/pglite and PGLITE_MODULE=/path/to/dist/index.js node scripts/check-linkedin-manager-sql.mjs. No repository dependency added.
- PASS: TypeScript no-emit and targeted ESLint (three existing unused-variable
  warnings in content-package-builder; no lint errors).
- BLOCKED: production-format local Next build failed fetching the existing
  Geist, Geist Mono and Playfair Display Google Fonts from the restricted
  execution environment. No source/font substitution was made. The production build runs separately on Vercel.
