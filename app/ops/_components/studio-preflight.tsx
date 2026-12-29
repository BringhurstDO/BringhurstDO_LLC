"use client";

import {createContext,useContext,useEffect,useState} from "react";
import {fixtures,inspect,issues,rehearsal} from "@/lib/ops/studio-preflight";
import {keptSources,readSlots,validSlots,type Slot,type Source} from "@/lib/ops/studio-rehearsal";
import {library} from "@/lib/ops/studio-library";
import {zonedParts} from "@/lib/ops/studio-week";
import styles from "./studio.module.css";

export const InboxDigests=createContext<string[]>([]);

type Trial=ReturnType<typeof rehearsal>;

export function DeliveryCheck({row,slot,trial}:{row:Source;slot:Slot;trial:Trial}){
  const received=useContext(InboxDigests).includes(row.pkg.digest);
  const [choice,setChoice]=useState("");
  const [fingerprint,setFingerprint]=useState("");
  const [checked,setChecked]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const target=fixtures.find(t=>t.id===choice&&t.platform===slot.platform);
  const {date,time}=zonedParts(slot.when);
  const problems=target?issues({source:row,slot,target}):[];

  useEffect(()=>{
    if(!fingerprint)return;
    const expire=()=>{trial.cancel(fingerprint);setFingerprint("");setChecked(false);setError("Local data changed. Reload to review again.")};
    const timer=setInterval(()=>{if(Date.now()>=Date.parse(slot.when))expire()},10000);
    window.addEventListener("storage",expire);
    return ()=>{clearInterval(timer);window.removeEventListener("storage",expire);trial.cancel(fingerprint)};
  },[fingerprint,slot.when,trial]);

  async function validate(){
    if(!target||busy)return;
    setBusy(true);setError("");
    try{
      const fresh=keptSources((await library()).packages);
      const source=fresh.find(s=>s.key===row.key);
      const current=validSlots(readSlots(),fresh).find(s=>s.key===row.key&&s.signature===slot.signature&&s.approvedAt===slot.approvedAt);
      if(!source||!current)throw Error("Approval expired or withdrawn. Reload to review.");
      const input={source,slot:current,target};
      if(fingerprint){
        if(received){
          const response=await fetch("/ops/api/studio/inbox",{method:"POST",mode:"same-origin",redirect:"error",
            headers:{"Content-Type":"application/json"},body:JSON.stringify({
              digest:source.pkg.digest,draft:source.draft.id,body:source.review.body,
              editId:source.review.editId,week:source.review.week,approvedAt:current.approvedAt,
              when:current.when,platform:current.platform,target:target.id,fingerprint
            })});
          if(response.status!==204)throw Error("Could not match the current inbox revision. Refresh and review again.");
          if(!validSlots(readSlots(),keptSources((await library()).packages)).some(s=>s.signature===current.signature&&s.approvedAt===current.approvedAt))
            throw Error("Approval changed during verification.");
        }
        await trial.review(input,fingerprint);
        setChecked(true);
      }else setFingerprint((await inspect(input)).fingerprint);
    }catch(e){
      if(fingerprint)trial.cancel(fingerprint);
      setFingerprint("");setChecked(false);setError(e instanceof Error?e.message:"Check failed. Reload and retry.");
    }finally{setBusy(false)}
  }
  return <section className={styles.delivery}>
    <strong>Delivery check · offline</strong>
    <p>{slot.platform} · {date} at {time} New York</p>
    {row.draft.media.length>1?<p>Manual carousel only. The existing publisher supports one asset.</p>:<>
      <label>Test destination
        <select disabled={busy||!!fingerprint} value={choice} onChange={e=>{setChoice(e.target.value);setError("")}}>
          <option value="">Choose a simulated account</option>
          {fixtures.filter(t=>t.platform===slot.platform&&t.id.endsWith("-"+slot.account)).map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
      {target&&<p>{target.account}<br/>{target.url}</p>}
      {problems.map(p=><p key={p} role="alert">{p}</p>)}
      {error&&<p role="alert">{error}</p>}
      {checked?<p role="status">{received?"Local server matched the current package and test post.":"Browser check passed."} No live authorization or job created.</p>:
        <button disabled={busy||!target||!!problems.length} onClick={validate}>{busy?"Checking…":fingerprint?"Confirm test destination":"Check exact post"}</button>}
      {fingerprint&&<button disabled={busy} onClick={()=>{trial.cancel(fingerprint);setFingerprint("");setChoice("");setChecked(false);setError("Check cancelled. To retry the same destination, leave this view and reopen it.")}}>Cancel local check</button>}
    </>}
  </section>;
}
