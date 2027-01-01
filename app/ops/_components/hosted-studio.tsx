"use client";

import {postLink,tagHome,trackedHome} from "@/lib/ops/studio-post-link";
import {reviewQueue,type Delivery,type Slot} from "@/lib/ops/studio-delivery";
import {StudioHandoff} from "./studio-handoff";
import {creativeFeedback,reasons} from "@/lib/ops/studio-feedback";
import {proposalPlan} from "@/lib/ops/studio-proposals";
import {useEffect,useState} from "react";
import {announcement,carousel,destinations,intents} from "@/lib/ops/studio-five";
import {readStudio,type StudioPackage} from "@/lib/ops/studio-package";
import {claimIssue} from "@/lib/ops/studio-planning";
import {Media} from "./studio-media";
import styles from "./studio.module.css";

type RecordRow={creativeFeedback?:string;reason?:typeof reasons[number];draft:string;choice:"Draft"|"Keep"|"Revise"|"Skip";body:string;note:string;version:number};
type PackageRow={id:string;digest:string;revision:number;parts:number;received:number};
const endpoint="/ops/api/studio/hosted";
type RequestRow={digest:string;draft:string};
export function HostedStudio({packages,initialRequests,now}:{packages:PackageRow[];initialRequests:RequestRow[];now:number}){
  const [refresh,setRefresh]=useState(0);
  const [requests,setRequests]=useState(initialRequests);
  const [clock,setClock]=useState(now);
  useEffect(()=>{
    const timer=setInterval(()=>setClock(Date.now()),60000);
    return ()=>clearInterval(timer);
  },[]);
  const plan=proposalPlan(packages,clock);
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
  const [selected,setIndex]=useState(0);
  const [slide,setSlide]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [dirty,setDirty]=useState(false);
  const [jobs,setJobs]=useState<Delivery[]>([]);
  const [aside,setAside]=useState(false);
  const historical=!!pkg&&!active.some(p=>p.digest===pkg.digest);
  const visible=!pkg?[]:historical
    ?rows.map((_,i)=>i):reviewQueue(pkg.digest,rows,jobs,aside);
  if(dirty&&!visible.includes(selected))visible.push(selected);
  const index=visible.includes(selected)?selected:visible[0]??-1;
  const [links,setLinks]=useState<Record<string,string>>({});
  const row=rows[index];
  const link=row&&links[row.draft];
  const tagged=link?tagHome(row.body,link):row?.body;
  const draft=pkg?.drafts[index];
  const asset=draft?.media[0];
  const multi=pkg?.packageId===carousel;
  const current=packages.find(p=>p.digest===pkg?.digest);
  const previous=current&&packages.filter(p=>p.id===current.id&&p.revision<current.revision)
    .sort((a,b)=>b.revision-a.revision)[0];
  const [times,setTimes]=useState<Record<string,Slot[]>>({});
  const remaining=current?reviewQueue(current.digest,rows,jobs):[];
  const slots=current?times[current.digest]?.filter(s=>remaining.some(i=>rows[i].draft===s.draft)):undefined;
  function changeTime(slot:Slot){
    if(current)setTimes(old=>({...old,[current.digest]:[...(old[current.digest]??[]).filter(t=>t.draft!==slot.draft),slot]}));
  }
  const held=asset==="thursday"||multi||!!current&&Date.now()-current.received>=30*86400000;
  const issue=row?claimIssue(row.body,undefined,asset==="rename"):"";
  function select(i:number){
    if(dirty||busy)return;
    setIndex(i);setSlide(0);setMessage("");
  }
  async function open(p:PackageRow,target?:string){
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
      setLinks(Object.fromEntries(await Promise.all(value.drafts.map(async d=>[d.id,await postLink(value.digest,d.id)]))));
      setRows(value.drafts.map(d=>saved.find(s=>s.draft===d.id)??{draft:d.id,body:d.body,choice:"Draft",version:0,note:""}));
      setAside(!!target);setPkg(value);select(Math.max(0,value.drafts.findIndex(d=>d.id===target)));
    }catch{setMessage("Could not verify this package. Refresh and check your session.")}
    finally{setBusy(false)}
  }
  function edit(patch:Partial<RecordRow>){
    setIndex(index);
    setRows(rows.map((r,i)=>i===index?{...r,...patch}:r));setDirty(true);setMessage("Unsaved changes");
  }
  async function reuseEarlierNote(){
    if(!previous||busy||row.creativeFeedback||historical)return;
    setBusy(true);
    try{
      const response=await fetch(endpoint+"?digest="+previous.digest,{cache:"no-store",mode:"same-origin"});
      if(!response.ok)throw Error();
      const prior:RecordRow[]=await response.json();
      const earlier=prior.find(r=>r.draft===row.draft&&r.choice==="Revise");
      if(!earlier?.note.trim()){
        setMessage("No previous revision note for this caption.");
        return;
      }
      edit({choice:"Revise",creativeFeedback:earlier.note});
      setMessage("Copied from revision "+previous.revision+". Review for public sharing before saving. Nothing sent.");
    }catch{setMessage("Unable to load previous revision note.")}
    finally{setBusy(false)}
  }
  async function save(decision:RecordRow=row){
    if(!pkg||busy||historical)return;
    if(decision.choice==="Keep"&&!multi&&link)decision={...decision,body:tagHome(decision.body,link)};
    if(decision.choice==="Revise"&&!creativeFeedback.safeParse(decision.creativeFeedback??"").success){
      setMessage("Remove sensitive or unsupported material from Creative feedback for Studio. Keep private details in Ops.");return;
    }
    setBusy(true);
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},mode:"same-origin",
        body:JSON.stringify({...decision,reason:decision.choice==="Revise"?decision.reason??reasons[0]:undefined,digest:pkg.digest})});
      if(!response.ok)throw Error();
      const {version}=await response.json();
      setRefresh(n=>n+1);
      window.dispatchEvent(new Event("marketing-review-saved"));
      setRows(rows.map((r,i)=>i===index?{...decision,version}:r));setDirty(false);setMessage(decision.choice==="Revise"?"Queued for Studio pickup. Private note stays in Ops.":"Review saved. Nothing sent to scheduler.");
      setRequests(previous=>{
        const rest=previous.filter(r=>r.digest!==pkg.digest||r.draft!==decision.draft);
        return decision.choice==="Revise"?[...rest,{digest:pkg.digest,draft:decision.draft}]:rest;
      });
    }catch{setMessage("Save blocked. Copy your changes before refreshing to check for a newer decision or revision.")}
    finally{setBusy(false)}
  }
  const label=(p:PackageRow)=>p.id===announcement?"Announcement week":p.id===carousel?"Carousel alternative":p.id.replace("themela-five-","");
  const weekly = active.filter(p => plan.weekly.includes(p.id));
  const following = active.filter(p => plan.next.includes(p.id));
  const earlier = plan.past.flatMap(slot=>active.filter(p=>p.id===slot.id));
  const reserve = active.filter(p => !weekly.includes(p)&&!following.includes(p)&&!earlier.includes(p));
  const collectionButton = (p: PackageRow) => (
    <button key={p.digest} disabled={dirty || busy} aria-pressed={pkg?.digest === p.digest}
      onClick={() => open(p)}>{label(p)} · r{p.revision}</button>
  );
  return <main className={styles.studio}>
    <header><div><small>THEMELA HEALTH · PRIVATE REVIEW</small><h1>Marketing inbox</h1>
      <p>{active.length} collections · Keep saves a draft. Send to scheduler authorizes publication.</p></div></header>
    <p>Keep records an editorial preference only. Check release status, clinical meaning and rights before use.</p>
    <nav aria-label="Upcoming week">
      <strong>Review week of {plan.start}</strong>
      {weekly.length ? weekly.map(collectionButton) : "No fresh three-creative collection available."}
    </nav>
    <nav aria-label="Following week">
      <strong>Next proposal · {plan.nextStart}</strong>
      {following.length ? following.map(collectionButton) : "More reserve content needed."}
    </nav>
    <p>Each Monday (New York time), the next proposal becomes the badge week. {plan.remaining} more weeks in reserve.</p>
    <section className="rounded-xl border border-teal-200 bg-teal-50 p-4">
      <StudioHandoff onJobs={setJobs} disabled={dirty||busy} refresh={refresh} slots={slots} changeTime={changeTime} proposal={current&&[...weekly,...following,...earlier].includes(current)?current.digest:undefined}/>
      <p>Check the proposed account and time before sending. Skip sets this caption aside.</p>
      <details>
        <summary className="cursor-pointer font-semibold">Revision queue · {requests.length} captions</summary>
        <p>Choose Request changes and save. Open a request here to review the private note. Only the selected reason, draft identifiers and Creative feedback for Studio are shared. Pickup requires the local relay. Save a different decision to close the request.</p>
        <nav>{requests.map(r=>{
          const source=active.find(p=>p.digest===r.digest);
          return source&&<button key={r.digest+r.draft} disabled={dirty||busy} onClick={()=>open(source,r.draft)}>{label(source)} · {r.draft}</button>;
        })}</nav>
      </details>
    </section>
    {!!earlier.length&&<details><summary>Past proposals · {earlier.length}</summary>
      <nav>{earlier.map((p,i)=><div key={p.digest}>{plan.past[i].start} {collectionButton(p)}</div>)}</nav>
    </details>}
    <details>
      <summary className="cursor-pointer font-semibold">Reserve · {reserve.length} collections</summary>
      <p>These alternatives and undated drafts are excluded from the weekly badge.</p>
      <nav aria-label="Reserve">{reserve.map(collectionButton)}</nav>
    </details>
    {packages.length>active.length&&<details><summary>Earlier revisions · read only</summary>
      {packages.filter(p=>!active.includes(p)).map(p=><button key={p.digest} disabled={dirty||busy} onClick={()=>open(p)}>{label(p)} · r{p.revision}</button>)}
    </details>}
    <details><summary>Destination verification</summary>
      <p>Campaign landing page · https://themelahealth.com/ · Historical SyncSOAP links unchanged.</p>
      <button disabled={busy||dirty} onClick={verify}>Check provider identities</button>
      {checks.map(c=><p key={c.intent}>{intents[c.intent]} · {c.status}</p>)}
      <p>Company LinkedIn checks approved organic publishing roles. Multi-image and document carousel alternatives remain manual; no Studio credential access is granted.</p>
    </details>
    <p role="status">{message}</p>
    {pkg&&!historical&&<nav>
      <strong>{visible.length} {aside?"returned or skipped":"remaining"} captions</strong>
      <button disabled={busy||dirty} onClick={()=>{setAside(!aside);select(-1)}}>
        {aside?"Back to remaining posts":"View returned and skipped"}
      </button>
    </nav>}
    {pkg&&!visible.length&&!busy&&<p>{aside?"No returned or skipped captions.":"All caught up for this collection."}</p>}
    {pkg&&draft&&row&&<div className={styles.grid}>
      <aside>
        {!multi&&pkg.assets.filter(a=>visible.some(i=>pkg.drafts[i].media[0]===a.id)).map(a=>
          <button key={a.id} disabled={dirty||busy} aria-pressed={asset===a.id}
            onClick={()=>select(visible.find(i=>pkg.drafts[i].media[0]===a.id)!)}>{a.mime==="image/png"&&<Media thumbnail pkg={pkg} id={a.id}/>}{a.id}</button>)}
      </aside>
      <div><Media key={pkg.digest+draft.media[slide]} pkg={pkg} id={draft.media[slide]}/>
        {multi&&draft.media.map((id,i)=><button key={id} aria-pressed={slide===i} onClick={()=>setSlide(i)}>Slide {i+1}</button>)}</div>
      <section onKeyDown={event=>{
        if((event.ctrlKey||event.metaKey)&&event.key==="Enter"){
          event.preventDefault();
          if(dirty&&!event.repeat&&row.choice!=="Revise")void save();
        }
      }}><small>{historical?"Superseded · Read only":held?"Release and claims review":"Unscheduled"} · {row.choice}</small>
        {!multi&&<nav>{destinations.filter(k=>visible.some(i=>rows[i].draft===asset+'--'+k)).map(k=><button key={k} disabled={dirty||busy} aria-pressed={row.draft===asset+"--"+k}
          onClick={()=>select(pkg.drafts.findIndex(d=>d.id===asset+"--"+k))}>{intents[k]}</button>)}</nav>}
        <label>Caption<textarea disabled={busy||historical} rows={9} maxLength={5000} value={row.body} onChange={e=>edit({body:e.target.value,choice:"Draft"})}/></label>
        {!historical&&!multi&&link&&<div className="grid gap-1 text-sm">
          {row.body.includes(link)?<small>Post tracking link included. Review before sending.</small>:
           trackedHome.test(row.body)?<button type="button" disabled={busy} onClick={()=>edit({body:row.body.replace(trackedHome,link),choice:"Draft"})}>Correct tracking link</button>:
           tagged!==row.body&&row.choice!=="Keep"?<small className="break-all">Keep will use this post link {link}</small>:
           <button type="button" disabled={busy} onClick={()=>edit({body:tagged!==row.body?tagged:row.body.trim()+"\n\n"+link,choice:"Draft"})}>
             {tagged!==row.body?"Track homepage link":"Add tracked Themela link"}
           </button>}
        </div>}
        {issue&&<p>{issue}</p>}
        {!historical&&!multi&&(held||issue)&&row.choice!=="Keep"&&<p>Choose Keep to review the editorial hold before scheduling.</p>}
        <label>Studio revision request
          <select className="block w-full rounded-lg border bg-white p-2" disabled={busy||historical}
            value={row.choice==="Revise"?row.reason??reasons[0]:""}
            onChange={e=>edit({choice:"Revise",reason:e.target.value as typeof reasons[number]})}>
            <option disabled value="">Choose a reason to send to Studio</option>
            {reasons.map(reason=><option key={reason}>{reason}</option>)}
          </select>
        </label>
        <label>Creative feedback for Studio
          <small className="block">Shared with Themela Studio when you save a revision request. Use publicly shareable instructions only.</small>
          <textarea rows={3} maxLength={1500} disabled={busy||historical} value={row.creativeFeedback??""}
            placeholder="Show the encounter dashboard before the SOAP draft."
            onChange={e=>edit({creativeFeedback:e.target.value,choice:"Revise"})}/>
        </label>
        {row.note&&<button disabled={busy||historical||!!row.creativeFeedback} onClick={()=>edit({creativeFeedback:row.note,choice:"Revise"})}>Copy private note for review before sharing</button>}
        {previous&&!historical&&!row.creativeFeedback&&<button disabled={busy} onClick={reuseEarlierNote}>
          Copy matching note from revision {previous.revision} for review
        </button>}
        <label>Private revision note (Ops only)<input disabled={busy||historical} maxLength={1500} value={row.note} onChange={e=>edit({note:e.target.value,choice:"Revise"})}/></label>
        <div className={styles.reviewActions}><nav>{(["Keep","Revise","Skip","Draft"] as const).map(choice=><button key={choice} disabled={busy||historical||choice==="Keep"&&(!row.body.trim()||row.choice==="Keep"&&!dirty)} aria-pressed={row.choice===choice} onClick={()=>choice==="Keep"?void save({...row,choice,creativeFeedback:""}):edit({choice})}>{choice==="Revise"?"Request changes":choice}</button>)}</nav>
        <button title={row.choice==="Revise"?undefined:"Ctrl or Command + Enter"} aria-keyshortcuts={row.choice==="Revise"?undefined:"Control+Enter Meta+Enter"} disabled={busy||!dirty||historical} onClick={()=>save()}>{row.choice==="Revise"?"Save and share request with Studio":"Save review"}</button>
        {dirty&&<button disabled={busy} onClick={()=>{setDirty(false);location.reload()}}>Discard and reload</button>}</div>
        {row.choice==="Keep"&&!dirty&&!historical&&<StudioHandoff onJobs={setJobs} key={pkg.digest+row.draft+row.version} single={row}
          slots={slots} changeTime={changeTime} proposal={current&&[...weekly,...following,...earlier].includes(current)?current.digest:undefined}
          disabled={busy} refresh={refresh}/>}
      </section>
    </div>}
  </main>;
}
