"use client";

import {useState,type ReactNode} from "react";
import {Camera,Mail,Globe} from "lucide-react";
import {addCalendarDays} from "@/lib/ops/social-performance";
import {chronological,type CalendarEntry,type Group} from "@/lib/ops/master-calendar";
import {products} from "@/lib/ops/product-view";
import type {Delivery} from "@/lib/ops/studio-delivery";

const asDate=(ymd:string)=>new Date(ymd+"T12:00:00Z");
const monday=(day:string)=>addCalendarDays(day,-((asDate(day).getUTCDay()+6)%7));
const label=(day:string)=>asDate(day).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric",weekday:"short"});
const order:Group[]=["Pending","Attention","Drafts","Published","History"];
const captions={Pending:"Awaiting publication",Attention:"Needs review",Drafts:"Not scheduled",Published:"Published",History:"Cancelled or archived"};

function PlatformIcon({platform}:{platform:string}){
  return <i aria-hidden className="platformIcon" data-platform={platform}>
    {platform==="Instagram"?<Camera size={17}/>:platform==="LinkedIn"?"in":platform==="Facebook"?"f":platform==="X"?"𝕏":platform==="Email"?<Mail size={15}/>:<Globe size={15}/>}
  </i>;
}
function Entry({entry,controls}:{entry:CalendarEntry;controls?:(job:Delivery)=>ReactNode}){
  const [open,setOpen]=useState(false);
  const {job,id,date,time,brand,platform,destination,group,status,title}=entry;
  const timing=group==="Published"&&job?"Confirmed ":group==="Attention"||group==="History"?"Planned ":"";
  const when=date?timing+label(date)+(time?" · "+time+" ET":""):"Date unavailable";
  return <div className="planItem" data-product={brand} data-group={group}>
    <button type="button" aria-expanded={job?open:undefined} onClick={()=>{
      if(job){setOpen(!open);return}
      const card=document.getElementById(id);
      const disclosure=card?.closest("details");
      if(disclosure)disclosure.open=true;
      card?.focus({preventScroll:true});card?.scrollIntoView({block:"start"});
    }}>
      <span className="planIdentity"><PlatformIcon platform={platform}/><b>{destination||platform}</b></span>
      <span className="planBrand">{products[brand]}{!job&&" · "+platform}</span>
      <span className="planStatus">{status}</span>
      <time dateTime={date}>{date?when:group==="Published"?"Publication time unavailable":"No date"}</time>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {entry.asset&&<img alt="" loading="lazy" src={entry.asset} onError={e=>{e.currentTarget.hidden=true}}/>}
      <span className="planTitle">{title}</span>
    </button>
    {open&&job&&<div className="planDetail">
      <strong>{job.item.account}</strong>
      <p>Original schedule · {label(job.item.date)} · {job.item.time} ET</p>
      <p>{job.item.file}</p>
      <p className="whitespace-pre-wrap">{job.item.body}</p>
      {group==="Published"&&job.url?.startsWith("https://")&&<a href={job.url} target="_blank" rel="noreferrer">View published post ↗</a>}
      {group==="Attention"&&<p>Publication is unconfirmed. Check the destination before retrying.</p>}
      {controls?.(job)}
    </div>}
  </div>;
}

