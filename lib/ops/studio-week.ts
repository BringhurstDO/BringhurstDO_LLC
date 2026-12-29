import {z} from "zod";
import {buildUtmForTarget} from "./content-package-utils";
import {DEFAULT_OPS_SCHEDULE_TIMEZONE,OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import {sanitizePublishableBody} from "./publishable-copy";
import {claimIssue} from "./studio-planning";
import type {BusinessOutcome,ContentPackage,OpsContentPackageRecord,OpsMediaType,PerformanceSnapshot,PlatformDraft,
  PublicationTarget,PublishedPost,SourceUpdate} from "./types";

// Phase 10 preparation. Version 2 lacks authenticated operator and account binding.
// A production-mode build must not silently enable either legacy import path.
export const studioWeekPreviewOnly=true;

// Shared by the Studio export and the Ops import. Times are wall-clock times in
// the scheduler's zone so a draft lands on the date and bucket the runner checks.
const zone=DEFAULT_OPS_SCHEDULE_TIMEZONE;
function offsetMinutes(utc:number){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:zone,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit"}).formatToParts(new Date(utc));
  const get=(type:string)=>Number(parts.find(p=>p.type===type)?.value);
  return (Date.UTC(get("year"),get("month")-1,get("day"),get("hour"),get("minute"))-utc)/60000;
}
export function zonedIso(day:string,time:string){
  const guess=Date.parse(day+"T"+time+":00Z");
  const first=guess-offsetMinutes(guess)*60000;
  return new Date(guess-offsetMinutes(first)*60000).toISOString();
}
export function zonedParts(iso:string){
  const utc=Date.parse(iso);
  const local=new Date(utc+offsetMinutes(utc)*60000).toISOString();
  return {date:local.slice(0,10),time:local.slice(11,16)};
}

const platforms=["LinkedIn","X","Facebook","Instagram"] as const;
const mediaSchema=z.object({
  sha256:z.string().regex(/^[a-f0-9]{64}$/),mime:z.enum(["image/png","video/mp4"]),alt:z.string().trim().min(1).max(1000),
  width:z.number().int().positive().max(4096),height:z.number().int().positive().max(4096),data:z.string().max(48_000_000),
}).strict();
const postSchema=z.object({
  platform:z.enum(platforms),when:z.string().datetime(),caption:z.string().trim().min(1).max(5000),
  approval:z.string().regex(/^[a-f0-9]{64}$/),approvedAt:z.string().datetime(),media:z.array(mediaSchema).max(10),
  legacyName:z.literal(true).optional(),
}).strict();
export const approvedWeekSchema=z.object({
  version:z.literal(2),kind:z.literal("approved-week"),brand:z.literal("themela-health"),
  week:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),posts:z.array(postSchema).min(1).max(21),
}).strict();
export type ApprovedWeek=z.infer<typeof approvedWeekSchema>;
export type ApprovedPost=ApprovedWeek["posts"][number];

