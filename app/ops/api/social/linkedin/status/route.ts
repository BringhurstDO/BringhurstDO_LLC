import { NextResponse } from "next/server";

import {pendingId,validateManagerRecord,missingManagerScopes,managerBinding} from "@/lib/ops/linkedin-manager";
import {configForLinkedInAccount, managerPublishingEnabled, resolveLinkedInConfig } from "@/lib/ops/linkedin-config";
import { opsRoleFromHeaders } from "@/lib/ops/ops-reviewer";
import {
  loadSocialConnection,
  toPublicConnectionStatus,
} from "@/lib/ops/social-connections-db";
import type { SocialConnectionsStatusResponse } from "@/lib/ops/types";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

export async function GET(request: Request) {
  const role = opsRoleFromHeaders(request.headers);
  const config = resolveLinkedInConfig(role);

  if (!config.ok) {
    const response: SocialConnectionsStatusResponse = {
      accounts: [],
      configured: false,
      disabledReason: config.reason,
      oauthImplemented: true,
      platform: "LinkedIn",
    };
    return jsonNoStore(response);
  }

  try {
    const accounts = await Promise.all(
      config.config.accounts.map(async (account) => {
        const record = await loadSocialConnection("LinkedIn", account.accountId);
        const base=toPublicConnectionStatus(
          "LinkedIn",
          account,
          true,
          null,
          record,
        );
        if(account.oauthApp!=="manager")return base;
        const pending=await loadSocialConnection("LinkedIn",pendingId(account.accountId));
        let connectionIssue:string|undefined;
        if(record)try{validateManagerRecord(configForLinkedInAccount(config.config,account),account,record);}catch{connectionIssue="Reconnect and verify Page identity and permissions.";}
        return {...base,manager:true,connected:base.connected&&!connectionIssue,
          organizationUrn:record?.linkedinAppFingerprint?record.authorUrn:undefined,
          organizationBinding:record?.linkedinAppFingerprint&&!connectionIssue?managerBinding(record):undefined,
          pendingSelection:!!pending&&Date.now()-Date.parse(pending.connectedAt)<600000,
          missingScopes:record?missingManagerScopes(record.scopes,account):[],
          expiresSoon:!!record&&Date.parse(record.expiresAt)-Date.now()<14*86400000,
          publishingEnabled:managerPublishingEnabled()&&role!=="reviewer",connectionIssue};
      }),
    );

    const response: SocialConnectionsStatusResponse = {
      accounts,
      configured: true,
      disabledReason: null,
      oauthImplemented: true,
      platform: "LinkedIn",
    };
    return jsonNoStore(response);
  } catch {
    const message = "Failed to load LinkedIn status.";
    const response: SocialConnectionsStatusResponse = {
      accounts: [],
      configured: true,
      disabledReason: message,
      oauthImplemented: true,
      platform: "LinkedIn",
    };
    return jsonNoStore(response);
  }
}
