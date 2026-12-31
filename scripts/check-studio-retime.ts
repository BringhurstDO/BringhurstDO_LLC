import assert from "node:assert/strict";
import {retime,slotsSchema} from "../lib/ops/studio-delivery";
import type {Candidate} from "../lib/ops/studio-handoff";
const old={draft:"demo",date:"2026-12-28",time:"09:00",block:"Proposed time passed"} as Candidate;
const now=Date.parse("2026-12-30T20:00Z");
const slot={draft:"demo",date:"2027-01-05",time:"18:00"};
const next=retime(old,slot,now);
assert.equal(next.block,"");
assert.equal(next.when,"2027-01-05T23:00:00.000Z");
assert.equal(retime(old,{...slot,date:"2027-07-05"},now).when,"2027-07-05T22:00:00.000Z");
assert.ok(retime(old,undefined,now).block);
assert.ok(retime(old,{...slot,date:"2027-01-03"},now).block);
assert.equal(retime({...old,block:"Verify release and claims"},slot,now).block,"Verify release and claims");
assert.deepEqual(retime(old,slot,Date.parse(next.when)+3000,true),next);
for(const input of [[slot,slot],[{...slot,date:"2027-02-31"}],[{...slot,time:"18:01"}]])assert.ok(!slotsSchema.safeParse(input).success);
console.log("Expired, future, Sunday, invalid, duplicate, holds, DST and dispatch passed");

import {nextWindow} from "../lib/ops/studio-delivery";
assert.deepEqual(nextWindow(Date.parse("2026-12-31T03:17:00Z")),{date:"2026-12-31",time:"09:00"});
assert.deepEqual(nextWindow(Date.parse("2027-01-03T03:00:00Z")),{date:"2027-01-04",time:"09:00"});

import {linkedInScopes} from "../lib/ops/linkedin-scopes";
assert.deepEqual(linkedInScopes(["openid,profile,w_member_social"]),["openid","profile","w_member_social"]);
assert.deepEqual(linkedInScopes(["openid profile","profile, w_member_social"]),["openid","profile","w_member_social"]);
assert.ok(!linkedInScopes(["openid,w_member_social_extra"]).includes("w_member_social"));
assert.ok(!linkedInScopes(["w_member_social"]).includes("w_organization_social"));
console.log("Personal and company scope checks passed");
