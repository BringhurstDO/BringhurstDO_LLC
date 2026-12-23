import assert from "node:assert/strict";
import example from "../docs/themela-public-handoff.json";
import {calendarPlan,handoffSchema,offlineDraft,onDeviceDraft,rankHistory,ready} from "../lib/ops/studio-planning";
import {postedCandidates,type Candidate} from "../lib/ops/studio-reserve";

async function check(){
  const item=handoffSchema.parse(example);
  for(const change of [{approvalRequired:false},{notes:"internal"},{brand:"other"},
    {publicSummary:"patient name: example"},{publicSummary:"HIPAA compliant"},{version:2}]){
    assert(!handoffSchema.safeParse({...item,...change}).success);
  }
  const fixture={sourceUpdate:{projectId:"syncsoap"},platformDrafts:[{id:"d",body:"Medication timing",platform:"LinkedIn"}],
    publishedPosts:[{id:"p",platform:"LinkedIn",platformDraftId:"d",postedAt:"2025-06-02",status:"posted"}],
    performanceSnapshots:[["2025-06-15","p",9],["2025-06-08","p",6],["2025-07-01","other",300]].map(
      ([capturedAt,publishedPostId,clicks])=>({capturedAt,publishedPostId,numericMetrics:{impressions:100,clicks,comments:1,saves:0}}))};
  const [past]=postedCandidates(fixture);
  assert.deepEqual(past.performance,{impressions:100,actions:10});
  const posts:Candidate[]=[{...past,performance:undefined,body:"Unrelated"},past,
    {...past,date:"2025-12-28"},{...past,date:""},{...past,brand:"syncsafe"}];
  const ranked=rankHistory(posts,"themela-health","medication",[],Date.parse("2026-01-01"));
  assert.equal(ranked.length,4);
  assert.equal(ranked[0].post,past);
  assert.equal(ranked.filter(r=>r.reason).length,2);
  assert(rankHistory([past],"themela-health","",["Medication timing"])[0].reason);
  const [plan]=calendarPlan(["2026-01-05"],[[{key:"a",kept:true},{key:"a",kept:false}]],3);
  assert.equal(plan.gaps.length,2);
  assert.equal(plan.kept,1);
  assert.match(offlineDraft(item,"Education","LinkedIn"),/medication was started/);
  let calls=0,closed=0;
  const extra={...item,notes:"NEVER_SHARE",accountName:"PRIVATE_ACCOUNT",metrics:"NO_METRICS"};
  Object.assign(globalThis,{LanguageModel:{
    availability:async()=>"downloadable",create:async()=>{calls++;return {
      prompt:async(input:string)=>{
        assert(!/NEVER_SHARE|PRIVATE_ACCOUNT|NO_METRICS/.test(input));
        assert(input.includes(item.publicSummary));
        return calls===1?"Check the medication timeline.":"patient name: forbidden";
      },destroy:()=>{closed++},
    }},
  }});
  assert.equal(await ready(),false);
  await assert.rejects(onDeviceDraft(extra,"Education","LinkedIn"));
  assert.equal(calls,0);
  Object.assign(Reflect.get(globalThis,"LanguageModel"),{availability:async()=>"available"});
  await assert.rejects(onDeviceDraft({...extra,publicSummary:"access key: example"},"Education","LinkedIn"));
  assert.equal(calls,0);
  assert.equal(await onDeviceDraft(extra,"Education","LinkedIn"),"Check the medication timeline.");
  await assert.rejects(onDeviceDraft(extra,"Education","LinkedIn"));
  assert.equal(closed,2);
  console.log("Planner checks passed for handoffs, metrics, cooldown, duplicate topics, gaps and simulated model boundaries.");
}
void check();
