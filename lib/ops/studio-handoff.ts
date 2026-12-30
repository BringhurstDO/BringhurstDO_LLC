import {intents,type Intent} from "./studio-five";
import {claimIssue} from "./studio-planning";
import {zonedIso} from "./studio-week";

export type Candidate={draft:string;asset:string;body:string;alt:string;mediaHash:string;
  file:string;intent:Intent;account:string;accountId:string;date:string;time:string;when:string;block:string};
export type Batch={withdrawals:number;approval:string;digest:string;week:string;revision:number;id:string;items:Candidate[];
  pending:number;revise:number;skip:number;versions:number};
export type Receipt={batch:Batch;state:"Held"|"Withdrawn"|"Review again";recorded:string};
type Manifest={assets:{id:string;file:string;sha256:string;alt:string}[];drafts:{id:string;media:string[]}[]};
type Decision={draft:string;choice:string;version:number;body:string};
export function prepare(manifest:Manifest,rows:Decision[],accounts:{intent:Intent;name:string|null}[],
  week:string,received:number,now:number){
  const items:Candidate[]=[];
  const times:Record<Intent,string>={"brand-linkedin":"09:00","personal-linkedin":"12:00",instagram:"18:00",facebook:"15:00",x:"12:00"};
  for(const d of manifest.drafts){
    const r=rows.find(row=>row.draft===d.id);
    if(r?.choice!=="Keep")continue;
    const index=manifest.assets.findIndex(a=>a.id===d.media[0]);
    const a=manifest.assets[index];
    const intent=d.id.slice(a.id.length+2) as Intent;
    if(!Object.hasOwn(intents,intent)||d.media.length!==1||index>2)throw Error("Invalid destination");
    const account=accounts.find(ac=>ac.intent===intent)?.name;
    const personal=intent==="personal-linkedin";
    const date=new Date(Date.parse(week+"T00:00Z")+(2*index+Number(personal))*86400000).toISOString().slice(0,10);
    const time=times[intent],when=zonedIso(date,time);
    const block=!account?"Check account mapping":a.id==="thursday"||now-received>=30*86400000?
      "Verify release and claims":claimIssue(r.body,undefined,a.id==="rename")?"Review claims":
      Date.parse(when)<=now?"Proposed time passed":"";
    items.push({draft:d.id,asset:a.id,body:r.body,alt:a.alt,file:a.file,mediaHash:a.sha256,intent,
      account:account??"Unresolved",accountId:personal?"account-founder-linkedin":"account-syncsoap-"+(intent==="brand-linkedin"?"linkedin":intent),date,time,when,block});
  }
  return {items,pending:manifest.drafts.filter(d=>!rows.some(r=>r.draft===d.id&&r.choice!=="Draft")).length,
    revise:rows.filter(r=>r.choice==="Revise").length,skip:rows.filter(r=>r.choice==="Skip").length,
    versions:rows.reduce((n,r)=>n+r.version,0)};
}
