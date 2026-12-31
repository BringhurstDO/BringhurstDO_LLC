import "server-only";
import {createHash,randomUUID} from "node:crypto";
import {neon} from "@neondatabase/serverless";
import {linkedInScheduleSnapshot} from "./linkedin-schedule-snapshot";
import {opsDashboardData} from "./mock-data";
import {createDatabaseOpsPersistenceAdapter} from "./persistence-db";
import {resolveOpsPublicOrigin} from "./ops-public-origin";
import {resolveAutopublishConfig} from "./autopublish-config";
import {zonedIso} from "./studio-week";
import {OPS_SCHEDULE_BUCKETS,platformScheduleBucketId} from "./platform-schedule-defaults";
import {managerBinding,verifyManagerConnection} from "./linkedin-manager";
import {findLinkedInAccount,resolveLinkedInConfig} from "./linkedin-config";
import type {LinkedInDraftPublishInput} from "./linkedin-publish-service";
import type {PlatformDraft,SocialConnectionRecord} from "./types";
import type {Offer} from "./studio-delivery";
const sql=()=>neon(process.env.DATABASE_URL!);
const hash=(bytes:Uint8Array|string)=>createHash("sha256").update(bytes).digest("hex");
export type CompanyMedia={bytes:Uint8Array;contentType:string;altText?:string;title?:string};

