"use client";

import {useState} from "react";
import {launch,chapters,captureRule} from "@/lib/ops/themela-launch";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {claimIssue} from "@/lib/ops/studio-planning";
import {campaignPackage,currentPackages} from "@/lib/ops/studio-reserve";
import {library,decision} from "@/lib/ops/studio-library";
import type {StudioPackage} from "@/lib/ops/studio-package";
import styles from "./studio.module.css";

const anchor="studio.launch.v1.start";
export function launchStart(){
  const start=localStorage.getItem(anchor);
  if(start&&/^\d{4}-\d\d-\d\d$/.test(start))return start;
  const next=addCalendarDays(resolveOpsWeekBounds().weekStart,7);
  localStorage.setItem(anchor,next);
  return next;
}

export function Launch({packages,refresh,review}:{packages:StudioPackage[];refresh:(p:StudioPackage[])=>void;review:(w:string)=>void}){
  const [start]=useState(launchStart);
  const [week,setWeek]=useState(1);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [copy,setCopy]=useState(()=>launch.map(p=>localStorage.getItem("copy."+p.key)??p.body));
  const date=addCalendarDays(start,7*(week-1));
  const saved=(key:string)=>currentPackages(packages).find(p=>p.brand==="themela-health"&&(p.campaign?.planningKey===key||p.packageId===key));
  async function add(i:number){
    const p=launch[i];
    if(busy||saved(p.key)||p.shot||claimIssue(copy[i]))return;
    setBusy(true);
    try{
      const draft=campaignPackage("themela-health",{title:p.title,origin:"update",channels:[p.channel],planningKey:p.key},[copy[i]],0);
      const result=await library({...draft,reviewWeek:date});
      refresh(result.packages);
      setMessage("Added to weekly review. Nothing scheduled.");
    }catch{setMessage("Could not add draft. Refresh to check for a previous copy.")}
    finally{setBusy(false)}
  }
  function briefs(){
    const items=launch.filter(p=>p.shot&&!saved(p.key)).map(p=>({packageId:p.key,platform:p.channel,format:p.format,shot:p.shot}));
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify({brand:"themela-health",instructions:captureRule,items},null,2)],{type:"application/json"}));
    a.download="themela-launch-shot-list.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  return <div className={styles.launch}>
    <div className={styles.bar}><div><small>THEMELA HEALTH / LAUNCH</small><h2>One visit, from start to draft</h2></div>
      <button onClick={briefs}>Download Studio shot list</button></div>
    <section className={styles.story}>
      <div><small>01 / ENCOUNTERS</small><h3>Today’s visits</h3><p>Follow-up · 9:00</p><strong>New cough · 9:30</strong><p>Annual visit · 10:00</p></div>
      <div><small>02 / AI SCRIBE</small><h3>Visit in progress</h3>
        <div className={styles.wave} aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{height:6+Math.round(32*Math.abs(Math.sin(i*0.4)*Math.cos(i*0.85)))}}/>)}</div>
        <p>“It started two weeks ago. Last night it kept me up.”</p></div>
      <div><small>03 / CLINICIAN REVIEW</small><h3>SOAP draft</h3><strong>Subjective</strong><p>Cough for two weeks, interfering with sleep last night.</p><small>Objective · Assessment · Plan</small></div>
    </section>
    <p>Fictional storyboard for Studio. Replace these layout sketches with verified interface captures before publication.</p>
    <nav>{chapters.map((name,i)=><button key={name} aria-pressed={week===i+1} onClick={()=>{setWeek(i+1);setMessage("")}}>Week {i+1} · {name}</button>)}</nav>
    <div className={styles.bar}><p>Review week of {date} · Drafts only</p><button onClick={()=>review(date)}>Review this week</button></div>
    <div className={styles.cards}>{launch.map((p,i)=>{
      if(p.week!==week)return null;
      const entry=saved(p.key);
      const body=entry?decision(entry,entry.drafts[0]).body:copy[i];
      return <article className={styles.card} key={p.key}>
        <small>{["MON","WED","FRI"][p.position]} / {p.channel} / {p.format}</small><h3>{p.title}</h3>
        <label>Caption<textarea rows={10} disabled={!!entry} value={body} maxLength={2200} onChange={e=>{
          const next=e.target.value;
          try{localStorage.setItem("copy."+p.key,next);setCopy(copy.map((v,j)=>i===j?next:v))}
          catch{setMessage("Could not save this edit. Check browser storage.")}
        }}/></label>
        {entry?<button onClick={()=>review(entry.reviewWeek??date)}>Open saved draft</button>:p.shot?
          <><strong>Waiting for Studio</strong><p>{p.shot}</p><small>{p.key}</small></>:
          <button disabled={busy||!!claimIssue(body)} onClick={()=>add(i)}>Add to weekly review</button>}
        {claimIssue(body)&&<p role="alert">{claimIssue(body)}</p>}
      </article>;
    })}</div>
    <p role="status">{message}</p><p>{captureRule}</p>
  </div>;
}
