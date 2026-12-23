"use client";

import { useEffect, useState } from "react";
import { changedItems, decision, library, reviewKey, type Decision } from "@/lib/ops/studio-library";
import { readStudio, type StudioPackage } from "@/lib/ops/studio-package";
import { Media } from "./studio-media";
import { Reserve } from "./studio-reserve";
import { brands } from "@/lib/ops/studio-reserve";
import { IncomingUpdates, MonthReview } from "./studio-month";
import type { Handoff } from "@/lib/ops/studio-planning";
import { draftWeek } from "@/lib/ops/studio-pipeline";
import { WeekApproval } from "./studio-approval";
import { Rehearsal } from "./studio-rehearsal";

type Held=Awaited<ReturnType<typeof draftWeek>>["held"];
import { WeeklyReview } from "./studio-weekly";
import styles from "./studio.module.css";

function Review({pkg,previous}:{pkg:StudioPackage;previous?:StudioPackage}){
  const [rows,setRows]=useState(()=>pkg.drafts.map(d=>decision(pkg,d)));
  const [index,setIndex]=useState(0);
  const [slide,setSlide]=useState(0);
  const [message,setMessage]=useState("");
  const current=pkg.drafts[index];
  const row=rows[index];
  function select(i:number){setIndex(i);setSlide(0);setMessage("")}
  function edit(change:Partial<Decision>){
    const next={...row,...change,editId:crypto.randomUUID()};
    try{
      localStorage.setItem(reviewKey(pkg,current.id),JSON.stringify(next));
      setRows(rows.map((r,i)=>i===index?next:r));
      setMessage("Saved in this browser");
    }catch{setMessage("Unable to save. Check browser storage.")}
  }
  const count=rows.filter(r=>r.choice!=="Draft").length;
  return <>
    {previous && <p>Since revision {previous.revision} · {changedItems(pkg,previous).join(", ")||"No changes"}</p>}
    <div className={styles.grid}>
      <aside>
        <strong>{count} of {rows.length} reviewed</strong>
        <progress value={count} max={rows.length}/>
        <nav aria-label="Drafts">{pkg.drafts.map((d,i)=>
          <button key={d.id} aria-pressed={i===index} onClick={()=>select(i)}>
            {String(i+1).padStart(2,"0")}　{d.id}<small>{rows[i].choice}</small>
          </button>)}</nav>
      </aside>
      <div>
        {current.media.length?<Media key={current.media[slide]} pkg={pkg} id={current.media[slide]}/>:<p>Text only · No media attached</p>}
        {current.media.length>1 && <nav aria-label="Slides">{current.media.map((id,i)=>
          <button key={id} aria-pressed={slide===i} onClick={()=>setSlide(i)}>{i+1}</button>)}</nav>}
      </div>
      <section>
        <small>UNSCHEDULED　/　{row.choice.toUpperCase()}</small>
        <h2>{current.id.replaceAll("-"," ")}</h2>
        <label>Caption<textarea rows={7} maxLength={5000} value={row.body}
          onChange={e=>edit({body:e.target.value,choice:"Draft"})}/></label>
        <label>Revision note · private<input maxLength={1500} placeholder="What should Studio change?" value={row.note}
          onChange={e=>edit({note:e.target.value,choice:"Revise"})}/></label>
        <nav>{(["Keep","Revise","Skip","Draft"] as const).map(choice=>
          <button key={choice} aria-pressed={row.choice===choice} disabled={choice==="Keep"&&!row.body.trim()}
            onClick={()=>edit({choice})}>{choice}</button>)}</nav>
        <p role="status">{message}</p>
        {index+1<rows.length && <button onClick={()=>select(index+1)}>Next draft →</button>}
        <p>Keep makes this caption available in the local single-post editor. It does not approve publication.</p>
      </section>
    </div>
  </>;
}

