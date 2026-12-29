"use client";

import {useEffect,useState} from "react";
import {addCalendarDays,resolveOpsWeekBounds} from "@/lib/ops/social-performance";
import {parseOutcomes,recommendation,report,type OutcomeRow,type Post} from "@/lib/ops/campaign-learning";

const metrics={impressions:"Impressions",engagement:"Comments + saves",visits:"Qualified visits",demos:"Demo requests",pilots:"Pilot inquiries"};
const fields=Object.keys(metrics) as (keyof typeof metrics)[];
export function CampaignLearning({posts,now,connected}:{posts:Post[];now:number;connected:boolean}){
  const thisWeek=resolveOpsWeekBounds(new Date(now)).weekStart;
  const [start,setStart]=useState(addCalendarDays(thisWeek,-7));
  const [data,setData]=useState<OutcomeRow[]>([]);
  const [notice,setNotice]=useState("");
  const [choice,setChoice]=useState("");
  const current=report(posts,data,start,now);
  const previous=report(posts,data,addCalendarDays(start,-7),now);
  const idea=recommendation(current,previous);
  const experiment=JSON.stringify([start,idea,current,previous]);
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem("ops.themela.experiment."+start)??"null");
      setChoice(saved?.experiment===experiment&&["Accepted","Declined"].includes(saved.answer)?saved.answer:"");
    }catch{setChoice("")}
  },[start,experiment]);
  const change=(days:number)=>{setStart(addCalendarDays(start,days));setChoice("")};
  const template=posts.filter(p=>p.campaign&&p.content).map(({campaign,content})=>({
    campaign,content,capturedAt:"",qualifiedVisits:null,demoRequests:null,pilotInquiries:null
  }));
  const decide=(answer:string)=>{
    try{
      localStorage.setItem("ops.themela.experiment."+start,JSON.stringify({answer,idea,now,experiment}));
      setChoice(answer);
    }catch{setNotice("Browser storage unavailable. Decision was not saved.")}
  };
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
    <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Themela Health · Campaign learning</p>
    <div className="my-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{start} – {current.end} · New York</h2>
      <div className="flex gap-4 text-sm font-semibold text-teal-800">
        <button onClick={()=>change(-7)}>← Earlier week</button>
        <button disabled={start>=thisWeek} className="disabled:opacity-40" onClick={()=>change(7)}>Later week →</button>
      </div>
    </div>
    {!connected&&<p role="status">Published-post records unavailable. No results inferred.</p>}
    {connected&&!current.posts&&<p>No Themela posts recorded for this week.</p>}
    <div className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {fields.map(k=><div key={k} className="rounded-xl bg-slate-50 p-4">
        <p className="text-sm font-medium">{metrics[k]}</p>
        <p className="my-2 text-2xl font-bold">{current[k].value?.toLocaleString("en-US")??"—"}</p>
        <p className="text-xs text-slate-600">{current[k].coverage}/{current.posts} posts measured</p>
        <p className="mt-2 text-xs">Prior week · {previous[k].value??"—"} ({previous[k].coverage}/{previous.posts})</p>
      </div>)}
    </div>
    <p className="text-sm">{current.posts} published · {current.tracked} unique campaign links · {current.fresh} social snapshots and {current.outcomeFresh} outcome snapshots updated within seven days</p>
    {!!current.channels.length&&<div className="my-4 overflow-x-auto"><table className="w-full text-left text-sm">
      <thead><tr><th>Destination</th><th>Posts</th>{fields.map(k=><th key={k} className="p-2">{metrics[k]}</th>)}</tr></thead>
      <tbody>{current.channels.map(c=><tr key={c.channel} className="border-t border-slate-200"><td>{c.channel}</td><td>{c.posts}</td>
        {fields.map(k=><td className="p-2" key={k}>{c[k].value??"—"}{c[k].coverage<c.posts?" *":""}</td>)}</tr>)}</tbody>
    </table></div>}
    <p className="text-xs text-slate-600">— unavailable · * incomplete coverage. Totals use available snapshots for posts published that week. Posts may have different observation periods.</p>
    <div className="my-4 rounded-xl bg-teal-50 p-4 text-sm">
      <strong>Next experiment</strong>
      {idea?<><p>{idea.delta.toFixed(1)} change in qualified visits per 1,000 impressions versus the prior week. {idea.action}</p>
        <p>Channel mix and observation periods can affect this comparison. Decisions stay in this browser.</p>
        {choice?<p role="status">{choice} · No calendar changes.</p>:<div className="mt-2 flex gap-4 font-semibold"><button onClick={()=>decide("Accepted")}>Accept experiment</button><button onClick={()=>decide("Declined")}>Decline</button></div>}</>:
        <p>No recommendation yet. Both weeks need at least three posts, complete fresh impression and qualified visit data, and a difference of at least 0.1 visits per 1,000 impressions.</p>}
    </div>
    <details className="text-sm"><summary className="cursor-pointer font-semibold">Import aggregate campaign outcomes</summary>
      <p className="my-3">Use verified totals from public marketing links only. Fill capturedAt with a UTC timestamp and leave unknown counts null. Exclude personal and clinical information. Each import replaces this tab’s outcome data until reload.</p>
      {template.length?<><a className="mr-4 underline" download="themela-outcomes.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(template,null,2))}>Download matching template</a>
        <input aria-label="Campaign outcomes" type="file" accept=".json" onChange={async e=>{
          const file=e.currentTarget.files?.[0];e.currentTarget.value="";
          if(!file)return;
          try{
            if(file.size>1048576)throw Error();
            const next=parseOutcomes(await file.text(),posts,Date.now());
            setData(next);setNotice(next.length+" rows loaded in this tab.");
          }catch{setNotice("Import rejected. Check the template, unique link tags, dates and whole counts. Previous data retained.")}
        }}/></>:<p>No unique campaign and content tag pairs available.</p>}
      <p role="status">{notice}</p>
    </details>
  </section>;
}
