"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {intents} from "@/lib/ops/studio-five";
import type {Batch,Receipt} from "@/lib/ops/studio-handoff";

const path="/ops/api/studio/handoff";
function Contents({batch}:{batch:Batch}){
  return <div className="grid gap-3">
    {batch.items.map(i=><article key={i.draft} className="rounded-lg border border-slate-200 bg-white p-4 text-slate-900">
      <strong>{intents[i.intent]} · {i.account}</strong>
      <p>{i.date} · {i.time} New York · {i.file}</p>
      {i.block&&<strong className="text-amber-900">Excluded · {i.block}</strong>}
      <p className="whitespace-pre-wrap">{i.body}</p>
      <small>Alt text · {i.alt}</small>
    </article>)}
  </div>;
}
export function StudioHandoff({proposal,disabled=false,refresh=0,calendar=false}:{
  proposal?:string;disabled?:boolean;refresh?:number;calendar?:boolean;
}){
  const [history,setHistory]=useState<Receipt[]>();
  const [batch,setBatch]=useState<Batch>();
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    let live=true;
    setBatch(undefined);setHistory(undefined);setStatus("");
    fetch(path,{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(data=>{if(live)setHistory(data)}).catch(()=>{if(live)setStatus("Could not verify the held queue. Reload before approving.")});
    return ()=>{live=false};
  },[proposal,refresh]);
  async function run(action:"preview"|"hold"|"withdraw",approval?:string){
    if(busy||disabled)return;
    setBusy(true);setStatus("");
    try{
      const r=action==="preview"?await fetch(path+"?digest="+proposal,{cache:"no-store"}):
        await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({action,approval,digest:action==="hold"?proposal:undefined})});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(action==="preview")setBatch(data);
      else{
        setBatch(undefined);setHistory(data);
        setStatus(action==="hold"?"Received by scheduler · Held only. Nothing scheduled.":"Handoff withdrawn.");
      }
    }catch{setBatch(undefined);setStatus("Unable to confirm. Reload and check the queue before retrying.")}
    finally{setBusy(false)}
  }
  const eligible=batch?.items.filter(i=>!i.block).length??0;
  const held=history?.some(r=>r.state==="Held"&&r.batch.digest===proposal);
  return <section id="studio-held" className="grid gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900">
    <strong>Themela · Scheduler handoff</strong>
    <p>Held for review only. Scheduling and publishing are locked. Account connections and release checks still require verification.</p>
    {!calendar&&<><Link className="underline" href="/ops/content/calendar#studio-held">View scheduler receipts</Link>
      {!proposal?<p>Open this week or next week to preview the handoff.</p>:
        !held&&<button disabled={disabled||busy||!history} onClick={()=>run("preview")}>Preview weekly approval</button>}</>}
    {batch&&batch.digest===proposal&&!disabled&&<div className="grid gap-3">
      <strong>Week of {batch.week} · Revision {batch.revision}</strong>
      <p>{eligible} eligible for hold · {batch.items.length-eligible} blocked · {batch.pending} undecided · {batch.revise} revisions · {batch.skip} skipped</p>
      <Contents batch={batch}/>
      {batch.pending>0&&<p>Decide every caption before approving. Only eligible Keep decisions will transfer.</p>}
      <button disabled={busy||!!batch.pending||!eligible} onClick={()=>run("hold",batch.approval)}>
        Approve {eligible} and send to scheduler on hold
      </button>
      <button disabled={busy} onClick={()=>setBatch(undefined)}>Close preview</button>
    </div>}
    <p role="status">{status}</p>
    {history?.length===0&&<p>No weekly handoffs received.</p>}
    {history?.map(r=><details className="rounded-lg bg-white p-3" key={r.batch.approval}>
      <summary className="cursor-pointer font-semibold">{r.state} · {r.batch.week} · {r.batch.items.length} captions · r{r.batch.revision}</summary>
      <p>Received {new Date(r.recorded).toLocaleString()} · Never scheduled</p>
      <Contents batch={r.batch}/>
      {r.state==="Held"&&<button className="rounded border p-2" disabled={disabled||busy} onClick={()=>run("withdraw",r.batch.approval)}>Withdraw handoff</button>}
    </details>)}
  </section>;
}
