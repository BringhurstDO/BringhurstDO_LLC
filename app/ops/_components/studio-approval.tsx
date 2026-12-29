"use client";

import {useState} from "react";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {decision,library,type Decision} from "@/lib/ops/studio-library";
import type {StudioPackage} from "@/lib/ops/studio-package";
import {approvedWeek,boardWeek,proposedTime,themelaRows} from "@/lib/ops/studio-pipeline";
import {checks,keptSources,readSlots,rehearsalStore,snapshot,validSlots,verifyMedia,type Destination,type Slot,type Source} from "@/lib/ops/studio-rehearsal";
import {channels,type Channel} from "@/lib/ops/studio-reserve";
import {Memory,VoiceChoices} from "./studio-memory";
import {DeliveryCheck} from "./studio-preflight";
import {rehearsal} from "@/lib/ops/studio-preflight";
import {Media} from "./studio-media";
import styles from "./studio.module.css";

import {launch} from "@/lib/ops/themela-launch";
const launchPost=(row:Source)=>launch.find(p=>p.key===(row.pkg.campaign?.planningKey??row.pkg.packageId));
function platformOf({pkg,draft}:Source):Channel{
  return pkg.campaign?.channels[0]??channels.find(c=>c.toLowerCase()===draft.id)??"LinkedIn";
}
function weekRows(packages:StudioPackage[],week:string){
  return themelaRows(packages).filter(r=>boardWeek(r.pkg,r.review.week)===week&&(r.review.choice==="Draft"||r.review.choice==="Keep"||r.review.choice==="Revise"))
    .sort((a,b)=>(launchPost(a)?.position??3)-(launchPost(b)?.position??3)||a.key.localeCompare(b.key));
}
function destination(row:Source,week:string,index:number):Destination{
  const platform=platformOf(row);
  return {platform,account:"practice",when:proposedTime(week,platform,index,Date.now())};
}
const asKept=(row:Source)=>({...row,review:{...row.review,choice:"Keep" as const}});

function Preview({row,disclosure}:{row:Source;disclosure?:string}){
  const [slide,setSlide]=useState(0);
  const ids=row.draft.media;
  if(!ids.length)return <blockquote className={disclosure?styles.markedPreview:undefined}>
    {row.review.body}
    {disclosure&&<span className={styles.watermark}>{disclosure}</span>}
  </blockquote>;
  return <div>
    <Media key={ids[slide]} pkg={row.pkg} id={ids[slide]}/>
    {ids.length>1&&<nav aria-label="Carousel slides">{ids.map((id,i)=>
      <button key={id} aria-label={"Slide "+(i+1)} aria-pressed={i===slide} onClick={()=>setSlide(i)}>{i+1}</button>)}</nav>}
  </div>
}

