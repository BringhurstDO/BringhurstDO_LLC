import type {StudioPackage} from "./studio-package";

export const intents={
  "brand-linkedin":"Company LinkedIn",instagram:"Instagram",facebook:"Facebook",x:"X",
  "personal-linkedin":"Personal LinkedIn"
};
export type Intent=keyof typeof intents;
export const destinations=Object.keys(intents) as Intent[];
export const carousel="themela-encounter-soap";
export const announcement="themela-five-launch-20261228";
// Explicit editorial proposal, independent of publishing dates and arrival order.
export const proposedWeekIds: readonly string[] = [announcement];
export const isFive=(pkg:StudioPackage)=>pkg.brand==="themela-health"&&pkg.packageId.startsWith("themela-five-");

export function validateFive(pkg:StudioPackage){
  if(!isFive(pkg)||pkg.assets.length!==3||pkg.drafts.length!==15||
    !pkg.assets.every(a=>destinations.every(key=>pkg.drafts.some(d=>
      d.id===a.id+"--"+key&&d.media.length===1&&d.media[0]===a.id))))
    throw Error("Expected three creatives with five distinct matching captions each.");
}

type Target={accountId:string;projectId?:string;platform:string;accountName:string;accountStatus?:string};
type Account={id:string;projectId:string;platform:string;status:string};
export function resolveFive(targets:Target[],accounts:Account[]){
  return destinations.map(intent=>{
    const personal=intent==="personal-linkedin";
    const platform=intent.endsWith("linkedin")?"linkedin":intent;
    const projectId=personal?"bringhurstdo":"syncsoap";
    const id=personal?"account-founder-linkedin":"account-syncsoap-"+platform;
    const matches=targets.filter(t=>t.accountId===id&&t.projectId===projectId&&t.platform.toLowerCase()===platform);
    const rows=accounts.filter(a=>a.id===id);
    const ok=matches.length===1&&matches[0].accountStatus==="active"&&rows.length===1&&rows[0].status==="active"&&
      rows[0].platform.toLowerCase()===platform&&rows[0].projectId===(personal?"kyle-bringhurst":projectId);
    return {intent,name:ok?matches[0].accountName:null};
  });
}

// Reuse a decision only through consecutive revisions with identical original copy and media.
// New edits belong to the current revision. No publication approval travels with them.
export function lineage(pkg:StudioPackage,id:string,all:StudioPackage[]){
  const draft=pkg.drafts.find(d=>d.id===id)!;
  const asset=pkg.assets.find(a=>a.id===draft.media[0])!;
  const result=[pkg];
  for(const old of all.filter(p=>p.packageId===pkg.packageId&&p.brand===pkg.brand&&p.revision<pkg.revision)
    .sort((a,b)=>b.revision-a.revision)){
    const media=old.assets.find(a=>a.id===asset.id);
    if(!media||media.sha256!==asset.sha256||media.alt!==asset.alt||
       !old.drafts.some(d=>d.id===id&&d.body===draft.body&&d.media[0]===asset.id))break;
    result.push(old);
  }
  return result;
}
