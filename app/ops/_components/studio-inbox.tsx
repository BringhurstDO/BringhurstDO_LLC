"use client";

import { useEffect, useState } from "react";
import { changedItems, decision, library, reviewKey, type Decision } from "@/lib/ops/studio-library";
import { readStudio, type StudioPackage } from "@/lib/ops/studio-package";
import { Media } from "./studio-media";
import { Reserve, loadHistory } from "./studio-reserve";
import { brands } from "@/lib/ops/studio-reserve";
import { IncomingUpdates, MonthReview } from "./studio-month";
import type { Handoff } from "@/lib/ops/studio-planning";
import { checkReturn } from "@/lib/ops/studio-opportunities";
import { draftWeek,handoffStates,readDismissed } from "@/lib/ops/studio-pipeline";
import {parseHandoff} from "@/lib/ops/studio-public-file";
import {launchReturn} from "@/lib/ops/themela-launch";
import {addCalendarDays} from "@/lib/ops/social-performance";
import {Launch,launchStart} from "./studio-launch";
import {InboxDigests} from "./studio-preflight";
import { WeekApproval } from "./studio-approval";
import { Rehearsal } from "./studio-rehearsal";

import {backupEdits,restoreEdits} from "@/lib/ops/studio-editor-backup";
import {GroupCheck} from "./studio-group-check";
import {announcement,carousel,destinations,intents,isFive,lineage,type Intent,type resolveFive} from "@/lib/ops/studio-five";
import {currentPackages} from "@/lib/ops/studio-reserve";
import {claimIssue} from "@/lib/ops/studio-planning";
type Matches=ReturnType<typeof resolveFive>;
type Held=Awaited<ReturnType<typeof draftWeek>>["held"];
import { WeeklyReview } from "./studio-weekly";
import styles from "./studio.module.css";

function Review({pkg,previous,all=[],matches=[]}:{pkg:StudioPackage;previous?:StudioPackage;all?:StudioPackage[];matches?:Matches}){
  const grouped=isFive(pkg);
  const alternative=pkg.packageId===carousel;
  function initial(d:StudioPackage["drafts"][number]){
    if(grouped){
      const prior=lineage(pkg,d.id,all).find(p=>localStorage.getItem(reviewKey(p,d.id))!==null);
      if(prior)return decision(prior,d);
    }
    return decision(pkg,d);
  }
  const [rows,setRows]=useState(()=>pkg.drafts.map(initial));
  const [index,setIndex]=useState(0);
  const [slide,setSlide]=useState(0);
  const [message,setMessage]=useState("");
  const current=pkg.drafts[index];
  const row=rows[index];
  const asset=current.media[0];
  const intent=destinations.find(key=>current.id===asset+"--"+key);
  const target=matches.find(t=>t.intent===intent);
  const variant=(media:string,key:Intent)=>pkg.drafts.findIndex(d=>d.id===media+"--"+key);
  const issue=grouped?claimIssue(row.body,undefined,asset==="rename"):"";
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
        {grouped?<nav aria-label="Creatives">{pkg.assets.map(a=>
          <button key={a.id} aria-pressed={asset===a.id} onClick={()=>select(variant(a.id,intent??"brand-linkedin"))}>
            {({rename:"Introducing Themela",listen:"The encounter dashboard",thursday:"Stopped on Thursday",pause:"Pause recording",cough:"No fever, still coughing",question:"What would you change?",review:"Review the plan",source:"Who gave the history?",pilot:"Pilot invitation",room:"Room for the visit",pressure:"Blood pressure",read:"Read the draft",weeks:"Timeline",chart:"Chart review",words:"Patient wording",pausevisit:"Pause the visit",decision:"Clinical decisions",pilotnote:"Pilot feedback"} as Record<string,string>)[a.id]??a.id} <small>{destinations.filter(k=>rows[variant(a.id,k)].choice!=="Draft").length}/5</small>
          </button>)}</nav>:<nav aria-label="Drafts">{pkg.drafts.map((d,i)=>
          <button key={d.id} aria-pressed={i===index} onClick={()=>select(i)}>
            {String(i+1).padStart(2,"0")}　{d.id}<small>{rows[i].choice}</small>
          </button>)}</nav>}
      </aside>
      <div>
        {current.media.length?<Media key={current.media[slide]} pkg={pkg} id={current.media[slide]}/>:<p>Text only · No media attached</p>}
        {current.media.length>1 && <nav aria-label="Slides">{current.media.map((id,i)=>
          <button key={id} aria-pressed={slide===i} onClick={()=>setSlide(i)}>{i+1}</button>)}</nav>}
      </div>
      <section>
        <small>UNSCHEDULED　/　{row.choice.toUpperCase()}</small>
        {grouped&&intent?<><h2>{intents[intent]}</h2>
          <nav aria-label="Caption variants">{destinations.map(k=>
            <button key={k} aria-pressed={intent===k} onClick={()=>select(variant(asset,k))}>{intents[k]}</button>)}</nav>
          <p>{target?.name?"Registry · "+target.name+" · Connection unverified":"Held · Missing or ambiguous destination"}</p>
          <p>{asset==="thursday"?"Held · Await release verification for medication history.":"Verify feature availability and rights before publication."}</p>
          {issue&&<p>{issue}</p>}
          {previous&&lineage(pkg,current.id,all).length===1&&<details><summary>Changed · Compare previous review</summary>
            <p>{previous.drafts.filter(d=>d.id===current.id).map(d=>decision(previous,d).body).join("")||"New caption"}</p>
          </details>}
        </>:<h2>{current.id.replaceAll("-"," ")}</h2>}
        <label>Caption<textarea rows={7} maxLength={5000} value={row.body}
          onChange={e=>edit({body:e.target.value,choice:"Draft"})}/></label>
        <label>Revision note · private<input maxLength={1500} placeholder="What should Studio change?" value={row.note}
          onChange={e=>edit({note:e.target.value,choice:"Revise"})}/></label>
        <nav>{(["Keep","Revise","Skip","Draft"] as const).map(choice=>
          <button key={choice} aria-pressed={row.choice===choice} disabled={choice==="Keep"&&!row.body.trim()}
            onClick={()=>edit({choice})}>{choice}</button>)}</nav>
        <p role="status">{message}</p>
        {index+1<rows.length && <button onClick={()=>select(index+1)}>Next draft →</button>}
        {grouped||alternative?<p>Keep saves an editorial choice only. Publication is locked.</p>:<p>Keep makes this caption available in the local single-post editor. It does not approve publication.</p>}
      </section>
      {pkg.packageId===announcement&&matches.length>0&&<GroupCheck key={asset} digest={pkg.digest} asset={asset}
        rows={destinations.map(k=>rows[variant(asset,k)])} select={k=>select(variant(asset,k))}/>}
    </div>
  </>;
}

