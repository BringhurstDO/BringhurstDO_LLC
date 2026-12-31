import assert from "node:assert/strict";
import {samePost,retime,slotSchema,type Offer} from "../lib/ops/studio-delivery";
const old={token:"old",version:1,overrideVersion:1,body:"Example",draft:"demo",block:"",when:"2027-01-05T14:00:00.000Z"} as Offer;
const job={item:old,state:"Scheduled",url:null};
const slot={draft:"demo",date:"2027-01-06",time:"09:00"};
const next={...old,...retime(old,slot,Date.parse("2027-01-01")),token:"new"};
assert.ok(samePost(job,next));
assert.ok(samePost({...job,state:"Missed window"},next));
assert.ok(!samePost(job,old));
for(const state of ["Sending","Cancelled","Check provider","Published","Invalidated","Blocked"])
 assert.ok(!samePost({...job,state},next));
for(const change of [{body:"new"},{version:2},{binding:"new"},{target:"new"},{overrideVersion:undefined},{accountId:"new"},{mediaHash:"new"},{block:"Time already reserved"}])
 assert.ok(!samePost(job,{...next,...change}));
assert.ok(!slotSchema.pick({date:true,time:true}).safeParse(slot).success);
console.log("Reschedule eligibility checks passed");
