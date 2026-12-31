"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {OPS_SCHEDULE_BUCKETS} from "@/lib/ops/platform-schedule-defaults";
import {zonedParts} from "@/lib/ops/studio-week";
import {canReschedule,retime,onCalendar,nextWindow} from "@/lib/ops/studio-delivery";
import type {Offer,Delivery,Slot} from "@/lib/ops/studio-delivery";
import type {Receipt} from "@/lib/ops/studio-handoff";
import {intents} from "@/lib/ops/studio-five";

const path="/ops/api/studio/delivery";
type Picker={slots?:Slot[];changeTime?:(slot:Slot)=>void};
function Summary({item:i,slots,changeTime}:{item:Offer}&Picker){
 const slot=slots?.find(s=>s.draft===i.draft);
 const {date,time}=slot??i;
 const overrideVersion=slot?.overrideVersion===i.version?i.version:undefined;
 const today=zonedParts(new Date().toISOString()).date;
 const editable=changeTime&&!["Scheduled","Published","Sending","Check provider","Missed window"].includes(i.block);
 return <div className="rounded-lg bg-white p-3 text-slate-900">
   <strong>{intents[i.intent]} · {i.account}</strong>
   {editable?<div className="my-3 grid min-w-0 gap-3" style={{gridTemplateColumns:"minmax(0,1fr)"}}>
     <label className="grid min-w-0 gap-1">Publish date<input className="block w-full min-w-0 rounded border p-2" style={{minWidth:0,width:"100%",boxSizing:"border-box"}} type="date" min={today} value={date}
       onChange={e=>changeTime({draft:i.draft,overrideVersion,date:e.target.value,time})}/></label>
     <label className="grid min-w-0 gap-1">Time (New York)<select className="block w-full min-w-0 rounded border p-2" style={{minWidth:0,width:"100%",boxSizing:"border-box"}} value={time}
       onChange={e=>changeTime({draft:i.draft,overrideVersion,date,time:e.target.value})}>
       {OPS_SCHEDULE_BUCKETS.map(b=><option key={b.id} value={b.localTime}>{b.localTime}</option>)}
     </select></label>
     <button type="button" onClick={()=>changeTime({draft:i.draft,overrideVersion,...nextWindow(Date.now())})}>Use next publishing window</button>
     <small>Monday through Saturday · {i.file}</small>
   </div>:<p>{i.date} · {i.time} New York · {i.file}</p>}
   {editable&&i.editorialHold&&<div className="my-3 grid gap-2 rounded-lg bg-amber-50 p-3 text-amber-950">
     <p>{i.editorialHold}</p>
     <label className="flex items-start gap-2">
       <input type="checkbox" className="mt-1" checked={!!overrideVersion}
         onChange={e=>changeTime({draft:i.draft,date,time,overrideVersion:e.target.checked?i.version:undefined})}/>
       <span><strong>Override editorial hold</strong><br/>I verified release availability, links and claims for this caption and media on {intents[i.intent]}.</span>
     </label>
     <small>Applies only to this version. Send to scheduler still required.</small>
   </div>}
   {!changeTime&&i.overrideVersion&&<p>Editorial override confirmed for this version.</p>}
   {i.block&&i.block!==i.accountIssue&&<strong className="block text-amber-900">{i.block}</strong>}
   {editable&&i.accountIssue&&<div className="my-2 rounded-lg bg-amber-50 p-3 text-amber-950">
     <p>{i.accountIssue==="No stored connection"?intents[i.intent]+" is not connected.":i.accountIssue}</p>
     <Link className="font-semibold underline" href={i.intent.endsWith("linkedin")?"/ops/accounts#linkedin":i.intent==="facebook"||i.intent==="instagram"?"/ops/accounts#meta":"/ops/accounts"} target="_blank" rel="noopener">Open account setup</Link>
   </div>}
   <p className="whitespace-pre-wrap">{i.body}</p>
 </div>;
}
function MovePost({item,disabled,save,cancel}:{cancel:()=>void;item:Offer;disabled:boolean;save:(date:string,time:string)=>Promise<string>}){
 const [open,setOpen]=useState(false);
 const [date,setDate]=useState(item.date);
 const [time,setTime]=useState(item.time);
 const [error,setError]=useState("");
 const same=date===item.date&&time===item.time;
 const issue=!date?"Choose a date.":same?"Choose a different date or time.":retime(item,{draft:item.draft,date,time},Date.now()).block;
 if(!open)return <><button className="movePost" type="button" disabled={disabled} onClick={()=>setOpen(true)}>Reschedule</button>
   <button type="button" disabled={disabled} onClick={cancel}>Cancel schedule</button></>;
 return <div className="grid min-w-0 gap-2 rounded-lg border p-2">
   <label>New date<input className="block min-w-0 w-full rounded border p-1" type="date" disabled={disabled}
     min={zonedParts(new Date().toISOString()).date} value={date} onChange={e=>{setDate(e.target.value);setError("")}}/></label>
   <label>New York time<select className="block w-full rounded border p-1" disabled={disabled} value={time}
     onChange={e=>{setTime(e.target.value);setError("")}}>
     {OPS_SCHEDULE_BUCKETS.map(b=><option key={b.id} value={b.localTime}>{b.localTime}</option>)}
   </select></label>
   <span role="status">{error||issue||("Publish automatically on "+date+" at "+time+" ET. Caption, media and account stay the same.")}</span>
   <button className="movePost" type="button" disabled={disabled||!!issue} onClick={async()=>{
     const problem=await save(date,time);
     setError(problem);
     if(!problem)setOpen(false);
   }}>Confirm reschedule</button>
   <button type="button" disabled={disabled} onClick={()=>{setDate(item.date);setTime(item.time);setError("");setOpen(false)}}>Discard changes</button>
 </div>;
}