export function validateCompanyMedia(media:CompanyMedia){
  const b=Buffer.from(media.bytes);
  const type=media.contentType;
  const image=(type==="image/png"&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||
    (type==="image/jpeg"&&b[0]===255&&b[1]===216&&b[2]===255)||
    (type==="image/gif"&&/^GIF8[79]a$/.test(b.subarray(0,6).toString()));
  const video=type==="video/mp4"&&b.length>12&&b.subarray(4,8).toString()==="ftyp";
  const document=type==="application/pdf"&&b.subarray(0,5).toString()==="%PDF-"&&!!media.title?.trim();
  if(media.title&&media.title.length>200)throw Error("Document title exceeds the Ops limit.");
  if(!image&&!video&&!document)throw Error("Unsupported or invalid Company Page media. Choose PNG, JPEG, GIF, MP4 or a titled PDF.");
  if(!b.length||b.length>(video?50:document?20:8)*1024*1024)throw Error("Company media exceeds the Ops size limit.");
  if(media.altText&&media.altText.length>4086)throw Error("Image alternative text exceeds the LinkedIn limit.");
  return video?"video":document?"document":"image";
}
export function targetMatches(accountId:string,targetId:string){
  return opsDashboardData.publicationTargets.some(t=>t.id===targetId&&t.accountId===accountId&&t.platform==="LinkedIn"&&t.accountStatus==="active");
}
export function draftFingerprint(draft:PlatformDraft,binding:string,mediaHash:string){
  return hash(JSON.stringify([linkedInScheduleSnapshot(draft),binding,mediaHash]));
}
async function savedDraft(packageId:string,draftId:string){
  const loaded=await createDatabaseOpsPersistenceAdapter().loadContentPackages();
  const record=loaded.contentPackages.find(r=>r.contentPackage.id===packageId);
  const draft=record?.platformDrafts.find(d=>d.id===draftId);
  if(!record||!draft||draft.platform!=="LinkedIn"||draft.status!=="approved"||!draft.autopublishEnabled||
    record.publishedPosts.some(p=>p.platformDraftId===draftId&&p.status==="posted"))
    throw Error("The stored draft is not explicitly approved and scheduled, or is already posted.");
  return draft;
}
function scheduledTime(d:PlatformDraft){
  if(!d.suggestedScheduledFor||new Date(d.suggestedScheduledFor+"T12:00Z").getUTCDay()===0)throw Error("Choose a Monday–Saturday schedule first.");
  const bucket=OPS_SCHEDULE_BUCKETS.find(b=>b.id===(d.suggestedScheduleBucketId??platformScheduleBucketId(d.platform)));
  if(!bucket)throw Error("Choose a valid schedule bucket.");
  return Date.parse(zonedIso(d.suggestedScheduledFor,bucket.localTime));
}
async function loadReviewedMedia(assetLocation:string,altText?:string,title?:string):Promise<CompanyMedia>{
  const origin=resolveOpsPublicOrigin();
  const url=new URL(assetLocation,origin);
  const blobHost=process.env.LINKEDIN_MANAGER_MEDIA_HOST?.trim();
  if(url.protocol!=="https:"||url.username||url.password||
    !(url.origin===origin&&url.pathname.startsWith("/images/")||blobHost&&url.hostname===blobHost&&url.port===""))
    throw Error("Company media must use the configured first-party media host.");
  const response=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!response.ok||!response.body)throw Error("Could not fetch the reviewed media.");
  const contentType=response.headers.get("content-type")?.split(";")[0]??"";
  const limit=(contentType==="video/mp4"?50:contentType==="application/pdf"?20:8)*1024*1024;
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];
  let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error("Media exceeds Ops limit.");chunks.push(value);}}
  finally{await reader.cancel().catch(()=>undefined);}
  const media={bytes:Buffer.concat(chunks),contentType,altText,title};
  validateCompanyMedia(media);
  return media;
}
async function legacyMedia(draft:PlatformDraft):Promise<CompanyMedia[]>{
  const set=draft.media.linkedinAttachments;
  if(set){
    if(draft.media.assetLocation || !Array.isArray(set.items) || new Set(set.items.map(i=>i.assetLocation)).size!==set.items.length ||
      (set.format==="multi-image"?(set.items.length<2||set.items.length>20):set.format==="document"?(set.items.length!==1||!set.title?.trim()):true))
        throw Error("Invalid or ambiguous Company Page media selection.");
    const media:CompanyMedia[]=[];
    for(const item of set.items)media.push(await loadReviewedMedia(item.assetLocation,item.altText,set.format==="document"?set.title:undefined));
    if(media.some(m=>validateCompanyMedia(m)!==(set.format==="document"?"document":"image")))throw Error("Media format does not match the reviewed selection.");
    if(media.reduce((sum,m)=>sum+m.bytes.length,0)>50*1024*1024)throw Error("Combined media exceeds the Ops limit.");
    return media;
  }
  if(draft.media.mediaType==="carousel"||draft.media.mediaType==="mixed")throw Error("Select the exact ordered Company Page assets or use manual review.");
  if(!draft.media.assetLocation){
    if(draft.media.mediaType!=="none")throw Error("Attach the exact reviewed media or choose text-only.");
    return [];
  }
  return [await loadReviewedMedia(draft.media.assetLocation,draft.media.linkedinAltText)];
}
const reviewedMediaHash=(media:CompanyMedia[])=>hash(JSON.stringify(media.map(m=>[hash(m.bytes),m.contentType,m.altText??"",m.title??""])));
export async function authorizeManagerDraft(packageId:string,draftId:string,accountId:string,expectedSnapshot:string,expectedBinding:string){
  const config=resolveLinkedInConfig(),scheduler=resolveAutopublishConfig();
  if(!config.ok||!scheduler.enabled||scheduler.timeZone!=="America/New_York")throw Error("Scheduler unavailable.");
  const account=findLinkedInAccount(config.config,accountId);
  if(account?.oauthApp!=="manager")throw Error("Select a Company Page.");
  const draft=await savedDraft(packageId,draftId);
  if(!targetMatches(accountId,draft.publicationTargetId)||!(scheduledTime(draft)>Date.now()))throw Error("Destination or schedule is invalid.");
  if(linkedInScheduleSnapshot(draft)!==expectedSnapshot)throw Error("The saved draft differs from the reviewed draft.");
  const ready=await verifyManagerConnection(config.config,account);
  if(ready.binding!==expectedBinding)throw Error("Page connection changed; review again.");
  const media=await legacyMedia(draft);
  if(media.length&&ready.page.role!=="ADMINISTRATOR")throw Error("Company media requires Page administrator permissions.");
  const mediaHash=reviewedMediaHash(media);
  await sql().query(`insert into ops_linkedin_manager_schedule(content_package_id,platform_draft_id,fingerprint,media_hash)
    values($1,$2,$3,$4) on conflict(content_package_id,platform_draft_id) do update set fingerprint=excluded.fingerprint,media_hash=excluded.media_hash,authorized_at=now()`,
    [packageId,draftId,draftFingerprint(draft,ready.binding,mediaHash),mediaHash]);
}
export async function validateManagerPublication(input:LinkedInDraftPublishInput,record:SocialConnectionRecord){
  if(input.trigger!=="autopublish"||!targetMatches(input.accountId,input.publicationTargetId))throw Error("Company publishing requires an explicitly scheduled, exact destination.");
  if(input.studioDeliveryToken){
    const [row]=await sql().query(`select j.item from themela_drafts.delivery j where j.token=$1 and j.state='Sending'
      and j.version=(select max(version) from themela_drafts.review where digest=j.digest and draft=j.draft)
      and not exists(select 1 from themela_drafts.packages p where p.package=j.package and p.revision>(select revision from themela_drafts.packages where digest=j.digest))
      and exists(select 1 from themela_drafts.review r where r.digest=j.digest and r.draft=j.draft and r.version=j.version and r.choice='Keep' and r.body=j.item->>'body')`,[input.studioDeliveryToken]);
    const i=row?.item as Offer|undefined;
    if(!i||i.token!==input.studioDeliveryToken||i.intent!=="brand-linkedin"||i.accountId!==input.accountId||
      i.target!==input.publicationTargetId||i.body!==input.body||i.binding!==managerBinding(record)||
      input.contentPackageId!=="studio-"+i.digest||input.platformDraftId!=="studio-"+i.token||
      !input.companyMedia||hash(input.companyMedia.bytes)!==i.mediaHash||input.companyMedia.altText!==i.alt||
      Date.parse(i.when)>Date.now()||Date.parse(i.when)<Date.now()-900000)
      throw Error("Studio approval or destination identity changed. Review and schedule again.");
    validateCompanyMedia(input.companyMedia);
    return {media:[input.companyMedia],packageId:"studio-"+i.packageId,draftId:i.draft};
  }
  if(input.contentPackageId.startsWith("studio-"))throw Error("Studio delivery claim required.");
  const draft=await savedDraft(input.contentPackageId,input.platformDraftId);
  if(draft.body!==input.body||draft.publicationTargetId!==input.publicationTargetId||
    draft.media.assetLocation!==input.assetLocation||
    JSON.stringify(draft.requiredHashtags)!==JSON.stringify(input.requiredHashtags)||
    JSON.stringify(draft.socialMentions)!==JSON.stringify(input.socialMentions))throw Error("Stored draft changed.");
  const when=scheduledTime(draft);
  if(!Number.isFinite(when)||when>Date.now()||when<Date.now()-900000)throw Error("Company Page schedule window has passed. Review and reschedule.");
  const media=await legacyMedia(draft),mediaHash=reviewedMediaHash(media);
  const [approval]=await sql().query("select fingerprint,media_hash from ops_linkedin_manager_schedule where content_package_id=$1 and platform_draft_id=$2",[input.contentPackageId,input.platformDraftId]);
  if(approval?.fingerprint!==draftFingerprint(draft,managerBinding(record),mediaHash)||approval.media_hash!==mediaHash)
    throw Error("Company Page authorization missing or invalidated. Approve and schedule again.");
  return {media,packageId:input.contentPackageId,draftId:input.platformDraftId};
}

