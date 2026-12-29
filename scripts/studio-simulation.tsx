import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";
import {WeekApproval} from "../app/ops/_components/studio-approval";
import styles from "../app/ops/_components/studio.module.css";
import {readStudio,type StudioPackage} from "../lib/ops/studio-package";
import {assembleReview} from "../lib/ops/studio-simulation";
import {handoffSchema} from "../lib/ops/studio-planning";
import {pilotDigest} from "../lib/ops/themela-month";
import {postedCandidates} from "../lib/ops/studio-reserve";
import film from "../docs/themela-encounter-rehearsal.json";
import example from "../docs/themela-public-handoff.json";

function Clock(){
  const [seconds,setSeconds]=useState(0);
  const [running,setRunning]=useState(false);
  useEffect(()=>{
    if(!running)return;
    const start=performance.now();
    const timer=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),500);
    return ()=>clearInterval(timer);
  },[running]);
  return <button onClick={()=>{if(!running)setSeconds(0);setRunning(!running)}}>
    {running?"Finish timing":seconds?"Time again":"Time my review"} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}
  </button>;
}

type Week=Awaited<ReturnType<typeof assembleReview>>;
function Simulation({cards,held,custom}:Week & {custom:boolean}){
  const [packages,refresh]=useState(()=>cards.map(c=>c.pkg));
  const simulation=Object.fromEntries(cards.map(({pkg,position,source})=>[pkg.digest,{
    position,source,disclosure:!custom&&pkg.campaign?.title==="A visit rarely follows a template"?"Fictional encounter":undefined
  }]));
  return <main className={styles.studio+" "+styles.simulation}>
    <header><div><small>BRINGHURSTDO   /   OFFLINE REHEARSAL</small>
      <h1>Themela Health</h1>
      <p>{custom?"Your local files. Verify release status before use.":"Fictional history and simulated releases."} Nothing can publish here.</p></div>
      <Clock/></header>
    <details className={styles.rationale}><summary>How the week was chosen ({cards.length} selected, {held.length} held)</summary>
      {cards.map(c=><p key={c.pkg.digest}><strong>{c.pkg.campaign?.title}</strong> / {c.why}</p>)}
      {held.map((issue,i)=><p key={i}>{issue}</p>)}
    </details>
    {!packages.length&&<p>No candidates cleared the checks. The week stays open.</p>}
    {packages.length>0&&<WeekApproval editorial simulation={simulation} packages={packages} refresh={refresh}/>}
  </main>;
}

function Workspace({sample}:{sample:Week}){
  const [custom,setCustom]=useState<Week>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function build(files:File[]){
    setBusy(true);
    try{
      if(!files.length||files.length>12||files.reduce((n,f)=>n+f.size,0)>100*1024*1024)throw Error();
      const library:StudioPackage[]=[];
      const updates=[];
      const history=[];
      for(const file of files){
        if(/\.zip$/i.test(file.name)){library.push(await readStudio(file));continue}
        if(file.size>4194304)throw Error();
        const data=JSON.parse(await file.text());
        const items=Array.isArray(data)?data:[data];
        if(items.every(i=>i?.version===2)){
          for(const i of items)updates.push(handoffSchema.parse(i));
        }else{
          const records=postedCandidates(data?.contentPackages??data);
          if(!records.length)throw Error();
          history.push(...records);
        }
      }
      if(updates.length>100||history.length>500)throw Error();
      setCustom(await assembleReview(history,updates,library));
      setMessage("Local files only. No sample posts were added.");
    }catch{setMessage("Could not build this week. Check the files and size limits. Previous review retained.")}
    finally{setBusy(false)}
  }
  const week=custom??sample;
  return <>
    <Simulation key={String(!!custom)+week.cards.map(c=>c.pkg.digest).join()} {...week} custom={!!custom}/>
    <details className={styles.inputs}>
      <summary>Try a different week with local files</summary>
      <p>Select public v2 handoff JSON, matching Studio ZIPs and an optional posted Ops history export together. Up to 12 files, 100 MiB total, 4 MiB per JSON. Keep patient material out.</p>
      <input aria-label="Local week files" type="file" accept=".zip,.json" multiple disabled={busy} onChange={e=>{void build(Array.from(e.target.files??[]));e.target.value=""}}/>
      {custom&&<button disabled={busy} onClick={()=>{setCustom(undefined);setMessage("")}}>Restore sample</button>}
      <p role="status">{busy?"Checking files...":message}</p>
    </details>
  </>;
}

