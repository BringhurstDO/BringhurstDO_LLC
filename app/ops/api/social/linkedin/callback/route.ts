import {linkedInScopes} from "@/lib/ops/linkedin-scopes";
import { NextResponse, type NextRequest } from "next/server";

import {
  exchangeCodeForToken,
  resolveAuthorUrn,
} from "@/lib/ops/linkedin-client";
import {
  configForLinkedInAccount,
  findLinkedInAccount,
  resolveLinkedInConfig,
} from "@/lib/ops/linkedin-config";
import {
  LINKEDIN_OAUTH_ACCOUNT_COOKIE,
  LINKEDIN_OAUTH_STATE_COOKIE,
  verifyOAuthState,
  oauthBinding,
} from "@/lib/ops/linkedin-oauth-state";
import {opsAuthSessionCookieName,verifyOpsAuthSession} from "@/lib/ops/ops-auth-session";
import {savePendingManager} from "@/lib/ops/linkedin-manager";
import { saveSocialConnection } from "@/lib/ops/social-connections-db";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

function accountsRedirect(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/ops/accounts", request.nextUrl.origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

function clearOAuthCookies(response: NextResponse) {
  for (const name of [
    LINKEDIN_OAUTH_STATE_COOKIE,
    LINKEDIN_OAUTH_ACCOUNT_COOKIE,
  ]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/ops",
      maxAge: 0,
    });
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function oauthTroubleshootingHint(errorCode: string) {
  const normalized = errorCode.trim().toLowerCase();

  if (
    normalized.includes("scope") ||
    normalized.includes("unauthorized") ||
    normalized.includes("access_denied")
  ) {
    return "Check LinkedIn app products/scopes (Community Management API for org pages) and page admin rights.";
  }

  return "Reconnect from /ops/accounts. If this repeats, verify LinkedIn app config and redirect URL.";
}

export async function GET(request: NextRequest) {
  const session = await verifyOpsAuthSession(
    request.cookies.get(opsAuthSessionCookieName())?.value,
  );
  const status = resolveLinkedInConfig(session.ok ? session.role : "operator");

  if (!status.ok) {
    return clearOAuthCookies(
      NextResponse.redirect(
        accountsRedirect(request, { linkedin_error: status.reason }),
      ),
    );
  }

  const { searchParams } = request.nextUrl;
  const cookieAccountId =
    request.cookies.get(LINKEDIN_OAUTH_ACCOUNT_COOKIE)?.value ?? "";
  const account = findLinkedInAccount(status.config,cookieAccountId);
  const code=searchParams.get("code");
  const app=account?configForLinkedInAccount(status.config,account):null;
  const state=searchParams.get("state");
  const cookieState=request.cookies.get(LINKEDIN_OAUTH_STATE_COOKIE)?.value??null;
  if(!account||!app||request.nextUrl.origin!==new URL(app.redirectUri).origin||
      !verifyOAuthState(state,cookieState,oauthBinding(account.accountId,app.clientId,app.redirectUri))){
    return clearOAuthCookies(NextResponse.redirect(accountsRedirect(request,{linkedin_error:"OAuth state validation failed. Reconnect."})));
  }
  if(account.oauthApp==="manager"&&!session.ok){
    return clearOAuthCookies(NextResponse.redirect(accountsRedirect(request,{linkedin_error:"Ops session expired; sign in and reconnect."})));
  }
  if(searchParams.has("error")){
    return clearOAuthCookies(NextResponse.redirect(accountsRedirect(request,{linkedin_error:"LinkedIn authorization was denied or unavailable.",linkedin_error_hint:oauthTroubleshootingHint("access_denied")})));
  }
  if (!code) {
    return clearOAuthCookies(
      NextResponse.redirect(
        accountsRedirect(request, {
          linkedin_error: "LinkedIn did not return an authorization code.",
        }),
      ),
    );
  }

  try {
    const token = await exchangeCodeForToken(app, code);
    if(account.oauthApp==="manager"){
      await savePendingManager(app,account,token);
      return clearOAuthCookies(NextResponse.redirect(accountsRedirect(request,{linkedin:"select-page",linkedin_account:account.accountId})));
    }
    const author = await resolveAuthorUrn(account, token.accessToken);

    await saveSocialConnection({
      accountId: account.accountId,
      accountLabel: author.label || account.label,
      accessToken: token.accessToken,
      authorType: author.authorType,
      authorUrn: author.authorUrn,
      expiresAt: token.expiresAt,
      platform: "LinkedIn",
      refreshToken: token.refreshToken,
      refreshTokenExpiresAt: token.refreshTokenExpiresAt,
      scopes: token.scope ? linkedInScopes([token.scope]) : account.scopes,
    });

    return clearOAuthCookies(
      NextResponse.redirect(
        accountsRedirect(request, {
          linkedin: "connected",
          linkedin_account: account.accountId,
        }),
      ),
    );
  } catch {
    const message =
      "LinkedIn connection failed. Check configuration, scopes and Page administrator rights.";
    const lower = message.toLowerCase();
    const hint =
      lower.includes("scope") ||
      lower.includes("forbidden") ||
      lower.includes("permission")
        ? "Likely LinkedIn product/scope permission issue for this account."
        : "Connection reached callback, but token/profile resolution failed.";
    return clearOAuthCookies(
      NextResponse.redirect(
        accountsRedirect(request, {
          linkedin_error: message,
          linkedin_error_account: account.accountId,
          linkedin_error_code: "callback_exchange_failed",
          linkedin_error_hint: hint,
        }),
      ),
    );
  }
}
