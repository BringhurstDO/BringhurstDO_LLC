"use client";

import {useEffect,useState} from "react";
import {channels,comparable,type Channel} from "@/lib/ops/studio-reserve";
import {library} from "@/lib/ops/studio-library";
import {onDeviceDraft,publicCopy,ready} from "@/lib/ops/studio-planning";
import type {StudioPackage} from "@/lib/ops/studio-package";
import {writingOptions,checks,keptSources,readSlots,rehearsalStore,snapshot,studioRequest,validSlots,verifyMedia,voiceNotes,
  type Destination,type Slot,type Source} from "@/lib/ops/studio-rehearsal";
import { Media } from "./studio-media";
import styles from "./studio.module.css";

function Suggestion({source,replace}:{source:Source;replace:(body:string)=>void}){
  const [native,setNative]=useState(false);
  const [busy,setBusy]=useState(false);
  const [proposal,setProposal]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{void ready().then(setNative)},[]);
  const body=source.review.body;
  const options=writingOptions(body);
  async function rewrite(){
    if(!publicCopy(body)||!window.confirm("I confirm this caption is public and may be rewritten on this device.\n\n"+body))return;
    setBusy(true);
    try{
      setProposal(await onDeviceDraft({brand:"themela-health",topic:"Clinical documentation",
        publicSummary:body,audience:"Outpatient clinicians",claimRestrictions:["Keep demo labels. Do not add claims or links."]},
        "Workflow",channels.find(c=>c.toLowerCase()===source.draft.id)??"LinkedIn"));
    }catch{setError("Rewrite unavailable. Your caption is unchanged.")}
    finally{setBusy(false)}
  }
  return <details><summary>Writing review</summary>
    <p>Start with a documentation moment, preserve clinical meaning and give the reader one specific invitation.</p>
    {voiceNotes(body).map(note=><p key={note}>{note}</p>)}
    <nav>{options.map(o=><button key={o.label} onClick={()=>setProposal(o.body)}>{o.label}</button>)}</nav>
    {native?<button disabled={busy} onClick={rewrite}>Rewrite on device</button>:<p>Offline editorial prompts · No installed browser model detected</p>}
    {error&&<p>{error}</p>}
    {proposal&&<>
      <textarea aria-label="Suggested caption" rows={6} value={proposal} onChange={e=>setProposal(e.target.value)}/>
      <button disabled={!publicCopy(proposal)||proposal.length>5000} onClick={()=>replace(proposal)}>Save as draft for fresh review</button>
    </>}
  </details>;
}

