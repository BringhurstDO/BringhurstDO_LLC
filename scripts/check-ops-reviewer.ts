import assert from "node:assert/strict";
import {createHash} from "node:crypto";

import {createOpsAuthSessionValue,verifyOpsAuthSession,verifyOpsAuthSessionValue} from "../lib/ops/ops-auth-session";
import {authenticateOpsCredentials} from "../lib/ops/ops-credentials";
import {opsLoginRedirectTarget,renderOpsLoginPage,safeOpsNextPath} from "../lib/ops/ops-login";
import {resolveLinkedInConfig,MANAGER_ACCOUNTS,REVIEWER_MANAGER_ACCOUNT} from "../lib/ops/linkedin-config";
import {
  REVIEWER_LINKEDIN_ACCOUNT_ID,
  opsRoleFromHeaders,
  reviewerCredentials,
  reviewerPathAllowed,
} from "../lib/ops/ops-reviewer";

process.env.OPS_SOCIAL_TOKEN_SECRET="reviewer-session-secret";
process.env.OPS_REVIEWER_USERNAME="linkedin-reviewer";
process.env.OPS_REVIEWER_PASSWORD_SHA256=createHash("sha256").update("reviewer-fixture-pass").digest("hex");

const creds=reviewerCredentials();
assert.equal(creds?.username,"linkedin-reviewer");
assert.equal(opsRoleFromHeaders(new Headers({"x-ops-role":"reviewer"})),"reviewer");
assert.equal(opsRoleFromHeaders(new Headers()),"operator");
assert.equal(reviewerPathAllowed("/ops/accounts"),true);
assert.equal(reviewerPathAllowed("/ops/login"),true);
assert.equal(reviewerPathAllowed("/ops/api/social/linkedin/manager"),true);
assert.equal(reviewerPathAllowed("/ops/content"),false);
assert.equal(safeOpsNextPath("/ops/accounts"),"/ops/accounts");
assert.equal(safeOpsNextPath("/ops-not"),"/ops/accounts#linkedin");
assert.equal(safeOpsNextPath("https://evil.example/ops"),"/ops/accounts#linkedin");
assert.equal(safeOpsNextPath("//evil.example"),"/ops/accounts#linkedin");
assert.equal(safeOpsNextPath("/ops/login"),"/ops/accounts#linkedin");
assert.equal(opsLoginRedirectTarget("/ops/accounts"),"/ops/accounts#linkedin");
assert.match(renderOpsLoginPage({next:"/ops/accounts"}),/name="username"/);
assert.equal(reviewerPathAllowed("/ops/api/social/linkedin/publish"),false);
assert.equal(reviewerPathAllowed("/ops/api/persistence/packages"),false);

async function check(){
  process.env.OPS_SOCIAL_TOKEN_SECRET="reviewer-session-secret";
  process.env.OPS_BASIC_AUTH_USERNAME="office@bringhurstdo.com";
  process.env.OPS_BASIC_AUTH_PASSWORD_SHA256=createHash("sha256").update("operator-fixture-pass").digest("hex");
  assert.equal(await authenticateOpsCredentials("linkedin-reviewer","reviewer-fixture-pass"),"reviewer");
  assert.equal(await authenticateOpsCredentials("office@bringhurstdo.com","operator-fixture-pass"),"operator");
  assert.equal(await authenticateOpsCredentials("linkedin-reviewer","operator-fixture-pass"),null);
  assert.equal(await authenticateOpsCredentials("office@bringhurstdo.com","reviewer-fixture-pass"),null);
  const session=await createOpsAuthSessionValue("reviewer");
  assert(session);
  const verified=await verifyOpsAuthSession(session);
  assert.equal(verified.ok,true);
  if(verified.ok)assert.equal(verified.role,"reviewer");
  assert.equal(await verifyOpsAuthSessionValue(session),true);
  assert.equal((await verifyOpsAuthSession("1.2.3")).ok,false);

  assert.equal(MANAGER_ACCOUNTS.length,3);
  assert.equal(REVIEWER_MANAGER_ACCOUNT.accountId,REVIEWER_LINKEDIN_ACCOUNT_ID);
  process.env.OPS_LINKEDIN_ENABLED="true";
  process.env.OPS_STORAGE_MODE="database";
  process.env.DATABASE_URL="postgres://example.invalid/db";
  process.env.OPS_LINKEDIN_MANAGER_ENABLED="true";
  process.env.LINKEDIN_MANAGER_CLIENT_ID="manager-client";
  process.env.LINKEDIN_MANAGER_CLIENT_SECRET="manager-secret";
  process.env.LINKEDIN_MANAGER_REDIRECT_URI="https://www.bringhurstdo.com/ops/api/social/linkedin/callback";
  const reviewer=resolveLinkedInConfig("reviewer");
  assert.equal(reviewer.ok,true);
  if(reviewer.ok){
    assert.deepEqual(reviewer.config.accounts.map(a=>a.accountId),[REVIEWER_LINKEDIN_ACCOUNT_ID]);
  }
  const operator=resolveLinkedInConfig("operator");
  assert.equal(operator.ok,true);
  if(operator.ok){
    assert.equal(operator.config.accounts.some(a=>a.accountId===REVIEWER_LINKEDIN_ACCOUNT_ID),false);
  }
  console.log("Reviewer sandbox checks passed for session role, path allowlist and LinkedIn account isolation.");
}
void check();
