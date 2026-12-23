"use client";

import {useEffect,useState} from "react";
import example from "@/docs/themela-public-handoff.json";
import {brands, campaignPackage, channels, comparable, overlap, type Brand, type Candidate, type Channel} from "@/lib/ops/studio-reserve";
import {calendarPlan,handoffSchema,handoffStore,offlineDraft,onDeviceDraft,publicCopy,
  rankHistory,readHandoffs,ready,type Angle,type Brief,type Handoff} from "@/lib/ops/studio-planning";
import {decision,library} from "@/lib/ops/studio-library";
import type {StudioPackage} from "@/lib/ops/studio-package";
import styles from "./studio.module.css";

type Row={pkg:StudioPackage;d:StudioPackage["drafts"][number];review:ReturnType<typeof decision>};
type Idea={brief:Brief; label:string; parent?:Row; origin:"history"|"update"|"studio"; channel:Channel};
type Proposal={idea:Idea;week:number;angle:Angle;channel:Channel;body:string;selected:boolean};
const defaultAudience:Record<Brand,string>={"themela-health":"Outpatient clinicians",syncsafe:"People setting digital boundaries",bringhurstdo:"Clinicians and founders"};
const keyFor=(idea:Idea)=>comparable(idea.brief.publicSummary);
const limits={X:280,LinkedIn:3000,Instagram:2200,Facebook:5000};

