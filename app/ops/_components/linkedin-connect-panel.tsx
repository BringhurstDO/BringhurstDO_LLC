"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plug,
  RefreshCw,
  Share2,
  Unplug,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { OpsPanel, StatusPill } from "@/app/ops/_components/ops-ui";
import { opsFetch } from "@/app/ops/_components/ops-fetch";
import type {
  SocialConnectionPublicStatus,
  SocialConnectionsStatusResponse,
} from "@/lib/ops/types";

type LinkedInConnectPanelProps = {
  connectResult?: string;
  connectError?: string;
  connectErrorAccount?: string;
  connectErrorCode?: string;
  connectErrorHint?: string;
};

function formatDate(value: string | null) {
  if (!value) {
    return "—";
  }

  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return value;
  }

  return new Date(parsed).toLocaleString();
}

function AccountRow({
  account,
  busy,
  onDisconnect,
  onRefresh,
}: {
  account: SocialConnectionPublicStatus;
  busy: boolean;
  onDisconnect: (accountId: string) => void;
  onRefresh: () => void;
}) {
  const [pages,setPages]=useState<{urn:string;name:string;vanityName:string;role:string}[]>([]);
  const [selected,setSelected]=useState("");
  const [notice,setNotice]=useState("");
  const [working,setWorking]=useState(false);
  const [attempts,setAttempts]=useState<{attemptId:string;draftId:string;state:string;postId:string|null}[]>([]);
  async function checkReceipt(attemptId?:string){
    setWorking(true);setNotice("");
    try{
      const res=await opsFetch("/ops/api/social/linkedin/manager",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accountId:account.accountId,action:attemptId?"reconcile":"attempts",attemptId})});
      if(!res.ok)throw Error("Attempt verification unavailable.");
      const data=await res.json();
      if(attemptId)setNotice(data.receipt.message??`Provider state: ${data.receipt.state} · ${data.receipt.url}`);
      else {setAttempts(data.attempts);if(!data.attempts.length)setNotice("No Company Page attempts recorded.");}
    }catch{setNotice("Attempt verification unavailable. Do not retry uncertain publications.");}finally{setWorking(false);}
  }
  async function manage(action:"discover"|"select"|"test"){
    if(action==="select"&&!window.confirm(`Associate ${pages.find(p=>p.urn===selected)?.name} (${selected}) with ${account.configuredLabel}? Verify that the Page belongs to this brand.`))return;
    setWorking(true);setNotice("");
    try{
      const res=await opsFetch("/ops/api/social/linkedin/manager",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({accountId:account.accountId,action,urn:selected,confirm:action==="select"})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||"Verification failed.");
      if(action==="discover"){setPages(data.pages);setSelected("");setNotice(data.pages.length?"Choose the exact Company Page.":"No eligible Company Pages were returned.");}
      else {setNotice(`Verified ${data.page.name} · ${data.page.urn} · ${data.page.role}. No post was published.`);if(action==="select"){setPages([]);onRefresh();}}
    }catch(error){setNotice(error instanceof Error?error.message:"Page verification failed.");}
    finally{setWorking(false);}
  }
  const connected = account.connected;
  const expired = account.expired;
  const tone = connected ? "good" : expired ? "watch" : "neutral";
  const label = connected
    ? "Connected"
    : expired
      ? "Token expired"
      : "Not connected";

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {account.configuredLabel}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {account.configuredAuthorType === "member"
              ? "Personal profile (member)"
              : "Company page (organization)"}{" "}
            · <span className="font-mono">{account.accountId}</span>
          </p>
        </div>
        <StatusPill tone={tone}>{label}</StatusPill>
      </div>

      {connected || expired ? (
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Author id</dt>
            <dd className="mt-0.5 font-mono text-slate-700">
              {account.authorIdMasked ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Token expires</dt>
            <dd className="mt-0.5 text-slate-700">
              {formatDate(account.expiresAt)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Scopes</dt>
            <dd className="mt-0.5 font-mono text-slate-700">
              {account.scopes.length ? account.scopes.join(" ") : "—"}
            </dd>
          </div>
        </dl>
      ) : null}

      {account.manager && <div className="mt-3 space-y-2 text-xs">
        <p>BringhurstDO Manager · {account.publishingEnabled?"Production publishing enabled":"Development/test access — publishing locked"}</p>
        {account.organizationUrn && <p>Verified Page: <strong>{account.accountLabel}</strong> · <span className="font-mono">{account.organizationUrn}</span></p>}
        {account.connectionIssue && <p className="text-amber-800">{account.connectionIssue}</p>}
        {account.missingScopes?.length ? <p className="text-amber-800">Missing permissions: {account.missingScopes.join(", ")}</p>:null}
        {account.expiresSoon && <p className="text-amber-800">Authorization expires within 14 days. Reauthorize before scheduling.</p>}
        {account.pendingSelection&&<button disabled={working} className="rounded border px-3 py-2" onClick={()=>void manage("discover")}>Discover eligible Pages</button>}
        {!!pages.length&&<div className="flex flex-col gap-2">
          <label>Choose Page for {account.configuredLabel}
            <select className="block w-full rounded border bg-white p-2" value={selected} onChange={e=>setSelected(e.target.value)}>
              <option value="">Select a Page</option>
              {pages.map(p=><option key={p.urn} value={p.urn}>{p.name} ({p.vanityName||p.urn}) · {p.role}</option>)}
            </select>
          </label>
          <button className="rounded border bg-white px-3 py-2" disabled={!selected||working} onClick={()=>void manage("select")}>Verify and associate selected Page</button>
        </div>}
        {connected&&<button disabled={working} className="rounded border px-3 py-2" onClick={()=>void manage("test")}>Test connectivity (read only)</button>}
        <button disabled={working} className="rounded border px-3 py-2" onClick={()=>void checkReceipt()}>View publication attempts</button>
        {attempts.map(a=><div key={a.attemptId} className="flex flex-wrap items-center gap-2"><span>{a.draftId} · {a.state==="sending"?"Sending / check provider":a.state}</span>
          <button disabled={working} className="rounded border px-2 py-1" onClick={()=>void checkReceipt(a.attemptId)}>Check receipt</button>
          {a.postId&&<a className="underline" href={"https://www.linkedin.com/feed/update/"+encodeURIComponent(a.postId)} target="_blank" rel="noreferrer">View post</a>}
        </div>)}
        {notice&&<p role="status">{notice}</p>}
      </div>}
      <div className="mt-3 flex flex-wrap gap-2">
        {/* Full-page navigation: OAuth requires a top-level redirect. */}
        <a
          href={`/ops/api/social/linkedin/connect?account=${encodeURIComponent(
            account.accountId,
          )}`}
          className="inline-flex h-8 items-center gap-2 rounded-md bg-[#0a66c2] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0954a0]"
        >
          <Plug className="h-3.5 w-3.5" aria-hidden />
          {connected || expired ? "Reauthorize" : "Connect"}
        </a>
        {connected || expired || account.pendingSelection || account.connectionIssue ? (
          <button
            type="button"
            onClick={() => onDisconnect(account.accountId)}
            disabled={busy}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 transition-colors hover:bg-white disabled:opacity-50"
          >
            <Unplug className="h-3.5 w-3.5" aria-hidden />
            Disconnect
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function LinkedInConnectPanel({
  connectResult,
  connectError,
  connectErrorAccount,
  connectErrorCode,
  connectErrorHint,
}: LinkedInConnectPanelProps) {
  const [status, setStatus] = useState<SocialConnectionsStatusResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setActionError(null);

    try {
      const response = await opsFetch("/ops/api/social/linkedin/status");
      const data = (await response.json()) as SocialConnectionsStatusResponse;
      setStatus(data);
    } catch {
      setActionError("Could not load LinkedIn connection status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleDisconnect = useCallback(
    async (accountId: string) => {
      setBusy(true);
      setActionError(null);

      try {
        const response = await opsFetch("/ops/api/social/linkedin/disconnect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId }),
        });

        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error ?? "Disconnect failed.");
        }

        await loadStatus();
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : "Disconnect failed.",
        );
      } finally {
        setBusy(false);
      }
    },
    [loadStatus],
  );

  const configured = status?.configured ?? false;
  const accounts = status?.accounts ?? [];
  const connectedCount = accounts.filter((account) => account.connected).length;

  return (
    <details className="connectionCard" data-network="linkedin" open={Boolean(connectResult || connectError || actionError)}>
      <summary>
        <b aria-hidden>in</b>
        <strong>LinkedIn</strong>
        <span data-attention={Boolean(actionError || connectError || (!loading && !configured))}>{loading ? "Checking…" : actionError || connectError ? "Needs attention" : !status ? "Status unavailable" : !configured ? "Setup required" :
          `${accounts.filter(a=>a.connected).length} of ${accounts.length} connected`}</span>
      </summary>
    <OpsPanel
      title="LinkedIn publishing"
      eyebrow="Approved integration"
      actions={
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0a66c2]">
          <Share2 className="h-4 w-4" aria-hidden />
          {connectedCount}/{accounts.length || 0} connected
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        {connectResult === "select-page" && <p className="rounded border border-blue-200 bg-blue-50 p-3 text-sm">Authorization received. Discover eligible Pages and explicitly associate the intended brand before scheduling.</p>}
        {connectResult === "connected" ? (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            LinkedIn account connected. Tokens are stored server-side only.
          </div>
        ) : null}

        {connectError ? (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p>{connectError}</p>
              {connectErrorAccount || connectErrorCode || connectErrorHint ? (
                <dl className="mt-2 grid gap-1 text-xs text-red-900">
                  {connectErrorAccount ? (
                    <div>
                      <dt className="inline font-semibold">Account: </dt>
                      <dd className="inline font-mono">{connectErrorAccount}</dd>
                    </div>
                  ) : null}
                  {connectErrorCode ? (
                    <div>
                      <dt className="inline font-semibold">OAuth code: </dt>
                      <dd className="inline font-mono">{connectErrorCode}</dd>
                    </div>
                  ) : null}
                  {connectErrorHint ? (
                    <div>
                      <dt className="inline font-semibold">Hint: </dt>
                      <dd className="inline">{connectErrorHint}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>
          </div>
        ) : null}

        {actionError ? (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {actionError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <StatusPill tone={configured ? "good" : "blocked"}>
            {configured ? "Configured" : "Not configured"}
          </StatusPill>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            Manual approval required per post
          </span>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={busy}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-white disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading status…</p>
        ) : null}

        {!loading && status?.disabledReason ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-6 text-slate-700">
            <p className="font-semibold text-slate-900">Integration not ready</p>
            <p className="mt-1">{status.disabledReason}</p>
          </div>
        ) : null}

        {!loading && configured && accounts.length > 0 ? (
          <div className="grid gap-3">
            {accounts.map((account) => (
              <AccountRow
                key={account.accountId}
                account={account}
                busy={busy}
                onDisconnect={(id) => void handleDisconnect(id)}
                onRefresh={()=>void loadStatus()}
              />
            ))}
          </div>
        ) : null}

        {!accounts.some(a=>a.manager)&&<p className="text-xs text-amber-800">BringhurstDO Manager is not configured. Set its separate server-only OAuth configuration before connecting Company Pages.</p>}
        <p className="text-xs leading-5 text-slate-500">
          The personal profile retains its existing integration. Company Pages require a verified organization and explicit schedule authorization. Tokens remain server-side; company resharing is not enabled.
        </p>
      </div>
    </OpsPanel>
    </details>
  );
}
