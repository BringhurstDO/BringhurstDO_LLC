import {trackedHome} from "./studio-post-link";
import {claimIssue} from "./studio-planning";
import type {Candidate} from "./studio-handoff";
export type Offer=Candidate & {overrideVersion?:number;editorialHold?:string;accountIssue?:string;token:string;digest:string;packageId:string;version:number;target:string;binding:string};
export type Delivery={confirmedAt?:string|null;item:Offer;state:string;url:string|null};
export function sameSelection(offers:Offer[],tokens:string[]){
  const selected=offers.filter(i=>tokens.includes(i.token));
  if(!tokens.length||selected.length!==tokens.length||selected.some(i=>i.block)) throw Error("Review changed");
  return selected;
}

import {z} from "zod";
import {OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import {zonedIso,zonedParts} from "./studio-week";

export const slotSchema=z.object({
  overrideVersion:z.number().int().positive().optional(),
  draft:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
  date:z.string().date(),
  time:z.string().refine(t=>OPS_SCHEDULE_BUCKETS.some(b=>b.localTime===t))
}).strict();
export const slotsSchema=z.array(slotSchema).max(15).refine(a=>new Set(a.map(i=>i.draft)).size===a.length);
export type Slot=z.infer<typeof slotsSchema>[number];

// Only an exact saved review can carry an operator acknowledgment into dispatch.
export function editorialReview(item:Candidate,slot:Slot|undefined,version:number){
  if(!["Verify release and claims","Review claims"].includes(item.block))return item;
  const issue=claimIssue(item.body,undefined,item.asset==="rename");
  if(issue==="Check for empty or sensitive text.")return {...item,block:issue};
  const reason=item.block==="Verify release and claims"
    ?item.asset==="thursday"?"Thursday requires a release check.":"This package is at least 30 days old."
    :"";
  const guidance=issue&&(trackedHome.test(item.body)||/https:\/\/themelahealth\.com\/?(?=\s|$)/.test(item.body))
    ?"Review the Themela link and any claims. An override keeps the link in the caption.":issue;
  const editorialHold=[reason,guidance].filter(Boolean).join(" ");
  if(!editorialHold||!slot?.overrideVersion||slot.overrideVersion!==version||slot.draft!==item.draft)
    return {...item,editorialHold};
  return {...item,block:"",editorialHold,overrideVersion:version};
}

export function retime(item:Candidate,slot:Slot|undefined,now:number,dispatch=false):Candidate & {overrideVersion?:number}{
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

export function canReschedule(state:string){
  return state==="Scheduled"||state==="Missed window";
}

// The operator is changing only the time. Never substitute a new review or account.
export function samePost(job:Delivery,next:Offer){
  const old=job.item;
  return canReschedule(job.state)&&!next.block&&old.when!==next.when&&
    old.digest===next.digest&&old.draft===next.draft&&old.version===next.version&&
    old.body===next.body&&old.mediaHash===next.mediaHash&&old.intent===next.intent&&
    old.accountId===next.accountId&&old.binding===next.binding&&old.target===next.target&&
    old.overrideVersion===next.overrideVersion;
}
