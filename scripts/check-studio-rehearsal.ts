import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {checks, snapshot, validSlots, verifyMedia, writingOptions, type Source, type Slot} from "../lib/ops/studio-rehearsal";
import {readStudio} from "../lib/ops/studio-package";
import {currentPackages} from "../lib/ops/studio-reserve";

async function check(){
  const dir=".studio-review/themela-health/pkg-themela-lab-review/1/";
  const data=JSON.parse(await readFile(dir+"manifest.json","utf8"));
  const pkg:Awaited<ReturnType<typeof readStudio>>={...data,digest:"fixture",blobs:new Map()};
  for(const asset of pkg.assets)pkg.blobs.set(asset.id,new Blob([await readFile(dir+asset.file)],{type:asset.mime}));
  const draft=pkg.drafts.find(d=>d.id==="context")!;
  const source:Source={pkg,draft,key:"fixture",review:{body:draft.body,choice:"Keep",note:"private",editId:"1"}};
  const dest={platform:"Instagram" as const,account:"education" as const,when:"2099-01-01T12:00:00.000Z"};
  const slot:Slot={...dest,key:source.key,approvedAt:new Date().toISOString(),signature:snapshot(source,dest)};
  const valid=(s:Source,change:Partial<Slot>={})=>validSlots([{...slot,...change}],[s]).length;
  assert.equal(valid(source),1);
  assert.deepEqual(checks(source,dest,[]),[]);
  assert.equal(valid(source,{account:"practice"}),0);
  assert.equal(valid(source,{when:"2099-01-01T12:01:00.000Z"}),0);
  assert.equal(valid(source,{platform:"LinkedIn"}),0);
  assert.equal(valid({...source,draft:{...draft,media:[...draft.media].reverse()}}),0);
  assert.equal(valid({...source,review:{...source.review,editId:"2"}}),0);
  assert.equal(valid({...source,pkg:{...pkg,revision:2}}),0);
  assert.equal(valid({...source,pkg:{...pkg,assets:pkg.assets.map(a=>({...a,alt:"Changed"}))}}),0);
  assert.equal(currentPackages([pkg,{...pkg,revision:2}]).length,1);
  assert(!slot.signature.includes("private"));
  assert(checks(source,dest,[{...slot,key:"other"}]).length>0);
  assert(checks(source,{...dest,when:"2000-01-01"},[]).length>0);
  assert(writingOptions(source.review.body).every(v=>v.body.includes("metformin")));
  await verifyMedia(source);
  pkg.blobs.set(draft.media[0],new Blob(["changed"]));
  await assert.rejects(verifyMedia(source));
  console.log("Rehearsal invariants, conflicts, caption alternatives and changed media rejection passed");
}
void check();