export async function reserveManagerAttempt(input:{packageId:string;draftId:string;accountId:string;authorUrn:string}){
  const attemptId=randomUUID();
  const rows=await sql().query(`insert into ops_linkedin_manager_attempts(content_package_id,platform_draft_id,account_id,author_urn,attempt_id,state)
    select $1,$2,$3,$4,$5,'sending' where not exists(select 1 from ops_social_publish_log where platform='LinkedIn' and content_package_id=$1 and platform_draft_id=$2 and status='success') on conflict do nothing returning attempt_id`,
  [input.packageId,input.draftId,input.accountId,input.authorUrn,attemptId]);
  if(!rows.length)throw Error("A Company Page attempt already exists. Check the provider before taking any further action.");
  return attemptId;
}
export async function finishManagerAttempt(attemptId:string,postId:string|null){
  await sql().query("update ops_linkedin_manager_attempts set state=$2,post_id=$3,updated_at=now() where attempt_id=$1 and state='sending'",
    [attemptId,postId?"published":"uncertain",postId]);
}

export async function listManagerAttempts(accountId:string){
  return sql().query(`select attempt_id as "attemptId",content_package_id as "packageId",platform_draft_id as "draftId",
    state,post_id as "postId",created_at as "createdAt" from ops_linkedin_manager_attempts where account_id=$1 order by created_at desc limit 30`,[accountId]);
}
export async function reconcileManagerReceipt(accountId:string,attemptId:string){
  const cfg=resolveLinkedInConfig();
  if(!cfg.ok)throw Error("LinkedIn unavailable.");
  const account=findLinkedInAccount(cfg.config,accountId);
  if(account?.oauthApp!=="manager")throw Error("Company Page required.");
  const ready=await verifyManagerConnection(cfg.config,account,false);
  const [attempt]=await sql().query("select author_urn,post_id,state from ops_linkedin_manager_attempts where account_id=$1 and attempt_id=$2",[accountId,attemptId]);
  if(!attempt||attempt.author_urn!==ready.page.urn)throw Error("Attempt does not match the currently verified Company Page.");
  if(!attempt.post_id)return {state:"Check provider",message:"No provider receipt is recorded. Inspect the Page manually; retry remains blocked."};
  if(!/^urn:li:(share|ugcPost):[0-9]+$/.test(attempt.post_id))throw Error("Invalid receipt.");
  const {managerGet}=await import("./linkedin-manager");
  const post=await managerGet(ready.config,ready.token,"posts/"+encodeURIComponent(attempt.post_id));
  if(post.id!==attempt.post_id||post.author!==ready.page.urn)throw Error("Provider receipt identity mismatch.");
  return {state:post.lifecycleState,postId:attempt.post_id,url:"https://www.linkedin.com/feed/update/"+encodeURIComponent(attempt.post_id)};
}
