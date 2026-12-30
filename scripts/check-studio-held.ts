import assert from "node:assert/strict";
import {prepare} from "../lib/ops/studio-handoff";
import {destinations} from "../lib/ops/studio-five";
import {feedbackSchema} from "../lib/ops/studio-feedback";
const assets=["rename","listen","thursday"].map(id=>({id,file:id+".png",alt:id,sha256:"a".repeat(64)}));
const drafts=assets.flatMap(a=>destinations.map(intent=>({id:a.id+"--"+intent,media:[a.id]})));
const rows=drafts.map(d=>({draft:d.id,choice:"Keep",body:"Review a sample draft.",version:1}));
const accounts=destinations.map(intent=>({intent,name:intent}));
const now=Date.parse("2027-01-02");
const make=()=>prepare({assets,drafts},rows,accounts,"2027-01-04",now,now);
assert.equal(make().items.length,15);
assert.equal(make().items.filter(i=>i.block).length,5);
assert.equal(make().items.find(i=>i.intent==="personal-linkedin")?.when,"2027-01-05T17:00:00.000Z");
assert.equal(make().items.find(i=>i.intent==="brand-linkedin")?.when,"2027-01-04T14:00:00.000Z");
rows[0].choice="Draft";rows[1].choice="Revise";rows[2].choice="Skip";
assert.equal(make().pending,1);assert.equal(make().revise,1);assert.equal(make().skip,1);
assert.equal(make().items.length,12);
rows[3].body="Clinically proven";assert.ok(make().items.find(i=>i.draft===rows[3].draft)?.block);
const request={packageId:"themela-five-reserve-01",revision:1,draft:"listen--instagram",digest:"a".repeat(64),version:1,reason:"Replace media"};
for(const extra of [{note:"private"},{body:"draft"},{reason:"free form"},{approved:true}]){
  assert.equal(feedbackSchema.safeParse({brand:"themela-health",version:1,requests:[{...request,...extra}]}).success,false);
}
console.log("Decision filtering, release holds, staggered LinkedIn and feedback allowlist passed");
