import {trackedHome,landing} from "./studio-post-link";
import "server-only";
import {db,checksum} from "./hosted-store";
import {xSinglePostLimit} from "./draft-template";
import {previewBatch} from "./studio-held-store";
import {checkDestinations} from "./studio-target-check";
import {opsDashboardData} from "./mock-data";
import {resolveAutopublishConfig} from "./autopublish-config";
import {canReschedule,samePost,editorialReview,retime,type Slot,sameSelection,type Delivery,type Offer} from "./studio-delivery";
import {createDatabaseOpsPersistenceAdapter} from "./persistence-db";
import {platformScheduleBucketId,OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import {sanitizePublishableBody,reviewedStudioBody} from "./publishable-copy";
import {maxUploadBytesForContentType} from "./ops-media-kind";

const current=`not exists(select 1 from themela_drafts.packages p where p.package=j.package and p.digest<>j.digest and p.revision>(select revision from themela_drafts.packages where digest=j.digest))
  and j.version=(select max(version) from themela_drafts.review where digest=j.digest and draft=j.draft)`;
export async function calendar():Promise<Delivery[]>{
 const rows=await db().query(`select item,url,case when state='Published' then updated end as confirmed_at,case when state='Scheduled' and not (${current}) then 'Invalidated'
   when state='Sending' and updated<now()-interval '15 minutes' then 'Check provider'
   when state='Scheduled' and due<now()-interval '15 minutes' then 'Missed window' else state end as state
   from themela_drafts.delivery j order by due desc`);
 return rows.map(r=>({item:r.item,state:r.state,url:r.url,confirmedAt:r.confirmed_at??null}));
}
export async function offers(digest:string,dispatch=false,slots:Slot[]=[],movingToken?:string):Promise<Offer[]>{
 const [batch,status,history,rows]=await Promise.all([previewBatch(digest),checkDestinations(dispatch&&slots.some(s=>s.draft.endsWith("--x"))),dispatch?Promise.resolve([] as Delivery[]):calendar(),db().query(`
   select distinct on (r.draft) r.draft,r.version,a->>'mime' as mime,a->>'bytes' as size
   from themela_drafts.review r join themela_drafts.packages p using(digest)
   cross join lateral jsonb_array_elements(p.manifest->'drafts') d
   cross join lateral jsonb_array_elements(p.manifest->'assets') a
   where digest=$1 and r.draft=d->>'id' and a->>'id'=d->'media'->>0 order by r.draft,r.version desc`,[digest])]);
 const config=resolveAutopublishConfig();
 const records=config.enabled?(await createDatabaseOpsPersistenceAdapter().loadContentPackages()).contentPackages:[];
 const proposed=batch.items.map(item=>{
   const slot=slots.find(s=>s.draft===item.draft);
   const version=Number(rows.find(r=>r.draft===item.draft)?.version);
   return retime(editorialReview(item,slot,version),slot,Date.now(),dispatch);
 });
 return proposed.map(i=>{
   const row=rows.find(r=>r.draft===i.draft);
   const check=status.find(s=>s.intent===i.intent);
   const target=opsDashboardData.publicationTargets.find(t=>t.accountId===i.accountId);
   const related=history.filter(j=>j.item.packageId===batch.id&&j.item.draft===i.draft);
   const existing=related.find(j=>j.item.token!==movingToken&&!["Cancelled","Invalidated","Blocked"].includes(j.state));
   const occupied=history.some(j=>j.item.token!==movingToken&&j.item.accountId===i.accountId&&j.item.when===i.when&&!["Cancelled","Invalidated","Blocked"].includes(j.state))||
     records.some(r=>r.platformDrafts.some(d=>d.publicationTargetId===target?.id&&d.autopublishEnabled&&
     d.suggestedScheduledFor===i.date&&OPS_SCHEDULE_BUCKETS.find(b=>b.id===(d.suggestedScheduleBucketId??platformScheduleBucketId(d.platform)))?.localTime===i.time));
   const accountIssue=!check?.binding?check?.status||"Verify account":undefined;
   const block=existing?.state||i.block||(!config.enabled||config.timeZone!=="America/New_York"?"Scheduler unavailable":
     !process.env.BLOB_READ_WRITE_TOKEN?"Media storage unavailable":!row||!target?"Refresh the proposal":
     accountIssue?accountIssue:occupied?"Time already reserved":
     trackedHome.test(i.body)&&!i.body.includes(landing+checksum(Buffer.from(digest+":"+i.draft)).slice(0,24))?"Correct the tracking link for this post":
     Number(row.size)>maxUploadBytesForContentType(row.mime)?"Media too large":
     i.intent==="instagram"&&i.body.length>2200?"Shorten the Instagram caption to 2200 characters":
     (i.overrideVersion?reviewedStudioBody(i.body):sanitizePublishableBody(i.body))!==i.body?
       "Edit the caption to remove unsupported links, internal notes or extra whitespace." :
     i.intent==="x"&&i.body.length>xSinglePostLimit?"Shorten the X caption to "+xSinglePostLimit+" characters":"");
   const data={...i,...(check&&"label" in check&&typeof check.label==="string"&&check.label?{account:check.label}:{}),digest,block,packageId:batch.id,version:Number(row?.version),target:target?.id??"",binding:check?.binding??""};
   return {...data,accountIssue,token:checksum(Buffer.from(JSON.stringify([data,related.length])))};
 });
}
export async function schedule(digest:string,tokens:string[],slots:Slot[]=[]){
 const selected=sameSelection(await offers(digest,false,slots),tokens);
 const x=selected.find(i=>i.intent==="x");
 if(x&&(await checkDestinations(true)).find(c=>c.intent==="x")?.binding!==x.binding)throw Error("Check X account");
 const sql=db();
 const results=await sql.transaction([
   sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
   sql.query(`update themela_drafts.delivery j set state='Invalidated',updated=now() where state='Scheduled' and not (${current})`),
   ...selected.map(i=>sql.query(`insert into themela_drafts.delivery(token,digest,package,draft,version,account,due,item)
     values($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,[i.token,digest,i.packageId,i.draft,i.version,i.accountId,i.when,JSON.stringify(i)])),
   sql.query(`select 1 / (case when count(*)=$2 then 1 else 0 end) as valid from themela_drafts.delivery j
      where token=any($1::text[]) and due>clock_timestamp() and ${current}
      and exists(select 1 from themela_drafts.review r where r.digest=j.digest and r.draft=j.draft and r.version=j.version and choice='Keep' and r.body=j.item->>'body')`,[tokens,tokens.length])
 ]);
 return results.length;
}
export async function claim(token:string){
 const sql=db();
 const [,rows]=await sql.transaction([
   sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
   sql.query(`update themela_drafts.delivery j set state='Sending',updated=now()
     where token=$1 and state='Scheduled' and due<=now() and due>now()-interval '15 minutes' and ${current} returning token`,[token])
 ]);
 return rows.length===1;
}

// Rotate the token so a worker that already read the old time cannot claim the new slot.
// One guarded update leaves the original intact on a collision or a stale calendar.
export async function reschedule(token:string,date:string,time:string){
 const job=(await calendar()).find(j=>j.item.token===token);
 if(!job||!canReschedule(job.state))return "Refresh the calendar. This post is no longer available to move.";
 const old=job.item;
 const slot={date,time,draft:old.draft,overrideVersion:old.overrideVersion};
 const next=(await offers(old.digest,false,[slot],token)).find(i=>i.draft===old.draft);
 if(!next||!samePost(job,next))return next?.block||"Check the original post and choose a different time.";
 next.token=checksum(Buffer.from(JSON.stringify([token,next.token])));
 const sql=db();
 const [,rows]=await sql.transaction([
   sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
   sql.query(`update themela_drafts.delivery j set token=$2,due=$3::timestamptz,item=$4::jsonb,updated=now()
     where token=$1 and state='Scheduled' and $3::timestamptz>clock_timestamp()
       and ${current} and digest=$5 and draft=$6 and version=$7 and account=$8
       and exists(select 1 from themela_drafts.review r where r.digest=j.digest and r.draft=j.draft
         and r.version=j.version and r.choice='Keep' and r.body=j.item->>'body')
     returning token`,[token,next.token,next.when,JSON.stringify(next),old.digest,old.draft,old.version,old.accountId])
 ]);
 return rows.length===1?null:"Refresh the calendar. The post or time changed.";
}