export function CalendarViews({entries,today,loading,controls}:{entries:CalendarEntry[];today:string;loading:boolean;controls?:(job:Delivery)=>ReactNode}){
  const [view,setView]=useState<"Month"|"Week"|"Agenda">("Agenda");
  const [cursor,setCursor]=useState<string>();
  const [selected,select]=useState<Group|"All">("All");
  const sorted=[...entries].sort(chronological);
  const pending=sorted.filter(e=>e.group==="Pending");
  const scheduled=pending.filter(e=>e.status==="Scheduled");
  const next=scheduled[0]?.date;
  const nextTime=scheduled[0]?.time;
  const count=scheduled.filter(e=>e.date===next&&e.time===nextTime).length;
  const visible=sorted.filter(e=>selected==="All"||selected===e.group);
  const anchor=cursor??next??today;
  const month=anchor.slice(0,7)+"-01";
  const start=monday(view==="Month"?month:anchor);
  const nextMonth=addCalendarDays(month,32).slice(0,7)+"-01";
  const days=view==="Week"?7:Math.ceil((asDate(nextMonth).getTime()-asDate(start).getTime())/604800000)*7;
  const render=(entry:CalendarEntry)=><Entry key={entry.id} entry={entry} controls={controls}/>;
  const groups=new Map<string,CalendarEntry[]>();
  for(const e of visible){
    const date=e.date??"";
    const rows=groups.get(date)??[];
    rows.push(e);groups.set(date,rows);
  }
  return <section className="calendarViews">
    {next&&<button className="nextDelivery" type="button" onClick={()=>{setCursor(next);select("Pending");setView("Agenda")}}>
      <strong>Next up · {count} {count===1?"post":"posts"}</strong>
      <span>{label(next)}{nextTime&&" · "+nextTime+" ET"} →</span>
    </button>}
    <div className="calendarTop"><h2>Publishing plan</h2>
      <div>{(["Agenda","Week","Month"] as const).map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>
    </div>
    <div className="planFilters" aria-label="Status across all dates">
      {(["All",...order] as const).map(g=>{
        const rows=sorted.filter(e=>g==="All"||e.group===g);
        if(!rows.length&&g!=="All"&&g!=="Pending"&&selected!==g)return null;
        return <button type="button" key={g} aria-pressed={selected===g} onClick={()=>{
          select(g);setCursor(g==="Published"?rows.at(-1)?.date:g==="All"?next:rows[0]?.date);
        }}>{g==="Attention"?"Needs review":g} <b>{loading?"…":rows.length}</b></button>
      })}
    </div>
    {loading&&<p role="status">Checking the schedule…</p>}
    {view==="Agenda"?<>
      {order.map(group=>{
        const list=visible.filter(e=>e.group===group);
        if(!list.length)return null;
        if(group==="Published"||group==="History")list.reverse();
        return <section className="planGroup" key={group}>
          <h3>{captions[group]} · {list.length}</h3>
          {list.map(render)}
        </section>
      })}
      {!loading&&!visible.length&&<p className="viewNote">No posts match these filters.</p>}
    </>:<>
      <div className="calendarTop">
        <strong>{view==="Month"?asDate(month).toLocaleDateString("en-US",{timeZone:"UTC",month:"long",year:"numeric"}):label(start)+" – "+label(addCalendarDays(start,6))}</strong>
        <div><button aria-label="Previous period" onClick={()=>setCursor(view==="Month"?addCalendarDays(month,-1):addCalendarDays(anchor,-7))}>←</button>
          <button onClick={()=>setCursor(today)}>Today</button>
          <button aria-label="Next period" onClick={()=>setCursor(view==="Month"?nextMonth:addCalendarDays(anchor,7))}>→</button></div>
      </div>
      <p className="viewNote">Status counts cover all dates in your filters.</p>
      <div className="calendarDays" data-view={view}>
        {Array.from({length:days},(_,i)=>{
          const day=addCalendarDays(start,i);
          const events=groups.get(day)??[];
          return <div key={day} className="calendarDay" data-empty={!events.length} data-muted={view==="Month"&&day.slice(0,7)!==month.slice(0,7)} aria-current={day===today?"date":undefined}>
            <time dateTime={day}>{label(day).split(", 20")[0]}</time>
            {events.map(render)}
          </div>
        })}
      </div>
      {!loading&&![...groups.keys()].some(day=>day>=start&&day<addCalendarDays(start,days))&&<p className="viewNote">No matching posts in this period. Open Agenda for all dates.</p>}
      {groups.has("")&&<details><summary>Without a date · {groups.get("")?.length}</summary>{groups.get("")?.map(render)}</details>}
    </>}
  </section>
}
