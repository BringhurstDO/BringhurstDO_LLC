import { z } from "zod";
import { collectMetadataOnlyIssues } from "./safety";
import { addCalendarDays, resolveOpsWeekBounds } from "./social-performance";
import type { StudioPackage } from "./studio-package";
import type { OpsProjectId } from "./types";

export const brands = {
  "themela-health": { label:"Themela Health", project:"syncsoap" },
  syncsafe: { label:"SyncSafe", project:"syncsafety" },
  bringhurstdo: { label:"BringhurstDO", project:"bringhurstdo" },
} as const satisfies Record<string,{label:string;project:OpsProjectId}>;
export type Brand = keyof typeof brands;
export const channels = ["LinkedIn","Instagram","Facebook","X"] as const;
export type Channel = typeof channels[number];
export type Campaign = {
  title:string;
  planningKey?:string;
  historySource?:Pick<Candidate,"date"|"channel"|"body">;
  angle?:string;
  origin:"update"|"history"|"studio";
  parent?:{digest:string; id:string};
  channels:Channel[];
};
export const opsHistoryKey = "bringhurstdo.ops.contentPackages.v1";

const publicText = z.string().trim().min(1).max(5000).refine(v=>
  !collectMetadataOnlyIssues(v).length && !v.includes("\0"));
const record = z.object({
  sourceUpdate:z.object({sourceProjectId:z.string().optional(),projectId:z.string().optional()}),
  platformDrafts:z.array(z.unknown()),
  performanceSnapshots:z.array(z.unknown()).optional(),
  publishedPosts:z.array(z.unknown()),
});
const posted = z.object({
  id:z.string().optional(),status:z.literal("posted"), platformDraftId:z.string().min(1),
  platform:z.enum(channels),postedAt:z.string().optional(),postedManuallyAt:z.string().optional(),
});
const draft = z.object({id:z.string(),body:publicText,platform:z.enum(channels),sourceProjectId:z.string().optional()});
const metric=z.number().finite().int().nonnegative();
const snapshot=z.object({
  publishedPostId:z.string(),capturedAt:z.string(),
  numericMetrics:z.object({impressions:metric.positive(),clicks:metric,comments:metric,saves:metric}),
});
export type Candidate = {brand:Brand;body:string;channel:Channel;date:string;
  performance?:{impressions:number;actions:number}};
export function comparable(body:string){
  return body.normalize("NFKC").toLowerCase().replace(/https?:\/\/\S+/g," ")
    .replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
export function overlap(left:string,right:string){
  const a=comparable(left), b=comparable(right);
  if(!a||!b) return 0;
  if(a===b) return 1;
  const words=new Set(a.split(" ")), other=new Set(b.split(" "));
  const shared=[...words].filter(w=>other.has(w)).length;
  return shared/(words.size+other.size-shared);
}

// Only posted records joined to the matching platform and source are candidates.
// Discard notes, account data, metrics, media URLs and unpublished copy.
export function postedCandidates(input:unknown):Candidate[]{
  const list=Array.isArray(input)?input:[input];
  const result:Candidate[]=[];
  for(const value of list){
    const parsed=record.safeParse(value);
    if(!parsed.success) continue;
    const {sourceUpdate,platformDrafts,publishedPosts}=parsed.data;
    const measurements=new Map<string,z.infer<typeof snapshot>>();
    for(const value of parsed.data.performanceSnapshots??[]){
      const entry=snapshot.safeParse(value);
      if(!entry.success || !Number.isFinite(Date.parse(entry.data.capturedAt))) continue;
      const old=measurements.get(entry.data.publishedPostId);
      if(!old || Date.parse(old.capturedAt)<Date.parse(entry.data.capturedAt))
        measurements.set(entry.data.publishedPostId,entry.data);
    }
    const project=sourceUpdate.sourceProjectId??sourceUpdate.projectId;
    const brand=(Object.keys(brands) as Brand[]).find(k=>brands[k].project===project);
    if(!brand) continue;
    for(const item of publishedPosts){
      const p=posted.safeParse(item);
      if(!p.success) continue;
      const matches=platformDrafts.filter(d=>typeof d==="object" && d!==null && "id" in d && d.id===p.data.platformDraftId);
      if(matches.length!==1) continue;
      const d=draft.safeParse(matches[0]);
      if(!d.success || d.data.platform!==p.data.platform ||
        (d.data.sourceProjectId && d.data.sourceProjectId!==project)) continue;
      const date=p.data.postedAt||p.data.postedManuallyAt||"";
      const m=p.data.id ? measurements.get(p.data.id)?.numericMetrics : undefined;
      result.push({brand,body:d.data.body,channel:p.data.platform,
        ...(m?{performance:{impressions:m.impressions,actions:m.clicks+m.comments+m.saves}}:{}),
        date:/^\d{4}-\d{2}-\d{2}/.test(date)?date.slice(0,10):""});
    }
  }
  const seen=new Set<string>();
  return result.sort((a,b)=>b.date.localeCompare(a.date)).filter(item=>{
    const key=item.brand+":"+comparable(item.body);
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
export function suggestCopy(body:string,channel:Channel){
  const clean=body.replace(/https?:\/\/\S+/gi,"").replace(/(^|\s)[@#][\w.]+/g,"$1").trim();
  const sentences=clean.split(/(?<=[.!?])\s+|\n+/);
  const first=sentences[0]||"";
  const rest=sentences.slice(1).join(" ");
  switch(channel){
    case "LinkedIn": return [first,rest,clean.endsWith("?")?"":"What would you change in your own workflow?"].filter(Boolean).join("\n\n");
    case "Instagram": return sentences.filter(Boolean).join("\n\n");
    case "Facebook": return clean+(clean.endsWith("?")?"":"\n\nHow do you approach this today?");
    case "X": return first;
  }
}
export function currentPackages(packages:StudioPackage[]){
  const latest=packages.filter(p=>!packages.some(other=>other.brand===p.brand &&
    other.packageId===p.packageId && other.revision>p.revision));
  return latest.filter(p=>!p.campaign?.parent || latest.some(parent=>
    !parent.campaign && parent.digest===p.campaign?.parent?.digest));
}
export function campaignPackage(brand:Brand, campaign:Campaign, bodies:string[], weekIndex:number,
  parent?:StudioPackage):StudioPackage{
  const title=publicText.parse(campaign.title);
  if(title.length>100 || !bodies.length || bodies.length!==campaign.channels.length ||
    !Number.isInteger(weekIndex)||weekIndex<0||weekIndex>12) throw Error("Invalid campaign");
  const link=campaign.parent;
  const source=parent?.drafts.find(d=>d.id===link?.id);
  if(link && (!source||!parent||parent.campaign||parent.brand!==brand||parent.digest!==link.digest))
    throw Error("Invalid media source");
  const media=source?.media??[];
  const assets=media.map(id=>parent!.assets.find(a=>a.id===id)!);
  const digest=crypto.randomUUID();
  return {
    brand,packageId:"local."+digest,revision:1,status:"draft",version:1,digest,
    campaign:{...campaign,title},reviewWeek:addCalendarDays(resolveOpsWeekBounds().weekStart,weekIndex*7),
    assets,blobs:new Map(media.map(id=>[id,parent!.blobs.get(id)!])),
    drafts:bodies.map((body,i)=>({
      id:campaign.channels[i].toLowerCase(),body:publicText.parse(body),media:[...media],
    })),
  };
}
