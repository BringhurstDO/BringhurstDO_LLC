import assert from "node:assert/strict";
import {editorialReview,retime,slotsSchema,sameSelection,type Offer} from "../lib/ops/studio-delivery";
import {prepare} from "../lib/ops/studio-handoff";
const now=Date.parse("2027-01-02");
const draft="thursday--instagram";
const body="Find Thursday in the draft. It tells you when the patient stopped lisinopril. Now look for when the dizziness began.";
const [item]=prepare({assets:[{id:"thursday",file:"Thursday.png",sha256:"a".repeat(64),alt:"Draft"}],drafts:[{id:draft,media:["thursday"]}]},
  [{draft,body,version:2,choice:"Keep"}],[{intent:"instagram",name:"Demo"}],"2027-01-04",now,now).items;
const [slot]=slotsSchema.parse([{draft,date:"2027-01-05",time:"18:00",overrideVersion:2}]);
assert.equal(item.block,"Verify release and claims");
for(const x of [undefined,{...slot,overrideVersion:undefined},{...slot,draft:"thursday--x"}])
  assert.equal(editorialReview(item,x,2).block,item.block);
assert.equal(editorialReview(item,slot,3).block,item.block);
const approved=editorialReview(item,slot,2);
assert.equal(approved.block,"");
assert.equal(retime(approved,slot,now).block,"");
assert.equal(retime(approved,slot,Date.parse("2027-01-05T23:01Z"),true).block,"");
assert.ok(retime(approved,{...slot,date:"2027-01-03"},now).block);
assert.ok(retime(approved,{...slot,date:"2026-12-28"},now).block);
assert.ok(editorialReview({...item,body:"internal only"},slot,2).block);
assert.equal(editorialReview({...item,block:"Review claims",body:"Now available for pilot review."},slot,2).block,"");
assert.equal(editorialReview({...item,asset:"listen"},slot,2).block,"");
assert.equal(editorialReview({...item,block:"Check account mapping"},slot,2).block,"Check account mapping");
assert.throws(()=>sameSelection([{...approved,token:"x",block:"Verify account"} as Offer],["x"]));
assert.ok(!slotsSchema.safeParse([{...slot,overrideVersion:true}]).success);
console.log("Editorial override checks passed");

import {reviewedStudioBody,sanitizePublishableBody} from "../lib/ops/publishable-copy";
import {buildLinkedInCommentaryPayload,buildXTextPayload} from "../lib/ops/social-publish-payload";
for(const intent of ["brand-linkedin","personal-linkedin","x","facebook","instagram"] as const){
 const linked={...item,intent,draft:"pilot--"+intent,asset:"pilot",block:"Review claims",body:"Explore the pilot at https://themelahealth.com/"};
 const selection={...slot,draft:linked.draft};
 assert.notEqual(sanitizePublishableBody(linked.body),linked.body);
 assert.ok(editorialReview(linked,undefined,2).block);
 assert.ok(editorialReview(linked,selection,3).block);
 const ready=retime(editorialReview(linked,selection,2),selection,now);
 assert.equal(ready.overrideVersion,2);
 assert.equal(ready.block,"");
 const text=reviewedStudioBody(ready.body);
 assert.equal(text,linked.body);
 if(intent.endsWith("linkedin"))assert.equal(buildLinkedInCommentaryPayload(text).commentary,text);
 if(intent==="x")assert.equal(buildXTextPayload(text).text,text);
}
console.log("All five destination overrides passed");
