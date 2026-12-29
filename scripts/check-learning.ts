import assert from "node:assert/strict";
import {campaignPosts,report,parseOutcomes,recommendation} from "../lib/ops/campaign-learning";
import type {OpsContentPackageRecord} from "../lib/ops/types";
const now=Date.parse("2027-01-18T20:00:00Z");
const capturedAt="2027-01-18T15:00:00Z";
const records=Array.from({length:6},(_,i)=>{
  const id=String(i);
  return {contentPackage:{id},platformDrafts:[{id,sourceProjectId:"syncsoap",body:"Sample",
    publicationTargetId:i%2?"target-founder-linkedin-investors":"target-syncsoap-linkedin-clinic-owners",
    generatedUrl:"https://example.invalid/?utm_campaign=outpatient&utm_content="+i}],
    publishedPosts:[{id,platformDraftId:id,status:"posted",platform:"LinkedIn",postedAt:i<3?"2027-01-06T15:00Z":"2027-01-12T15:00Z"}],
    performanceSnapshots:[{publishedPostId:id,capturedAt,source:"manual",numericMetrics:{impressions:1000,saves:2,comments:4}}]};
}) as unknown as OpsContentPackageRecord[];
const posts=campaignPosts([...records,records[0]]);
assert.equal(posts.length,6);
const outcomes=posts.map(p=>({campaign:p.campaign,content:p.content,capturedAt,qualifiedVisits:Number(p.content)<3?1:3,demoRequests:0,pilotInquiries:null}));
const rows=parseOutcomes(JSON.stringify(outcomes),posts,now);
const current=report(posts,rows,"2027-01-11",now);
const prior=report(posts,rows,"2027-01-04",now);
assert.equal(current.channels.length,2);
assert.equal(current.engagement.value,18);
assert.equal(current.demos.value,0);
assert.equal(current.pilots.value,null);
assert.equal(recommendation(current,prior)?.delta,2);
assert.equal(recommendation(report(posts,[], "2027-01-11",now),prior),null);
assert.equal(recommendation(report(posts,rows,"2027-01-11",now+8*86400000),prior),null);
for(const extra of [{demoRequests:-1},{content:"unmatched"},{comment:"private"},{capturedAt:"2099-01-01T00:00:00Z"}])
 assert.throws(()=>parseOutcomes(JSON.stringify([{...rows[0],...extra}]),posts,now));
assert.throws(()=>parseOutcomes(JSON.stringify([rows[0],rows[0]]),posts,now));
records[0].platformDrafts[0].generatedUrl=records[1].platformDrafts[0].generatedUrl;
assert.throws(()=>parseOutcomes(JSON.stringify(rows),campaignPosts(records),now));
records[2].platformDrafts[0].sourceProjectId="bringhurstdo";
assert.equal(campaignPosts(records).length,5);
console.log("Campaign attribution, coverage, missing values, deduplication, baseline and stale data passed.");
