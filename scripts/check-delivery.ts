import assert from "node:assert/strict";
import {NextRequest} from "next/server";
import {POST} from "../app/ops/api/studio/approved-week/route";
import {fixtures,inspect,rehearsal,type CheckInput} from "../lib/ops/studio-preflight";
import {snapshot,type Source} from "../lib/ops/studio-rehearsal";
import {approvedWeekSchema,studioWeekPreviewOnly,zonedIso} from "../lib/ops/studio-week";
import {campaignPackage} from "../lib/ops/studio-reserve";

async function run(){
  assert.equal(studioWeekPreviewOnly,true);
  const closed=await POST(new NextRequest("http://localhost/ops/api/studio/approved-week",{method:"POST"}));
  assert.equal(closed.status,403);
  const now=Date.parse("2027-01-01T15:00:00Z");
  const target=fixtures.find(f=>f.platform==="LinkedIn")!;
  const when=zonedIso("2027-01-11","09:00");
  function setup(body="Review the SOAP draft before copying the note."):CheckInput{
    const pkg=campaignPackage("themela-health",{title:"Example",origin:"update",channels:["LinkedIn"]},[body],1);
    const source:Source={pkg,key:pkg.digest,draft:pkg.drafts[0],review:{choice:"Keep",editId:"1",body,note:"Never export"}};
    const dest={platform:"LinkedIn" as const,account:"practice" as const,when};
    const slot={...dest,key:source.key,approvedAt:new Date(now).toISOString(),signature:snapshot(source,dest)};
    return {source,target,slot};
  }
  const input=setup(),trial=rehearsal();
  const result=await inspect(input,now);
  assert.equal(approvedWeekSchema.safeParse(result).success,false);
  assert.doesNotMatch(JSON.stringify(result),/Never export/);
  const check=()=>trial.review(input,result.fingerprint,now);
  assert.deepEqual((await Promise.all([check(),check()])).sort(),["checked","unchanged"]);
  const other=setup("Another reviewed draft.");
  await assert.rejects(trial.review(other,(await inspect(other,now)).fingerprint,now),/window/);
  for(const change of [{account:"different"},{label:"Other account"},{url:"https://example.invalid"},{id:"another"}])
    await assert.rejects(inspect({...input,target:{...target,...change}},now),/exact test account/);
  const second=fixtures.find(t=>t.platform===target.platform&&t.id!==target.id)!;
  await assert.rejects(trial.review({...input,target:second},result.fingerprint,now),/exact test account/);
  await assert.rejects(inspect(input,Date.parse(when)));
  for(const key of ["body","editId"] as const){
    const changed=structuredClone(input);
    changed.source.review[key]="changed";
    await assert.rejects(inspect(changed,now),/approval changed/);
  }
  for(const time of ["2027-01-11T14:00:30.000Z",zonedIso("2027-01-10","09:00")]){
    const changed=structuredClone(input);
    changed.slot.when=time;changed.slot.signature=snapshot(changed.source,changed.slot);
    await assert.rejects(inspect(changed,now),/window/);
  }
  const media=setup();
  const {source,slot}=media;
  const bytes=new Uint8Array([1,2,3]);
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  source.pkg.blobs.set("a",new Blob([bytes],{type:"image/png"}));
  source.pkg.assets.push({id:"a",mime:"image/png",file:"a.png",sha256,alt:"Fictional example",width:1,height:1,bytes:3});
  source.draft.media=["a"];slot.signature=snapshot(source,slot);
  await inspect(media,now);
  source.pkg.assets[0].alt="New description";
  await assert.rejects(inspect(media,now),/approval changed/);
  slot.signature=snapshot(source,slot);
  source.pkg.blobs.set("a",new Blob([new Uint8Array([3,2,1])]));
  await assert.rejects(inspect(media,now),/Changed media/);
  source.draft.media.push("a");slot.signature=snapshot(source,slot);
  await assert.rejects(inspect(media,now),/manual/);
  trial.cancel(result.fingerprint);
  await assert.rejects(check(),/cancelled/);
  assert.equal(await trial.review(other,(await inspect(other,now)).fingerprint,now),"checked");
  console.log("Offline checks passed: import lock, binding, stale posts, window conflict, concurrent retries, cancellation, media integrity and manual carousel.");
}
void run();