export function StudioHandoff({onJobs,proposal,disabled=false,refresh=0,renderCalendar,single,slots,changeTime}:{
 onJobs?:(jobs:Delivery[])=>void;proposal?:string;disabled?:boolean;refresh?:number;renderCalendar?:(jobs:Delivery[]|undefined,controls:(job:Delivery)=>React.ReactNode)=>React.ReactNode;single?:{draft:string;version:number;body:string};
}&Picker){
 const calendar=Boolean(renderCalendar);
 const [loadFailed,setLoadFailed]=useState(false);
 const [jobs,setJobs]=useState<Delivery[]>();
 const [old,setOld]=useState<Receipt[]>([]);
 const [choices,setChoices]=useState<Offer[]>();
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [reload,setReload]=useState(0);
 const singleId=single?.draft;
 const selection=JSON.stringify(slots??[]);
 const [verified,setVerified]=useState("");
 const valid=!(slots??[]).some(s=>!s.date);
 const checking=verified!==selection;
 useEffect(()=>{
   let live=true;
   setVerified("");
   async function read(url:string){
     const response=await fetch(url,{cache:"no-store"});
     if(!response.ok)throw Error();
     return response.json();
   }
   if(!singleId){
     read(path).then(data=>{if(live){setLoadFailed(false);setJobs(data);onJobs?.(data)}}).catch(()=>{if(live){setLoadFailed(true);if(!calendar)setMessage("Refresh to check scheduled posts.")}});
     if(calendar)read("/ops/api/studio/handoff").then(data=>{if(live)setOld(data)}).catch(()=>{if(live)setMessage("Prior receipts unavailable.")});
   }
   const timer=setTimeout(()=>{
   if(proposal&&!disabled&&valid)read(path+"?digest="+proposal+"&slots="+encodeURIComponent(selection)).then(data=>{
     if(live){setChoices(data);setVerified(selection)}
   })
     .catch(()=>{if(live){setMessage("Could not verify this proposal. Reload before sending.");setChoices([]);setVerified(selection)}});
   },250);
   return ()=>{live=false;clearTimeout(timer)};
 },[onJobs,proposal,refresh,calendar,singleId,disabled,reload,selection,valid]);
 async function move(item:Offer,date:string,time:string){
   if(busy||disabled||loadFailed)return "Refresh the calendar.";
   setBusy(true);setMessage("");
   try{
     const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({action:"reschedule",token:item.token,date,time})});
     const result=await response.json();
     if(!response.ok)return result?.issue||"Check for a time conflict and refresh the calendar.";
     const updated:Delivery[]=result;
     if(!updated.some(j=>j.state==="Scheduled"&&j.item.digest===item.digest&&j.item.draft===item.draft&&
       j.item.date===date&&j.item.time===time&&j.item.token!==item.token))throw Error();
     setJobs(updated);
     setMessage(item.account+" rescheduled for "+date+" at "+time+" ET.");
     window.dispatchEvent(new Event("studio-calendar-updated"));
     return "";
   }catch{return "Could not confirm the change. Refresh the calendar before retrying."}
   finally{setBusy(false);setReload(n=>n+1)}
 }
 async function submit(items:Offer[],cancel?:string){
   if(disabled||busy)return;
   setBusy(true);setMessage("");
   try{
     const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify(cancel?{action:"cancel",token:cancel}:{action:"schedule-and-publish",digest:proposal,slots:items.map(({draft,date,time,overrideVersion})=>({draft,date,time,overrideVersion})),tokens:items.map(i=>i.token)})});
     if(!response.ok)throw Error();
     const data:Delivery[]=await response.json();
     setJobs(data);onJobs?.(data);
     if(!cancel&&!items.every(i=>data.some(j=>j.item.token===i.token&&j.state==="Scheduled")))throw Error();
     setMessage(cancel?"Schedule cancelled.":items.length+" scheduled for automatic publication.");
     window.dispatchEvent(new CustomEvent("studio-calendar-updated",{detail:cancel?null:items.length}));
   }catch{setMessage("Could not confirm. Check the calendar and refresh before retrying.")}
   finally{setBusy(false);setChoices(undefined);setReload(n=>n+1)}
 }
 useEffect(()=>{
   const update=(event:Event)=>{
     setReload(n=>n+1);
     if(!singleId&&event instanceof CustomEvent&&event.detail)setMessage(event.detail+" scheduled for automatic publication.");
   };
   window.addEventListener("studio-calendar-updated",update);
   if(calendar)window.addEventListener("focus",update);
   const timer=calendar?window.setInterval(()=>{
     if(!document.hidden&&!busy)setReload(n=>n+1);
   },60000):undefined;
   return ()=>{
     window.removeEventListener("studio-calendar-updated",update);
     window.removeEventListener("focus",update);
     window.clearInterval(timer);
   };
 },[singleId,calendar,busy]);
 const current=choices?.filter(i=>!onCalendar(i.block)&&i.digest===proposal&&(!single||i.draft===single.draft&&i.version===single.version&&i.body===single.body));
 const ready=checking?[]:current?.filter(i=>!i.block)??[];
 const conflict=ready.some((i,n)=>ready.some((j,m)=>n!==m&&i.accountId===j.accountId&&i.when===j.when));
 const send=single&&!ready.length&&!checking&&current?.[0]?.block?<div role="status" className="grid gap-2">
   <strong>Not scheduled. {current[0].accountIssue?"Check the account and publishing time above.":current[0].block}</strong>
   <button type="button" onClick={()=>setReload(n=>n+1)}>Recheck availability</button>
 </div>:<button type="button" className="rounded-lg bg-teal-900 px-4 py-2 font-semibold text-white disabled:opacity-60"
   disabled={busy||disabled||conflict||!ready.length} onClick={()=>submit(ready)}>
   {busy?"Checking…":single?"Send to scheduler":"Send "+ready.length+" eligible posts to scheduler"}
 </button>;
 if(renderCalendar)return <div id="studio-held">
   {loadFailed&&<p role="alert">Studio delivery status unavailable. The calendar may be incomplete or out of date. <button type="button" className="underline" onClick={()=>setReload(n=>n+1)}>Retry</button></p>}
   {message&&<p role="status">{message}</p>}
   {renderCalendar(loadFailed?jobs??[]:jobs,job=>canReschedule(job.state)?<div className="grid gap-2">
     <MovePost key={job.item.token} item={job.item} disabled={busy||disabled||loadFailed} save={(date,time)=>move(job.item,date,time)} cancel={()=>submit([],job.item.token)}/></div>:null)}
   {old.length>0&&<details className="opsFold mt-3"><summary>Previous holds · Never scheduled</summary>
     {old.map(r=><details key={r.batch.approval}><summary>{r.batch.week} · {r.state}</summary>
       {r.batch.items.map(i=><p key={i.draft}>{i.account} · {i.body}</p>)}</details>)}
   </details>}
 </div>;
 return <section className="grid gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900">
   <strong>{single?"Kept · Publication approval":"Weekly publishing"}</strong>
   <Link className="underline" href="/ops/content/calendar#studio-held">View publishing calendar</Link>
   {proposal&&!disabled&&<>
     <p>Sending authorizes automatic publication at the displayed New York time. No further approval is required.</p>
     {!valid?<p>Choose a date for each post.</p>:checking?<p>Checking accounts and times…</p>:conflict?<p>Choose different times for posts on the same account.</p>:null}
     {single?<>{current?.map(i=><Summary key={i.draft} item={i} slots={slots} changeTime={busy?undefined:changeTime}/>)}{choices&&!current?.length&&<p>Reload to verify this saved caption.</p>}{send}</>:
       !!current?.length&&<details><summary className="cursor-pointer font-semibold">Review kept posts · {ready.length} eligible</summary>
       <p>Only the eligible posts below will be sent. Blocked, skipped and undecided captions and revision requests stay out.</p>
       {current?.map(i=><Summary key={i.draft} item={i} slots={slots} changeTime={busy?undefined:changeTime}/>)}{send}</details>}
   </>}
   {!calendar&&!single&&jobs?.some(j=>["Missed window","Check provider","Blocked"].includes(j.state))&&
     <p>Check the publishing calendar for delivery issues.</p>}
   <p role="status">{message}</p>
 </section>;
}