function Request({source,platform}:{source:Source;platform:Channel}){
  const [format,setFormat]=useState("graphic");
  const [brief,setBrief]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const allowed=publicCopy(brief);
  function download(){
    const payload=studioRequest(source,platform,format,brief);
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    a.download="themela-"+format+".request.json";
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  return <details><summary>Request media from Themela Studio</summary>
    <p>Download a request for synthetic draft media. No file is sent automatically.</p>
    <select aria-label="Requested format" value={format} onChange={e=>{setFormat(e.target.value);setConfirmed(false)}}>
      <option value="graphic">Graphic</option><option value="video">Video</option><option value="carousel">Carousel</option>
    </select>
    <textarea aria-label="Public media brief" rows={4} maxLength={600} placeholder="Describe only the public scene or graphic."
      value={brief} onChange={e=>{setBrief(e.target.value);setConfirmed(false)}}/>
    {brief&&!allowed&&<p role="alert">Check this brief for sensitive or unsupported language.</p>}
    <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> This brief is public and uses fictional examples.</label>
    <button disabled={!confirmed||!allowed} onClick={download}>Download request</button>
  </details>;
}

const checklist=["Clinical wording and availability checked","Media rights, slide order and accessibility checked","Destination, time and links checked"];
function Editor({source,slots,commit,replace}:{source:Source;slots:Slot[];commit:(d:Destination)=>Promise<void>;replace:(body:string)=>void}){
  const {draft,pkg,review}=source;
  const slot=slots.find(s=>s.key===source.key);
  const [platform,setPlatform]=useState<Channel>(slot?.platform??channels.find(c=>c.toLowerCase()===draft.id)??"LinkedIn");
  const [account,setAccount]=useState<Destination["account"]>(slot?.account??"practice");
  const [time,setTime]=useState(()=>{
    if(!slot)return "";
    const date=new Date(slot.when);
    return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  });
  const [checked,setChecked]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const dest={platform,account,when:Number.isFinite(Date.parse(time))?new Date(time).toISOString():""};
  const errors=checks(source,dest,slots);
  const scheduled=!!slot;
  return <div className={styles.reserveGrid}>
    <div>
      <small>THEMELA HEALTH · {draft.id}</small>
      <p className={styles.caption}>{review.body}</p>
      {draft.media.map(id=><Media key={id} pkg={pkg} id={id}/>)}
    </div>
    <div>
      <fieldset disabled={busy||scheduled} className={styles.planner}>
        <label>Platform <select aria-label="Rehearsal platform" value={platform} disabled={!!pkg.campaign}
          onChange={e=>{setPlatform(e.target.value as Channel);setChecked([])}}>
          {channels.map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label>Mock destination <select value={account} onChange={e=>{setAccount(e.target.value as Destination["account"]);setChecked([])}}>
          <option value="practice">Themela Health · Practice demo</option>
          <option value="education">Themela Health · Education demo</option>
        </select></label>
        <label>Rehearsal time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          <input aria-label="Rehearsal time" type="datetime-local" value={time} onChange={e=>{setTime(e.target.value);setChecked([])}}/>
        </label>
        {!scheduled && <>
          {errors.map(e=><p role="alert" key={e}>{e}</p>)}
          {checklist.map(c=><label key={c}><input type="checkbox" checked={checked.includes(c)}
            onChange={e=>setChecked(e.target.checked?[...checked,c]:checked.filter(x=>x!==c))}/>{c}</label>)}
          <button className={styles.create} disabled={!!errors.length||checked.length!==checklist.length} onClick={async()=>{
            setBusy(true);try{await commit(dest)}finally{setChecked([]);setBusy(false)}
          }}>Approve rehearsal only</button>
        </>}
      </fieldset>
      {scheduled&&<p>Cancel the calendar entry before changing this rehearsal.</p>}
      <Suggestion source={source} replace={replace}/>
      <Request key={platform} source={source} platform={platform}/>
    </div>
  </div>;
}

export function Rehearsal({packages}:{packages:StudioPackage[]}){
  const [sources,setSources]=useState(()=>keptSources(packages));
  const [selected,setSelected]=useState(sources[0]?.key);
  const [entries,setEntries]=useState(readSlots);
  const [message,setMessage]=useState("");
  const source=sources.find(s=>s.key===selected)??sources[0];
  const active=validSlots(entries,sources);
  useEffect(()=>{
    function reload(){
      void library().then(({packages})=>{setSources(keptSources(packages));setEntries(readSlots())});
    }
    window.addEventListener("storage",reload);
    window.addEventListener("focus",reload);
    return ()=>{window.removeEventListener("storage",reload);window.removeEventListener("focus",reload)};
  },[]);
  function persist(next:Slot[]){
    localStorage.setItem(rehearsalStore,JSON.stringify(next));setEntries(next);
  }
  async function commit(dest:Destination){
    try{
      await verifyMedia(source);
      const fresh=keptSources((await library()).packages);
      const row=fresh.find(s=>s.key===source.key);
      setSources(fresh);
      const slots=validSlots(readSlots(),fresh);
      if(!row||snapshot(row,dest)!==snapshot(source,dest)||checks(row,dest,slots).length)throw Error();
      if(slots.some(s=>s.key===row.key||(s.platform===dest.platform&&s.account===dest.account&&
        fresh.some(v=>v.key===s.key&&comparable(v.review.body)===comparable(row.review.body))))){
        setMessage("Duplicate rehearsal blocked.");return;
      }
      persist([...slots,{...dest,key:row.key,signature:snapshot(row,dest),approvedAt:new Date().toISOString()}]);
      setMessage("Rehearsal saved locally. No live job created.");
    }catch{setMessage("Source changed, slot unavailable or storage failed. Recheck before approval.")}
  }
  function replace(body:string){
    try{
      const latest=JSON.parse(localStorage.getItem(source.key)??"null");
      if(!latest||latest.editId!==source.review.editId||latest.body!==source.review.body||latest.choice!=="Keep")throw Error();
      localStorage.setItem(source.key,JSON.stringify({...latest,body,choice:"Draft",editId:crypto.randomUUID()}));
      setSources(keptSources(packages));
      setMessage("Caption returned to Draft. Review again on the weekly board.");
    }catch{setMessage("Refresh to check the latest review.")}
  }
  return <div className={styles.reserve}>
    <h2>Rehearsal calendar</h2>
    <p>Only fictional destinations are available. Rehearsals stay in this browser. Nothing will publish.</p>
    {entries.length>active.length&&<p role="alert">A previous approval has expired because the source changed.</p>}
    {active.sort((a,b)=>a.when.localeCompare(b.when)).map(s=>
      <div key={s.key} className={styles.tools}>
        <strong>{new Date(s.when).toLocaleString()} · {s.platform} · {s.account} demo</strong>
        <span>{sources.find(r=>r.key===s.key)?.review.body.slice(0,65)}</span>
        <button onClick={()=>{try{persist(readSlots().filter(v=>v.signature!==s.signature));setMessage("Rehearsal cancelled.")}catch{setMessage("Cancel failed.")}}}>Cancel rehearsal</button>
      </div>)}
    <p role="status">{message}</p>
    {source?<><select aria-label="Kept draft" value={source.key} onChange={e=>{setSelected(e.target.value);setMessage("")}}>
      {sources.map(s=><option key={s.key} value={s.key}>{s.pkg.campaign?.title??s.pkg.packageId} · {s.draft.id}</option>)}
    </select>
    <Editor key={source.key+source.review.editId+active.some(s=>s.key===source.key)} source={source} slots={active} commit={commit} replace={replace}/>
    </>:<p>Choose Keep on a Themela Health draft in Weekly board to begin.</p>}
  </div>;
}
