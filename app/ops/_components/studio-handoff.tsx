"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {Offer,Delivery} from "@/lib/ops/studio-delivery";
import type {Receipt} from "@/lib/ops/studio-handoff";
import {intents} from "@/lib/ops/studio-five";

const path="/ops/api/studio/delivery";
function Summary({item:i}:{item:Offer}){
 return <div className="rounded-lg bg-white p-3 text-slate-900">
   <strong>{intents[i.intent]} · {i.account}</strong>
   <p>{i.date} · {i.time} New York · {i.file}</p>
   {i.block&&<strong className="text-amber-900">{i.block}</strong>}
   <p className="whitespace-pre-wrap">{i.body}</p>
 </div>;
}
export function StudioHandoff({proposal,disabled=false,refresh=0,calendar=false,single}:{
 proposal?:string;disabled?:boolean;refresh?:number;calendar?:boolean;single?:{draft:string;version:number;body:string};
}){
 const [jobs,setJobs]=useState<Delivery[]>([]);
 const [old,setOld]=useState<Receipt[]>([]);
 const [choices,setChoices]=useState<Offer[]>();
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [reload,setReload]=useState(0);
 const singleId=single?.draft;
 useEffect(()=>{
   let live=true;
   setChoices(undefined);
   async function read(url:string){
     const response=await fetch(url,{cache:"no-store"});
     if(!response.ok)throw Error();
     return response.json();
   }
   if(!singleId){
     read(path).then(data=>{if(live)setJobs(data)}).catch(()=>{if(live)setMessage("Refresh to check scheduled posts.")});
     if(calendar)read("/ops/api/studio/handoff").then(data=>{if(live)setOld(data)}).catch(()=>{if(live)setMessage("Prior receipts unavailable.")});
   }
   if(proposal&&!disabled)read(path+"?digest="+proposal).then(data=>{if(live)setChoices(data)})
     .catch(()=>{if(live)setMessage("Could not verify this proposal. Reload before sending.")});
   return ()=>{live=false};
 },[proposal,refresh,calendar,singleId,disabled,reload]);
 async function submit(items:Offer[],cancel?:string){
   if(disabled||busy)return;
   setBusy(true);setMessage("");
   try{
     const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify(cancel?{action:"cancel",token:cancel}:{action:"schedule-and-publish",digest:proposal,tokens:items.map(i=>i.token)})});
     if(!response.ok)throw Error();
     const data:Delivery[]=await response.json();
     setJobs(data);
     if(!cancel&&!items.every(i=>data.some(j=>j.item.token===i.token&&j.state==="Scheduled")))throw Error();
     setMessage(cancel?"Schedule cancelled.":items.length+" scheduled for automatic publication.");
     window.dispatchEvent(new Event("studio-calendar-updated"));
   }catch{setMessage("Could not confirm. Check the calendar and refresh before retrying.")}
   finally{setBusy(false);setChoices(undefined);setReload(n=>n+1)}
 }
 useEffect(()=>{
   const update=()=>setReload(n=>n+1);
   window.addEventListener("studio-calendar-updated",update);
   return ()=>window.removeEventListener("studio-calendar-updated",update);
 },[]);
 const current=choices?.filter(i=>i.digest===proposal&&(!single||i.draft===single.draft&&i.version===single.version&&i.body===single.body));
 const ready=current?.filter(i=>!i.block)??[];
 const send=<button type="button" className="rounded-lg bg-teal-900 px-4 py-2 font-semibold text-white disabled:opacity-60"
   disabled={busy||disabled||!ready.length} onClick={()=>submit(ready)}>
   {busy?"Checking…":single?"Send to scheduler":"Send "+ready.length+" eligible posts to scheduler"}
 </button>;
 return <section id={calendar?"studio-held":undefined} className="grid gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900">
   <strong>{calendar?"Themela publishing calendar":single?"Kept · Publication approval":"Weekly publishing"}</strong>
   {!calendar&&<Link className="underline" href="/ops/content/calendar#studio-held">View publishing calendar</Link>}
   {proposal&&!disabled&&<>
     <p>Sending authorizes automatic publication at the displayed New York time. No further approval is required.</p>
     {!choices&&!message&&<p>Checking accounts and times…</p>}
     {single?<>{current?.map(i=><Summary key={i.token} item={i}/>)}{choices&&!current?.length&&<p>Reload to verify this saved caption.</p>}{send}</>:
       <details><summary className="cursor-pointer font-semibold">Review kept posts · {ready.length} eligible</summary>
       <p>Only the eligible posts below will be sent. Blocked, skipped and undecided captions and revision requests stay out.</p>
       {current?.map(i=><Summary key={i.token} item={i}/>)}{send}</details>}
   </>}
   {!proposal&&!calendar&&<p>Scheduling is available for this week and next week only.</p>}
   <p role="status">{message}</p>
   {!single&&jobs.length===0&&calendar&&<p>No Studio posts on this calendar.</p>}
   {!single&&jobs.map(({item,state})=><details key={item.token} className="bg-white p-3">
     <summary>{state} · {item.date} {item.time} ET · {intents[item.intent]} · {item.file}</summary>
     <Summary item={item}/>
     {["Scheduled","Missed window"].includes(state)&&<button disabled={busy||disabled} onClick={()=>submit([],item.token)}>Cancel schedule</button>}
     {state==="Check provider"&&<p>Check the destination before retrying. Delivery could not be confirmed.</p>}
   </details>)}
   {old.map(r=><details key={r.batch.approval}><summary>Previous hold · {r.batch.week} · {r.state} · Never scheduled</summary>
     {r.batch.items.map(i=><p key={i.draft}>{i.account} · {i.body}</p>)}</details>)}
 </section>;
}
