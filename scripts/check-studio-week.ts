import assert from "node:assert/strict";
import {isEligibleDraft} from "../lib/ops/autopublish-runner";
import {opsDashboardData} from "../lib/ops/mock-data";
import {validateOpsContentPackageRecords} from "../lib/ops/persistence-validation";
import {collectMetadataOnlyIssues} from "../lib/ops/safety";
import {mergeStudioRecords,planStudioImport} from "../lib/ops/studio-import";
import {studioCorsHeaders} from "../lib/ops/studio-cors";
import {approvalDigest,approvedWeekSchema,importConflicts,verifyApprovedWeek,weekRecords,zonedIso,type ApprovedPost,type ApprovedWeek} from "../lib/ops/studio-week";

// Phase 10 bridge, against fixtures only: no database, provider, upload or network call.
const png=new Uint8Array([137,80,78,71,13,10,26,10]);
const hex=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
const now=Date.parse("2027-01-06T12:00:00Z");
async function post(change:Partial<ApprovedPost>):Promise<ApprovedPost>{
  const base={platform:"LinkedIn" as const,when:zonedIso("2027-01-11","09:00"),caption:"Read the verb before you read the dose.\n\nWhich verb would you check first?",media:[],...change};
  return {approval:await approvalDigest(base),approvedAt:"2027-01-05T15:00:00.000Z",...base,...(change.approval?{approval:change.approval}:{})};
}

async function check(){
  const image={sha256:await hex(png),mime:"image/png" as const,alt:"Fictional medication timeline",width:8,height:8,data:Buffer.from(png).toString("base64")};
  const text=await post({});
  const visual=await post({platform:"Instagram",when:zonedIso("2027-01-13","18:00"),caption:"One verb can change a medication history. This fictional example shows three.",media:[image]});
  const week:ApprovedWeek={version:2,kind:"approved-week",brand:"themela-health",week:"2027-01-11",posts:[text,visual]};
  assert(approvedWeekSchema.safeParse(week).success);
  assert.deepEqual(await verifyApprovedWeek(week,now),[[],[]]);
  const rename=await post({caption:"We are moving away from SyncSOAP to Themela Health.",legacyName:true});
  assert.deepEqual(await verifyApprovedWeek({...week,posts:[rename]},now),[[]]);

  // Anything that changed after approval, or that the runner would mishandle, is refused.
  const rejected:[string,ApprovedPost][]=[
    ["edited caption",{...text,caption:text.caption+" Edited."}],
    ["swapped media",{...visual,media:[{...image,data:Buffer.from([1,2,3]).toString("base64")}]}],
    ["past time",await post({when:zonedIso("2027-01-04","09:00")})],
    ["off-window time",await post({when:zonedIso("2027-01-11","10:30")})],
    ["carousel",await post({platform:"Instagram",caption:visual.caption,media:[image,image]})],
    ["instagram text",await post({platform:"Instagram"})],
    ["long X",await post({platform:"X",caption:"A clinician reads the verb. ".repeat(12)})],
    ["claim",await post({caption:"Themela is 99% accurate."})],
    ["legacy name",await post({caption:"We are moving away from SyncSOAP."})],
    ["legacy flag removed",{...await post({caption:"We are moving away from SyncSOAP.",legacyName:true}),legacyName:undefined}],
    ["unqualified feature",await post({caption:"Highlights catch contradictory statements."})],
    ["link",await post({caption:"Read more at https://example.com"})],
  ];
  for(const [label,item] of rejected){
    const [issues]=await verifyApprovedWeek({...week,posts:[item]},now);
    assert(issues.length,label);
  }
  for(const change of [{version:1},{brand:"syncsafe"},{posts:[]},{extra:true}])
    assert(!approvedWeekSchema.safeParse({...week,...change}).success,JSON.stringify(change));
  assert(!approvedWeekSchema.safeParse({...week,posts:[{...text,note:"private"}]}).success);

  // Records are valid Ops storage and exactly what the scheduled runner publishes.
  const assets={[image.sha256]:"https://blob.example.invalid/ops/syncsoap/slide.png"};
  const importedAt="2027-01-06T12:00:00.000Z";
  const records=weekRecords(week,assets,opsDashboardData.publicationTargets,importedAt);
  assert(validateOpsContentPackageRecords(records).ok);
  assert.deepEqual(collectMetadataOnlyIssues(records,"records"),[]);
  const [linkedin,instagram]=records.map(r=>r.platformDrafts[0]);
  assert.deepEqual([linkedin.suggestedScheduledFor,linkedin.suggestedScheduleBucketId,linkedin.status,linkedin.autopublishEnabled],["2027-01-11","morning","approved",true]);
  assert.deepEqual([instagram.suggestedScheduledFor,instagram.suggestedScheduleBucketId,instagram.media.assetLocation],["2027-01-13","evening",assets[image.sha256]]);
  assert.equal(linkedin.body,text.caption);
  assert(opsDashboardData.publicationTargets.some(t=>t.id===linkedin.publicationTargetId&&t.projectId==="syncsoap"));
  assert.throws(()=>weekRecords(week,{},opsDashboardData.publicationTargets,importedAt),/upload/);
  const [record]=records;
  assert.equal(isEligibleDraft(record,linkedin,"2027-01-11","morning","cron"),null);
  assert.match(isEligibleDraft(record,linkedin,"2027-01-10","morning","cron")??"",/future/);
  // Cancelling in Ops (unapprove or switch off autopublish) stops publication.
  assert.match(isEligibleDraft(record,{...linkedin,status:"needs review"},"2027-01-11","morning","cron")??"",/not approved/);
  assert.match(isEligibleDraft(record,{...linkedin,autopublishEnabled:false},"2027-01-11","morning","cron")??"",/not enabled/);
  const posted={...record,publishedPosts:[{...record.publishedPosts[0],status:"posted" as const}]};
  assert.match(isEligibleDraft(posted,linkedin,"2027-01-11","morning","cron")??"",/already posted/);

  // Retries are idempotent; a re-approved edit for the same slot must replace the old record deliberately.
  assert.deepEqual(importConflicts(week,[]),["",""]);
  assert.deepEqual(importConflicts(week,records),["already imported","already imported"]);
  const edited=await post({caption:"Read the verb first.\n\nWhich verb would you check?"});
  assert.deepEqual(importConflicts({...week,posts:[edited]},records),["conflict"]);
  const archived=records.map(r=>({...r,platformDrafts:r.platformDrafts.map(d=>({...d,status:"archived" as const}))}));
  assert.deepEqual(importConflicts({...week,posts:[edited]},archived),[""]);
  const fresh=await planStudioImport(week,[],now);
  assert(fresh.ok&&fresh.week.posts.length===2);
  const again=await planStudioImport(week,records,now);
  assert(again.ok&&again.week.posts.length===0&&again.skipped===2);
  const blocked=await planStudioImport({...week,posts:[edited]},records,now);
  assert(!blocked.ok&&blocked.status===409);
  assert.equal(mergeStudioRecords(records,records.slice(0,1)).length,records.length);
  assert.equal(studioCorsHeaders("https://evil.example")["Access-Control-Allow-Origin"],undefined);
  assert.equal(studioCorsHeaders("http://127.0.0.1:3002")["Access-Control-Allow-Origin"],"http://127.0.0.1:3002");
  console.log("Approved-week bridge checks passed for integrity, refusal cases, Ops record validity, runner eligibility, cancellation and idempotent import.");
}
void check();