export function Planner({brand,sources,weeks,coverage,rows,refresh}:{
  brand:Brand;sources:Candidate[];weeks:string[];coverage:Row[][];rows:Row[];refresh:(items:StudioPackage[])=>void;
}){
  const [target,setTarget]=useState(3);
  const [updates,setUpdates]=useState(readHandoffs);
  const [pending,setPending]=useState<Handoff>();
  const [focus,setFocus]=useState("");
  const [message,setMessage]=useState("");
  const [proposals,setProposals]=useState<Proposal[]>([]);
  const [verified,setVerified]=useState(false);
  const [native,setNative]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{void ready().then(setNative)},[]);
  const plan=calendarPlan(weeks,coverage.map(items=>items.filter(r=>r.review.choice!=="Revise").map(r=>({
    key:r.pkg.campaign?r.pkg.digest:r.pkg.digest+"."+r.d.id,angle:r.pkg.campaign?.angle,kept:r.review.choice==="Keep"
  }))),target);
  const [chosen,setChosen]=useState(()=>Math.max(0,plan.findIndex(p=>p.gaps.length)));
  const week=plan[chosen];
  const active=updates.filter(u=>u.brand===brand);
  const existing=rows.map(r=>r.review.body);
  const ranked=rankHistory(sources,brand,focus||active.map(u=>u.topic).join(" "),existing);
  const used=new Set(rows.map(r=>r.pkg.campaign?.planningKey));
  const pool:Idea[]=[];
  function add(idea:Idea){
    const key=keyFor(idea);
    if(!key||!idea.brief.publicSummary.replace(/https?:\/\/\S+|[@#][\w.]+/gi,"").trim()||used.has(key)||pool.some(p=>overlap(p.brief.publicSummary,idea.brief.publicSummary)>=0.75))return;
    pool.push(idea);
  }
  for(const u of active){
    if([...existing,...sources.map(s=>s.body)].some(body=>overlap(body,u.publicSummary)>=0.75))continue;
    const channel=channels.find(c=>u.suggestedAssets.includes((c.toLowerCase()+"-post") as Handoff["suggestedAssets"][number]))??"LinkedIn";
    add({brief:u,label:"Product update",origin:"update",channel});
  }
  for(const {post,reason} of ranked){
    if(reason)continue;
    if(post.body.length>1400)continue;
    add({label:"Posted "+post.date,origin:"history",channel:post.channel,
      brief:{brand,topic:"Revisiting "+post.channel+" · "+post.date,publicSummary:post.body,
        audience:defaultAudience[brand],claimRestrictions:["Recheck old facts and availability."]}});
  }
  for(const r of rows){
    if(r.pkg.campaign||r.review.choice!=="Keep"||!publicCopy(r.review.body))continue;
    add({label:"Kept Studio asset",origin:"studio",parent:r,channel:"LinkedIn",
      brief:{brand,topic:r.d.id,publicSummary:r.review.body,audience:defaultAudience[brand],claimRestrictions:[]}});
  }
  function prepare(ideas:Idea[]){
    const draft=ideas.slice(0,week.gaps.length).map((idea,i)=>{
      const angle=week.gaps[i];
      const channel=idea.channel;
      return {idea,week:chosen,angle,channel,selected:true,body:offlineDraft(idea.brief,angle,channel)};
    });
    setProposals(draft);setVerified(false);
    setMessage(draft.length+" suggested. "+(week.gaps.length-draft.length)+" open slots remain.");
  }
  function change(i:number,patch:Partial<Proposal>){
    setProposals(prev=>prev.map((p,j)=>i===j?{...p,...patch}:p));
    setVerified(false);
  }
  async function rewrite(i:number){
    const p=proposals[i];
    if(!verified||busy)return;
    setBusy(true);
    try{
      const body=await onDeviceDraft(p.idea.brief,p.angle,p.channel);
      change(i,{body});
      setMessage("Review the new wording before saving.");
    }catch{setMessage("On-device drafting unavailable or output blocked. Your draft is unchanged.")}
    finally{setBusy(false)}
  }
  function invalid(p:Proposal){
    return !publicCopy(p.body)||p.body.length>limits[p.channel]||
      [...existing,...sources.map(s=>s.body)].some(body=>overlap(body,p.body)===1)||
      proposals.some(other=>other!==p&&other.selected&&overlap(other.body,p.body)===1);
  }
  const picked=proposals.filter(p=>p.selected);
  async function save(){
    if(!verified||busy||!picked.length||picked.some(invalid))return;
    setBusy(true);
    let saved=0;
    try{
      for(const p of picked){
        const {idea,angle,channel}=p;
        const link=idea.parent;
        const entry=campaignPackage(brand,{
          title:idea.brief.topic,origin:idea.origin,channels:[channel],angle,planningKey:keyFor(idea),
          parent:link?{digest:link.pkg.digest,id:link.d.id}:undefined,
        },[p.body],p.week,link?.pkg);
        if(entry.reviewWeek!==weeks[p.week])throw Error();
        const result=await library(entry);
        refresh(result.packages);
        saved++;
        setProposals(prev=>prev.filter(item=>item!==p));
      }
      setMessage(saved+" drafts added to the week of "+week.week+". Review them on the weekly board.");
    }catch{setMessage(saved+" saved. Check for a repeated source, revised package or storage error. Reload before retrying.")}
    finally{setBusy(false);setVerified(false)}
  }
  return <fieldset className={styles.planner} disabled={busy}>
    <div className={styles.bar}><h2>Editorial planner</h2>
      <label>Ideas per week <select value={target} onChange={e=>{setTarget(Number(e.target.value));setProposals([]);setVerified(false)}}>
        {[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}
      </select></label>
    </div>
    <p>One campaign counts once across channels. Skipped and revision requests leave a gap. Dates are for review only.</p>
    <div className={styles.weeks}>{plan.map((w,i)=><button key={w.week} title={"Plan "+w.week}
      aria-pressed={chosen===i} onClick={()=>{setChosen(i);setProposals([]);setVerified(false);setMessage("")}}>
      {w.week.slice(5).replace("-","/")}<strong>{w.ideas}/{target}</strong>
    </button>)}</div>
    <div className={styles.reserveGrid}>
      <div>
        <h3>Public product handoffs</h3>
        <label>Read a public handoff
          <input type="file" accept=".json" aria-label="Read public handoff" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value="";setPending(undefined);
            if(!file)return;
            try{
              if(file.size>16384)throw Error();
              const item=handoffSchema.parse(JSON.parse(await file.text()));
              if(item.brand!==brand){setMessage("Select the matching brand first.");return}
              setPending(item);setMessage("");
            }catch{setMessage("Rejected handoff. Check brand, allowed fields, public copy and approval requirement.")}
          }}/>
        </label>
        {brand==="themela-health"&&<button onClick={()=>{setPending(handoffSchema.parse(example));setMessage("")}}>Preview example handoff</button>}
        {pending&&<div className={styles.brief}>
          <strong>{pending.topic}</strong><p>{pending.publicSummary}</p><p>{pending.audience}</p>
          <p>{pending.claimRestrictions.join(" · ")}</p>
          <button onClick={()=>{
            const stored=readHandoffs();
            if(stored.some(u=>u.brand===brand&&comparable(u.publicSummary)===comparable(pending.publicSummary))){
              setMessage("Already in the handoff library.");setPending(undefined);return;
            }
            try{
              const next=[pending,...stored];
              if(next.length>150)throw Error();
              localStorage.setItem(handoffStore,JSON.stringify(next));
              setUpdates(next);setPending(undefined);setMessage("Public handoff added.");
            }catch{setMessage("Library full or storage unavailable.")}
          }}>Confirm public handoff</button>
        </div>}
        <h3>Ranked history</h3>
        <input type="search" aria-label="Rank by topic" placeholder="Rank by topic" value={focus} onChange={e=>setFocus(e.target.value)}/>
        {!ranked.length&&<p>No eligible history for {brands[brand].label}. Read an Ops export in the source library.</p>}
        <div className={styles.collection}>{ranked.map(({post,days,hits,reason},i)=>
          <div key={i}><small>{post.channel} · {days===null?"No verified date":days+" days ago"}</small>
            <p>{post.body}</p><span>{reason||hits+" topic matches"} · {post.performance?
              post.performance.actions+" actions / "+post.performance.impressions+" impressions":"No measured performance"}</span>
          </div>)}</div>
      </div>
      <div>
        <p role="status">{message}</p>
        <h3>Week of {week.week} · {week.kept} kept</h3>
        <p>{week.gaps.length?week.gaps.join("  /  "):"Review target reached"}</p>
        <button className={styles.create} disabled={!week.gaps.length||!pool.length}
          onClick={()=>prepare(pool)}>Prepare missing drafts</button>
        <p>{pool.length} unused sources · {native?"On-device rewriting available":"Offline writing templates"}</p>
        {!pool.length&&<p>Confirm a handoff, keep a Studio item or add older posted history to begin.</p>}
        {!proposals.length&&pool.slice(0,8).map(idea=><div key={keyFor(idea)} className={styles.brief}>
          <small>{idea.label}</small><p>{idea.brief.topic}</p>
          <button disabled={!week.gaps.length} onClick={()=>prepare([idea])}>Prepare this idea</button>
        </div>)}
        {proposals.map((p,i)=><div key={keyFor(p.idea)} className={styles.brief}>
          <label><input type="checkbox" checked={p.selected} onChange={e=>change(i,{selected:e.target.checked})}/> {p.idea.brief.topic}</label>
          <small>{p.idea.label} · {p.angle}</small>
          <select aria-label={"Platform "+(i+1)} value={p.channel} onChange={e=>change(i,{channel:e.target.value as Channel})}>
            {channels.map(c=><option key={c}>{c}</option>)}
          </select>
          {p.channel==="Instagram"&&!p.idea.parent?.d.media.length&&<p>Media still needed before publication.</p>}
          <p>{p.idea.brief.publicSummary}</p>
          <p>{[p.idea.brief.audience,...p.idea.brief.claimRestrictions].join(" · ")}</p>
          <textarea rows={6} aria-label={"Proposed copy "+(i+1)} value={p.body} onChange={e=>change(i,{body:e.target.value})}/>
          {invalid(p)&&<p role="alert">Edit sensitive, empty, repeated or overlong copy.</p>}
          {native&&<button disabled={!verified||!p.selected} onClick={()=>rewrite(i)}>Rewrite on device</button>}
        </div>)}
        {proposals.length>0&&<>
          <label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> I verified public use, current facts, rights and claim restrictions for the selected sources and drafts.</label>
          <button className={styles.create} disabled={!verified||!picked.length||picked.some(invalid)} onClick={save}>Add selected drafts</button>
        </>}
      </div>
    </div>
  </fieldset>;
}
