import { NextResponse, type NextRequest } from "next/server";

import {
  findLinkedInAccount,
  resolveLinkedInConfig,
} from "@/lib/ops/linkedin-config";
import {pendingId} from "@/lib/ops/linkedin-manager";
import { opsRoleFromHeaders, REVIEWER_LINKEDIN_ACCOUNT_ID } from "@/lib/ops/ops-reviewer";
import { deleteSocialConnection } from "@/lib/ops/social-connections-db";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

export async function POST(request: NextRequest) {
  if(request.headers.get("origin")!==request.nextUrl.origin)return jsonNoStore({error:"Same-origin request required."},403);
  const role = opsRoleFromHeaders(request.headers);
  const config = resolveLinkedInConfig(role);

  if (!config.ok) {
    return jsonNoStore({ error: config.reason }, 503);
  }

  let accountId = "";
  try {
    const body = (await request.json()) as { accountId?: unknown };
    accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";
  } catch {
    accountId = "";
  }

  if (!accountId) {
    return jsonNoStore({error:"Explicit account required."},400);
  }

  const account = findLinkedInAccount(config.config, accountId);

  if (!account) {
    return jsonNoStore({ error: `Unknown LinkedIn account: ${accountId}` }, 400);
  }
  if (role === "reviewer" && account.accountId !== REVIEWER_LINKEDIN_ACCOUNT_ID) {
    return jsonNoStore({ error: "Reviewer preview cannot change this account." }, 403);
  }

  try {
    await deleteSocialConnection("LinkedIn", account.accountId);
    if(account.oauthApp==="manager")await deleteSocialConnection("LinkedIn",pendingId(account.accountId));
    return jsonNoStore({ disconnected: true, accountId: account.accountId });
  } catch {
    const message = "Failed to disconnect LinkedIn.";
    return jsonNoStore({ error: message }, 502);
  }
}
