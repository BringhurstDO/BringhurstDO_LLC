import {z} from "zod";
import {claimIssue,publicCopy,renameAnnouncementKey} from "./studio-planning";
import {sanitizePublishableBody} from "./publishable-copy";
import {channels,comparable,currentPackages,type Channel} from "./studio-reserve";
import {decision,reviewKey,type Decision} from "./studio-library";
import type {StudioPackage} from "./studio-package";

export const rehearsalStore="studio.rehearsals.v1";
export type Draft=StudioPackage["drafts"][number];
export type Source={pkg:StudioPackage;draft:Draft;review:Decision;key:string};
export function keptSources(packages:StudioPackage[]):Source[]{
  return currentPackages(packages).filter(p=>p.brand==="themela-health").flatMap(pkg=>
    pkg.drafts.map(draft=>({pkg,draft,review:decision(pkg,draft),key:reviewKey(pkg,draft.id)}))
  ).filter(s=>s.review.choice==="Keep");
}
const slot=z.object({
  key:z.string(),platform:z.enum(channels),account:z.enum(["practice","education"]),
  when:z.string(),signature:z.string(),approvedAt:z.string(),
}).strict();
export type Slot=z.infer<typeof slot>;
export type Destination=Pick<Slot,"platform"|"account"|"when">;
export function readSlots(store=rehearsalStore):Slot[]{
  return z.array(slot).parse(JSON.parse(localStorage.getItem(store)??"[]"));
}
export function snapshot(source:Source,dest:Destination){
  const {pkg,draft,review}=source;
  return JSON.stringify([pkg.brand,pkg.packageId,pkg.revision,pkg.digest,draft.id,
    review.choice,review.editId,review.body,review.week,draft.media.map(id=>{
      const asset=pkg.assets.find(a=>a.id===id);
      return [id,asset?.sha256,asset?.alt,asset?.mime,asset?.width,asset?.height];
    }),dest.platform,dest.account,dest.when]);
}
export function validSlots(slots:Slot[],sources:Source[]){
  return slots.filter(s=>sources.some(row=>row.key===s.key && snapshot(row,s)===s.signature));
}
export function checks(source:Source,dest:Destination,slots:Slot[],now=Date.now()){
  const {pkg,draft,review}=source;
  const errors:string[]=[];
  if(pkg.brand!=="themela-health"||review.choice!=="Keep")errors.push("Choose a kept Themela draft.");
  if(!publicCopy(review.body)||!comparable(review.body))errors.push("Review the caption for sensitive or unsupported language.");
  const legacyName=pkg.campaign?.planningKey===renameAnnouncementKey;
  if(legacyName&&/\bsyncsoap\.com\b/i.test(review.body))errors.push("Check legacy branding and the current public destination.");
  const claim=claimIssue(review.body,undefined,legacyName);
  if(claim)errors.push(claim);
  if(sanitizePublishableBody(review.body)!==review.body.trim())errors.push("Publishing would alter this caption. Remove extra spaces or template lines.");
  if(/https?:\/\//i.test(review.body)){
    const links=review.body.match(/https?:\/\/[^\s]+/gi)??[];
    if(links.some(url=>!/^https:\/\/(?:www\.)?themelahealth\.com(?:\/|$)/i.test(url.replace(/[.,!?)]*$/,""))))
      errors.push("Only HTTPS links to the reviewed Themela domain are supported in this rehearsal.");
  }
  if(pkg.campaign&&draft.id!==dest.platform.toLowerCase())errors.push("Match the campaign platform.");
  const limits={LinkedIn:3000,Instagram:2200,Facebook:5000,X:280};
  if(review.body.length>limits[dest.platform])errors.push("Shorten this caption for the selected platform.");
  if(dest.platform==="Instagram"&&!draft.media.length)errors.push("Instagram needs media.");
  if(dest.platform==="X"&&draft.media.length>4)errors.push("Use a manual layout for this carousel.");
  if(draft.media.some(id=>{
    const a=pkg.assets.find(v=>v.id===id);
    return !a || !publicCopy(a.alt) || pkg.blobs.get(id)?.size!==a.bytes;
  }))errors.push("Media or accessible descriptions are missing or flagged.");
  if(!Number.isFinite(Date.parse(dest.when))||Date.parse(dest.when)<=now)errors.push("Choose a future rehearsal time.");
  if(slots.some(s=>s.key!==source.key&&s.platform===dest.platform&&s.account===dest.account&&s.when===dest.when))
    errors.push("This mock destination already has a draft at that time.");
  return errors;
}
export async function verifyMedia({pkg,draft}:Source){
  for(const id of draft.media){
    const blob=pkg.blobs.get(id);
    if(!blob)throw Error("Missing media");
    const digest=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
    const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    if(hex!==pkg.assets.find(a=>a.id===id)?.sha256)throw Error("Changed media");
  }
}
export function voiceNotes(copy:string){
  const notes:string[]=[];
  if(copy.split(/\s+/).length>110)notes.push("Try one shorter example that clinicians can scan.");
  if((copy.match(/\?/g)??[]).length>1)notes.push("Choose one question for the reader.");
  if(/\b(?:game.changer|revolutionary|best.in.class|seamless|effortless|never|always)\b/i.test(copy))
    notes.push("Replace broad promises with an observable workflow.");
  if(/\b(?:table|fishbone|walkthrough|lab results?)\b/i.test(copy)&&!/(fictional|synthetic|demonstration|demo)/i.test(copy))
    notes.push("Make the demonstration and fictional data explicit.");
  if(/\b(?:notes?|drafts?)\b/i.test(copy)&&!/review|check|verify|clinician/i.test(copy))
    notes.push("Show where the clinician reviews the draft.");
  return notes;
}

