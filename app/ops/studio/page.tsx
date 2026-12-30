import {HostedStudio} from "../_components/hosted-studio";
import {listPackages,openRequests} from "@/lib/ops/hosted-store";
import {claimDue} from "@/lib/ops/studio-health";
import {resolveFive} from "@/lib/ops/studio-five";
import {receipts} from "@/lib/ops/studio-pickup";
import {inventory} from "@/lib/ops/studio-drop";
import {opsDashboardData} from "@/lib/ops/mock-data";
import { notFound } from "next/navigation";
import { StudioInbox } from "../_components/studio-inbox";
import { scanHandoffs } from "@/lib/ops/studio-intake";

export const dynamic="force-dynamic";

export default async function StudioPage(){
  if(process.env.VERCEL_ENV==="production"){
    const data=await Promise.all([listPackages(),openRequests()]).catch(()=>null);
    return data?<HostedStudio packages={data[0]} initialRequests={data[1]} now={Date.now()}/>:<p role="alert">Private draft storage unavailable. Review is locked.</p>;
  }
  if(process.env.NODE_ENV !== "development") notFound();
  const incoming=await inventory().catch(()=>null);
  const active=incoming?.filter(p=>!incoming.some(q=>q.id===p.id&&q.revision>p.revision))??[];
  const stale=active.filter(p=>claimDue(p.received,Date.now()));
  const results=await receipts();
  const matches=resolveFive(opsDashboardData.publicationTargets,opsDashboardData.accountRegistry);
  const targets=opsDashboardData.publicationTargets.filter(t=>t.projectId==="syncsoap"||t.accountId==="account-founder-linkedin");
  return <>
    <details className="mx-auto max-w-5xl p-4">
      <summary>Themela destinations · Live delivery blocked</summary>
      <p>Local registry only. Verify the provider identity, permissions and current website for each destination.</p>
      {targets.map(t=><p key={t.id}>{t.platform} · {t.accountName} · {t.publicHandle} · {t.postingMode} · {t.defaultDestinationUrl}</p>)}
    </details>
    {!!incoming?.length&&<details className="mx-auto max-w-5xl p-4" open={stale.length>0}>
      <summary>Library health · {active.length} current · {incoming.length-active.length} superseded · {stale.length} due for claim review</summary>
      <p>Review product claims and release status monthly. Age is measured from local receipt. Newer revisions replace prior approvals in active review.</p>
      {stale.map(p=><p key={p.digest}>{p.id} · r{p.revision} · Verify current claims with Studio</p>)}
      <p>Save private edits in the panel below. Media and test decisions have a separate local recovery drill.</p>
    </details>}
    {!incoming&&<p role="alert">Check the local package directory. Automatic pickup is unavailable.</p>}
    {!!results.length&&<details className="mx-auto max-w-5xl p-4" open={results.some(r=>r.status==="rejected")}>
      <summary>Studio pickup · {results.length} results</summary>
      {results.map((r,i)=><p key={i}>{r.file} · {r.status} {r.reason}</p>)}
    </details>}
    <StudioInbox matches={matches} incoming={incoming?.map(({digest,id,revision})=>({digest,id,revision}))} intake={await scanHandoffs()}/></>;
}
