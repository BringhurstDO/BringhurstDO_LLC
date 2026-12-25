"use client";

import {useState} from "react";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {decision,library} from "@/lib/ops/studio-library";
import type {StudioPackage} from "@/lib/ops/studio-package";
import {approvedWeek,boardWeek,proposedTime,themelaRows} from "@/lib/ops/studio-pipeline";
import {checks,keptSources,readSlots,rehearsalStore,snapshot,validSlots,verifyMedia,type Destination,type Slot,type Source} from "@/lib/ops/studio-rehearsal";
import {channels,type Channel} from "@/lib/ops/studio-reserve";
import {Media} from "./studio-media";
import styles from "./studio.module.css";

function platformOf({pkg,draft}:Source):Channel{
  return pkg.campaign?.channels[0]??channels.find(c=>c.toLowerCase()===draft.id)??"LinkedIn";
}
function weekRows(packages:StudioPackage[],week:string){
  return themelaRows(packages).filter(r=>boardWeek(r.pkg,r.review.week)===week&&(r.review.choice==="Draft"||r.review.choice==="Keep"))
    .sort((a,b)=>a.key.localeCompare(b.key));
}
function destination(row:Source,week:string,index:number):Destination{
  const platform=platformOf(row);
  return {platform,account:"practice",when:proposedTime(week,platform,index,Date.now())};
}
const asKept=(row:Source)=>({...row,review:{...row.review,choice:"Keep" as const}});