async function start(){
  const data=document.getElementById("pilot")!.textContent!;
  const source=await readStudio(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]));
  if(source.digest!==pilotDigest)throw Error();
  const png=Uint8Array.from(atob(document.getElementById("graphic")!.textContent!),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",png)),n=>n.toString(16).padStart(2,"0")).join("");
  if(hash!=="b8d8cc31d0dbd2eb82b2a63bd3564a1d40992d7a9795d1f491bc45142fb65889")throw Error();
  const still:StudioPackage={version:1,brand:"themela-health",packageId:"medication-example",digest:hash,revision:1,status:"draft",synthetic:true,
    assets:[{id:"chart",file:"Thursday.png",width:1080,height:1350,bytes:png.length,sha256:hash,mime:"image/png",
      alt:"Fictional chart lists lisinopril as active. The patient reports stopping on Thursday."}],
    blobs:new Map([["chart",new Blob([png],{type:"image/png"})]]),
    drafts:[{id:"instagram",body:"Fictional medication history. Lisinopril is active in the chart. The patient stopped on Thursday.",media:["chart"]}]};
  const history=postedCandidates([{sourceUpdate:{sourceProjectId:"syncsoap"},
    platformDrafts:[{id:"history",platform:"LinkedIn",body:"A father remembers the ear pain started after dinner. His daughter says it hurts when she swallows.\n\nIf the note stops at “ear pain after dinner,” the detail about swallowing disappears.\n\nFictional encounter."}],
    publishedPosts:[{status:"posted",platformDraftId:"history",postedAt:"2024-02-01",platform:"LinkedIn"}]}]);
  const updates=[
    {id:"medication",topic:"Still listed as active",publicSummary:"The medication list and the patient disagree.\n\n“Lisinopril listed as active. Patient reports stopping it on Thursday.”\n\nLeave both in the draft so the next clinician can see what needs reconciling.\n\nFictional example.",suggestedAssets:["instagram-post","feature-graphic"]},
    {id:"chemistry",topic:"From fishbone to chart",publicSummary:"You read the panel as a fishbone. The next clinician opens a plain-text note.\n\nWatch the same fictional chemistry results move from a table to a fishbone in Themela Health. Pause at the end to check the copied text. Each value still has its label.",suggestedAssets:["linkedin-post","product-demo"]},
    {id:"other",topic:"Medication timeline",suggestedAssets:["educational-carousel","instagram-post"]},
    {id:"maintenance",topic:"Routine maintenance",publicSummary:"Updated background processing.",suggestedAssets:["linkedin-post"]},
  ].map(values=>handoffSchema.parse({...example,...values,version:2,featureStatus:"shipped"}));
  if(!location.hash.includes("fixture-check")){
    const stories=[
      {id:"visit",topic:"After the last patient",publicSummary:"The last patient left at five. You’re still in the room, writing down a conversation you just had.\n\nThat’s the part of the day we’re building Themela Health for. It turns the visit conversation into a SOAP draft. You start with a note to review while the visit is still fresh."},
      {id:"review",topic:"A visit rarely follows a template",publicSummary:"“The cough started two weeks ago. Oh, and I need a refill. Sorry, back to the cough. Last night it kept me up.”\n\nYou can follow that conversation without asking the patient to tell it in SOAP order.\n\nThemela Health organizes the visit into a draft you can review and edit before you copy it to the chart."},
    ];
    updates.push(...stories.map(story=>handoffSchema.parse({...example,...story,version:2,featureStatus:"shipped",
      category:"product-improvement",suggestedAssets:["linkedin-post"]})));
    updates.push(handoffSchema.parse(film));
  }
  const result=await assembleReview(history,updates,[source,still]);
  createRoot(document.getElementById("root")!).render(<Workspace sample={result}/>);
}
start().catch(()=>{document.getElementById("root")!.textContent="Could not validate the local pilot. Rebuild with the original Studio ZIP."});
