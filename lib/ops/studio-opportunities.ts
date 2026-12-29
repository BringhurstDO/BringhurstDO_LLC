import {claimIssue,handoffSchema,type Handoff} from "./studio-planning";
import {comparable,currentPackages,overlap,type Channel} from "./studio-reserve";
import type {StudioPackage} from "./studio-package";

type Format="video"|"carousel"|"graphic"|"text";
// Rank the core visit-to-note workflow separately from adjacent clinical education.
export function productStory(item:Handoff){
  const text=item.publicSummary;
  if(!/\bthemela\b/i.test(text)||!/\b(?:draft|soap|note)\b/i.test(text))return;
  if(/\b(?:review|edit|correct|revise|change)\w*\b/i.test(text)&&/\b(?:chart|transfer|copy|sign)\w*\b/i.test(text))
    return "Clinician review and transfer";
  if(/\b(?:conversation|listening|listen|visit|encounter|patient)\b/i.test(text)&&/\b(?:draft|soap)\b/i.test(text))
    return "Conversation to draft";
}
export function assess(item:Handoff,existing:string[]=[]){
  const text=item.topic+" "+item.publicSummary;
  const assets=item.suggestedAssets;
  const clinical=/\b(clinic\w*|patient\w*|encounter\w*|labs?|laboratory|medication\w*|history|documentation|notes?|soap|assessment|prescri\w*)\b/i.test(text);
  const audience=/clinician|physician|outpatient|practitioner|medical/i.test(item.audience);
  const format:Format=assets.includes("product-demo")?"video":assets.includes("educational-carousel")?"carousel":
    assets.includes("feature-graphic")||assets.includes("instagram-post")?"graphic":"text";
  const platform:Channel=assets.includes("instagram-post")&&format!=="text"?"Instagram":
    assets.includes("facebook-post")&&!assets.includes("linkedin-post")?"Facebook":
    assets.includes("x-post")&&!assets.includes("linkedin-post")?"X":"LinkedIn";
  const repeat=existing.some(body=>overlap(item.publicSummary,body)>=0.75);
  const reason=item.brand!=="themela-health"||item.version!==2?"Manual review only.":
    claimIssue(text,item.featureStatus)||
    (/\b(dependency|dependencies|infrastructure|routine maintenance|spacing adjustment|typo|refactor\w*)\b/i.test(item.topic)?"Maintenance update. No campaign proposed.":
    item.featureStatus!=="shipped"?"Await release verification.":
    repeat?"Too similar to an existing draft.":"");
  const story=productStory(item);
  const score=reason?0:1+(story?6:0)+Number(clinical)*3+Number(audience)*2+Number(format!=="text")*2;
  const why=reason||[story??(clinical?"Clinical topic":"General topic"),audience?"clinician audience":"broader audience",format+" for "+platform].join(" · ");
  return {score,format,platform,reason,why,priority:!score?"Held":score>=6?"High":score>=3?"Medium":"Low"};
}

export async function mediaRequest(input:Handoff){
  const item=handoffSchema.parse(input);
  const {format,platform,reason}=assess(item);
  if(reason||format==="text")throw Error("No eligible media request.");
  const request={version:2,kind:"media-request",brand:item.brand,topic:item.topic,publicBrief:item.publicSummary,
    audience:item.audience,featureStatus:item.featureStatus,claimRestrictions:item.claimRestrictions,platform,format,
    aspectRatio:"4:5",...(format==="video"?{durationSeconds:25}:{}),
    creativeDirection:"Show one clinical example and the clinician review step. Use Themela Health artwork.",
    syntheticOnly:true,approvalRequired:true,deliverable:"studio-v1-draft-zip"};
  const bytes=new TextEncoder().encode(JSON.stringify([item.id,request]));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return {...request,requestId:"thm-"+Array.from(new Uint8Array(digest).slice(0,16),b=>b.toString(16).padStart(2,"0")).join("")};
}

export function mediaFormat(pkg:StudioPackage,ids:string[]):Format|undefined{
  const types=ids.map(id=>pkg.assets.find(a=>a.id===id)?.mime);
  if(!ids.length)return "text";
  if(ids.length===1&&types[0]==="video/mp4")return "video";
  if(types.every(t=>t==="image/png"))return ids.length===1?"graphic":"carousel";
}

export function suggestions(item:Handoff,packages:StudioPackage[]){
  const {format,reason}=assess(item);
  if(reason||format==="text"||productStory(item))return [];
  const tokens=(s:string)=>new Set(comparable(s).split(" ").filter(t=>t.length>=4&&!/^(themela|health|review|draft|with|this|from|that|your|when|clinical|clinician|patient|fictional|example|show|their|about|what)$/.test(t)).map(t=>t.replace(/s$/,"")));
  const topic=tokens(item.topic+" "+item.publicSummary);
  return currentPackages(packages).filter(p=>!p.campaign&&p.brand===item.brand&&p.synthetic&&!p.packageId.startsWith("thm-"))
    .flatMap(pkg=>pkg.drafts.flatMap(draft=>{
      if(mediaFormat(pkg,draft.media)!==format)return [];
      const words=tokens([draft.body,...draft.media.map(id=>pkg.assets.find(a=>a.id===id)?.alt)].join(" "));
      const common=[...topic].filter(t=>words.has(t));
      return common.length>=2?[{pkg,draft,common}]:[];
    })).sort((a,b)=>b.common.length-a.common.length).slice(0,3);
}

// A matching ID routes a draft. It never conveys editorial approval.
export async function checkReturn(pkg:StudioPackage,active:Handoff[]){
  if(!/^thm-[0-9a-f]{32}$/.test(pkg.packageId))return;
  const requests=await Promise.all(active.filter(item=>{
    const a=assess(item);
    return !a.reason&&a.format!=="text";
  }).map(mediaRequest));
  const request=requests.find(r=>r.requestId===pkg.packageId);
  if(!request)throw Error("No active Themela request matches this return.");
  const [draft]=pkg.drafts;
  if(pkg.brand!==request.brand||!pkg.synthetic||pkg.drafts.length!==1||draft.id!==request.platform.toLowerCase()||
     mediaFormat(pkg,draft.media)!==request.format||draft.media.length!==pkg.assets.length||claimIssue(draft.body,request.featureStatus))
    throw Error("Return needs one matching platform draft, reviewed wording and the requested media format.");
  return request;
}
