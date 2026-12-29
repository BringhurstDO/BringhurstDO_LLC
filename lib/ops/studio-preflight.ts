import {checks,snapshot,verifyMedia,type Slot,type Source} from "./studio-rehearsal";
import {OPS_SCHEDULE_BUCKETS} from "./platform-schedule-defaults";
import {zonedIso,zonedParts} from "./studio-week";
import {channels,type Channel} from "./studio-reserve";

// A fixture is a separate identity from any Ops target. No provider clients or job records.
export type Fixture={id:string;account:string;label:string;platform:Channel;url:string};
export const fixtures:Fixture[]=channels.flatMap(platform=>["practice","education"].map(kind=>({
  id:"mock-target-"+platform+"-"+kind,account:"mock-account-"+platform+"-"+kind,
  label:"Themela Health · "+(kind==="practice"?"Company":"Education")+" (test)",
  platform,url:"https://themela.invalid/"+platform.toLowerCase()+"/"+kind,
})));

export type CheckInput={source:Source;slot:Slot;target:Fixture};
export function issues({source,slot,target}:CheckInput,now=Date.now()){
  const problems=checks(source,slot,[],now);
  if(snapshot(source,slot)!==slot.signature||source.key!==slot.key)problems.push("The editorial approval changed.");
  const matches=fixtures.filter(f=>f.id===target.id);
  if(!target.id.endsWith("-"+slot.account)||matches.length!==1||!matches.some(f=>f.account===target.account&&f.platform===target.platform&&
      f.label===target.label&&f.url===target.url&&f.platform===slot.platform))
    problems.push("Choose the exact test account for this platform.");
  if(!Number.isFinite(Date.parse(slot.when)))return [...problems,"Invalid time."];
  const {date,time}=zonedParts(slot.when);
  if(!OPS_SCHEDULE_BUCKETS.some(b=>b.localTime===time)||zonedIso(date,time)!==slot.when||
     new Date(date+"T12:00:00Z").getUTCDay()===0)problems.push("Outside a supported New York posting window.");
  if(source.draft.media.length>1)problems.push("Carousel requires manual delivery.");
  if(source.review.body.trim()!==source.review.body)problems.push("Remove leading or trailing whitespace and review again.");
  return problems;
}

export async function inspect(input:CheckInput,now=Date.now()){
  const problems=issues(input,now);
  if(problems.length)throw Error(problems.join(" "));
  const {source,slot,target}=input;
  const payload=JSON.stringify(["local-only",slot.signature,slot.approvedAt,target.id,target.account,target.platform,target.label,target.url]);
  await verifyMedia(source);
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
  const fingerprint=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  return {fingerprint,window:[target.platform,target.account,slot.when].join("|")};
}

// Only one in-memory rehearsal, discarded on navigation. Never used as authorization.
export function rehearsal(){
  const checked=new Map<string,string>();
  const withdrawn=new Set<string>();
  return {
    async review(input:CheckInput,expected:string,now=Date.now()){
      const result=await inspect(input,now);
      if(result.fingerprint!==expected)throw Error("The post or destination changed. Inspect again.");
      if(withdrawn.has(expected))throw Error("Check cancelled. Start a fresh review.");
      const old=checked.get(result.window);
      if(old&&old!==expected)throw Error("Another post is using this test window.");
      if(old)return "unchanged";
      checked.set(result.window,expected);
      return "checked";
    },
    cancel(fingerprint:string){
      withdrawn.add(fingerprint);
      for(const [key,value] of checked)if(value===fingerprint)checked.delete(key);
    }
  };
}