async function sha256(bytes:Uint8Array){
  const digest=await crypto.subtle.digest("SHA-256",bytes as BufferSource);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
// The approval covers exactly what will be public. Any change produces a new digest.
export function approvalDigest(post:Pick<ApprovedPost,"platform"|"when"|"caption"|"media"|"legacyName">){
  return sha256(new TextEncoder().encode(JSON.stringify(["themela-health",post.platform,post.when,post.caption,
    post.media.map(m=>[m.sha256,m.mime,m.alt,m.width,m.height]),post.legacyName===true])));
}
export function decodeMedia(data:string){
  const binary=atob(data);
  return Uint8Array.from(binary,c=>c.charCodeAt(0));
}

const limits={LinkedIn:3000,X:280,Facebook:5000,Instagram:2200};
// Returns per-post problems. A post is importable only when its list is empty.
export async function verifyApprovedWeek(week:ApprovedWeek,now=Date.now()){
  return Promise.all(week.posts.map(async post=>{
    const issues:string[]=[];
    if(await approvalDigest(post)!==post.approval)issues.push("Changed after approval. Approve it again in the Studio.");
    for(const m of post.media)if(await sha256(decodeMedia(m.data))!==m.sha256)issues.push("Media does not match its approval.");
    if(Date.parse(post.when)<=now)issues.push("Scheduled time has passed. Approve a future time.");
    const {time}=zonedParts(post.when);
    if(!OPS_SCHEDULE_BUCKETS.some(b=>b.localTime===time))issues.push("Time is not an Ops posting window.");
    if(post.media.length>1)issues.push("Carousels stay on the manual export path.");
    if(post.platform==="Instagram"&&!post.media.length)issues.push("Instagram needs media.");
    if(post.caption.length>limits[post.platform])issues.push("Too long for "+post.platform+".");
    const claim=claimIssue(post.caption,undefined,post.legacyName===true);
    if(claim)issues.push(claim);
    if(sanitizePublishableBody(post.caption)!==post.caption.trim())issues.push("Publishing would alter this caption. Edit it in the Studio.");
    return issues;
  }));
}

export const studioRecordPrefix="content-package-studio-";
const short=(approval:string)=>approval.slice(0,16);
// Ops stores records under the Themela (legacy syncsoap) project. Every record
// is approved for autopublish; cancelling means unapproving or deleting it in Ops.
export function weekRecords(week:ApprovedWeek,assets:Record<string,string>,targets:PublicationTarget[],importedAt:string){
  return week.posts.map(post=>{
    const candidates=targets.filter(t=>t.projectId==="syncsoap"&&t.platform===post.platform);
    if(candidates.length>1)throw Error("Ambiguous legacy destination. Review the exact account.");
    const [target]=candidates;
    if(!target)throw Error("No Themela publication target for "+post.platform+".");
    const {date,time}=zonedParts(post.when);
    const bucket=OPS_SCHEDULE_BUCKETS.find(b=>b.localTime===time)!;
    const id=short(post.approval);
    const sourceUpdateId="source-update-studio-"+id, contentPackageId=studioRecordPrefix+id, draftId="platform-draft-studio-"+id;
    const title="Studio week "+week.week+" · "+post.platform;
    const asset=post.media[0];
    const mediaType:OpsMediaType=!asset?"none":asset.mime==="video/mp4"?"demo_video":"image";
    const sourceUpdate:SourceUpdate={
      id:sourceUpdateId,sourceProjectId:"syncsoap",projectId:"syncsoap",title,updateType:"product-update",summary:post.caption,
      sourceDate:date,approvalRequired:true,createdAt:importedAt,notes:["Imported from an approved Studio week."],
      sourceBoundary:"Public Studio caption approved in weekly review. No PHI, clinical payloads, credentials, private messages, or raw logs.",
    };
    const contentPackage:ContentPackage={
      id:contentPackageId,sourceUpdateId,title,sourceProjectIds:["syncsoap"],publishingProjectIds:["syncsoap"],projectIds:["syncsoap"],
      publicationTargetIds:[target.id],status:"approved",approvalRequired:true,createdAt:importedAt,updatedAt:importedAt,
      notes:["Approved in Studio weekly review at "+post.approvedAt+"; imported by the signed-in Ops operator at "+importedAt+".",
        "Approval "+post.approval],
    };
    const draft:PlatformDraft={
      id:draftId,contentPackageId,sourceUpdateId,publicationTargetId:target.id,sourceProjectId:"syncsoap",
      publishingProjectId:target.projectId??"syncsoap",projectId:target.projectId??"syncsoap",platform:post.platform,
      accountName:target.accountName,title,body:post.caption.trim(),status:"approved",approvalRequired:true,
      media:{mediaType,mediaSummary:asset?.alt??"Text post",visualHook:asset?.alt??"Text post",creativeAngle:"educational",
        productionEffort:"low",reuseStatus:"new",assetLocation:asset?assets[asset.sha256]:undefined},
      utmCampaignId:"utm-studio-"+id,generatedUrl:buildUtmForTarget({...target,defaultDestinationUrl:"https://themelahealth.com/"},"studio-week-"+week.week,draftId),
      safetyNotes:["Approved in Studio weekly review. Unapprove or delete here to cancel."],
      operatorNotes:["Studio approval "+post.approval],updatedAt:importedAt,
      suggestedScheduledFor:date,suggestedScheduleBucketId:bucket.id,autopublishEnabled:true,
    };
    if(asset&&!draft.media.assetLocation)throw Error("Media upload is missing.");
    const publishedPost:PublishedPost={
      id:"published-post-"+draftId,accountName:draft.accountName,platform:draft.platform,platformDraftId:draftId,
      projectId:draft.publishingProjectId,publicationTargetId:target.id,status:"not posted",manualNotes:["Autopublish on approval"],
    };
    const performanceSnapshot:PerformanceSnapshot={
      id:"performance-"+publishedPost.id,publishedPostId:publishedPost.id,capturedAt:date,source:"manual",
      impressions:"0",clicks:"0",reactions:"0",comments:"0",saves:"0",
      numericMetrics:{impressions:0,clicks:0,reactions:0,comments:0,saves:0},notes:["Manual metrics only"],
    };
    const businessOutcome:BusinessOutcome={
      id:"business-outcome-"+contentPackageId,contentPackageId,capturedAt:date,source:"manual",leads:"0",conversations:"0",revenue:"0",
      numericOutcomes:{leads:0,conversations:0,revenue:0},notes:["Manual outcomes only"],
    };
    return {sourceUpdate,contentPackage,platformDrafts:[draft],publishedPosts:[publishedPost],performanceSnapshots:[performanceSnapshot],
      businessOutcome} satisfies OpsContentPackageRecord;
  });
}

// One approved post per platform and time. A re-approved edit must replace the
// earlier record in Ops deliberately, never sit beside it.
export function importConflicts(week:ApprovedWeek,existing:OpsContentPackageRecord[]){
  return week.posts.map(post=>{
    const id=studioRecordPrefix+short(post.approval);
    if(existing.some(r=>r.contentPackage.id===id))return "already imported";
    const {date,time}=zonedParts(post.when);
    const bucket=OPS_SCHEDULE_BUCKETS.find(b=>b.localTime===time)?.id;
    const clash=existing.some(r=>r.contentPackage.id.startsWith(studioRecordPrefix)&&r.platformDrafts.some(d=>
      d.platform===post.platform&&d.suggestedScheduledFor===date&&d.suggestedScheduleBucketId===bucket&&d.status!=="archived"));
    return clash?"conflict":"";
  });
}
