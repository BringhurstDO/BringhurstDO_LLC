"use client";

import {useEffect,useState} from "react";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {assess,mediaRequest,suggestions} from "@/lib/ops/studio-opportunities";
import {offlineDraft,claimIssue} from "@/lib/ops/studio-planning";
import {library} from "@/lib/ops/studio-library";
import {campaignPackage,comparable,currentPackages} from "@/lib/ops/studio-reserve";
import {ready,handoffStore,readHandoffs,type Handoff} from "@/lib/ops/studio-planning";
import {dismissedStore,handoffKey,handoffStates,readDismissed,themelaRows} from "@/lib/ops/studio-pipeline";
import {pilotDigest} from "@/lib/ops/themela-month";
import {briefs,compose,copyIssue,firstMonth as month,layouts,monthIssues,planningKey as key,readWorkingCopy,
  reviewSheet,revision,rewriteMonth,themes,workingCopyKey} from "@/lib/ops/themela-writing";
import type {StudioPackage} from "@/lib/ops/studio-package";
import styles from "./studio.module.css";
import {Media} from "./studio-media";

type Incoming={items:Handoff[];rejected:number};
export function IncomingUpdates({intake,packages,held,refresh}:{refresh:(items:StudioPackage[])=>void;intake:Incoming;packages:StudioPackage[];held:{item:Handoff;reason:string}[]}){
  const [confirmed,setConfirmed]=useState(()=>readHandoffs());
  const [dismissed,setDismissed]=useState(readDismissed);
  const [message,setMessage]=useState("");
  const [requests,setRequests]=useState<Record<string,Awaited<ReturnType<typeof mediaRequest>>>>({});
  useEffect(()=>{
    let current=true;
    const eligible=intake.items.filter(i=>!assess(i).reason&&assess(i).format!=="text");
    Promise.all(eligible.map(async i=>[handoffKey(i),await mediaRequest(i)] as const))
      .then(entries=>{if(current)setRequests(Object.fromEntries(entries))})
      .catch(()=>{if(current)setMessage("Unable to prepare requests. Check this browser supports local hashing.")});
    return ()=>{current=false};
  },[intake.items]);
  const existing=themelaRows(packages).map(r=>r.review.body);
  const states=handoffStates(intake.items,confirmed,dismissed,packages).map(s=>{
    const request=requests[s.key];
    const returned=request&&packages.find(p=>p.packageId===request.requestId&&p.brand===s.item.brand);
    return {...s,request,returned,assessment:assess(s.item,s.state==="confirmed"&&!returned?existing:[])};
  }).sort((a,b)=>b.assessment.score-a.assessment.score);
  function download(request:Awaited<ReturnType<typeof mediaRequest>>){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify(request,null,2)],{type:"application/json"}));
    a.download=request.requestId+".json";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
    setMessage("Request downloaded. Transfer it manually to Themela Studio.");
  }
  async function reuse(item:Handoff,match:ReturnType<typeof suggestions>[number]){
    try{
      const {platform}=assess(item);
      const body=offlineDraft(item,"Education",platform);
      const issue=claimIssue(body,item.featureStatus);
      if(issue){setMessage(issue);return}
      const entry=campaignPackage("themela-health",{title:item.topic,origin:"update",channels:[platform],
        planningKey:handoffKey(item),parent:{digest:match.pkg.digest,id:match.draft.id}},[body],1,match.pkg);
      refresh((await library(entry)).packages);
      setMessage("Draft with linked media saved for next week. Review before approving.");
    }catch{setMessage("Unable to add this draft. Refresh and check for a newer source or existing draft.")}
  }
  const count=(state:string)=>states.filter(s=>s.state===state).length;
  function dismiss(key:string,undo=false){
    try{
      const next=undo?readDismissed().filter(k=>k!==key):[...new Set([...readDismissed(),key])];
      localStorage.setItem(dismissedStore,JSON.stringify(next));
      setDismissed(next);
      setMessage(undo?"Restored. Refresh to reevaluate.":"Dismissed. It will not be drafted.");
    }catch{setMessage("Could not save. Check browser storage.")}
  }
  function accept(item:Handoff){
    try{
      const saved=readHandoffs();
      if(saved.length>=150)throw Error();
      if(!saved.some(u=>u.brand===item.brand&&comparable(u.publicSummary)===comparable(item.publicSummary)))saved.unshift(item);
      localStorage.setItem(handoffStore,JSON.stringify(saved));
      setConfirmed(saved);
      setMessage("Available in Content reserve → Editorial planner.");
    }catch{setMessage("Could not save. Check browser storage.")}
  }
  return <div className={styles.reserve}>
    <h2>Themela Health handoffs</h2>
    <p>{count("awaiting review")} awaiting review · {count("confirmed")} pending · {count("drafted")} drafted · {count("dismissed")} dismissed · {intake.rejected} excluded</p>
    <p>Ranked by clinical relevance, audience and media potential. Only released text updates can fill open weeks automatically. Review visual matches or download a request and import the returned ZIP above.</p>
    {states.map(({item,key,state,week,assessment,request,returned})=><div key={key+(item.id??"manual")} className={styles.brief}>
      <small>{assessment.priority} priority - {assessment.why}</small>
      <h3>{item.topic}</h3>
      <p>{item.featureStatus?item.featureStatus+" · ":""}{item.audience} · {item.category} · <strong>{state}{week?" for the week of "+week:""}</strong></p>
      <blockquote>{item.publicSummary}</blockquote>
      <p>{item.claimRestrictions.join(" · ")}</p>
      {returned&&<p>Matched Studio return - {returned.packageId} revision {returned.revision}. Open Package review to inspect it.</p>}
      {!returned&&!assessment.reason&&state==="confirmed"&&request&&<>
        {suggestions(item,packages).map(({pkg,draft,common})=><details key={pkg.digest+draft.id}>
          <summary>Possible {request.format} match - {common.slice(0,4).join(", ")}</summary>
          {draft.media.map(id=><Media key={id} pkg={pkg} id={id}/>)}
          <button onClick={()=>reuse(item,{pkg,draft,common})}>Use this media in a new draft</button>
        </details>)}
        <p>{request.format} for {request.platform} - synthetic only - {request.requestId}</p>
        <button onClick={()=>download(request)}>Download media request</button>
      </>}
      {!returned&&state==="confirmed"&&!request&&held.filter(h=>handoffKey(h.item)===key).map(h=><p role="alert" key={h.reason}>{h.reason}</p>)}
      {state==="awaiting review"&&<button onClick={()=>accept(item)}>Confirm public use</button>}
      {(state==="awaiting review"||state==="confirmed")&&<button onClick={()=>dismiss(key)}>Dismiss</button>}
      {state==="dismissed"&&<button onClick={()=>dismiss(key,true)}>Restore</button>}
    </div>)}
    <p role="status">{message}</p>
  </div>;
}

