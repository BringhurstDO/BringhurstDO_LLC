"use client";
import {useRouter} from "next/navigation";
import {useState} from "react";
import type {StudioResult} from "@/lib/ops/studio-metrics";
import {metricNames} from "@/lib/ops/studio-metric-values";
const labels=["Views","Impressions","Reach","Likes / reactions","Comments / replies","Shares / reposts","Saves","Quotes"];
const date=(value:string)=>new Date(value).toLocaleString("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
export function StudioPerformance({rows}:{rows:StudioResult[]|null}){
 const router=useRouter();
 const [copied,setCopied]=useState("");
 const reporting=rows?.filter(r=>r.reported)??[];
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 async function refresh(){
   setBusy(true);setMessage("Reading Meta and X insights…");
   try{
     const response=await fetch("/ops/api/studio/metrics",{method:"POST",headers:{"x-studio-action":"refresh-metrics"}});
     if(!response.ok)throw Error();
     const results:{updatedCount:number;candidateCount:number;errors:string[]}[]=await response.json();
     setMessage(results.map((r,i)=>(i?"X":"Meta")+" updated "+r.updatedCount+" of "+r.candidateCount+". "+r.errors.slice(0,2).join(" ")).join(" "));
     router.refresh();
   }catch{setMessage("Could not confirm refresh. Reload to check saved results.")}
   finally{setBusy(false)}
 }
 return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div><small className="font-semibold tracking-widest text-teal-800">THEMELA HEALTH</small>
    <h2 className="text-xl font-semibold">Marketing Studio performance</h2></div>
    <button className="rounded-lg bg-teal-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} onClick={refresh}>Refresh Studio metrics</button>
   </div>
   <p className="my-2 text-sm text-slate-600">Latest 100 Studio posts. Refresh checks Meta and X for 28 days. Themela reports visits and completed pilot signups separately. Times Eastern.</p>
   {rows?.length?<div className="my-4 rounded-lg bg-teal-50 p-4">
    <strong>Website results · {reporting.length} of {rows.length} posts reporting</strong>
    {reporting.length?<p>{reporting.reduce((n,r)=>n+(r.visits??0),0)} visits · {reporting.reduce((n,r)=>n+(r.signups??0),0)} pilot signups</p>:
      <p className="text-sm">Waiting for the first Themela report. Untagged visits cannot be attributed retroactively.</p>}
   </div>:null}
   <p role="status" className="text-sm font-semibold">{message}</p>
   {!rows?<p>Studio data unavailable.</p>:!rows.length?<p>No published Studio posts yet.</p>:
    <div className="mt-4 grid gap-3 lg:grid-cols-2">{rows.map((r,i)=><article key={i} className="min-w-0 rounded-xl border border-slate-200 p-4">
     <div className="flex flex-wrap justify-between gap-1 text-sm"><strong className="capitalize">{r.channel} · {r.file}</strong>
     <span>{date(r.published)}</span></div>
     <p className="my-3 line-clamp-2 break-words text-sm text-slate-700">{r.title}</p>
     <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{metricNames.map((key,j)=>r.values[key]!==undefined&&<div key={key}>
       <dt className="text-xs text-slate-600">{labels[j]}</dt><dd className="text-xl font-semibold tabular-nums">{r.values[key]?.toLocaleString("en-US")}</dd>
     </div>)}</dl>
     <div className="mt-3 border-t border-slate-200 pt-3 text-sm">
       {r.reported?<><strong>{r.visits} visits · {r.signups} pilot signups</strong><br/><small>Reported {date(r.reported)}</small></>:
         <span>{r.included?"Waiting for Themela":"Original caption had no tracking link"}</span>}
       <details className="mt-1"><summary className="cursor-pointer text-teal-800">Post tracking link</summary>
        <p className="break-all py-2">{r.link}</p>
        <button type="button" className="font-semibold underline" onClick={async()=>{
          try{await navigator.clipboard.writeText(r.link);setCopied(r.link)}catch{setMessage("Select and copy the link above.")}
        }}>{copied===r.link?"Copied":"Copy link"}</button>
       </details>
     </div>
     <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
       <span>{r.captured?"Measured "+date(r.captured):r.channel.includes("linkedin")?"LinkedIn · manual analytics":"No measurements yet"}</span>
       {r.url?.startsWith("https://")&&<a className="font-semibold text-teal-800 underline" href={r.url} target="_blank" rel="noreferrer">View post</a>}
     </div>
    </article>)}</div>}
 </section>;
}
