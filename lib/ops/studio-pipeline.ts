import {announcement} from "./studio-five";
import {assembleReview} from "./studio-simulation";
import type {Candidate} from "./studio-reserve";
import {assess} from "./studio-opportunities";
import {addCalendarDays,resolveOpsWeekBounds} from "./social-performance";
import {OPS_SCHEDULE_BUCKETS,platformScheduleBucketId,scheduleBucketById} from "./platform-schedule-defaults";
import {calendarPlan,claimIssue,readHandoffs,renameAnnouncementKey,type Angle,type Handoff} from "./studio-planning";
import {campaignPackage,channels,comparable,currentPackages,overlap,type Channel} from "./studio-reserve";
import {decision,library,reviewKey} from "./studio-library";
import type {Slot,Source} from "./studio-rehearsal";
import {approvalDigest,zonedIso,type ApprovedPost,type ApprovedWeek} from "./studio-week";
import type {StudioPackage} from "./studio-package";

export const dismissedStore="studio.handoff-dismissed.v1";
// Same key the editorial planner uses, so manual and automatic drafting never both draft one handoff.
export const handoffKey=(item:Handoff)=>comparable(item.publicSummary);
export const horizon=4;
export const limits:Record<Channel,number>={X:280,LinkedIn:3000,Instagram:2200,Facebook:5000};

export type HandoffState="awaiting review"|"confirmed"|"drafted"|"dismissed";
// Version 2 handoffs come from product-repository agents and have already
// passed the producer checks; the weekly approval is their human review.
export function handoffStates(intake:Handoff[],confirmed:Handoff[],dismissed:string[],packages:StudioPackage[]){
  const drafted=new Map(packages.flatMap(p=>p.campaign?.planningKey?[[p.campaign.planningKey,p.reviewWeek??""] as const]:[]));
  const items=[...intake,...confirmed.filter(c=>!intake.some(i=>handoffKey(i)===handoffKey(c)))];
  return items.filter(item=>item.brand==="themela-health").map(item=>{
    const key=handoffKey(item);
    const state:HandoffState=drafted.has(key)?"drafted":dismissed.includes(key)?"dismissed":
      item.version===2||confirmed.some(c=>handoffKey(c)===key)?"confirmed":"awaiting review";
    return {item,key,state,week:drafted.get(key)};
  });
}

export function handoffChannel(item:Handoff):Channel{
  // Handoffs carry no media, so text platforms come first.
  return channels.find(c=>c!=="Instagram"&&item.suggestedAssets.includes(`${c.toLowerCase()}-post` as Handoff["suggestedAssets"][number]))??"LinkedIn";
}

export type Coverage={week:string;key:string;angle?:string;kept:boolean};
export type Proposal={item:Handoff;key:string;channel:Channel;angle:Angle;weekIndex:number;body:string};
// Fill open weekly slots from next week onward. Nothing is approved or dated.
export function weeklyProposals({states,coverage,existing,thisWeek,target=3}:{
  states:ReturnType<typeof handoffStates>;coverage:Coverage[];existing:string[];thisWeek:string;target?:number;
}){
  const weeks=Array.from({length:horizon},(_,i)=>addCalendarDays(thisWeek,7*(i+1)));
  const plan=calendarPlan(weeks,weeks.map(w=>coverage.filter(c=>c.week===w)),target);
  const proposals:Proposal[]=[];
  const held:{item:Handoff;reason:string}[]=[];
  const bodies=[...existing];
  const ranked=states.map(s=>({...s,assessment:assess(s.item,existing)}))
    .sort((a,b)=>b.assessment.score-a.assessment.score);
  for(const {item,key,state,assessment} of ranked){
    if(state!=="confirmed"||item.version!==2)continue;
    if(assessment.reason||assessment.format!=="text"){
      held.push({item,reason:assessment.reason||"Review library matches or download a Studio request."});
      continue;
    }
    const slot=plan.findIndex(p=>p.gaps.length);
    if(slot<0){held.push({item,reason:"No open slot in the next "+horizon+" weeks."});continue}
    const channel=handoffChannel(item);
    const angle=plan[slot].gaps[0];
    const body=item.publicSummary.trim();
    const issue=claimIssue(body,item.featureStatus)||(body.length>limits[channel]?"Too long for "+channel+".":"")||
      (bodies.some(other=>overlap(other,body)>=0.75)?"Too similar to an existing draft.":"");
    if(issue){held.push({item,reason:issue});continue}
    plan[slot].gaps.shift();
    bodies.push(body);
    proposals.push({item,key,channel,angle,weekIndex:slot+1,body});
  }
  return {proposals,held};
}

export function readDismissed():string[]{
  try{
    const value=JSON.parse(localStorage.getItem(dismissedStore)??"[]");
    return Array.isArray(value)?value.filter(v=>typeof v==="string"):[];
  }catch{return []}
}

