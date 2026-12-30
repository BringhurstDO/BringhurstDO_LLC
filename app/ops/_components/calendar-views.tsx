"use client";

import {useState} from "react";
import {CalendarDays,Camera,Globe,AtSign,Mail,Newspaper,MessageSquare} from "lucide-react";
import {addCalendarDays} from "@/lib/ops/social-performance";
import type {PublishCalendarRow} from "@/lib/ops/publish-calendar";
import type {OpsContentPackageRecord} from "@/lib/ops/types";
import {products,previewAsset} from "@/lib/ops/product-view";

const asDate=(ymd:string)=>new Date(ymd+"T12:00:00Z");
const firstMonday=(day:string)=>addCalendarDays(day,-((asDate(day).getUTCDay()+6)%7));
const label=(day:string)=>asDate(day).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
const platforms:Record<string,typeof Camera>={Instagram:Camera,LinkedIn:Newspaper,Facebook:Globe,X:AtSign,Email:Mail};
export function calendarCardId(row:Pick<PublishCalendarRow,"contentPackageId"|"draftId">){
  return "entry-"+encodeURIComponent(JSON.stringify([row.contentPackageId,row.draftId]));
}

export function CalendarViews({rows,records,today}:{rows:PublishCalendarRow[];records:OpsContentPackageRecord[];today:string}){
  const [view,setView]=useState<"Month"|"Week"|"Agenda">("Month");
  const [cursor,setCursor]=useState(today);
  const month=cursor.slice(0,7)+"-01";
  const start=firstMonday(view==="Month"?month:cursor);
  const nextMonth=addCalendarDays(month,32).slice(0,7)+"-01";
  const days=view==="Week"?7:Math.ceil((asDate(nextMonth).getTime()-asDate(start).getTime())/604800000)*7;
  const drafts=new Map(records.flatMap(record=>record.platformDrafts.map(d=>
    [calendarCardId({contentPackageId:record.contentPackage.id,draftId:d.id}),d] as const)));
  const groups=new Map<string,PublishCalendarRow[]>();
  for(const row of rows){
    const date=row.calendarDate||"";
    const group=groups.get(date)??[];
    group.push(row);groups.set(date,group);
  }
  function entry(row:PublishCalendarRow){
    const id=calendarCardId(row);
    const draft=drafts.get(id);
    const brand=draft?.sourceProjectId??row.projectId;
    const src=previewAsset(draft?.media?.assetLocation);
    const Icon=platforms[row.platform]??MessageSquare;
    const title=[products[brand],row.platform,row.accountName,row.title||row.packageTitle,row.timing==="posted"?"Posted":row.draftStatus].join(" · ");
    return <button key={id} className="calendarEntry" data-product={brand} title={title} aria-label={title}
      onClick={()=>{
        const target=document.getElementById(id);
        target?.focus({preventScroll:true});
        target?.scrollIntoView({block:"start"});
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src&&<img alt="" loading="lazy" src={src} onError={e=>{e.currentTarget.hidden=true}}/>}
      <span><Icon size={13}/>{row.platform}</span>
      <strong>{row.title||row.packageTitle}</strong>
      <small>{products[brand]} · {row.timing==="posted"?"Posted":row.draftStatus}</small>
    </button>
  }
  return <section className="calendarViews">
    <div className="calendarTop"><h2><CalendarDays size={19}/> Publishing plan</h2>
      <div>{(["Month","Week","Agenda"] as const).map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>
    </div>
    {view!=="Agenda"&&<>
      <div className="calendarTop">
        <strong>{view==="Month"?asDate(month).toLocaleDateString("en-US",{timeZone:"UTC",month:"long",year:"numeric"}):label(start)+" – "+label(addCalendarDays(start,6))}</strong>
        <div><button aria-label="Previous period" onClick={()=>setCursor(view==="Month"?addCalendarDays(month,-1):addCalendarDays(cursor,-7))}>←</button>
          <button onClick={()=>setCursor(today)}>Today</button>
          <button aria-label="Next period" onClick={()=>setCursor(view==="Month"?nextMonth:addCalendarDays(cursor,7))}>→</button></div>
      </div>
      <div className="calendarDays" data-view={view}>
        {Array.from({length:days},(_,i)=>{
          const day=addCalendarDays(start,i);
          const events=groups.get(day)??[];
          return <div key={day} className="calendarDay" data-empty={!events.length} data-muted={view==="Month"&&day.slice(0,7)!==month.slice(0,7)} aria-current={day===today?"date":undefined}>
            <time dateTime={day}>{asDate(day).toLocaleDateString("en-US",{timeZone:"UTC",weekday:"short",day:"numeric",month:"short"})}</time>
            {events.map(entry)}
          </div>
        })}
      </div>
      {![...groups.keys()].some(day=>day>=start&&day<addCalendarDays(start,days))&&<p className="viewNote">No matching posts in this period. Agenda includes all dates.</p>}
      {groups.has("")&&<details><summary>Without a date · {groups.get("")?.length}</summary>{groups.get("")?.map(entry)}</details>}
    </>}
    <p className="viewNote">{view==="Agenda"?"All matching entries are listed below.":"Select a post to review its details in the agenda."} Dates use New York time.</p>
  </section>
}
