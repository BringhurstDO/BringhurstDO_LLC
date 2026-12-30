"use client";

import {useState} from "react";
import {addCalendarDays,postedCalendarDate,resolveOpsWeekBounds,type SocialPerformanceRow} from "@/lib/ops/social-performance";

const labels={posts:"Posts",impressions:"Impressions",reactions:"Reactions",comments:"Comments",saves:"Saves"};
type Metric=keyof typeof labels;
const format=new Intl.NumberFormat("en-US");
function total(rows:SocialPerformanceRow[],metric:Metric){
  if(metric==="posts")return rows.length;
  const values=rows.map(r=>r[metric]).filter((n):n is number=>Number.isFinite(n));
  return values.length?values.reduce((a,b)=>a+b,0):null;
}
const display=(n:number|null)=>n===null?"—":format.format(n);

export function PerformanceCharts({rows,source}:{rows:SocialPerformanceRow[];source:string}){
  const [metric,setMetric]=useState<Metric>("posts");
  const [weeks,setWeeks]=useState(8);
  const [platform,setPlatform]=useState("");
  const [offset,setOffset]=useState(0);
  const channels=[...new Set(rows.map(r=>r.platform))].sort();
  const channel=channels.find(c=>c===platform);
  const end=addCalendarDays(resolveOpsWeekBounds().weekEnd,-offset*7);
  const start=addCalendarDays(end,1-weeks*7);
  const dated=rows.map(row=>({row,date:postedCalendarDate(row.postedAt)}));
  const range=dated.filter(({date,row})=>date&&date>=start&&date<=end&&(!channel||channel===row.platform));
  const posts=range.map(({row})=>row);
  const groups=Array.from({length:weeks},(_,i)=>{
    const day=addCalendarDays(start,i*7);
    return {day,value:total(range.filter(r=>r.date && r.date>=day && r.date<=addCalendarDays(day,6)).map(r=>r.row),metric)};
  });
  const byChannel=channels.filter(c=>!channel||channel===c).map(name=>({name,value:total(posts.filter(p=>p.platform===name),metric)}));
  const max=Math.max(1,...groups.map(g=>g.value??0));
  const peak=Math.max(1,...byChannel.map(g=>g.value??0));
  const missing=dated.filter(r=>!r.date).length;
  return <section className="chartBox">
    <div className="chartHead"><h2>Social performance</h2>
      <select aria-label="Chart platform" value={channel??""} onChange={e=>setPlatform(e.target.value)}>
        <option value="">All platforms</option>{channels.map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="Chart duration" value={weeks} onChange={e=>{setWeeks(Number(e.target.value));setOffset(0)}}>
        {[4,8,12].map(n=><option key={n} value={n}>{n} weeks</option>)}
      </select>
    </div>
    <div className="chartHead"><button aria-label="Earlier weeks" onClick={()=>setOffset(offset+weeks)}>←</button>
      <span>{start} – {end}</span><button aria-label="Later weeks" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-weeks))}>→</button>
      <small>{source}{!offset?" · Current week in progress":""}</small></div>
    <div className="metricTabs">{(Object.keys(labels) as Metric[]).map(k=>
      <button key={k} aria-pressed={metric===k} onClick={()=>setMetric(k)}>{labels[k]}<b>{display(total(posts,k))}</b></button>)}</div>
    {posts.length?<div className="chartPair">
      <div><h3>{labels[metric]} by publishing week</h3>
        <div className="weekBars">{groups.map(({day,value})=><div key={day} title={day+" · "+display(value)}>
          <span>{display(value)}</span><i style={{height:((value??0)/max*118)+"px"}}/><small>{day.slice(5).replace("-","/")}</small>
        </div>)}</div>
      </div>
      <div><h3>By platform</h3>{byChannel.map(({name,value})=><div key={name} className="platformBar">
        {name}<b>{display(value)}</b><div><i style={{width:((value??0)/peak*100)+"%"}}/></div>
      </div>)}</div>
    </div>:<div className="emptyOps">No dated social posts in this selection.</div>}
    <p className="viewNote">Latest available totals for posts published each week, grouped by Monday. A dash means no measurement.
      {metric!=="posts"&&" Coverage: "+posts.filter(p=>Number.isFinite(p[metric])).length+" of "+posts.length+" posts."}
      {missing>0&&" Excluded "+missing+" undated posts."}</p>
  </section>
}
