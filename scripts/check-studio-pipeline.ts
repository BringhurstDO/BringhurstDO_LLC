import {assess,mediaRequest} from "../lib/ops/studio-opportunities";
import assert from "node:assert/strict";
import example from "../docs/themela-public-handoff.json";
import {claimIssue,handoffSchema,type Handoff} from "../lib/ops/studio-planning";
import {approvedWeek,handoffChannel,handoffKey,handoffStates,proposedTime,weeklyProposals,type Coverage} from "../lib/ops/studio-pipeline";
import type {StudioPackage} from "../lib/ops/studio-package";
import type {Source} from "../lib/ops/studio-rehearsal";
import {approvalDigest,approvedWeekSchema,decodeMedia,zonedParts} from "../lib/ops/studio-week";

const v2=(id:string,change:Partial<Handoff>={})=>handoffSchema.parse({...example,version:2,id,suggestedAssets:["linkedin-post"],featureStatus:"shipped",...change});
const pkg=(planningKey:string,reviewWeek:string)=>({campaign:{planningKey},reviewWeek} as unknown as StudioPackage);

async function check(){
  // Claims shared by hand-written and generated copy.
  assert.equal(claimIssue("Read the verb before the dose."),"");
  for(const text of ["Themela is 99% accurate.","Sign up today.","See https://example.com","Highlights catch contradictions.","",
    "internal only notes"])assert(claimIssue(text),text);
  assert(claimIssue("Themela reviews a visit.","in-development"));
  assert.equal(claimIssue("We are building a visit review.","in-development"),"");
  assert(claimIssue("We are moving away from SyncSOAP."));
  assert.equal(claimIssue("We are moving away from SyncSOAP.","shipped",true),"");
  assert(claimIssue("We are moving away from SyncSOAP and it saves time.","shipped",true));

  // Lifecycle is derived, never stored twice.
  const manual=handoffSchema.parse(example);
  const shipped=v2("verbs");
  const drafted=v2("timeline",{publicSummary:"A date beside last month keeps a history coherent when it is read later."});
  const dropped=v2("speakers",{featureStatus:"exploring",publicSummary:"We are exploring how to keep a parent and a teenager distinct in a shared history."});
  const confirmedManual=handoffSchema.parse({...example,publicSummary:"Corrections during a visit belong in the history where they happened."});
  const states=handoffStates([manual,shipped,drafted,dropped],[confirmedManual],[handoffKey(dropped)],[pkg(handoffKey(drafted),"2027-01-11")]);
  assert.deepEqual(states.map(s=>s.state),["awaiting review","confirmed","drafted","dismissed","confirmed"]);
  assert.equal(states[2].week,"2027-01-11");
  assert.equal(handoffStates([{...shipped,brand:"syncsafe"}],[],[],[]).length,0);
  assert.equal(handoffChannel({...shipped,suggestedAssets:["instagram-post","x-post"]}),"X");
  assert.equal(handoffChannel({...shipped,suggestedAssets:["instagram-post"]}),"LinkedIn");

  // Proposals fill the earliest open week after this one, never a manual or dismissed handoff.
  const thisWeek="2027-01-04";
  const visual=v2("lab-demo",{topic:"Lab selection",publicSummary:"Select relevant lab results for clinician review.",suggestedAssets:["product-demo"]});
  const minor=v2("minor",{topic:"Routine maintenance"});
  const general=v2("general",{topic:"New identity",publicSummary:"Our brand artwork uses a grounded symbol.",audience:"General readers"});
  const ranked=weeklyProposals({states:handoffStates([general,minor,visual,dropped,shipped],[],[],[]),coverage:[],existing:[],thisWeek});
  assert.deepEqual(ranked.proposals.map(p=>p.item.id),["verbs","general"]);
  assert.equal(ranked.held.length,3);
  assert.equal(assess(visual).format,"video");
  assert.equal(assess(visual,[visual.publicSummary]).priority,"Held");
  for(const item of [minor,dropped,manual,{...visual,brand:"syncsafe" as const},{...visual,topic:"Private note"}])
    await assert.rejects(mediaRequest(item));
  const request=await mediaRequest(visual);
  assert.deepEqual(request,await mediaRequest(visual));
  assert.notEqual(request.requestId,(await mediaRequest({...visual,claimRestrictions:["No outcome claims"]})).requestId);
  const core=v2("visit-story",{topic:"The end of the visit",publicSummary:"Themela Health organizes the visit conversation into a SOAP draft for clinician review."});
  assert.equal(weeklyProposals({states:handoffStates([shipped,core],[],[],[]),coverage:[],existing:[],thisWeek}).proposals[0].item.id,"visit-story");
  const full:Coverage[]=["a","b","c"].map(key=>({week:"2027-01-11",key,kept:false}));
  const {proposals,held}=weeklyProposals({states,coverage:full,existing:[],thisWeek});
  assert.deepEqual(proposals.map(p=>p.item.id),["verbs"]);
  assert.equal(proposals[0].weekIndex,2);
  assert.equal(proposals[0].channel,"LinkedIn");
  assert.equal(claimIssue(proposals[0].body,"shipped"),"");
  assert.deepEqual(held,[]);
  // A repeat run after drafting proposes nothing.
  const again=handoffStates([shipped],[],[],[pkg(handoffKey(shipped),"2027-01-18")]);
  assert.equal(weeklyProposals({states:again,coverage:[],existing:[],thisWeek}).proposals.length,0);
  // Similar copy and a full horizon are held with a reason.
  const fresh=handoffStates([shipped],[],[],[]);
  const [first]=weeklyProposals({states:fresh,coverage:[],existing:[],thisWeek}).proposals;
  const similar=weeklyProposals({states:fresh,coverage:[],existing:[first.body+" Shared."],thisWeek});
  assert.match(similar.held[0].reason,/similar/);
  const packed=Array.from({length:4},(_,w)=>["a","b","c"].map(key=>({week:["2027-01-11","2027-01-18","2027-01-25","2027-02-01"][w],key,kept:true}))).flat();
  assert.match(weeklyProposals({states:handoffStates([shipped],[],[],[]),coverage:packed,existing:[],thisWeek}).held[0].reason,/No open slot/);
  const many=Array.from({length:5},(_,i)=>v2("idea-"+i,{publicSummary:["Medication verbs","Visit corrections","Timeline dates","Shared histories","Late details"][i]+" matter when a clinician reviews a draft note "+i+"."}));
  const spread=weeklyProposals({states:handoffStates(many,[],[],[]),coverage:[],existing:[],thisWeek});
  assert.deepEqual(spread.proposals.map(p=>p.weekIndex),[1,1,1,2,2]);
  assert.equal(new Set(spread.proposals.slice(0,3).map(p=>p.angle)).size,3);

  // Times: Monday, Wednesday, Friday at each platform's default window, in the scheduler's zone (EST and EDT).
  const monday=proposedTime("2027-01-11","LinkedIn",0);
  assert.deepEqual(zonedParts(monday),{date:"2027-01-11",time:"09:00"});
  assert.equal(monday,"2027-01-11T14:00:00.000Z");
  assert.deepEqual(zonedParts(proposedTime("2027-07-12","Instagram",1)),{date:"2027-07-14",time:"18:00"});
  assert.equal(proposedTime("2027-07-12","Instagram",1),"2027-07-14T22:00:00.000Z");
  // Past windows move to the next window at least an hour ahead, never Sunday.
  const wednesday=Date.parse("2026-12-23T12:00:00Z");
  assert.deepEqual(zonedParts(proposedTime("2026-12-21","LinkedIn",0,wednesday)),{date:"2026-12-23",time:"09:00"});
  assert.deepEqual(zonedParts(proposedTime("2026-12-21","LinkedIn",0,Date.parse("2026-12-23T13:30:00Z"))),{date:"2026-12-23",time:"12:00"});
  assert.deepEqual(zonedParts(proposedTime("2026-12-21","LinkedIn",2,wednesday)),{date:"2026-12-25",time:"09:00"});
  assert.equal(proposedTime("2026-12-21","LinkedIn",0,Date.parse("2026-12-27T03:00:00Z")),"2026-12-21T14:00:00.000Z");

  // The approved-week file carries public content only, with a recomputable approval.
  const png=new Uint8Array([137,80,78,71]);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",png)),b=>b.toString(16).padStart(2,"0")).join("");
  const source={key:"k",pkg:{assets:[{id:"m",sha256:digest,mime:"image/png",alt:"Fictional slide",width:10,height:10,bytes:4,file:"m.png"}],
    blobs:new Map([["m",new Blob([png],{type:"image/png"})]])},
    draft:{id:"linkedin",media:["m"],body:""},review:{body:"Caption",note:"PRIVATE NOTE",choice:"Keep"}} as unknown as Source;
  const file=await approvedWeek("2027-01-11",[{key:"k",platform:"LinkedIn",account:"practice",when:monday,signature:'["local.id","practice"]',approvedAt:"2027-01-04T12:00:00.000Z"},
    {key:"missing",platform:"X",account:"practice",when:monday,signature:"x",approvedAt:"t"}],[source]);
  assert.equal(file.posts.length,1);
  assert.equal(file.posts[0].caption,"Caption");
  assert.equal(file.posts[0].approval,await approvalDigest(file.posts[0]));
  assert.deepEqual(decodeMedia(file.posts[0].media[0].data),png);
  assert(approvedWeekSchema.safeParse(file).success);
  assert.doesNotMatch(JSON.stringify(file),/PRIVATE NOTE|practice|local\.id|"file"/);
  console.log("Pipeline checks passed for shared claims, handoff states, automatic weekly proposals, posting times and approved-week export.");
}
void check();