// The board's week for a draft, including imports that predate reviewWeek.
export function boardWeek(pkg:StudioPackage,week?:string){
  return week??pkg.reviewWeek??localStorage.getItem("studio.week."+pkg.digest)??"";
}
export function themelaRows(packages:StudioPackage[]):Source[]{
  return currentPackages(packages).filter(p=>p.brand==="themela-health").flatMap(pkg=>
    pkg.drafts.map(draft=>({pkg,draft,review:decision(pkg,draft),key:reviewKey(pkg,draft.id)})));
}

// Browser only. Idempotent: the library refuses a second draft for the same key,
// including one created at the same moment in another tab.
export async function draftWeek(intake:Handoff[],history:Candidate[]=[] ){
  const {packages:initial,collections}=await library();
  let packages=initial;
  if(collections.some(p=>p.packageId===announcement))intake=intake.filter(i=>handoffKey(i)!==renameAnnouncementKey);
  const rows=themelaRows(packages);
  const coverage=rows.filter(r=>r.review.choice!=="Revise"&&r.review.choice!=="Skip").map(r=>({
    week:boardWeek(r.pkg,r.review.week),key:r.pkg.campaign?r.pkg.digest:r.key,angle:r.pkg.campaign?.angle,kept:r.review.choice==="Keep",
  }));
  const states=handoffStates(intake,readHandoffs(),readDismissed(),packages);
  const eligible=states.filter(s=>s.state==="confirmed"&&s.item.version===2);
  const selection=await assembleReview(history,eligible.map(s=>s.item),packages);
  // A returned ZIP already owns its review draft. Never clone it into a text campaign.
  const chosen=new Set(selection.cards.filter(c=>c.pkg.campaign?.origin==="update").map(c=>c.pkg.campaign?.planningKey));
  const {proposals,held}=weeklyProposals({states:eligible.filter(s=>chosen.has(s.key)),coverage,
    existing:rows.map(r=>r.review.body),thisWeek:resolveOpsWeekBounds().weekStart});
  for(const {item,key} of eligible){
    if(chosen.has(key))continue;
    const pick=selection.cards.find(c=>c.pkg.campaign?.planningKey===key);
    const reason=selection.held.find(msg=>msg.startsWith(item.topic+" - "))?.slice(item.topic.length+3);
    held.push({item,reason:reason??(pick?"Inspect matching media in Product updates.":"Awaiting a suitable opening.")});
  }
  let drafted=0;
  for(const p of proposals){
    try{
      const entry=campaignPackage("themela-health",{title:p.item.topic,origin:"update",channels:[p.channel],angle:p.angle,planningKey:p.key},[p.body],p.weekIndex);
      packages=(await library(entry)).packages;
      drafted++;
    }catch{held.push({item:p.item,reason:"Not saved. It will be retried when the Studio opens again."})}
  }
  return {packages,drafted,held};
}

// Spread a week across Monday, Wednesday and Friday at each platform's default Ops window.
const days=[0,2,4,1,3];
// Leaves time to download and import the approved week before it posts.
const importLead=60*60*1000;
export function proposedTime(week:string,platform:Channel,index:number,now=0){
  const bucket=scheduleBucketById(platformScheduleBucketId(platform));
  const planned=zonedIso(addCalendarDays(week,days[index%days.length]),bucket?.localTime??"09:00");
  if(Date.parse(planned)>now+importLead)return planned;
  // Scheduled runs are Monday through Saturday.
  for(let day=0;day<6;day++)for(const {localTime} of OPS_SCHEDULE_BUCKETS){
    const when=zonedIso(addCalendarDays(week,day),localTime);
    if(Date.parse(when)>now+importLead)return when;
  }
  return planned;
}

async function base64(blob:Blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  let binary="";
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
// The file Ops imports. Captions, times and media only; no local ids, notes or mock accounts.
export async function approvedWeek(week:string,slots:Slot[],sources:Source[]):Promise<ApprovedWeek>{
  const posts=(await Promise.all(slots.map(async slot=>{
    const source=sources.find(s=>s.key===slot.key);
    if(!source)return [];
    const media=await Promise.all(source.draft.media.map(async id=>{
      const asset=source.pkg.assets.find(a=>a.id===id)!;
      const blob=source.pkg.blobs.get(id);
      if(!blob)throw Error("Missing media");
      return {sha256:asset.sha256,mime:asset.mime,alt:asset.alt,width:asset.width,height:asset.height,data:await base64(blob)};
    }));
    const legacyName=source.pkg.campaign?.planningKey===renameAnnouncementKey;
    const post={platform:slot.platform as ApprovedPost["platform"],when:slot.when,caption:source.review.body.trim(),media,
      ...(legacyName?{legacyName:true as const}:{})};
    return [{...post,approval:await approvalDigest(post),approvedAt:slot.approvedAt}];
  }))).flat().sort((a,b)=>a.when.localeCompare(b.when));
  return {version:2,kind:"approved-week",brand:"themela-health",week,posts};
}