function WritingDesk({index,body,model,apply,close}:{
  index:number;body:string;model:boolean;apply:(text:string)=>void;close:()=>void;
}){
  const [layout,setLayout]=useState<typeof layouts[number]>("Brief");
  const [fact,setFact]=useState(briefs[index].fact);
  const [generated,setGenerated]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const custom=fact!==briefs[index].fact;
  const proposal=generated || compose({...briefs[index],fact:fact.trim()},layout);
  const issue=copyIssue(index,proposal) || (!generated && !briefs[index].anchor.test(fact) ?
    "Keep the fact paragraph on the original topic." : "");
  async function rewrite(){
    if(busy || !model || copyIssue(index,body) ||
      !window.confirm(`Rewrite the current caption on this device in the ${layout} style? I confirm this text is public and uses only fictional examples.\n\n${body}`))return;
    setBusy(true);
    setGenerated("");
    setError("");
    try{setGenerated(await rewriteMonth(index,body,layout))}
    catch{setError("No usable rewrite returned. Check the source or try an offline version. Your copy is unchanged.")}
    finally{setBusy(false)}
  }
  return <section className={styles.writing}>
    <div className={styles.bar}><h3>Compare copy</h3><button onClick={close}>Close</button></div>
    <p>Offline versions use the public brief below. Your current caption stays separate until you apply a version.</p>
    <details>
      <summary>Adapt the public brief</summary>
      <label>Fact paragraph
        <textarea rows={5} disabled={busy} maxLength={1400} value={fact}
          onChange={e=>{setFact(e.target.value);setGenerated("");setError("")}}/>
      </label>
      <p>Use verified public facts and fictional examples only. Each offline version keeps this paragraph intact.</p>
      <button disabled={!custom||busy} onClick={()=>{setFact(briefs[index].fact);setGenerated("");setError("")}}>Reset brief</button>
    </details>
    <nav aria-label="Offline versions">{layouts.map(name=>
      <button key={name} disabled={busy} aria-pressed={!generated&&layout===name}
        onClick={()=>{setLayout(name);setGenerated("");setError("")}}>{name}</button>)}</nav>
    {model&&<>
      <p>Rewrite your current caption in the selected style. This does not use the fact paragraph above.</p>
      <button disabled={busy||!!copyIssue(index,body)} onClick={rewrite}>Rewrite on device</button>
    </>}
    <p role="status">{busy?"Writing on this device…":generated?`On-device suggestion · ${layout} · Check against your source`:`Offline · ${layout}`}</p>
    {error&&<p role="alert">{error}</p>}
    {issue?<p role="alert">{issue}</p>:<div className={styles.proposal}>{proposal}</div>}
    <button className={styles.create} disabled={busy||body===proposal||!!issue}
      onClick={()=>apply(proposal)}>Use this version</button>
    <details><summary>Recommended copy</summary>
      <p className={styles.proposal}>{month[index].body}</p>
      <button disabled={busy} onClick={()=>apply(month[index].body)}>Restore recommended copy</button>
    </details>
  </section>;
}