const noIntake={items:[],rejected:0};
export function StudioInbox({matches,incoming,intake:initialIntake=noIntake,initialView="review",previewHistory,offline=false}:{matches?:Matches;incoming?:{digest:string;id:string;revision:number}[];offline?:boolean;previewHistory?:ReturnType<typeof loadHistory>;intake?:{items:Handoff[];rejected:number};initialView?:string}={}){
  const [intake,setIntake]=useState(initialIntake);
  const [history,setHistory]=useState(()=>previewHistory??loadHistory());
  const [view,setView]=useState(initialView);
  const [reviewDate,setReviewDate]=useState<string>();
  const weekly=view==="weekly";
  const [portfolio,setPortfolio]=useState(false);
  const [collections,setCollections]=useState<StudioPackage[]>([]);
  const [group,setGroup]=useState(announcement);
  const [recovered,setRecovered]=useState(0);
  const [recoveryNote,setRecoveryNote]=useState("");
  const latestGroups=currentPackages(collections);
  const groupPkg=latestGroups.find(p=>p.packageId===group)??latestGroups.find(p=>p.packageId===announcement)??latestGroups[0];
  const [packages,setPackages]=useState<StudioPackage[]>([]);
  const [selected,setSelected]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(true);
  async function acceptDraft(pkg:StudioPackage,items:Handoff[],latest:StudioPackage[]){
    const active=handoffStates(items,[],readDismissed(),latest).filter(s=>s.state==="confirmed").map(s=>s.item);
    await checkReturn(pkg,active);
    const post=launchReturn(pkg);
    if(post){
      if(localStorage.getItem("copy."+post.key)!==null)throw Error("Edited caption. Use individual import to compare.");
      pkg.reviewWeek=addCalendarDays(launchStart(),7*(post.week-1));
    }
    const result=await library(pkg);
    setCollections(result.collections);
    return result;
  }
  const [pickup,setPickup]=useState<string[]>([]);
  const [folderResult,setFolderResult]=useState("");
  const [held,setHeld]=useState<Held>([]);
  useEffect(()=>{
    library().then(async ({packages,collections})=>{
      setCollections(collections);
      const errors:string[]=[];
      for(const item of incoming??[]){
        if([...packages,...collections].some(p=>p.digest===item.digest))continue;
        try{
          const response=await fetch("/ops/api/studio/inbox?digest="+item.digest,{cache:"no-store",mode:"same-origin"});
          if(!response.ok)throw Error("Refresh after signing in.");
          const pkg=await readStudio(await response.blob());
          if(pkg.digest!==item.digest||pkg.packageId!==item.id||pkg.revision!==item.revision)throw Error("Archive identity mismatch.");
          packages=(await acceptDraft(pkg,intake.items,packages)).packages;
        }catch(error){
          errors.push(item.id+" r"+item.revision+" · "+(error instanceof Error?error.message:"Check the package."));
        }
      }
      setPickup(errors);
      setPackages(packages);
      setSelected(packages[0]?.digest||"");
      if(!intake.items.some(i=>i.version===2))return;
      const result=await draftWeek(intake.items,history);
      setPackages(result.packages);
      setSelected(result.packages[0]?.digest||"");
      setHeld(result.held);
      if(result.drafted||result.held.length)
        setMessage(result.drafted+" product update"+(result.drafted===1?"":"s")+" drafted into weekly review"+
          (result.held.length?" · "+result.held.length+" held in Product updates":"")+".");
    }).catch(()=>setMessage("Library unavailable. Check browser storage.")).finally(()=>setBusy(false));
  },[intake,incoming]);
  async function receiveFolder(files:File[]){
    if(busy)return;
    const incoming=files.filter(f=>f.webkitRelativePath.split("/").length===2);
    const briefs=incoming.filter(f=>f.name.endsWith(".public.json"));
    const media=incoming.filter(f=>f.name.endsWith(".zip"));
    if(briefs.length>100||media.length>12||media.reduce((n,f)=>n+f.size,0)>100*1024*1024){
      setMessage("Choose at most 100 public handoffs and 12 ZIPs totaling 100 MiB.");return
    }
    setBusy(true);
    try{
      const items=[...intake.items];
      let rejected=0,added=0;
      for(const f of briefs){
        try{
          if(f.size>16384)throw Error();
          const item=parseHandoff(await f.text());
          if(!items.some(i=>i.publicSummary===item.publicSummary))items.push(item);
        }catch{rejected++}
      }
      let latest=(await library()).packages;
      for(const file of media){
        try{
          const pkg=await readStudio(file);
          const imported=await acceptDraft(pkg,items,latest);
          latest=imported.packages;
          if(imported.added)added++;
        }catch{rejected++}
      }
      setPackages(latest);setSelected(latest[0]?.digest??"");
      setIntake({items,rejected});
      setFolderResult(added+" new packages. "+rejected+" held or invalid. Import edited campaign returns individually.");
    }catch{setMessage("Unable to process this folder. Refresh to see drafts already stored.")}
    finally{setBusy(false)}
  }
  async function importFile(file?:File,delivery?:{digest:string;id:string;revision:number}){
    if((!file&&!delivery)||busy)return;
    setBusy(true);
    setMessage("Checking package and decoding media…");
    try{
      if(delivery){
        const response=await fetch("/ops/api/studio/inbox?digest="+delivery.digest,{cache:"no-store",mode:"same-origin"});
        if(!response.ok)throw Error("Refresh after signing in.");
        file=new File([await response.blob()],"delivery.zip");
      }
      if(!file)return;
      const pkg=await readStudio(file);
      if(delivery&&(pkg.digest!==delivery.digest||pkg.packageId!==delivery.id||pkg.revision!==delivery.revision))throw Error("Archive identity mismatch.");
      const active=handoffStates(intake.items,[],readDismissed(),packages)
        .filter(s=>s.state==="confirmed").map(s=>s.item);
      const returned=await checkReturn(pkg,active);
      const launch=launchReturn(pkg);
      let working:string|null=null;
      if(launch){
        pkg.reviewWeek=addCalendarDays(launchStart(),7*(launch.week-1));
        const edited=localStorage.getItem("copy."+launch.key);
        if(edited!==null&&!packages.some(p=>p.packageId===pkg.packageId&&p.revision===pkg.revision)){
          setMessage("Compare the Studio caption with your working copy before saving.");
          if(!window.confirm("The Studio return has its own caption. Keep your local caption for review instead? Cancel leaves the return unimported."))return;
          working=edited;
        }
      }
      const result=await library(pkg);
      setPackages(result.packages);
      setCollections(result.collections);
      if(result.added&&working!==null)localStorage.setItem(reviewKey(pkg,pkg.drafts[0].id),JSON.stringify({choice:"Draft",body:working,note:"",editId:crypto.randomUUID()}));
      setPickup(items=>items.filter(reason=>!reason.startsWith(pkg.packageId+" r"+pkg.revision+" · ")));
      setSelected(pkg.digest);
      if(isFive(pkg)||pkg.packageId===carousel){setGroup(pkg.packageId);setView("review")}
      else if(launch){setReviewDate(pkg.reviewWeek);setView("review")}
      else if(returned)setView("package");
      else if(view==="review") setView("weekly");
      else if(view==="reserve") setView("package");
      setMessage(result.added?"Imported as unscheduled drafts.":"Already imported. Review preserved.");
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to read package.")}
    finally{setBusy(false)}
  }
  const pkg=packages.find(p=>p.digest===selected);
  const previous=pkg && packages.filter(p=>p.packageId===pkg.packageId && p.revision<pkg.revision).sort((a,b)=>b.revision-a.revision)[0];
  return <InboxDigests.Provider value={incoming?.map(item=>item.digest)??[]}><main className={styles.studio}>
    <header>
      <div><small>BRINGHURSTDO　 /　 THEMELA HEALTH</small><h1>{view==="launch"?"Four-week launch":view==="review"?"Your marketing week":view==="approval"?"Weekly approval":view==="rehearsal"?"Publication readiness":view==="month"?"Four-week campaign":view==="intake"?"Product updates":weekly?"Weekly review":view==="reserve"?"Content reserve":"Review inbox"}</h1>
        <p>{view==="approval"?"Local review and legacy export only":"Local editorial review"}</p></div>
      <label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importFile(e.dataTransfer.files[0])}}>
        {busy?"Please wait…":"Drop a Studio ZIP or choose file"}
        <input type="file" accept=".zip" disabled={busy} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value=""}}/>
      </label>
    </header>
    {folderResult&&<p role="status">{folderResult}</p>}
    {previewHistory&&<p><strong>Offline demonstration with fictional posting history</strong></p>}
    <p role="status">{message}</p>
      {view==="review"&&intake.items.length>0&&<button onClick={()=>setView("intake")}>Review marketing opportunities ({intake.items.length})</button>}
      {!busy&&collections.length>0&&<details className={styles.rationale}>
        <summary>Recover Studio edits</summary>
        <p>Collection captions, choices and private revision notes stay on this device. Store your backup privately. Restore only your own files after loading the same packages. Existing edits are preserved. No approvals are imported.</p>
        <button onClick={()=>{
          try{
            const url=URL.createObjectURL(new Blob([backupEdits(collections)],{type:"application/json"}));
            const a=document.createElement("a");a.href=url;a.download="themela-private-edits.json";a.click();
            setTimeout(()=>URL.revokeObjectURL(url),1500);
          }catch{setRecoveryNote("Could not export the local edits.")}
        }}>Download private edits</button>
        <label> Restore missing edits <input type="file" accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value="";
          if(!file)return;
          try{
            if(file.size>16777216)throw Error();
            const result=restoreEdits(await file.text(),collections);
            setRecovered(n=>n+1);
            setRecoveryNote(result.restored+" restored · "+result.skipped+" existing edits preserved.");
          }catch{setRecoveryNote("Restore failed. Check the file, matching revisions and browser storage.")}
        }}/></label>
        <p role="status">{recoveryNote}</p>
      </details>}
      {!!incoming?.length&&<details open={pickup.length>0}>
        <summary>Studio deliveries · {busy?"Checking…":(incoming.length-pickup.length)+" in library · "+pickup.length+" held"}</summary>
        {pickup.map(reason=><p key={reason} role="alert">{reason}</p>)}
        {incoming.slice().reverse().map(item=>{
          const entry=[...packages,...collections].find(p=>p.digest===item.digest);
          if(!entry)return busy?null:<button key={item.digest} onClick={()=>void importFile(undefined,item)}>Review held package · {item.id} r{item.revision}</button>;
          if(isFive(entry)||entry.packageId===carousel)return latestGroups.includes(entry)&&<button key={entry.digest} onClick={()=>{setGroup(entry.packageId);setView("review")}}>
            {entry.packageId} · r{entry.revision} · {entry.packageId===carousel?"Carousel alternative":"3 creatives"}
          </button>;
          return <button key={entry.digest} onClick={()=>{setSelected(entry.digest);setView("package")}}>
            Review {entry.packageId} · r{entry.revision} · {entry.drafts.length} drafts
          </button>;
        })}
      </details>}
      <nav aria-label="Studio views" className={styles.tabs}>
        <button aria-pressed={view==="review"} onClick={()=>setView("review")}>Review week</button>
        <button aria-pressed={view==="launch"} onClick={()=>setView("launch")}>Launch campaign</button>
        <details open={view!=="review"&&view!=="launch"}><summary>Studio tools</summary>
        <label>Read Studio intake folder
          <input type="file" multiple {...{webkitdirectory:""}} disabled={busy}
            onChange={e=>{void receiveFolder(Array.from(e.target.files??[]));e.target.value=""}}/>
        </label>
        <button aria-pressed={weekly} onClick={()=>setView("weekly")}>Weekly board</button>
        <button aria-pressed={view==="package"} onClick={()=>setView("package")}>Package review</button>
        <button aria-pressed={view==="reserve"} onClick={()=>setView("reserve")}>Content reserve</button>
        <button aria-pressed={view==="month"} onClick={()=>setView("month")}>Four-week campaign</button>
        <button aria-pressed={view==="intake"} onClick={()=>setView("intake")}>Product updates ({intake.items.length})</button>
        {!offline&&<button aria-pressed={view==="approval"} onClick={()=>setView("approval")}>Approve week</button>}
        <button aria-pressed={view==="rehearsal"} onClick={()=>setView("rehearsal")}>Rehearsal</button></details>
      </nav>
      {!busy&&groupPkg&&(view==="review"||view==="reserve")&&<div>
        <h2>Studio collections</h2>
        <nav aria-label="Collections">{latestGroups.slice().sort((a,b)=>Number(a.packageId===carousel)-Number(b.packageId===carousel)||a.packageId.localeCompare(b.packageId)).map(p=>
          <button key={p.digest} aria-pressed={groupPkg===p} onClick={()=>setGroup(p.packageId)}>
            {p.packageId===carousel?"Carousel alternative":p.packageId===announcement?"Proposed week · Dec 28, 2026":"Undated · "+p.packageId.slice(13).replace("reserve-0","Reserve ")}
          </button>)}</nav>
        {groupPkg.packageId===carousel?<p>Alternative to the dashboard and SOAP launch graphics · Await release verification · Manual delivery only · Publishing locked</p>:<p>{groupPkg.packageId===announcement?"Announcement week":"Undated reserve"} · 3 creatives · 15 captions · Revision {groupPkg.revision} · Publishing locked</p>}
        <Review key={groupPkg.digest+recovered} pkg={groupPkg} matches={matches} all={collections}
          previous={collections.filter(p=>p.packageId===groupPkg.packageId&&p.revision<groupPkg.revision).sort((a,b)=>b.revision-a.revision)[0]}/>
      </div>}
      {busy && !packages.length ? <p>Opening local library…</p> : view==="rehearsal" ? <Rehearsal packages={packages}/> :
      view==="launch"?<Launch packages={packages} refresh={setPackages} review={date=>{setReviewDate(date);setView("review")}}/>:
      view==="review"&&groupPkg&&!packages.length ? null : view==="review" ? <WeekApproval key={reviewDate??"editorial"} initialWeek={reviewDate} editorial memory={{history,reserve:()=>setView("reserve"),
        focus:intake.items.filter(i=>i.brand==="themela-health"&&i.featureStatus==="shipped").map(i=>i.topic).join(" ")}} packages={packages} refresh={setPackages}/> : view==="approval" ? <WeekApproval packages={packages} refresh={items=>setPackages(items)}/> : view==="month" ? <MonthReview packages={packages} refresh={items=>{setPackages(items);setSelected(items[0].digest)}}/> :
      view==="intake" ? <IncomingUpdates intake={intake} packages={packages} held={held} refresh={setPackages}/> :
      view==="reserve" ? <Reserve history={history} setHistory={setHistory} packages={packages} refresh={items=>{setPackages(items);setSelected(items[0].digest)}}/> :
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
  </main></InboxDigests.Provider>;
}
