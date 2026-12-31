import "server-only";
import {checksum,db,readPart} from "./hosted-store";
import {claim,offers} from "./studio-delivery-store";
import {parseStudioArchive} from "./studio-package";
import {uploadOpsIgScreenshot} from "./ops-media-upload";
import {publishLinkedInDraft} from "./linkedin-publish-service";
import {publishMetaDraft} from "./meta-publish-service";
import {publishXDraft} from "./x-publish-service";
import type {Offer} from "./studio-delivery";
import {OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import type {OpsScheduleBucketId} from "./types";

async function dispatch(i:Offer){
  const sql=db();
  let attempted=false,claimed=false;
  try{
    const fresh=(await offers(i.digest,true,[{draft:i.draft,date:i.date,time:i.time,overrideVersion:i.overrideVersion}])).find(x=>x.draft===i.draft);
    if(!fresh||fresh.block||fresh.binding!==i.binding||fresh.target!==i.target||
       fresh.version!==i.version||fresh.body!==i.body||fresh.when!==i.when||
       fresh.mediaHash!==i.mediaHash||fresh.accountId!==i.accountId)throw Error();
    const [pkg]=await sql.query("select parts from themela_drafts.packages where digest=$1",[i.digest]);
    const parts:Uint8Array<ArrayBuffer>[]=[];
    for(let n=0;n<pkg.parts;n++)parts.push(new Uint8Array(await readPart(i.digest,n)));
    const archive=await parseStudioArchive(new Blob(parts));
    const blob=archive.blobs.get(i.asset);
    if(!blob||archive.digest!==i.digest)throw Error();
    const bytes=new Uint8Array(await blob.arrayBuffer());
    if(checksum(bytes)!==i.mediaHash)throw Error();
    if(!await claim(i.token))return;
    claimed=true;
    const uploaded=await uploadOpsIgScreenshot({bytes,contentType:blob.type,originalName:i.file,projectId:"syncsoap"});
    if(uploaded.storage!=="vercel-blob")throw Error();
    const input={studioOverride:!!i.overrideVersion&&i.overrideVersion===i.version,accountId:i.accountId,publicationTargetId:i.target,assetLocation:uploaded.assetLocation,
      body:i.body,contentPackageId:"studio-"+i.digest,platformDraftId:"studio-"+i.token,
      sourceProjectId:"syncsoap",publishingProjectId:i.intent==="personal-linkedin"?"bringhurstdo":"syncsoap",
      trigger:"autopublish",requiredHashtags:[],socialMentions:[]} as const;
    attempted=true;
    const result=i.intent==="x"?await publishXDraft({...input,studioMediaHash:i.mediaHash,imageUrl:uploaded.assetLocation,requiredHashtags:[],socialMentions:[]}):
      i.intent==="instagram"||i.intent==="facebook"?await publishMetaDraft({...input,requiredHashtags:[],socialMentions:[],platform:i.intent==="instagram"?"Instagram":"Facebook"}):
      await publishLinkedInDraft({...input,studioDeliveryToken:i.token,companyMedia:i.intent==="brand-linkedin"?{bytes,contentType:blob.type,altText:i.alt}:undefined,requiredHashtags:[],socialMentions:[]});
    if(!result.ok)throw Error();
    await sql.query("update themela_drafts.delivery set state='Published',updated=now(),url=$2 where token=$1",[i.token,result.result.postUrl]);
  }catch{
    await sql.query("update themela_drafts.delivery set state=$2,updated=now() where token=$1 and state=$3",
      [i.token,attempted?"Check provider":"Blocked",claimed?"Sending":"Scheduled"]);
  }
}
export async function dispatchStudio(bucket:OpsScheduleBucketId){
  if(process.env.VERCEL_ENV!=="production")return;
  const time=OPS_SCHEDULE_BUCKETS.find(b=>b.id===bucket)?.localTime;
  if(!time)return;
  const rows=await db().query(`select item from themela_drafts.delivery where state='Scheduled'
    and due<=now() and due>now()-interval '15 minutes' and item->>'time'=$1`,[time]);
  for(const row of rows)await dispatch(row.item);
}
