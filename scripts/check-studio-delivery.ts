import assert from "node:assert/strict";
import {feedbackV2,legacyFeedback,creativeFeedback} from "../lib/ops/studio-feedback";
import {sameSelection,type Offer} from "../lib/ops/studio-delivery";
const request={packageId:"themela-five-reserve-01",revision:2,digest:"b".repeat(64),draft:"listen--instagram",version:3,
 reason:"Replace media",creativeFeedback:"Show the encounter dashboard before the SOAP draft."};
const feed=feedbackV2.parse({version:2,brand:"themela-health",requests:[request]});
assert.equal(feed.requests[0].creativeFeedback,request.creativeFeedback);
assert.equal("creativeFeedback" in legacyFeedback(feed).requests[0],false);
assert.equal(creativeFeedback.safeParse("private note: password").success,false);
assert.equal(creativeFeedback.safeParse("x".repeat(1501)).success,false);
assert.throws(()=>feedbackV2.parse({...feed,requests:[{...request,note:"secret"}]}));
const offers=[{token:"A",block:""},{token:"B",block:""},{token:"C",block:"Held"}] as Offer[];
assert.equal(sameSelection(offers,["A"]).length,1);
assert.equal(sameSelection(offers,["A","B"]).length,2);
for(const t of [[],["A","A"],["C"],["A","changed"]])assert.throws(()=>sameSelection(offers,t));
console.log("Shared instructions, legacy compatibility, privacy, single and batch intent passed.");
