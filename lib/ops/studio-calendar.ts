import {addCalendarDays,resolveOpsWeekBounds} from "./social-performance";
import {OPS_SCHEDULE_BUCKETS,platformScheduleBucketId,scheduleBucketById} from "./platform-schedule-defaults";
import {destinations,type Intent} from "./studio-five";
import {zonedIso} from "./studio-week";

const preferred=(intent:Intent)=>{
  if(intent==="personal-linkedin")return scheduleBucketById("afternoon")!.localTime;
  const platform=intent==="instagram"?"Instagram":intent==="facebook"?"Facebook":intent==="x"?"X":"LinkedIn";
  return scheduleBucketById(platformScheduleBucketId(platform))!.localTime;
};
export type Occupied={asset:string;intent:string;when:string};
export function calendar(now:number,occupied:Occupied[],overrides:Occupied[]=[]){
  const start=resolveOpsWeekBounds(new Date(now)).weekStart;
  const cutoff=now+3600000;
  const monday=Date.parse(zonedIso(start,"09:00"))>cutoff?start:addCalendarDays(start,7);
  const windows=Array.from({length:6},(_,i)=>addCalendarDays(monday,i)).flatMap(day=>
    OPS_SCHEDULE_BUCKETS.map(bucket=>zonedIso(day,bucket.localTime)));
  const used=new Set([...occupied,...overrides].map(r=>r.intent+"|"+r.when));
  const days=["rename","listen","thursday"].map((asset,i)=>{
    const date=addCalendarDays(monday,2*i);
    const items=destinations.map(intent=>{
      const saved=occupied.find(r=>r.asset===asset&&r.intent===intent);
      if(asset==="thursday")return {intent,when:null,saved:false};
      const override=overrides.find(r=>r.asset===asset&&r.intent===intent);
      const ideal=zonedIso(date,preferred(intent));
      const when=saved?.when??override?.when??windows.slice(windows.indexOf(ideal)).find(t=>!used.has(intent+"|"+t))??null;
      if(when)used.add(intent+"|"+when);
      return {intent,when,saved:!!saved};
    });
    return {asset,date,items};
  });
  return {now,monday,days,windows,occupied};
}

export type Outcome="ready"|"failed"|"cancelled"|"simulated";
export function simulate(status:Outcome,event:"fail"|"cancel"|"run"):Outcome{
  if(status==="cancelled"||status==="simulated")return status;
  return event==="fail"?"failed":event==="cancel"?"cancelled":"simulated";
}