export function WeekApproval({packages,refresh}:{packages:StudioPackage[];refresh:(items:StudioPackage[])=>void}){
  const [week,setWeek]=useState(()=>addCalendarDays(resolveOpsWeekBounds().weekStart,7));
  const [entries,setEntries]=useState<Slot[]>(()=>{try{return readSlots()}catch{return []}});
  const [excluded,setExcluded]=useState<string[]>([]);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [opsUser,setOpsUser]=useState("");
  const [opsPassword,setOpsPassword]=useState("");
  const [sendConfirmed,setSendConfirmed]=useState(false);
  const rows=weekRows(packages,week);
  const kept=keptSources(packages);
  const active=validSlots(entries,kept);
  const expired=entries.filter(s=>rows.some(r=>r.key===s.key)&&!active.includes(s));
  const plan=rows.map((row,i)=>{
    const slot=active.find(s=>s.key===row.key);
    const dest=destination(row,week,i);
    return {row,slot,dest,errors:slot?[]:checks(asKept(row),dest,active.filter(s=>s.key!==row.key))};
  });
  const ready=plan.filter(p=>!p.slot&&!p.errors.length&&!excluded.includes(p.row.key));
  const approved=plan.filter(p=>p.slot);

  function navigate(next:string){setWeek(next);setExcluded([]);setConfirmed(false);setMessage("")}
  function persist(next:Slot[]){localStorage.setItem(rehearsalStore,JSON.stringify(next));setEntries(next)}
  async function approve(){
    if(!confirmed||busy||!ready.length)return;
    setBusy(true);
    let count=0;
    try{
      for(const {row} of ready){
        const saved=decision(row.pkg,row.draft);
        if(saved.editId!==row.review.editId||saved.body!==row.review.body)throw Error("changed");
        if(saved.choice!=="Keep")localStorage.setItem(row.key,JSON.stringify({...saved,choice:"Keep",editId:crypto.randomUUID()}));
      }
      const {packages:latest}=await library();
      refresh(latest);
      const fresh=keptSources(latest);
      const stored=readSlots();
      const slots=validSlots(stored,fresh);
      const added:Slot[]=[];
      for(const {row} of ready){
        const source=fresh.find(s=>s.key===row.key);
        const dest=destination(row,week,rows.indexOf(row));
        if(!source||slots.some(s=>s.key===source.key)||checks(source,dest,[...slots,...added]).length)continue;
        await verifyMedia(source);
        added.push({...dest,key:source.key,signature:snapshot(source,dest),approvedAt:new Date().toISOString()});
      }
      persist([...stored,...added]);
      count=added.length;
      setMessage(count+" approved for the week of "+week+". Download the approved week and import it in Ops to schedule it.");
    }catch{setMessage(count+" approved. A draft changed or storage failed. Reload and review again.")}
    finally{setBusy(false);setConfirmed(false)}
  }
  function withdraw(slot:Slot){
    try{persist(readSlots().filter(s=>s.signature!==slot.signature));setMessage("Approval withdrawn.")}
    catch{setMessage("Withdraw failed. Check browser storage.")}
  }
  function skip(row:Source){
    try{
      const saved=decision(row.pkg,row.draft);
      if(saved.editId!==row.review.editId)throw Error();
      localStorage.setItem(row.key,JSON.stringify({...saved,choice:"Skip",editId:crypto.randomUUID()}));
      refresh([...packages]);
      setMessage("Skipped. Its slot stays open for another idea.");
    }catch{setMessage("Reload to check the latest review.")}
  }
  async function sendWeek(){
    if(!approved.length||!sendConfirmed||busy||!opsUser.trim()||!opsPassword)return;
    setBusy(true);
    try{
      const payload=await approvedWeek(week,approved.map(p=>p.slot!),kept);
      const response=await fetch("https://www.bringhurstdo.com/ops/api/studio/approved-week",{
        method:"POST",
        headers:{"content-type":"application/json",authorization:"Basic "+btoa(opsUser.trim()+":"+opsPassword)},
        body:JSON.stringify(payload),
      });
      const result=await response.json() as {scheduled?:number;skipped?:number;error?:string;issues?:string[]};
      if(!response.ok)throw Error([result.error,...(result.issues??[])].filter(Boolean).join(" "));
      setMessage(result.scheduled
        ? result.scheduled+" approved post"+(result.scheduled===1?"":"s")+" scheduled in Ops."
        : "Already imported. Nothing new was scheduled.");
    }catch(error){
      setMessage(error instanceof Error?error.message:"Ops did not accept the approved week.");
    }finally{
      setBusy(false);setOpsPassword("");setSendConfirmed(false);
    }
  }
  async function exportWeek(){
    const payload=await approvedWeek(week,approved.map(p=>p.slot!),kept);
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    link.download="themela-week-"+week+".approved.json";
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }

  return <div className={styles.reserve}>
    <div className={styles.bar}>
      <h2>Weekly approval</h2>
      <nav aria-label="Approval week">
        <button aria-label="Previous approval week" onClick={()=>navigate(addCalendarDays(week,-7))}>←</button>
        <strong>Week of {week}</strong>
        <button aria-label="Next approval week" onClick={()=>navigate(addCalendarDays(week,7))}>→</button>
      </nav>
    </div>
    <p>Approve the week in one pass. Times use each platform&apos;s default Ops window in New York time; past windows move to the next one at least an hour ahead. Approval stays in this browser and binds the exact caption, media, platform and time; any later edit voids it.</p>
    <p><strong>{approved.length} approved · {ready.length} ready · {plan.length-approved.length-ready.length} held</strong></p>
    {!!expired.length&&<p role="alert">{expired.length} approval{expired.length>1?"s":""} expired because the draft changed. Review and approve again.</p>}
    {!plan.length&&<p>No Themela drafts for this week. Product updates are drafted into open weeks automatically.</p>}
    <div className={styles.cards}>{plan.map(({row,slot,dest,errors})=><article key={row.key} className={styles.card}>
      <div className={styles.bar}>
        <label><input type="checkbox" disabled={!!slot||!!errors.length} checked={!slot&&!errors.length&&!excluded.includes(row.key)}
          aria-label={"Include "+(row.pkg.campaign?.title??row.draft.id)}
          onChange={e=>{setConfirmed(false);setExcluded(e.target.checked?excluded.filter(k=>k!==row.key):[...excluded,row.key])}}/> {row.pkg.campaign?.title??row.draft.id}</label>
        <small>{dest.platform} · {new Date((slot??dest).when).toLocaleString([], {weekday:"short",hour:"numeric",minute:"2-digit"})}</small>
      </div>
      {row.draft.media.slice(0,1).map(id=><Media key={id} pkg={row.pkg} id={id}/>)}
      <blockquote>{row.review.body}</blockquote>
      {slot?<><p>Approved locally</p><button onClick={()=>withdraw(slot)}>Withdraw approval</button></>:<>
        {errors.map(e=><p role="alert" key={e}>{e}</p>)}
        <button onClick={()=>skip(row)}>Skip</button>
      </>}
    </article>)}</div>
    <label><input type="checkbox" checked={confirmed} disabled={!ready.length} onChange={e=>setConfirmed(e.target.checked)}/> I read every included caption and its media, and checked clinical wording, product status, rights and times.</label>
    <button className={styles.create} disabled={!confirmed||busy||!ready.length} onClick={approve}>Approve {ready.length} for this week</button>
    <button disabled={!approved.length} onClick={exportWeek}>Download approved week</button>
    {!!approved.length&&<div>
      <p>Send this approved week to production Ops. Use the same username and password as the Ops login. The password is not saved.</p>
      <label>Ops username <input autoComplete="username" value={opsUser} onChange={e=>setOpsUser(e.target.value)}/></label>
      <label>Ops password <input type="password" autoComplete="current-password" value={opsPassword} onChange={e=>setOpsPassword(e.target.value)}/></label>
      <label><input type="checkbox" checked={sendConfirmed} onChange={e=>setSendConfirmed(e.target.checked)}/> These {approved.length} posts will publish automatically at the approved times unless I unapprove or delete them in Ops.</label>
      <button disabled={!sendConfirmed||busy||!opsUser.trim()||!opsPassword} onClick={sendWeek}>Send approved week to Ops</button>
    </div>}
    <p role="status">{message}</p>
  </div>;
}
