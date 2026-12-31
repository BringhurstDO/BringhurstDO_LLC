import type {Candidate} from "./studio-handoff";
export type Offer=Candidate & {accountIssue?:string;token:string;digest:string;packageId:string;version:number;target:string;binding:string};
export type Delivery={confirmedAt?:string|null;item:Offer;state:string;url:string|null};
export function sameSelection(offers:Offer[],tokens:string[]){
  const selected=offers.filter(i=>tokens.includes(i.token));
  if(!tokens.length||selected.length!==tokens.length||selected.some(i=>i.block)) throw Error("Review changed");
  return selected;
}

import {z} from "zod";
import {OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import {zonedIso,zonedParts} from "./studio-week";

export const slotsSchema=z.array(z.object({
  draft:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
  date:z.string().date(),
  time:z.string().refine(t=>OPS_SCHEDULE_BUCKETS.some(b=>b.localTime===t))
}).strict()).max(15).refine(a=>new Set(a.map(i=>i.draft)).size===a.length);
export type Slot=z.infer<typeof slotsSchema>[number];

export function retime(item:Candidate,slot:Slot|undefined,now:number,dispatch=false):Candidate{
  const {date,time}=slot??item;
  const when=zonedIso(date,time);
  const previous=item.block==="Proposed time passed"?"":item.block;
  const block=previous||(new Date(date+"T12:00Z").getUTCDay()===0?"Choose Monday through Saturday":
    zonedParts(when).date!==date?"Invalid day":
    !dispatch&&Date.parse(when)<=now?"Choose a future date and time":"");
  return {...item,date,time,when,block};
}

export function nextWindow(now:number){
 const today=zonedParts(new Date(now).toISOString()).date;
 for(let offset=0;offset<4;offset++){
   const day=new Date(Date.parse(today+"T12:00Z")+offset*86400000);
   if(day.getUTCDay()===0)continue;
   const date=day.toISOString().slice(0,10);
   for(const {localTime:time} of OPS_SCHEDULE_BUCKETS){
     if(Date.parse(zonedIso(date,time))>now+300000)return {date,time};
   }
 }
 throw Error("No upcoming window");
}

export function onCalendar(state:string){
  return ["Scheduled","Sending","Published"].includes(state);
}

export function reviewQueue(digest:string,rows:{draft:string;choice:string}[],
  jobs:Pick<Delivery,"state"|"item">[],aside=false){
  return rows.flatMap((row,index)=>{
    if(jobs.some(j=>j.item.digest===digest&&j.item.draft===row.draft&&onCalendar(j.state)))return [];
    return (row.choice==="Revise"||row.choice==="Skip")===aside?[index]:[];
  });
}
