import assert from "node:assert/strict";
import {mkdtemp,utimes,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {connectionWarning,deliveryWarning,claimDue,month} from "../lib/ops/studio-health";
import {receive,inventory} from "../lib/ops/studio-drop";
import {decisions} from "../lib/ops/studio-decisions";
import {announcement} from "../lib/ops/studio-five";
import {drill} from "./studio-recovery";

async function run(){
  const now=Date.now();
  const status={connected:true,expired:false,expiresAt:new Date(now+30*86400000).toISOString()};
  assert.equal(connectionWarning([status],now),"");
  assert.match(connectionWarning([{...status,expired:true}],now),/expired/);
  assert.match(connectionWarning([status,{...status,connected:false}],now),/disconnected/);
  assert.match(connectionWarning([{...status,expiresAt:null}],now),/verified expiry/);
  assert.match(connectionWarning([{...status,expiresAt:new Date(now+86400000).toISOString()}],now),/seven days/);
  const run={type:"social-publish" as const,tone:"blocked" as const,status:"failed",label:"",id:"1",summary:"",createdAt:"",details:[]};
  assert.match(deliveryWarning({source:"database",items:[run,{...run,type:"ai"},{...run,type:"autopublish",tone:"watch"}]}),/2 of 2/);
  assert.match(deliveryWarning({source:"database-error",items:[]}),/unavailable/);
  assert.ok(claimDue(now-month,now));
  const dir=await mkdtemp(".studio-review/health-");
  const launch=(await inventory()).find(i=>i.id===announcement)!;
  const file=join("studio-intake","packages",launch.name);
  await receive(file,dir);
  assert.equal(await receive(file,dir),"Already received");
  const copy=join(dir,file);
  const old=new Date(now-month-1000);
  await utimes(copy,old,old);
  const input={digest:launch.digest,asset:"listen"};
  const stale=await decisions(input,undefined,dir);
  assert.ok(stale.stale&&stale.options.every(o=>o.held));
  await assert.rejects(decisions({...input,action:"approve",version:0,selected:[{
    intent:stale.options[0].intent,binding:stale.options[0].binding,body:"A reviewed caption.",edit:"",when:stale.calendar.windows[0]
  }]},"test",dir),/Review required/);
  const restored=await drill(dir);
  assert.equal(restored.summary.stale,1);
  assert.ok((await decisions(input,undefined,restored.restored)).stale);
  await writeFile(copy,"corrupt fixture");
  await assert.rejects(drill(dir),/Package changed/);
  console.log("Expiry, failed attempts, duplicate intake, stale review, recovery age and corrupt media checks passed");
}
void run();