export function MonthReview({packages,refresh}:{packages:StudioPackage[];refresh:(p:StudioPackage[])=>void}){
  const [model,setModel]=useState(false);
  useEffect(()=>{void ready().then(setModel)},[]);
  const [offset,setOffset]=useState(1);
  const [stored,setStored]=useState(()=>{
    try{return readWorkingCopy()}catch{return null}
  });
  const [copy,setCopy]=useState(()=>stored??month.map(p=>p.body));
  const [desk,setDesk]=useState<number>();
  const [picked,setPicked]=useState<number[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [slides,setSlides]=useState<Record<number,number>>({});
  const pilot=currentPackages(packages).find(p=>p.digest===pilotDigest);
  const today=resolveOpsWeekBounds().weekStart;
  const saved=(i:number)=>packages.find(p=>p.campaign?.planningKey===key(i));
  const media=(i:number)=>pilot?.drafts.find(d=>d.id===month[i].source)?.media??[];
  const available=month.flatMap((p,i)=>!saved(i)&&(!p.source||media(i).length)?[i]:[]);
  const selected=picked.filter(i=>available.includes(i));
  const issues=monthIssues(copy);
  const invalid=selected.some(i=>issues[i]);
  const dirty=copy.some((body,i)=>!saved(i)&&body!==stored?.[i]);
  function edit(i:number,text:string){
    setCopy(old=>old.map((value,k)=>k===i?text:value));
    setPicked(old=>old.filter(k=>k!==i));
    setMessage("");
  }
  function saveWorking(){
    if(!stored||issues.some(Boolean)||!window.confirm("Save these public proposals in this browser? Selections, review decisions and dates are excluded."))return;
    try{
      if(JSON.stringify(readWorkingCopy())!==JSON.stringify(stored))throw Error();
      localStorage.setItem(workingCopyKey,JSON.stringify(copy));
      setStored(copy);setMessage("Working copy saved in this browser.");
    }catch{setMessage("Could not save. Check browser storage or changes in another tab.")}
  }
  function download(){
    if(!window.confirm("Download all 12 public proposals for review? No media, notes or decisions are included."))return;
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([reviewSheet(copy)],{type:"text/markdown;charset=utf-8"}));
    link.download=`themela-month-01-r${revision}.md`;
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }
  async function add(){
    if(!selected.length||busy||invalid)return;
    setBusy(true);
    let n=0;
    try{
      for(const i of selected){
        const p=month[i];
        const entry=campaignPackage("themela-health",{
          title:p.title,origin:p.source?"studio":"update",planningKey:key(i),channels:[p.channel],
          parent:p.source?{digest:pilotDigest,id:p.source}:undefined,
        },[copy[i]],offset+Math.floor(i/3),p.source?pilot:undefined);
        const result=await library(entry);
        refresh(result.packages);n++;
      }
      setPicked([]);setMessage(n+" unscheduled drafts added. Open Weekly board and select the corresponding review week.");
    }catch{setMessage(n+" saved. Refresh to check for a new revision or an existing draft.")}
    finally{setBusy(false)}
  }
  return <>
    <div className={styles.bar}>
      <strong>Month one · Revision {revision} · 12 proposals · 4 review weeks</strong>
      <label>Start review <select disabled={busy} value={offset} onChange={e=>setOffset(Number(e.target.value))}>
        {Array.from({length:10},(_,i)=><option key={i} value={i}>{addCalendarDays(today,i*7)}</option>)}
      </select></label>
    </div>
    <p>8 LinkedIn · 4 Instagram · {model?"On-device rewrites available by confirmation.":"Offline writing only. No ready browser model detected."} Check product availability, rights and clinical wording before use.</p>
    {!stored&&<p role="alert">Working copy unavailable. Showing the recommended copy without overwriting local edits.</p>}
    {!pilot&&<p role="alert">Import the original Themela review ZIP to enable the medication carousel. If superseded, review the newer package separately.</p>}
    <div className={styles.tools}>
      <label><input type="checkbox" disabled={busy||!available.length} checked={!!available.length&&available.length===selected.length}
        onChange={e=>setPicked(e.target.checked?available:[])}/> Select available</label>
      <button className={styles.create} disabled={busy||invalid||!selected.length} onClick={add}>Add {selected.length} to weekly review</button>
      <button disabled={busy||!dirty||!stored||issues.some(Boolean)} onClick={saveWorking}>Save working copy</button>
      {!month.some((_,i)=>saved(i))&&<button disabled={busy||issues.some(Boolean)} onClick={download}>Download review sheet</button>}
      <span role="status">{message||(dirty?"Unsaved edits · Save before leaving":"Drafts only · No account or publication date")}</span>
    </div>
    {invalid&&<p role="alert">Check for duplicate, empty or sensitive captions.</p>}
    {themes.map((theme,w)=><div key={theme}>
      <h2>{w+1}. {theme}</h2><p>Proposed review week of {addCalendarDays(today,7*(offset+w))}</p>
      <div className={styles.cards}>{month.slice(w*3,w*3+3).map((p,j)=>{
        const i=w*3+j, assets=media(i), slide=slides[i]??0, entry=saved(i);
        const originalLead=p.body.split("\n\n")[0];
        const lead=copy[i].split("\n\n")[0];
        const alternate=briefs[i].alternate;
        const alternative=lead===alternate?originalLead:alternate;
        const expanded=desk===i&&!entry&&!busy;
        return <article key={p.title} className={`${styles.card} ${expanded?styles.expanded:""}`} data-selected={selected.includes(i)}>
          <div>
          <label><input type="checkbox" aria-label={p.title} disabled={busy||!available.includes(i)}
            checked={selected.includes(i)} onChange={e=>setPicked(e.target.checked?[...picked,i]:picked.filter(k=>k!==i))}/>{p.title}</label>
          <p><small>{p.channel} · {p.source?"Carousel":p.request?"Media needed":"Text"}</small></p>
          {p.request&&!entry&&<p>Studio media to request: {p.request}</p>}
          {p.source&&!assets.length&&!entry&&<p>Waiting for pilot media</p>}
          {pilot&&assets.length>0&&<Media key={assets[slide]} pkg={pilot} id={assets[slide]}/>}
          {assets.length>1&&<nav>{assets.map((id,k)=><button key={id} aria-pressed={slide===k} onClick={()=>setSlides({...slides,[i]:k})}>{k+1}</button>)}</nav>}
          {!entry&&<nav>
            <button disabled={busy||!(lead===originalLead||lead===alternate)} onClick={()=>{
              edit(i,alternative+copy[i].slice(lead.length));
            }}>{lead===alternate?"Original opening":"Try another opening"}</button>
            <button disabled={busy} aria-expanded={expanded} onClick={()=>setDesk(expanded?undefined:i)}>Writing desk</button>
          </nav>}
          {entry?<p>Added to review. Check the weekly board for edits or Package review for older versions.</p>:
            <>
              <textarea rows={12} maxLength={p.channel==="Instagram"?2200:3000} disabled={busy} aria-label={p.title+" copy"} value={copy[i]}
                onChange={e=>edit(i,e.target.value)}/>
              {issues[i]&&<p role="alert">{issues[i]}</p>}              <p className={styles.source}>{briefs[i].review}</p>
            </>}
          </div>
          {expanded&&<WritingDesk key={copy[i]} index={i} body={copy[i]} model={model} close={()=>setDesk(undefined)}
            apply={text=>{edit(i,text);setDesk(undefined);setMessage("Copy changed. Review and reselect this draft.")}}/>}
        </article>;
      })}</div>
    </div>)}
  </>;
}
