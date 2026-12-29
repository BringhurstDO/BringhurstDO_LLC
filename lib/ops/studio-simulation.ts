import {memoryPlan,subject} from "./studio-memory";
import {assess,suggestions,checkReturn,mediaRequest,productStory} from "./studio-opportunities";
import {campaignPackage,comparable,overlap,currentPackages,type Candidate} from "./studio-reserve";
import {claimIssue,handoffSchema,type Handoff} from "./studio-planning";
import type {StudioPackage} from "./studio-package";

type Idea={pkg:StudioPackage;source:string;score:number;theme:string;format:string;why:string};

// All drafts are snapshots for local review. Inputs never write into the Ops library.
export async function assembleReview(history:Candidate[],updates:Handoff[],library:StudioPackage[]){
  const pool:Idea[]=[];
  const held:string[]=[];
  const recent=history.filter(h=>h.brand==="themela-health"&&
    (!Number.isFinite(Date.parse(h.date))||Date.now()-Date.parse(h.date)<30*86400000)).map(h=>h.body);
  const revisions=new Map<string,string>();
  for(const pkg of library){
    const identity=JSON.stringify([pkg.brand,pkg.packageId,pkg.revision]);
    if(revisions.has(identity)&&revisions.get(identity)!==pkg.digest)throw Error("Conflicting Studio revision");
    revisions.set(identity,pkg.digest);
  }
  const sources=currentPackages([...new Map(library.map(pkg=>[pkg.digest,pkg])).values()]).filter(p=>p.synthetic&&p.brand==="themela-health"&&!p.campaign);
  const returned=new Map<string,StudioPackage>();
  for(const pkg of sources){
    try{
      const r=await checkReturn(pkg,updates);
      if(r)returned.set(r.requestId,pkg);
    }catch{held.push("An unmatched Studio return needs review.")}
  }
  for(const input of updates){
    const parsed=handoffSchema.safeParse(input);
    if(!parsed.success||parsed.data.brand!=="themela-health"){held.push("Only public Themela handoffs are eligible.");continue}
    const item=parsed.data;
    const {reason,score,format,platform}=assess(item,recent);
    if(reason||score<6){held.push(item.topic+" - "+(reason||"Limited clinical relevance."));continue}
    const story=productStory(item);
    let body=item.publicSummary,source="Product update",evidence="Public release summary";
    let parent:StudioPackage|undefined;
    let link:{id:string;digest:string}|undefined;
    if(format!=="text"){
      const exact=returned.get((await mediaRequest(item)).requestId);
      // A keyword overlap with an unrelated lab clip cannot substantiate a visit-to-note demo.
      if(story&&!exact){held.push(item.topic+" - waiting for its matching Studio request.");continue}
      const matches=suggestions(item,sources);
      const match=exact?{pkg:exact,draft:exact.drafts[0],common:[]}:matches[0];
      if(!match||(!exact&&matches[1]?.common.length===match.common.length)){
        held.push(item.topic+" - "+(match?"Choose between similar media.":"Needs a matching "+format+"."));continue;
      }
      const {pkg,draft}=match;
      parent=pkg;
      link={id:draft.id,digest:pkg.digest};
      source=pkg.packageId+" / "+draft.id+" / r"+pkg.revision;
      evidence=exact?"Matched Studio request":"Matched "+match.common.slice(0,3).join(", ");
      // Use the producer's public wording for the visual when it supplies a concrete example.
      body=exact?draft.body:item.publicSummary;
      if(!/fictional|synthetic|simulated/i.test(body))body+="\n\nFictional example.";
    }
    if(claimIssue(body,item.featureStatus)||/\b(?:what do you think|thoughts|agree|which do you prefer)\?$/i.test(body.trim())||recent.some(b=>overlap(b,body)>=0.65)){
      held.push(item.topic+" - review wording or recent repetition.");continue;
    }
    const pkg=campaignPackage("themela-health",{title:item.topic,origin:parent?"studio":"update",
      channels:[platform],planningKey:comparable(item.publicSummary),parent:link},[body],1,parent);
    delete pkg.campaign!.parent;
    pool.push({pkg,source,score,theme:story??subject(item.topic+" "+body)??comparable(item.topic),format,why:story??evidence});
  }
  const leadCampaign=pool.some(p=>p.score>=12);
  if(leadCampaign){
    for(let i=pool.length-1;i>=0;i--)if(pool[i].score<12){
      held.push(pool[i].pkg.campaign!.title+" - supporting topic saved for another week.");
      pool.splice(i,1);
    }
  }
  const archive=memoryPlan(history,pool.map(p=>p.pkg.drafts[0].body),[],pool.map(p=>p.theme).join(" "));
  for(const choice of archive){
    if(leadCampaign){held.push(choice.topic+" - archive held for a quieter week.");continue}
    const founder=choice.options.find(o=>o.label.startsWith("Founder"));
    if(!founder||choice.reason)continue;
    const {date,channel,body}=choice.post;
    pool.push({source:"Archive / "+date,format:"text",theme:choice.topic,why:"Earlier post cleared the 30-day cooldown",
      score:5+Math.min(2,choice.score/30),pkg:campaignPackage("themela-health",{
      title:"Founder perspective",channels:["LinkedIn"],origin:"history",angle:"Founder perspective",planningKey:choice.key,
      historySource:{date,channel,body}},[founder.body],1)});
  }
  const chosen:Idea[]=[];
  while(pool.length&&chosen.length<3){
    const value=(x:Idea)=>x.score-(chosen.some(y=>y.format===x.format)?2:0);
    pool.sort((a,b)=>value(b)-value(a)||a.source.localeCompare(b.source));
    const pick=pool.shift()!;
    if(chosen.some(c=>c.theme===pick.theme||overlap(c.pkg.drafts[0].body,pick.pkg.drafts[0].body)>=0.55||
      c.pkg.assets.some(a=>pick.pkg.assets.some(b=>a.sha256===b.sha256)))){
      held.push(pick.pkg.campaign!.title+" - similar topic or repeated media.");continue;
    }
    chosen.push(pick);
  }
  for(const extra of pool)held.push(extra.pkg.campaign!.title+" - weekly target reached.");
  const order=["text","graphic","carousel","video"];
  chosen.sort((a,b)=>order.indexOf(a.format)-order.indexOf(b.format));
  const cards=chosen.map((x,i)=>({...x,position:chosen.length===2?i*2:i}));
  for(const {position,pkg,source} of cards){
    const bytes=new TextEncoder().encode(JSON.stringify([pkg.reviewWeek,source,pkg.campaign,pkg.drafts,pkg.assets]));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
    pkg.digest=pkg.packageId="simulation-"+position+"-"+hash;
  }
  return {cards,held};
}