const noIntake={items:[],rejected:0};
export function StudioInbox({intake=noIntake,initialView="weekly"}:{intake?:{items:Handoff[];rejected:number};initialView?:string}={}){
  const [view,setView]=useState(initialView);
  const weekly=view==="weekly";
  const [portfolio,setPortfolio]=useState(false);
  const [packages,setPackages]=useState<StudioPackage[]>([]);
  const [selected,setSelected]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(true);
  const [held,setHeld]=useState<Held>([]);
  useEffect(()=>{
    library().then(async ({packages})=>{
      setPackages(packages);
      setSelected(packages[0]?.digest||"");
      if(!intake.items.some(i=>i.version===2))return;
      const result=await draftWeek(intake.items);
      setPackages(result.packages);
      setSelected(result.packages[0]?.digest||"");
      setHeld(result.held);
      if(result.drafted||result.held.length)
        setMessage(result.drafted+" product update"+(result.drafted===1?"":"s")+" drafted into weekly review"+
          (result.held.length?" · "+result.held.length+" held in Product updates":"")+".");
    }).catch(()=>setMessage("Library unavailable. Check browser storage.")).finally(()=>setBusy(false));
  },[intake]);
  async function importFile(file?:File){
    if(!file||busy)return;
    setBusy(true);
    setMessage("Checking package and decoding media…");
    try{
      const pkg=await readStudio(file);
      const result=await library(pkg);
      setPackages(result.packages);
      setSelected(pkg.digest);
      if(view==="reserve") setView("package");
      setMessage(result.added?"Imported as unscheduled drafts.":"Already imported. Review preserved.");
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to read package.")}
    finally{setBusy(false)}
  }
  const pkg=packages.find(p=>p.digest===selected);
  const previous=pkg && packages.filter(p=>p.packageId===pkg.packageId && p.revision<pkg.revision).sort((a,b)=>b.revision-a.revision)[0];
  return <main className={styles.studio}>
    <header>
      <div><small>BRINGHURSTDO　 /　 THEMELA HEALTH</small><h1>{view==="approval"?"Weekly approval":view==="rehearsal"?"Publication readiness":view==="month"?"Four-week campaign":view==="intake"?"Product updates":weekly?"Weekly review":view==="reserve"?"Content reserve":"Review inbox"}</h1>
        <p>Browser library · No publishing or scheduling</p></div>
      <label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importFile(e.dataTransfer.files[0])}}>
        {busy?"Please wait…":"Drop a Studio ZIP or choose file"}
        <input type="file" accept=".zip" disabled={busy} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value=""}}/>
      </label>
    </header>
    <p role="status">{message}</p>
      <nav aria-label="Studio views" className={styles.tabs}>
        <button aria-pressed={weekly} onClick={()=>setView("weekly")}>Weekly board</button>
        <button aria-pressed={view==="package"} onClick={()=>setView("package")}>Package review</button>
        <button aria-pressed={view==="reserve"} onClick={()=>setView("reserve")}>Content reserve</button>
        <button aria-pressed={view==="month"} onClick={()=>setView("month")}>Four-week campaign</button>
        <button aria-pressed={view==="intake"} onClick={()=>setView("intake")}>Product updates ({intake.items.length})</button>
        <button aria-pressed={view==="approval"} onClick={()=>setView("approval")}>Approve week</button>
        <button aria-pressed={view==="rehearsal"} onClick={()=>setView("rehearsal")}>Rehearsal</button>
      </nav>
      {busy && !packages.length ? <p>Opening local library…</p> : view==="rehearsal" ? <Rehearsal packages={packages}/> :
      view==="approval" ? <WeekApproval packages={packages} refresh={items=>setPackages(items)}/> : view==="month" ? <MonthReview packages={packages} refresh={items=>{setPackages(items);setSelected(items[0].digest)}}/> :
      view==="intake" ? <IncomingUpdates intake={intake} packages={packages} held={held}/> :
      view==="reserve" ? <Reserve packages={packages} refresh={items=>{setPackages(items);setSelected(items[0].digest)}}/> :
      !pkg ? <p>Import a Studio ZIP or start a public update in Content reserve.</p> :
      weekly ? <>
        <label><input type="checkbox" checked={portfolio} onChange={e=>setPortfolio(e.target.checked)}/> Include other brands for manual review</label>
        <WeeklyReview key={String(portfolio)+packages.map(p=>p.digest).join()} packages={portfolio?packages:packages.filter(p=>p.brand==="themela-health")}/>
      </> : <>
        <div className={styles.bar}>
          <select aria-label="Studio package" value={selected} onChange={e=>setSelected(e.target.value)}>
            {packages.map(p=><option key={p.digest} value={p.digest}>{brands[p.brand].label} · {p.campaign?.title??p.packageId} · r{p.revision}</option>)}
          </select>
          <span>{pkg.drafts.length} drafts　{pkg.assets.length} assets</span>
        </div>
        <Review key={pkg.digest} pkg={pkg} previous={previous}/>
      </>}
  </main>;
}
