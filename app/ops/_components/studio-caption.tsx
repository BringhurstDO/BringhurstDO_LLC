"use client";

import { decision, library } from "@/lib/ops/studio-library";
import { brands, currentPackages, type Brand } from "@/lib/ops/studio-reserve";
import { Media } from "./studio-media";
import type { SourceUpdate } from "@/lib/ops/types";
import type { StudioPackage } from "@/lib/ops/studio-package";
import { useState } from "react";
import { collectMetadataOnlyIssues } from "@/lib/ops/safety";

export function StudioCaption({ apply }: { apply: (title: string, body: string, brand:Brand, ref?:{digest:string;id:string}) => boolean }) {
  const [linked,setLinked]=useState<{pkg:StudioPackage;media:string[]}>();
  const [message, setMessage] = useState("");
  const [options,setOptions] = useState<{digest:string;id:string;label:string}[]>([]);
  async function refresh(){
    try {
      const {packages}=await library();
      const choices=currentPackages(packages).flatMap(pkg=>{
        
        return pkg.drafts.filter(d=>decision(pkg,d).choice==="Keep").map(d=>({
          digest:pkg.digest,id:d.id,label:(pkg.campaign?brands[pkg.brand].label+" · "+pkg.campaign.title:pkg.packageId)+" r"+pkg.revision+" · "+d.id
        }));
      });
      setOptions(choices);
      setMessage(choices.length?"Choose a kept caption.":"No kept captions in the latest revisions.");
    } catch {setMessage("Studio library unavailable.")}
  }
  async function choose(digest:string, id:string){
    try {
      const {packages}=await library();
      const pkg=currentPackages(packages).find(p=>p.digest===digest);
      const draft=pkg?.drafts.find(d=>d.id===id);
      if(!pkg||!draft) throw Error();
      const review=decision(pkg,draft);
      if(review.choice!=="Keep") throw Error();
      if(!review.body.trim() || collectMetadataOnlyIssues([review.body,pkg.campaign?.title]).length)throw Error();
      const title=brands[pkg.brand].label+" · "+(pkg.campaign?.title??pkg.packageId)+" r"+pkg.revision+" · "+id;
      if(window.confirm(title+"\n\n"+review.body+"\n\nConfirm this copy is public and current before loading.") &&
        apply(title,review.body,pkg.brand,{digest,id})){
        setLinked({pkg,media:draft.media});
        setMessage("Loaded for editing. No destination selected.");
      }else setMessage("Import cancelled.");
    } catch { setMessage("Review changed or unavailable. Refresh the list."); }
  }
  function load(value:Record<string,unknown>){
    try {
      const { brand, packageId, revision, id, body } = value;
      if (Object.keys(value).sort().join() !== "body,brand,id,packageId,revision" ||
        brand !== "themela-health" || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1 ||
        ![packageId,id].every(v => typeof v === "string" && /^[a-z][a-z0-9_-]{0,63}$/.test(v)) ||
        typeof id !== "string" || typeof packageId !== "string" || typeof body !== "string" || !body.trim() || body.length > 5000 ||
        collectMetadataOnlyIssues(value).length) throw Error();
      const title = "Themela Health Â· " + packageId + " r" + revision + " Â· " + id;
      if (window.confirm(title + "\n\n" + body + "\n\nConfirm this copy is public and current before loading.") &&
          apply(title, body,"themela-health")) {setLinked(undefined);setMessage("Loaded for editing. No destination selected.");}
      else setMessage("Import cancelled.");
    } catch {
      setMessage("Invalid or sensitive caption. Check the Studio export.");
    }
  }
  return (
    <div className="grid gap-2 rounded-lg bg-teal-50 p-4 text-sm">
      <strong>Studio review · Import a kept caption</strong>
      Check branding and links. Media references are local only. Themela uses the legacy SyncSOAP source.
      <button type="button" className="justify-self-start rounded bg-teal-800 px-3 py-2 text-white" onClick={refresh}>Find kept captions</button>
      {options.map(item=><button type="button" className="rounded border bg-white p-2 text-left"
        key={item.digest+item.id} onClick={()=>choose(item.digest,item.id)}>{item.label}</button>)}
      <input aria-label="Import caption JSON" type="file" accept=".json" onChange={async event=>{
        const file=event.currentTarget.files?.[0];
        event.currentTarget.value="";
        if(!file)return;
        try{
          if(file.size>32768)throw Error();
          load(JSON.parse(await file.text()));
        }catch{setMessage("Invalid caption file.")}
      }} />
      {linked && linked.media.length>0 && <div>
        <strong>Local media · {linked.media.length} assets</strong>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {linked.media.map(id=><Media key={id} pkg={linked.pkg} id={id}/>)}
        </div>
      </div>}
      <span role="status">{message}</span>
    </div>
  );
}


export function SavedStudioMedia({link}:{link:NonNullable<SourceUpdate["studioRef"]>}){
  const [preview,setPreview]=useState<{pkg:StudioPackage;ids:string[]}>();
  const [status,setStatus]=useState("");
  async function open(){
    try{
      const {packages}=await library();
      const pkg=currentPackages(packages).find(p=>p.digest===link.digest);
      const draft=pkg?.drafts.find(d=>d.id===link.id);
      if(!pkg||!draft||brands[pkg.brand].project!==link.project) throw Error();
      setPreview({pkg,ids:draft.media});
      setStatus(draft.media.length?"Local only. Check the current review before use.":"Text only");
    }catch{setStatus("Studio source unavailable or superseded. Review the latest package.")}
  }
  return <div>
    <button type="button" className="my-2 rounded border bg-white p-2" onClick={()=>{
      if(preview){setPreview(undefined);setStatus("")}else void open();
    }}>{preview?"Hide Studio media":"View Studio media"}</button>
    <p>{status}</p>
    {preview && <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {preview.ids.map(id=><Media key={id} pkg={preview.pkg} id={id}/>)}
    </div>}
  </div>;
}