export function studioRequest(source:Source,platform:Channel,format:string,brief:string){
  if(!publicCopy(brief)||brief.length>600||source.pkg.brand!=="themela-health"||
    !["video","graphic","carousel"].includes(format))throw Error("Check public brief.");
  // No implicit access to the post, private revision notes, analytics, or local accounts.
  return {version:1,kind:"media-request",brand:"themela-health",platform,format,
    publicBrief:brief.trim(),syntheticOnly:true,deliverable:"studio-v1-draft-zip",approvalRequired:true};
}

// Keep every source sentence intact when an offline variant is proposed.
export function writingOptions(text:string){
  const medication=/metformin|medication|prescription/i.test(text);
  const labs=/fishbone|chemistry|table|lab result|sodium/i.test(text);
  const speaker=/history|family|speaker|parent|father/i.test(text);
  const [lead,task,question]=medication?
    ["One verb can change a medication history.","Look for the words that distinguish current use from a recommendation.","Which verb would you check first?"]:
    labs?["A number needs its label.","Follow one result from its name to its value.","What would you check if the layout changed?"]:
    speaker?["A history can have more than one narrator.","Read the history once for the speaker and once for the timeline.","Whose perspective might be missing?"]:
    ["A small detail can change how a note reads.","Pick one sentence and compare it with the conversation.","What would you want a colleague to notice?"];
  const body=text.trim();
  const paragraphs=body.split(/\n{2,}/);
  const last=paragraphs.at(-1)??"";
  const movable=paragraphs.length>1&&/^[^.!?]+\?$/.test(last);
  const discussion=movable?[last,...paragraphs.slice(0,-1)].join("\n\n"):
    body.includes("?")?lead+"\n\n"+body:body+"\n\n"+question;
  return [
    {label:"Discussion",body:discussion},
    {label:"Review exercise",body:task+"\n\n"+body},
    {label:"Short opening",body:lead+"\n\n"+body},
  ].filter((v,i,all)=>v.body!==text&&all.findIndex(a=>a.body===v.body)===i);
}