export function WeekApproval({packages,refresh,editorial=false,memory,simulation,initialWeek}:{initialWeek?:string;simulation?:Record<string,{position:number;source:string;disclosure?:string}>;memory?:Pick<React.ComponentProps<typeof Memory>,"history"|"focus"|"reserve">;editorial?:boolean;packages:StudioPackage[];refresh:(items:StudioPackage[])=>void}){
  const [week,setWeek]=useState(()=>{
    if(initialWeek)return initialWeek;
    const current=resolveOpsWeekBounds().weekStart;
    const next=addCalendarDays(current,7);
    return editorial&&!weekRows(packages,next).length&&weekRows(packages,current).length?current:next;
  });
  const store=simulation?"studio.simulation.slots."+week:rehearsalStore;
  const [entries,setEntries]=useState<Slot[]>(()=>{try{return readSlots(store)}catch{return []}});
  const [selected,setSelected]=useState<string[]>([]);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [trial]=useState(rehearsal);
  const rows=weekRows(packages,week);
  const skipped=simulation?themelaRows(packages).filter(row=>row.review.choice==="Skip"):[];
  const revisions=rows.filter(r=>r.review.choice==="Revise").length;
  const kept=keptSources(packages);
  const active=validSlots(entries,kept);
  const expired=entries.filter(s=>rows.some(r=>r.key===s.key)&&!active.includes(s));
  const plan=rows.map((row,i)=>{
    const slot=active.find(s=>s.key===row.key);
    const dest=destination(row,week,simulation?.[row.pkg.digest]?.position??launchPost(row)?.position??i);
    return {row,slot,dest,errors:slot?[]:row.review.choice==="Revise"?["Revision requested. Return to draft after editing."]:checks(asKept(row),dest,active.filter(s=>s.key!==row.key))};
  });
  const ready=plan.filter(p=>!p.slot&&!p.errors.length&&selected.includes(p.row.key));
  const approved=plan.filter(p=>p.slot);

  const delivery=approved.filter(p=>p.row.draft.media.length<=1);

  function navigate(next:string){setWeek(next);setSelected([]);setConfirmed(false);setMessage("")}
  function persist(next:Slot[]){localStorage.setItem(store,JSON.stringify(next));setEntries(next)}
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
      const latest=simulation?[...packages]:(await library()).packages;
      refresh(latest);
      const fresh=keptSources(latest);
      const stored=readSlots(store);
      const slots=validSlots(stored,fresh);
      const added:Slot[]=[];
      for(const {row,dest} of ready){
        const source=fresh.find(s=>s.key===row.key);

        if(!source||source.review.body!==row.review.body||slots.some(s=>s.key===source.key)||checks(source,dest,[...slots,...added]).length)continue;
        await verifyMedia(source);
        added.push({...dest,key:source.key,signature:snapshot(source,dest),approvedAt:new Date().toISOString()});
      }
      if(JSON.stringify(readSlots(store))!==JSON.stringify(stored)||added.some(slot=>{
        const row=fresh.find(s=>s.key===slot.key)!;
        return decision(row.pkg,row.draft).editId!==row.review.editId;
      }))throw Error("Review changed");
      persist([...stored.filter(s=>!added.some(a=>a.key===s.key)),...added]);
      setSelected([]);
      count=added.length;
      setMessage(count+" approved for the week of "+week+". Saved locally. Nothing scheduled.");
    }catch{setMessage(count+" approved. A draft changed or storage failed. Reload and review again.")}
    finally{setBusy(false);setConfirmed(false)}
  }
  function withdraw(slot:Slot){
    try{persist(readSlots(store).filter(s=>s.signature!==slot.signature));setMessage("Approval withdrawn.")}
    catch{setMessage("Withdraw failed. Check browser storage.")}
  }
  function edit(row:Source,change:Partial<Decision>){
    setConfirmed(false);setSelected(selected.filter(k=>k!==row.key));
    setMessage("");
    try{
      const saved=decision(row.pkg,row.draft);
      if(saved.editId!==row.review.editId)throw Error();
      localStorage.setItem(row.key,JSON.stringify({...saved,...change,editId:crypto.randomUUID()}));
      refresh([...packages]);
      if(change.choice==="Skip")setMessage(simulation?"Skipped. Select the day above to restore it.":"Skipped. Restore from the weekly board.");
      if(change.choice==="Revise")setMessage("Revision held locally. Private notes stay in this browser.");
    }catch{setMessage("Reload to check the latest review.")}
  }
  async function exportWeek(){
    const payload=await approvedWeek(week,delivery.map(p=>p.slot!),kept);
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    link.download="themela-week-"+week+".approved.json";
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }

  return <div className={styles.reserve}>
    {!simulation&&<details className={styles.rationale}>
      <summary>Phase 10 · Local delivery checks only</summary>
      <p>Approve a draft locally, then choose a simulated destination on its card. Compare the exact caption, attached media, accessibility text and proposed time before confirming. Checks expire when you leave this view.</p>
      <p>Live delivery is blocked. The legacy project still lists SyncSOAP accounts and a legacy website. Account ownership, permissions, public links and hosted assets are unverified.</p>
    </details>}
    {simulation?<div className={styles.summary}>
      <div><small>WEEK OF {week}</small><h2>{approved.length+skipped.length+revisions===packages.length?"Review complete":"Review your week"}</h2></div>
      <div><strong>{approved.length}</strong> approved</div>
      <div><strong>{revisions}</strong> for revision</div>
      <div><strong>{skipped.length}</strong> skipped</div>
      <div><strong>{rows.length-approved.length-revisions}</strong> undecided</div>
    </div>:<div className={styles.bar}>
      <h2>{editorial?"Themela Health":"Weekly approval"}</h2>
      <nav aria-label="Approval week">
        <button disabled={busy} aria-label="Previous approval week" onClick={()=>navigate(addCalendarDays(week,-7))}>←</button>
        <strong>Week of {week}</strong>
        <button disabled={busy} aria-label="Next approval week" onClick={()=>navigate(addCalendarDays(week,7))}>→</button>
      </nav>
    </div>}
    <p>Proposed times are in New York time. Select posts to approve locally. Changes require a fresh review.</p>
    {simulation?<nav className={styles.jump} aria-label="Review days">
      {packages.map(pkg=>{
        const position=simulation[pkg.digest].position;
        const item=plan.find(p=>p.row.pkg===pkg);
        const skip=skipped.find(r=>r.pkg===pkg);
        return <button key={pkg.digest} disabled={busy} onClick={()=>skip?edit(skip,{choice:"Draft"}):document.getElementById(pkg.digest)?.scrollIntoView()}>
          <small>{["MONDAY","WEDNESDAY","FRIDAY"][position]} / {pkg.campaign?.channels[0]}</small>
          <strong>{pkg.campaign?.title}</strong>
          {skip?"Restore skipped draft":item?.slot?"Approved":item?.row.review.choice==="Revise"?"Revision requested":selected.includes(item?.row.key??"")?"Selected": "Review draft"}
        </button>
      })}
    </nav>:<p><strong>{plan.length} posts &middot; {approved.length} approved &middot; {ready.length} selected &middot; {rows.filter(r=>r.review.choice==="Revise").length} revisions</strong></p>}
    {!!expired.length&&<p role="alert">Earlier approval expired after an edit. Review again.</p>}
    {memory&&!busy&&<Memory key={week} {...memory} packages={packages} week={week} count={rows.length}
      refresh={items=>{setConfirmed(false);setSelected([]);setMessage("");refresh(items)}}/>}
    {!!plan.length&&<>
    <fieldset className={styles.decisions} disabled={busy}>
    {plan.map(({row,slot,dest,errors})=><article id={simulation?row.pkg.digest:undefined} key={row.key} className={styles.card} data-selected={selected.includes(row.key)}>
      <div className={styles.bar}>
        <label><input type="checkbox" disabled={!!slot||!!errors.length} checked={!slot&&!errors.length&&selected.includes(row.key)}
          aria-label={"Include "+(row.pkg.campaign?.title??launchPost(row)?.title??row.draft.id)}
          onChange={e=>{setConfirmed(false);setSelected(e.target.checked?[...selected,row.key]:selected.filter(k=>k!==row.key))}}/> {row.pkg.campaign?.title??launchPost(row)?.title??row.draft.id}</label>
        <small>{dest.platform} &middot; {new Date((slot??dest).when).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})} ET</small>
      </div>
      <div className={styles.pair}>
        <Preview row={row} disclosure={simulation?.[row.pkg.digest]?.disclosure}/>
        <div>
          <small>{slot?"Approved locally":row.review.choice} &middot; {simulation?simulation[row.pkg.digest].source:row.pkg.packageId+" / r"+row.pkg.revision}</small>
          {row.draft.media.length>1&&<p>{row.draft.media.length} slides &middot; Manual publishing only</p>}
          <label>Caption<textarea rows={7} maxLength={5000} value={row.review.body}
            onChange={e=>edit(row,{body:e.target.value,choice:row.review.choice==="Revise"?"Revise":"Draft"})}/></label>
          {editorial&&row.pkg.campaign?.historySource&&<details>
            <summary>Original {row.pkg.campaign.historySource.channel} post from {row.pkg.campaign.historySource.date}</summary>
            <p>{row.pkg.campaign.historySource.body}</p>
          </details>}
          {editorial&&<VoiceChoices body={row.review.body} source={row.pkg.campaign?.historySource?.body}
            apply={body=>edit(row,{body,choice:row.review.choice==="Revise"?"Revise":"Draft"})}/>}
          <label>Private revision note<input type="text" maxLength={1500} value={row.review.note}
            onChange={e=>edit(row,{note:e.target.value,choice:"Revise"})}/></label>
          {errors.map(e=><p role="alert" key={e}>{e}</p>)}
          <nav>{slot?<button onClick={()=>{withdraw(slot);}}>Withdraw approval</button>:<>
            {row.review.choice==="Revise"?<button onClick={()=>edit(row,{choice:"Draft"})}>Return to draft</button>:
              <button onClick={()=>edit(row,{choice:"Revise"})}>Request revision</button>}
            <button onClick={()=>edit(row,{choice:"Skip"})}>Skip</button>
          </>}</nav>
          {slot&&!simulation&&<DeliveryCheck key={slot.signature+slot.approvedAt} row={row} slot={slot} trial={trial}/>}
        </div>
      </div>
    </article>)}
    </fieldset>
    <label><input type="checkbox" checked={confirmed} disabled={!ready.length} onChange={e=>setConfirmed(e.target.checked)}/> I read every included caption and its media, and checked clinical wording, product status, rights and times.</label>
    <button className={styles.create} disabled={!confirmed||busy||!ready.length} onClick={approve}>Approve {ready.length} for this week</button>
    </>}
    {!editorial&&!simulation&&<>
    {approved.length>delivery.length&&<p>Carousels stay local. The legacy file includes only the other {delivery.length} approved posts.</p>}
    <p>Version 2 exports omit the destination account. They cannot prove account approval. Keep them offline.</p>
    <button disabled={!delivery.length} onClick={exportWeek}>Download approved week</button>
    </>}
    <p role="status">{message}</p>
  </div>;
}
