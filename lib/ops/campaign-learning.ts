import {z} from "zod";
import {addCalendarDays,buildSocialPerformanceRows,resolveOpsWeekBounds} from "./social-performance";
import type {OpsContentPackageRecord} from "./types";

const count=z.number().int().nonnegative().max(1e9).nullable();
const tag=z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const outcome=z.object({campaign:tag,content:tag,capturedAt:z.string().datetime(),
  qualifiedVisits:count,demoRequests:count,pilotInquiries:count}).strict();
export type OutcomeRow=z.infer<typeof outcome>;
export type Post={channel:string;postedAt:string;capturedAt:string|null;impressions:number|null;
  engagement:number|null;campaign:string|null;content:string|null};
const key=(row:Pick<Post,"campaign"|"content">)=>JSON.stringify([row.campaign,row.content]);

export function campaignPosts(records:OpsContentPackageRecord[]):Post[]{
  const result:Post[]=[];
  const seen=new Set<string>();
  for(const record of records)for(const row of buildSocialPerformanceRows([record])){
    const draft=record.platformDrafts.find(d=>d.id===row.draftId);
    if(!draft||draft.sourceProjectId!=="syncsoap"||!row.postedAt||!Number.isFinite(Date.parse(row.postedAt)))continue;
    const identity=JSON.stringify([row.platform,row.platformPostId||row.postedUrl||row.publishedPostId]);
    if(seen.has(identity))continue;
    seen.add(identity);
    let campaign=null,content=null;
    try{
      const params=new URL(draft.generatedUrl).searchParams;
      const read=(name:string)=>params.getAll(name).length===1?tag.safeParse(params.get(name)).data??null:null;
      campaign=read("utm_campaign");content=read("utm_content");
    }catch{/* A published post can have no tracking link. */}
    const channel=row.platform!=="LinkedIn"?row.platform:
      draft.publicationTargetId==="target-founder-linkedin-investors"?"Personal LinkedIn":
      draft.publicationTargetId==="target-syncsoap-linkedin-clinic-owners"?"Company LinkedIn":"Unclassified LinkedIn";
    result.push({channel,campaign,content,postedAt:row.postedAt,capturedAt:row.capturedAt,
      impressions:row.impressions,engagement:row.comments===null||row.saves===null?null:row.comments+row.saves});
  }
  const keys=new Set<string>(),duplicate=new Set<string>();
  for(const post of result){if(keys.has(key(post)))duplicate.add(key(post));keys.add(key(post))}
  return result.map(p=>duplicate.has(key(p))?{...p,content:null}:p);
}

export function parseOutcomes(raw:string,posts:Post[],now:number){
  const rows=z.array(outcome).min(1).max(2000).parse(JSON.parse(raw));
  const seen=new Set<string>();
  for(const row of rows){
    const matched=posts.filter(p=>key(p)===key(row));
    const time=Date.parse(row.capturedAt);
    if(matched.length!==1||seen.has(key(row))||time>now||time<Date.parse(matched[0].postedAt))throw Error("Unmatched snapshot");
    seen.add(key(row));
  }
  return rows;
}

export function report(posts:Post[],outcomes:OutcomeRow[],start:string,now:number){
  const rows=posts.filter(p=>Date.parse(p.postedAt)<=now&&resolveOpsWeekBounds(new Date(p.postedAt)).weekStart===start);
  const snapshots=new Map(outcomes.map(o=>[key(o),o]));
  function total(values:(number|null|undefined)[]){
    const known=values.filter((v):v is number=>v!=null);
    return {value:known.length?known.reduce((a,b)=>a+b,0):null,coverage:known.length};
  }
  function summary(group:Post[]){
    const valid=(p:Post)=>p.capturedAt&&Date.parse(p.capturedAt)>=Date.parse(p.postedAt)&&Date.parse(p.capturedAt)<=now;
    const fresh=(date?:string|null)=>!!date&&now-Date.parse(date)<=7*86400000;
    const measured=group.filter(valid);
    const linked=group.map(p=>snapshots.get(key(p)));
    return {posts:group.length,tracked:group.filter(p=>p.campaign&&p.content).length,
      fresh:measured.filter(p=>fresh(p.capturedAt)).length,outcomeFresh:linked.filter(o=>fresh(o?.capturedAt)).length,
      impressions:total(measured.map(p=>p.impressions)),engagement:total(measured.map(p=>p.engagement)),
      visits:total(linked.map(o=>o?.qualifiedVisits)),demos:total(linked.map(o=>o?.demoRequests)),pilots:total(linked.map(o=>o?.pilotInquiries))};
  }
  const channels=Array.from(new Set(rows.map(p=>p.channel))).sort().map(channel=>({channel,...summary(rows.filter(p=>p.channel===channel))}));
  return {...summary(rows),channels,end:addCalendarDays(start,6)};
}

export function recommendation(current:ReturnType<typeof report>,prior:ReturnType<typeof report>){
  if([current,prior].some(w=>w.posts<3||w.fresh!==w.posts||w.outcomeFresh!==w.posts||
    w.visits.coverage!==w.posts||w.impressions.coverage!==w.posts||!w.impressions.value))return null;
  const rate=(w:typeof current)=>1000*w.visits.value!/w.impressions.value!;
  const delta=rate(current)-rate(prior);
  if(Math.abs(delta)<0.1)return null;
  return {delta,action:delta>0?"Repeat one topic next week with the same invitation.":"Test one clearer invitation while keeping the topic and channel fixed."};
}
