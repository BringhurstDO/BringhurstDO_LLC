"use client";

import {useMemo,useState} from "react";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {library} from "@/lib/ops/studio-library";
import {editorialOptions,memoryPlan} from "@/lib/ops/studio-memory";
import {themelaRows} from "@/lib/ops/studio-pipeline";
import {campaignPackage,type Candidate} from "@/lib/ops/studio-reserve";
import type {StudioPackage} from "@/lib/ops/studio-package";
import styles from "./studio.module.css";

export function VoiceChoices({body,source,apply}:{body:string;source?:string;apply:(copy:string)=>void}){
  const [previous,setPrevious]=useState<{before:string;after:string}>();
  const undo=previous&&body===previous.after;
  const original=source?editorialOptions(source):[];
  const options=(original.some(o=>o.body===body)?original:editorialOptions(body)).filter(o=>o.body!==body);
  if(!options.length&&!undo)return null;
  return <details>
    <summary>Compare editorial approaches</summary>
    <p>Changing a caption clears local approval. Voice suggestions never change the destination.</p>
    {undo?<button onClick={()=>{apply(previous.before);setPrevious(undefined)}}>Restore previous caption</button>:
      options.map(o=><div key={o.label}>
        <strong>{o.label}</strong>
        <p style={{whiteSpace:"pre-wrap"}}>{o.body}</p>
        <button onClick={()=>{setPrevious({before:body,after:o.body});apply(o.body)}}>Use {o.label}</button>
      </div>)}
  </details>;
}

type Props={history:Candidate[];packages:StudioPackage[];week:string;focus:string;count:number;
  refresh:(packages:StudioPackage[])=>void;reserve:()=>void};
export function Memory({history,packages,week,focus,count,refresh,reserve}:Props){
  const [message,setMessage]=useState("");
  const [query,setQuery]=useState("");
  const [saving,setSaving]=useState(false);
  const plan=useMemo(()=>memoryPlan(history,themelaRows(packages).map(r=>r.review.body),
    packages.filter(p=>p.brand==="themela-health").map(p=>p.campaign?.planningKey??""),focus),[history,packages,focus]);
  const matches=plan.filter(r=>(r.topic+" "+r.post.body).toLowerCase().includes(query.trim().toLowerCase()));
  const available=matches.filter(r=>!r.reason);
  const today=resolveOpsWeekBounds().weekStart;
  const offset=Array.from({length:13},(_,i)=>i).find(i=>addCalendarDays(today,i*7)===week);
  const gaps=Math.max(0,3-count);
  async function add(row:typeof plan[number]){
    if(offset===undefined||row.reason||saving||!gaps)return;
    setSaving(true);
    try{
      const entry=campaignPackage("themela-health",{title:row.topic+" revisited",origin:"history",
        channels:["LinkedIn"],planningKey:row.key,angle:"Education",
        historySource:{date:row.post.date,channel:row.post.channel,body:row.post.body}},[row.options[0].body],offset);
      if(entry.reviewWeek!==week)throw Error();
      const result=await library(entry);
      refresh(result.packages);
      setMessage("Added a LinkedIn draft for "+week+". Check the original facts and edit below.");
    }catch{setMessage("Could not add this idea. Reload to check existing drafts and browser storage.")}
    finally{setSaving(false)}
  }
  return <section className={styles.memory}>
    <div className={styles.bar}><strong>From the Themela archive</strong>
      <button onClick={reserve}>Manage posted history</button></div>
    {!plan.length?<p>Read a local Ops export in Content reserve to find earlier posts worth revisiting.</p>:<>
      <p>{gaps?gaps+" open ideas this week":"Weekly target met"} · {available.length} possible refreshes. Check the saved text against the published post and current product.</p>
      <label>Search past posts <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {available.slice(0,3).map(row=><details key={row.key}>
        <summary>{row.topic} · {row.post.channel} · {row.post.date}</summary>
        <p>{row.days} days since posting · {row.hits} matching topic terms · {row.post.performance?
          row.post.performance.actions+" actions across "+row.post.performance.impressions+" impressions":"No performance data"}</p>
        <strong>Original</strong><p>{row.post.body}</p>
        <strong>Proposed LinkedIn draft</strong><p style={{whiteSpace:"pre-wrap"}}>{row.options[0].body}</p>
        <button disabled={saving||!gaps||offset===undefined} onClick={()=>add(row)}>Add to this week</button>
      </details>)}
      {matches.some(r=>r.reason)&&<details><summary>Held for review ({matches.length-available.length})</summary>
        {matches.filter(r=>r.reason).slice(0,20).map(r=><p key={r.key}>{r.post.date} · {r.topic} · {r.reason}</p>)}</details>}
      {!matches.length&&<p>No matching posts.</p>}
    </>}
    <p role="status">{message}</p>
  </section>;
}
