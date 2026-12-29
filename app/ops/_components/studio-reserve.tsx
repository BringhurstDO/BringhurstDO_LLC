"use client";

import {z} from "zod";
import {publicCopy} from "@/lib/ops/studio-planning";
import { useState } from "react";
import { decision, library } from "@/lib/ops/studio-library";
import { addCalendarDays, resolveOpsWeekBounds } from "@/lib/ops/social-performance";
import { brands, campaignPackage, channels, currentPackages, opsHistoryKey, overlap, postedCandidates,
  suggestCopy, type Brand, type Candidate, type Channel } from "@/lib/ops/studio-reserve";
import type { StudioPackage } from "@/lib/ops/studio-package";
import { Planner } from "./studio-planner";
import { Media } from "./studio-media";
import styles from "./studio.module.css";

const archiveKey="studio.themela.posted.v1";
const remembered=z.array(z.object({
  brand:z.literal("themela-health"),body:z.string().max(5000).refine(publicCopy),channel:z.enum(channels),
  date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  performance:z.object({impressions:z.number().int().positive(),actions:z.number().int().nonnegative()}).optional(),
})).max(500);
function publicArchive(history:Candidate[]){
  return remembered.parse(history.filter(p=>p.brand==="themela-health"&&p.date&&publicCopy(p.body)).slice(0,500));
}
export function loadHistory(){
  let history:Candidate[]=[];
  try{history=postedCandidates(JSON.parse(localStorage.getItem(opsHistoryKey)??"[]"))}catch{}
  try{history.push(...remembered.parse(JSON.parse(localStorage.getItem(archiveKey)??"[]")))}catch{}
  const seen=new Set<string>();
  return history.sort((a,b)=>b.date.localeCompare(a.date)).filter(p=>{
    const key=p.brand+":"+p.body;
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
export function Reserve({packages,refresh,history,setHistory}:{history:Candidate[];setHistory:React.Dispatch<React.SetStateAction<Candidate[]>>;packages:StudioPackage[];refresh:(items:StudioPackage[])=>void}){
  const [planning,setPlanning]=useState(false);
  const [brand,setBrand]=useState<Brand>("themela-health");

  const [query,setQuery]=useState("");
  const [title,setTitle]=useState("");
  const [summary,setSummary]=useState("");
  const [original,setOriginal]=useState<Candidate>();
  const [parent,setParent]=useState<{digest:string;id:string}>();
  const [mediaIndex,setMediaIndex]=useState(0);
  const [week,setWeek]=useState(0);
  const [copies,setCopies]=useState<Partial<Record<Channel,string>>>({});
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const today=resolveOpsWeekBounds().weekStart;
  const active=currentPackages(packages).filter(p=>p.brand===brand);
  const rows=active.flatMap(pkg=>pkg.drafts.map(d=>({pkg,d,review:decision(pkg,d)})));
  const sources=history.filter(h=>h.brand===brand);
  const match=(s:string)=>s.toLowerCase().includes(query.toLowerCase());
  const source=active.find(p=>p.digest===parent?.digest);
  const media=source?.drafts.find(d=>d.id===parent?.id)?.media??[];
  const selected=channels.filter(c=>copies[c]!==undefined);
  const catalog=[...sources.map(s=>s.body),...rows.map(r=>r.review.body)];
  const similar=selected.filter(c=>catalog.some(b=>overlap(b,copies[c]!)>=0.75));
  const repeat=selected.some(c=>sources.some(s=>overlap(s.body,copies[c]!)===1) ||
    rows.some(r=>r.pkg.campaign && r.d.id===c.toLowerCase() && overlap(r.review.body,copies[c]!)===1));
  const weeks=Array.from({length:13},(_,i)=>addCalendarDays(today,i*7));
  const coverage=weeks.map(w=>rows.filter(r=>(r.review.week??r.pkg.reviewWeek??
    localStorage.getItem("studio.week."+r.pkg.digest)??today)===w && r.review.choice!=="Skip"));
  const invalid=selected.some(c=>!copies[c]?.trim()||copies[c]!.length>(c==="X"?280:c==="Instagram"?2200:c==="LinkedIn"?3000:5000));

  function start(body="",name="",old?:Candidate,link?:typeof parent){
    setTitle(name);setSummary(body);setOriginal(old);setParent(link);
    setCopies({});setConfirmed(false);setMediaIndex(0);setMessage("");
  }
  async function save(){
    if(!confirmed || busy || invalid || repeat || !selected.length || !title.trim() || !summary.trim())return;
    setBusy(true);
    try{
      const entry=campaignPackage(brand,{title,origin:parent?"studio":original?"history":"update",parent,channels:selected},
        selected.map(c=>copies[c]!),week,source);
      const result=await library(entry);
      refresh(result.packages);
      start();
      setMessage("Saved "+selected.length+" unscheduled drafts for the week of "+weeks[week]+".");
    }catch{setMessage("Could not save. Check for sensitive text, missing media or unavailable storage.")}
    finally{setBusy(false)}
  }
  return <div className={styles.reserve}>
    <div className={styles.bar}>
      <select aria-label="Reserve brand" value={brand} onChange={e=>{setPlanning(false);setBrand(e.target.value as Brand);start();setQuery("")}}>
        {(Object.keys(brands) as Brand[]).map(b=><option key={b} value={b}>{brands[b].label}</option>)}
      </select>
      {brand==="themela-health" ? <strong>{coverage.filter(w=>w.length).length} of 13 review weeks populated · {rows.filter(r=>r.review.choice==="Keep").length} kept</strong> : <strong>{brand==="syncsafe"?"SyncSafety · Planning paused":"BringhurstDO · Project reposts and research only"}</strong>}
    </div>
    <nav className={styles.tabs}>
      <button aria-pressed={!planning} onClick={()=>setPlanning(false)}>Source library</button>
      {brand==="themela-health" && <button aria-pressed={planning} onClick={()=>setPlanning(true)}>Editorial planner</button>}
    </nav>
    {planning ? <Planner key={brand} brand={brand} weeks={weeks} sources={sources} rows={rows} coverage={coverage} refresh={refresh}/> : <>
    {brand==="themela-health" && <div className={styles.weeks}>{weeks.map((w,i)=>
      <button key={w} aria-pressed={week===i} onClick={()=>{setWeek(i);setConfirmed(false)}} title={"Review week of "+w}>
        {w.slice(5).replace("-","/")}<strong>{coverage[i].length}</strong>
      </button>)}</div>}
    <div className={styles.reserveGrid}>
      <div>
        <h2>Source library</h2>
        <button onClick={()=>start()}>New public update</button>
        <input type="search" aria-label="Search sources" placeholder="Search copy or campaign" value={query} onChange={e=>setQuery(e.target.value)}/>
        <h3>Studio & campaigns</h3>
        <div className={styles.collection}>
          {rows.filter(r=>match(r.review.body+" "+(r.pkg.campaign?.title??r.d.id))).map(({pkg,d,review})=>
            <div key={pkg.digest+d.id}>
              <small>{pkg.campaign?.title??pkg.packageId} · {d.id} · {review.choice}</small>
              <p>{review.body}</p>
              {pkg.campaign?<span>Week of {review.week??pkg.reviewWeek} · {d.media.length} assets</span>:
                <button onClick={()=>start(review.body,d.id,undefined,{digest:pkg.digest,id:d.id})}>Use {d.id} with media</button>}
            </div>)}
        </div>
        <h3>Posted history · {sources.length}</h3>
        <p>Saved drafts may differ from live posts. Check dates, links and claims before reuse.</p>
        <label>Read an Ops package export
          <input type="file" accept=".json" aria-label="Read history JSON" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value="";
            if(!file)return;
            try{
              if(file.size>4*1024*1024)throw Error();
              const data=JSON.parse(await file.text());
              const found=postedCandidates(data?.contentPackages??data);
              if(!found.length)throw Error();
              setHistory(existing=>{
                const seen=new Set<string>();
                return [...found,...existing].sort((a,b)=>b.date.localeCompare(a.date)).filter(item=>{
                  const key=item.brand+":"+item.body;
                  if(seen.has(key))return false;
                  seen.add(key);
                  return true;
                });
              });
              setMessage("Read posted copy for this session. Select its brand to review.");
            }catch{setMessage("No eligible posted drafts in this file. Use an Ops export under 4 MiB.")}
          }}/>
        </label>
        {brand==="themela-health"&&<nav>
          <button disabled={!sources.length} onClick={()=>{
            try{localStorage.setItem(archiveKey,JSON.stringify(publicArchive(sources)));setMessage("Remembered up to 500 posted captions and aggregate activity in this browser.")}
            catch{setMessage("Archive not saved. Check browser storage.")}
          }}>Remember posted history locally</button>
          <button onClick={()=>{localStorage.removeItem(archiveKey);setHistory(loadHistory());setMessage("Removed the remembered archive. Original Ops records and saved drafts remain.")}}>Forget remembered history</button>
        </nav>}
        <div className={styles.collection}>
          {sources.filter(s=>match(s.body)).map((s,i)=><div key={i}>
            <small>{s.channel} · {s.date||"Date unknown"}</small><p>{s.body}</p>
            <button onClick={()=>start(s.body,"",s)}>Refresh this post</button>
          </div>)}
        </div>
      </div>
      <div>
        {brand==="syncsafe"?<p>Campaign creation is paused. Existing drafts remain in Package review.</p>:<>
        <h2>{brand==="bringhurstdo"?"Project repost or research update":"Build a campaign"}</h2>
        <p>Review week of {weeks[week]} · {brands[brand].label} · Local drafts only</p>
        {source && media.length>0 && <div className={styles.reserveMedia}>
          <Media key={source.digest+media[mediaIndex]} pkg={source} id={media[mediaIndex]}/>
          {media.length>1 && media.map((id,i)=><button key={id} aria-pressed={mediaIndex===i} onClick={()=>setMediaIndex(i)}>{i+1}</button>)}
        </div>}
        <label>Campaign name<input type="text" maxLength={100} value={title} onChange={e=>{setTitle(e.target.value);setConfirmed(false)}}/></label>
        <label>Public update<textarea rows={5} maxLength={5000} value={summary} placeholder="Describe one verified change in public language."
          onChange={e=>{setSummary(e.target.value);setCopies({});setConfirmed(false)}}/></label>
        <p>Choose channels to create editable variations. Changing the update resets variations. Old links, mentions and hashtags are removed.</p>
        <nav>{channels.map(c=><button key={c} disabled={!summary.trim()} aria-pressed={copies[c]!==undefined}
          onClick={()=>{setConfirmed(false);setCopies({...copies,[c]:copies[c]===undefined?suggestCopy(summary,c):undefined})}}>{c}</button>)}</nav>
        {selected.map(c=><label key={c}>{c} copy · {copies[c]!.length} characters
          <textarea aria-label={c+" copy"} rows={5} value={copies[c]} onChange={e=>{setCopies({...copies,[c]:e.target.value});setConfirmed(false)}}/>
        </label>)}
        {invalid && <p role="alert">Review empty or overlong variations.</p>}
        {similar.length>0 && <p role="alert">{similar.join(", ")} closely matches existing copy. Check for repetition.</p>}
        {repeat && <p role="alert">Rewrite repeated copy before adding it to the reserve.</p>}
        {selected.includes("Instagram")&&!media.length&&<p>Instagram still needs media before publication.</p>}
        <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked public use, current claims and media rights.</label>
        <button className={styles.create} disabled={!confirmed||!title.trim()||!selected.length||invalid||repeat||busy} onClick={save}>Add to review week</button>
        </>}<p role="status">{message}</p>
      </div>
    </div>
    </>}
  </div>;
}
