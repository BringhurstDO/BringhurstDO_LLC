import assert from "node:assert/strict";
import {memoryPlan,editorialOptions} from "../lib/ops/studio-memory";
import {comparable,type Candidate} from "../lib/ops/studio-reserve";

const now=Date.parse("2026-12-26T12:00:00Z");
const post:Candidate={brand:"themela-health",body:"A medication recommendation does not establish that the patient started taking it.",date:"2026-06-01",channel:"LinkedIn"};
const plan=(changes:Partial<Candidate>)=>memoryPlan([{...post,...changes}],[],[],"",now)[0];
for(const changes of [{date:"2026-12-20"},{date:"unknown"},{date:"2027-02-01"},{channel:"Instagram" as const},
 {body:"Today we released an update to medication history."},{body:"Watch this video about medication history."},
 {body:"I always verify the medication history."},{body:"Clinical notes with 99% accuracy."}])assert.equal(plan(changes).options.length,0);
assert.equal(memoryPlan([{...post,brand:"syncsafe"},{...post,brand:"bringhurstdo"}],[],[],"",now).length,0);
assert.equal(memoryPlan([post],[post.body],[],"",now)[0].options.length,0);
assert.equal(memoryPlan([post],[],[comparable(post.body)],"",now)[0].options.length,0);
assert.equal(memoryPlan([post,{...post,body:post.body+" Review the date.",date:"2026-12-25"}],[],[],"",now).filter(r=>r.options.length).length,0);
const lab={...post,body:"Match a lab result to its units before comparing two dates."};
assert.equal(memoryPlan([post,lab],[],[],"units result",now)[0].post.body,lab.body);
assert.equal(memoryPlan([post,{...lab,performance:{actions:20,impressions:100}}],[],[],"",now)[0].post.body,lab.body);
assert.ok(plan({}).options.some(o=>o.label.startsWith("Founder")));
for(const option of editorialOptions(post.body))assert.ok(option.body.endsWith(post.body));
assert.deepEqual(editorialOptions("Internal only medication history."),[]);
console.log("Memory eligibility, ranking, brand separation and editorial source preservation passed.");
