# BringhurstDO Manager | Standard Tier application draft

## Company and product overview

BringhurstDO LLC develops software products including Themela Health. BringhurstDO Ops is our private marketing workspace. Our authorized team uses it to review public product announcements, select the correct company Page, and manage a publishing calendar for our own brands.

## Requested use case

We request Community Management API Standard Tier for organic Page management. An authorized administrator signs in with LinkedIn, selects an eligible Page and confirms the association in Ops. The operator reviews the caption, media, Page and time before authorizing publication. Our integration is designed to check Page access, publish the approved content, and record the resulting post identifier and link. If delivery is uncertain, the operator checks the Page before any further action.

We are requesting access for our own company Pages. This workflow does not manage advertising, collect leads, monitor members or manage comments. It does not require access to clinical records. Personal profile publishing is handled by a separate app.

## Permission rationale

- `rw_organization_admin` supports identifying eligible Pages and checking the operator's approved Page role.
- `w_organization_social` supports publishing operator-approved organic Page posts and media.
- `r_organization_social` supports checking known Page posts to verify the author and reconcile delivery.

Website https://www.bringhurstdo.com/  
Privacy policy https://www.bringhurstdo.com/privacy

## Internal preparation checklist

- Confirm business email, registered company details and the actual fields on the form.
- Confirm the Page association and live read-only role check. Mock tests alone do not establish these.
- Prepare isolated reviewer access with sample data and no production privileges. Provide credentials only through the approved secure review channel.
- Record a high-resolution, downloadable walkthrough of just the app and LinkedIn consent screens. Keep credentials, private records, other tabs and unrelated accounts out of view.
- Show the full Page authorization and selection flow. Show a synthetic public draft, destination, exact content and timing, explicit approval, real Page post and matching receipt. Arrange an authorized test-only route, destination and copy before creating any real post. Keep production automation disabled.
- Explain that comment display and commenter profile fields are outside this workflow. State any other unsupported functions explicitly.
- Verify the recording link from a reviewer session and compare every claim with the demonstrated workflow before submission.

[LinkedIn app review requirements](https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review)

## Follow-up form observed in the developer portal

LinkedIn confirmed the initial request and gave 21 days to complete the follow-up questionnaire. Return to BringhurstDO Manager > Products > Community Management API > Access request form. Keep the personalized questionnaire URL private.

Suggested selections for the operator to review

- New functionality using Community Management APIs.
- Direct Advertiser (only our own activity). This category describes who operates the Pages. The proposed posts are organic.
- Page management only. Use the product overview and Page workflow above for the two narrative fields.
- Direct Customer for the client count, B2B percentage and segment questions.
- Industry description — We operate this tool internally for our own software brands, including healthcare software for outpatient clinicians. We do not provide Page management services to external clients.

Confirm the exact registered legal name, alternate names, registered address, customer geography and whether any other app under the same Page has Standard access. The public privacy policy at https://www.bringhurstdo.com/privacy was updated on 2026-12-31 to cover BringhurstDO Manager, Company Page identifiers, publication receipts, and deletion on LinkedIn request. Disconnect still does not by itself delete receipts. Check any claims about partnerships separately from merely using a platform API.

The questionnaire requires both a recording link and a product link with test login details. Never put passwords in this file.

Reviewer preview, after the env vars in [ops-linkedin-reviewer.md](ops-linkedin-reviewer.md) are set:

- Product: `https://www.bringhurstdo.com/ops/login?next=/ops/accounts`
- Username: `linkedin-reviewer`
- Password: the value generated for `OPS_REVIEWER_PASSWORD_SHA256`, never stored in git.
