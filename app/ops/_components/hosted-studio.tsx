"use client";

import {useState} from "react";
import {announcement,carousel,destinations,intents,proposedWeekIds} from "@/lib/ops/studio-five";
import {readStudio,type StudioPackage} from "@/lib/ops/studio-package";
import {claimIssue} from "@/lib/ops/studio-planning";
import {Media} from "./studio-media";
import styles from "./studio.module.css";

type RecordRow={draft:string;choice:"Draft"|"Keep"|"Revise"|"Skip";body:string;note:string;version:number};
type PackageRow={id:string;digest:string;revision:number;parts:number;received:number};
const endpoint="/ops/api/studio/hosted";
export function HostedStudio({packages}:{packages:PackageRow[]}){
  const [checks,setChecks]=useState<{intent:keyof typeof intents;status:string}[]>([]);
  async function verify(){
    setBusy(true);setChecks([]);setMessage("Checking identities…");
    try{
      const response=await fetch("/ops/api/studio/destinations",{method:"POST",headers:{"x-review":"identity"},mode:"same-origin"});
      if(!response.ok)throw Error();
      setChecks(await response.json());setMessage("");
    }catch{setMessage("Unable to verify destinations.")}
    finally{setBusy(false)}
  }
  const active=packages.filter(p=>!packages.some(q=>q.id===p.id&&q.revision>p.revision));
  const [pkg,setPkg]=useState<StudioPackage>();
  const [rows,setRows]=useState<RecordRow[]>([]);
  const [index,setIndex]=useState(0);
  const [slide,setSlide]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [dirty,setDirty]=useState(false);
  const row=rows[index];
  const draft=pkg?.drafts[index];
  const asset=draft?.media[0];
  const multi=pkg?.packageId===carousel;
  const current=packages.find(p=>p.digest===pkg?.digest);
  const historical=current&&!active.includes(current);
  const held=asset==="thursday"||multi||!!current&&Date.now()-current.received>=30*86400000;
  const issue=row?claimIssue(row.body,undefined,asset==="rename"):"";
  function select(i:number){
    if(dirty||busy)return;
    setIndex(i);setSlide(0);setMessage("");
  }
  async function open(p:PackageRow){
    if(dirty||busy)return;
    setBusy(true);setMessage("Checking media…");
    try{
      const url=endpoint+"?digest="+p.digest;
      const parts:Blob[]=[];
      for(let i=0;i<p.parts;i++){
        const result=await fetch(url+"&part="+i,{cache:"no-store",mode:"same-origin"});
        if(!result.ok)throw Error();
        parts.push(await result.blob());
      }
      const value=await readStudio(new Blob(parts));
      if(value.digest!==p.digest||value.packageId!==p.id||value.revision!==p.revision)throw Error();
      const response=await fetch(url,{cache:"no-store",mode:"same-origin"});
      if(!response.ok)throw Error();
      const saved:RecordRow[]=await response.json();
      setRows(value.drafts.map(d=>saved.find(s=>s.draft===d.id)??{draft:d.id,body:d.body,choice:"Draft",version:0,note:""}));
      setPkg(value);select(0);
    }catch{setMessage("Could not verify this package. Refresh and check your session.")}
    finally{setBusy(false)}
  }
  function edit(patch:Partial<RecordRow>){
    setRows(rows.map((r,i)=>i===index?{...r,...patch}:r));setDirty(true);setMessage("Unsaved changes");
  }
  async function save(){
    if(!pkg||busy||historical)return;
    setBusy(true);
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},mode:"same-origin",
        body:JSON.stringify({...row,digest:pkg.digest})});
      if(!response.ok)throw Error();
      const {version}=await response.json();
      window.dispatchEvent(new Event("marketing-review-saved"));
      setRows(rows.map((r,i)=>i===index?{...r,version}:r));setDirty(false);setMessage("Saved to private review.");
    }catch{setMessage("Save blocked. Copy your changes before refreshing to check for a newer decision or revision.")}
    finally{setBusy(false)}
  }
  const label=(p:PackageRow)=>p.id===announcement?"Announcement week":p.id===carousel?"Carousel alternative":"Undated · "+p.id.replace("themela-five-","");
  const weekly = active.filter(p => proposedWeekIds.includes(p.id));
  const reserve = active.filter(p => !proposedWeekIds.includes(p.id));
  const collectionButton = (p: PackageRow) => (
    <button key={p.digest} disabled={dirty || busy} aria-pressed={pkg?.digest === p.digest}
      onClick={() => open(p)}>{label(p)} · r{p.revision}</button>
  );
  return <main className={styles.studio}>
    <header><div><small>THEMELA HEALTH · PRIVATE REVIEW</small><h1>Marketing inbox</h1>
      <p>{active.length} collections · Drafts only · Publishing locked</p></div></header>
    <p>Keep records an editorial preference only. Check release status, clinical meaning and rights before use.</p>
    <nav aria-label="Upcoming week">
      <strong>Upcoming week</strong>
      {weekly.length ? weekly.map(collectionButton) : "No collection proposed yet."}
    </nav>
    <details>
      <summary className="cursor-pointer font-semibold">Reserve · {reserve.length} collections</summary>
      <p>These alternatives and undated drafts are excluded from the weekly badge.</p>
      <nav aria-label="Reserve">{reserve.map(collectionButton)}</nav>
    </details>
    {packages.length>active.length&&<details><summary>Earlier revisions · read only</summary>
      {packages.filter(p=>!active.includes(p)).map(p=><button key={p.digest} disabled={dirty||busy} onClick={()=>open(p)}>{label(p)} · r{p.revision}</button>)}
    </details>}
    <details><summary>Destination verification · All publishing locked</summary>
      <p>Campaign landing page · https://themelahealth.com/ · Historical SyncSOAP links unchanged.</p>
      <button disabled={busy||dirty} onClick={verify}>Check provider identities</button>
      {checks.map(c=><p key={c.intent}>{intents[c.intent]} · {c.status}</p>)}
      <p>Provider identity alone cannot confirm posting rights.</p>
    </details>
    <p role="status">{message}</p>
    {pkg&&draft&&row&&<div className={styles.grid}>
      <aside><progress aria-label="Review progress" max={rows.length||1} value={rows.filter(r=>r.choice!=="Draft").length}/><strong>{rows.filter(r=>r.choice!=="Draft").length} of {rows.length} reviewed</strong>
        {!multi&&pkg.assets.map(a=><button key={a.id} disabled={dirty||busy} aria-pressed={asset===a.id}
          onClick={()=>select(pkg.drafts.findIndex(d=>d.id===a.id+"--brand-linkedin"))}>{a.mime==="image/png"&&<Media pkg={pkg} id={a.id}/>}{a.id}</button>)}
      </aside>
      <div><Media key={pkg.digest+draft.media[slide]} pkg={pkg} id={draft.media[slide]}/>
        {multi&&draft.media.map((id,i)=><button key={id} aria-pressed={slide===i} onClick={()=>setSlide(i)}>Slide {i+1}</button>)}</div>
      <section><small>{historical?"Superseded · Read only":held?"Held · Verify release and claims":"Unscheduled"} · {row.choice}</small>
        {!multi&&<nav>{destinations.map(k=><button key={k} disabled={dirty||busy} aria-pressed={row.draft===asset+"--"+k}
          onClick={()=>select(pkg.drafts.findIndex(d=>d.id===asset+"--"+k))}>{intents[k]}</button>)}</nav>}
        <label>Caption<textarea disabled={busy||historical} rows={9} maxLength={5000} value={row.body} onChange={e=>edit({body:e.target.value,choice:"Draft"})}/></label>
        {issue&&<p>{issue}</p>}
        <label>Private revision note<input disabled={busy||historical} maxLength={1500} value={row.note} onChange={e=>edit({note:e.target.value,choice:"Revise"})}/></label>
        <div className={styles.reviewActions}><nav>{(["Keep","Revise","Skip","Draft"] as const).map(choice=><button key={choice} disabled={busy||historical||choice==="Keep"&&!row.body.trim()} aria-pressed={row.choice===choice} onClick={()=>edit({choice})}>{choice}</button>)}</nav>
        <button disabled={busy||!dirty||historical} onClick={save}>Save review</button>
        {dirty&&<button disabled={busy} onClick={()=>{setDirty(false);location.reload()}}>Discard and reload</button>}</div>
      </section>
    </div>}
  </main>;
}
