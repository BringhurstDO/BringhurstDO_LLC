"use client";

import {calendar,simulate,type Outcome} from "@/lib/ops/studio-calendar";
import {useState} from "react";
import {destinations,intents,type Intent} from "@/lib/ops/studio-five";
import type {decisions} from "@/lib/ops/studio-decisions";
import type {Decision} from "@/lib/ops/studio-library";
import {claimIssue} from "@/lib/ops/studio-planning";
import styles from "./studio.module.css";

const format=(when:string)=>new Date(when).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
type State=Awaited<ReturnType<typeof decisions>>;
export function GroupCheck({digest,asset,rows,select}:{digest:string;asset:string;rows:Decision[];select:(i:Intent)=>void}){
  const [state,setState]=useState<State>();
  const [selected,setSelected]=useState<Intent[]>([]);
  const [overrides,setOverrides]=useState<Record<string,string>>({});
  const [runs,setRuns]=useState<Record<string,Outcome>>({});
  const preview=state&&calendar(state.calendar.now,state.calendar.occupied,
    Object.entries(overrides).map(([intent,when])=>({asset,intent,when})));
  const times=preview?.days.find(day=>day.asset===asset)?.items;
  const proposed=(intent:Intent)=>overrides[intent]??times?.find(item=>item.intent===intent)?.when??"";
  const available=(intent:Intent)=>state?.calendar.windows.filter(when=>
    !state.calendar.occupied.some(o=>o.intent===intent&&o.when===when))??[];
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  if(asset==="thursday")return <p>Approval held until release verification.</p>;
  const variants=destinations.map((intent,i)=>{
    const row=rows[i];
    const option=state?.options.find(o=>o.intent===intent);
    const saved=state?.entries.find(e=>e.intent===intent);
    const current=saved&&saved.body===row.body&&saved.edit===(row.editId??"")&&saved.binding===option?.binding;
    const limit=intent==="x"?280:intent==="instagram"?2200:intent==="facebook"?5000:3000;
    const hold=state?.stale?"Reverify claims and submit a fresh Studio revision":option?.held?"Destination unavailable":row.choice==="Skip"||row.choice==="Revise"?row.choice:
      row.body.trim()!==row.body||row.body.length>limit?"Check length or spacing":claimIssue(row.body,undefined,asset==="rename");
    return {row,intent,option,saved,current,hold};
  });
  const eligible=variants.filter(v=>!v.hold&&!v.saved).map(v=>v.intent);
  const chosen=eligible.filter(i=>selected.includes(i));
  async function submit(action?:"approve"|"withdraw",keys:Intent[]=[]){
    setBusy(true);setMessage("");
    try{
      const response=await fetch("/ops/api/studio/decisions",{method:"POST",mode:"same-origin",redirect:"error",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({digest,asset,...(action?{
          action,version:state?.version,
          selected:variants.filter(v=>keys.includes(v.intent)).map(({intent,option,row})=>({
            intent,binding:option?.binding,when:action==="approve"?proposed(intent):undefined,body:action==="approve"?row.body:"",edit:row.editId??""
          }))
        }:{})})});
      if(!response.ok)throw Error();
      setState(await response.json());setSelected([]);setOverrides({});
      setMessage(action==="approve"?"Local decisions saved. Nothing scheduled.":action==="withdraw"?"Local decision withdrawn.":"");
    }catch{setState(undefined);setSelected([]);setMessage("Unable to verify this review. Check sign-in, proposed time and the latest revision, then reopen.");}
    finally{setBusy(false)}
  }
  async function rehearse(intent:Intent,event:"fail"|"run"|"cancel"){
    if(!state||busy)return;
    setBusy(true);
    try{
      const response=await fetch("/ops/api/studio/decisions",{method:"POST",mode:"same-origin",redirect:"error",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({digest,asset})});
      if(!response.ok)throw Error();
      const fresh:State=await response.json();
      const entry=fresh.entries.find(e=>e.intent===intent);
      const option=fresh.options.find(o=>o.intent===intent);
      const variant=variants.find(v=>v.intent===intent);
      if(!entry||!option||option.held||entry.binding!==option.binding||fresh.version!==state.version||
        !variant?.current||variant.hold||entry.when!==variant.saved?.when||Date.parse(entry.when)<=Date.now())throw Error();
      const key=intent+entry.at;
      setRuns(old=>({...old,[key]:simulate(old[key]??"ready",event)}));
      setMessage("Simulation only. No provider contacted.");
    }catch{setState(undefined);setMessage("Decision changed or expired. Reopen group review.")}
    finally{setBusy(false)}
  }
  return <section className={styles.groupCheck}>
    <button disabled={busy} onClick={()=>{setSelected([]);setOverrides({});setMessage("");if(state)setState(undefined);else void submit()}}>{state?"Close group review":"Review five captions together"}</button>
    {state&&<>
      <h2>Local approval rehearsal</h2>
      <p>Test destinations use the local registry. No provider is verified. Review each caption and the shared creative before selecting.</p>
      {state.stale&&<p role="alert">Claim review overdue. Reverify release status before a new Studio revision.</p>}
      <h3>Proposed week · New York time</h3>
      <p>Local test windows only. Live calendars are not connected.</p>
      <div className={styles.variantGrid}>{preview?.days.map((day,i)=>
        <article key={day.asset}>
          <strong>{["Introducing Themela","The encounter dashboard","Stopped on Thursday"][i]}</strong>
          <p>{day.date}{day.asset===asset?" · Reviewing":""}</p>
          {day.asset==="thursday"?<small>Held · Await release verification</small>:day.items.map(item=>{
            const when=day.asset===asset?proposed(item.intent):item.when;
            const variant=day.asset===asset?variants.find(v=>v.intent===item.intent):undefined;
            return <p key={item.intent}>{intents[item.intent]}<br/><b>{variant?.hold||(!when?"No window":format(when))}</b>
              {item.saved?(variant&&!variant.current?" · Changed":when&&Date.parse(when)<=Date.now()?" · Expired":" · Recorded"):""}</p>;
          })}
        </article>)}</div>
      <button disabled={busy||!Object.keys(overrides).length} onClick={()=>setOverrides({})}>Restore suggested times</button>
      <button disabled={busy||!eligible.length} onClick={()=>setSelected(eligible)}>Select all eligible ({eligible.length})</button>
      <div className={styles.variantGrid}>{variants.map(({intent,row,saved,current,hold,option})=><article key={intent}>
        <label><input type="checkbox" checked={chosen.includes(intent)} disabled={busy||!!hold||!!saved}
          onChange={e=>setSelected(e.target.checked?[...chosen,intent]:chosen.filter(k=>k!==intent))}/> {intents[intent]}</label>
        <p>{option?.name} · {option?.url}</p>
        <p style={{whiteSpace:"pre-wrap"}}>{row.body}</p>
        {!hold&&!saved&&<label>Test time · {intents[intent]}
          <select disabled={busy} value={proposed(intent)} onChange={e=>setOverrides({...overrides,[intent]:e.target.value})}>
            {!proposed(intent)&&<option value="">Choose a window</option>}
            {available(intent).map(t=><option key={t} value={t}>{format(t)}</option>)}
          </select></label>}
        {saved&&current&&!hold&&Date.parse(saved.when)>Date.now()&&(()=>{
          const outcome=runs[intent+saved.at]??"ready";
          return <div><strong>Test delivery · {outcome}</strong><br/>
            {(outcome==="ready"||outcome==="failed")&&<>
              <button disabled={busy} onClick={()=>rehearse(intent,"run")}>{outcome==="failed"?"Retry simulation":"Simulate delivery"}</button>
              {outcome==="ready"&&<button disabled={busy} onClick={()=>rehearse(intent,"fail")}>Simulate failure</button>}
              <button disabled={busy} onClick={()=>rehearse(intent,"cancel")}>Cancel simulation</button>
            </>}
          </div>;
        })()}
        {hold&&<strong>Held · {hold}</strong>}
        {saved&&<><p>{current&&!hold&&Date.parse(saved.when)>Date.now()?"Locally approved":"Previous decision no longer matches"} · {new Date(saved.when).toLocaleString("en-US",{timeZone:"America/New_York"})} ET</p>
          <button disabled={busy} onClick={()=>submit("withdraw",[intent])}>Withdraw {intents[intent]}</button></>}
        <button disabled={busy} onClick={()=>{setSelected([]);setState(undefined);select(intent)}}>Edit {intents[intent]}</button>
      </article>)}</div>
      <p>Test results reset when you leave this creative. Withdraw a local decision to change its time.</p>
      <button disabled={busy||!chosen.length||chosen.some(k=>!available(k).includes(proposed(k)))} onClick={()=>submit("approve",chosen)}>Approve selected locally ({chosen.length})</button>
    </>}
    <p role="status">{busy?"Checking local records…":message}</p>
  </section>;
}
