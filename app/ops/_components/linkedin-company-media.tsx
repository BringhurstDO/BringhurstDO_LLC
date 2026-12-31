"use client";
import {useState} from "react";
import type {OpsMediaMetadata} from "@/lib/ops/types";
type Format="text"|"single"|"multi-image"|"document";
type Item={assetLocation:string;altText?:string};
export function LinkedInCompanyMedia({media,onSave}:{media:OpsMediaMetadata;onSave:(media:OpsMediaMetadata)=>void}){
  const [format,setFormat]=useState<Format>(media.linkedinAttachments?.format??(media.assetLocation?"single":"text"));
  const [items,setItems]=useState<Item[]>(media.linkedinAttachments?.items??[{assetLocation:media.assetLocation??"",altText:media.linkedinAltText??""}]);
  const [title,setTitle]=useState(media.linkedinAttachments?.title??"");
  const [error,setError]=useState("");
  function changeFormat(value:Format){
    setFormat(value);setItems(value==="multi-image"?[{assetLocation:""},{assetLocation:""}]:[{assetLocation:""}]);setError("");
  }
  function save(){
    if(format!=="text"&&(items.some(i=>!i.assetLocation.trim())||new Set(items.map(i=>i.assetLocation.trim())).size!==items.length)){
      setError("Choose a distinct approved media location for each attachment.");return;
    }
    if(format==="document"&&!title.trim()){setError("A document title is required.");return;}
    if(format==="multi-image"&&(items.length<2||items.length>20)){setError("Choose 2–20 images.");return;}
    const clean=items.map(i=>({assetLocation:i.assetLocation.trim(),altText:i.altText?.trim()||undefined}));
    const next:OpsMediaMetadata={...media,assetLocation:undefined,linkedinAttachments:undefined,linkedinAltText:undefined,mediaType:"none"};
    if(format==="single"){
      next.assetLocation=clean[0].assetLocation;next.linkedinAltText=clean[0].altText;
      next.mediaType=/\.mp4(?:\?|$)/i.test(next.assetLocation)?"demo_video":"image";
    }else if(format==="multi-image"||format==="document"){
      next.mediaType="carousel";next.linkedinAttachments={format,items:clean,title:format==="document"?title.trim():undefined};
    }
    onSave(next);
  }
  return <details className="mt-3 rounded border border-slate-200 p-3">
    <summary className="cursor-pointer text-sm font-semibold">Company Page post media · {media.linkedinAttachments?.format??(media.assetLocation?"Single asset":"Text / not selected")}</summary>
    <p className="mt-2 text-xs text-slate-600">Use reviewed public asset URLs from the configured Ops media host. The exact files, order and alternative text are bound to scheduling authorization. The existing single-asset upload is available below.</p>
    <label className="mt-2 block text-xs font-semibold">Format
      <select className="block rounded border bg-white p-2" value={format} onChange={e=>changeFormat(e.target.value as Format)}>
        <option value="text">Text only</option><option value="single">Single image or MP4</option>
        <option value="multi-image">Multiple images (2–20)</option><option value="document">Document carousel (PDF)</option>
      </select>
    </label>
    {format==="document"&&<label className="mt-2 block text-xs font-semibold">Document title
      <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} className="block w-full rounded border p-2"/>
    </label>}
    {format!=="text"&&items.map((item,index)=><div key={index} className="mt-2 grid gap-1 rounded border bg-slate-50 p-2">
      <label className="text-xs font-semibold">Asset {index+1} URL
        <input className="block w-full rounded border p-2" value={item.assetLocation} onChange={e=>setItems(prev=>prev.map((i,n)=>n===index?{...i,assetLocation:e.target.value}:i))}/>
      </label>
      {format!=="document"&&<label className="text-xs font-semibold">Image alternative text
        <input className="block w-full rounded border p-2" value={item.altText??""} maxLength={4086} onChange={e=>setItems(prev=>prev.map((i,n)=>n===index?{...i,altText:e.target.value}:i))}/>
      </label>}
      {format==="multi-image"&&items.length>2&&<button type="button" onClick={()=>setItems(prev=>prev.filter((_,n)=>n!==index))} className="text-xs text-red-700">Remove image</button>}
    </div>)}
    {format==="multi-image"&&items.length<20&&<button type="button" onClick={()=>setItems(prev=>[...prev,{assetLocation:""}])} className="mt-2 rounded border px-3 py-2 text-xs">Add image</button>}
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    <button type="button" onClick={save} className="mt-3 block rounded bg-slate-900 px-3 py-2 text-xs text-white">Save media and require new approval</button>
  </details>;
}
