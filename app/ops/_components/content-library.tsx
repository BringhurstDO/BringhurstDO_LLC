"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {ArrowUpRight,CalendarDays,FilePlus2,Layers,Search,LayoutGrid,List} from "lucide-react";
import {createLocalStorageOpsPersistenceAdapter} from "@/lib/ops/persistence";
import {libraryCards,products,productView,type Product} from "@/lib/ops/product-view";
import type {OpsContentPackageRecord} from "@/lib/ops/types";
import {buildSocialPerformanceRows} from "@/lib/ops/social-performance";
import {PerformanceCharts} from "./performance-charts";

const actions=[
  ["New content","Draft a single update","/ops/content/new",FilePlus2],
  ["Split series","Plan a week of posts","/ops/content/series",Layers],
  ["Calendar","Review and schedule","/ops/content/calendar",CalendarDays],
] as const;

function useBrowserRecords(enabled:boolean){
  const [records,setRecords]=useState<OpsContentPackageRecord[]|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    async function read(){
      try{
        const adapter=createLocalStorageOpsPersistenceAdapter({storage:window.localStorage,storageKey:"bringhurstdo.ops.contentPackages.v1"});
        const {contentPackages}=await adapter.loadContentPackages();
        if(live){setError(false);setRecords(contentPackages.map(r=>{
          if(!r?.contentPackage?.id||typeof r.contentPackage.updatedAt!=="string"||!Array.isArray(r.platformDrafts)||!Array.isArray(r.publishedPosts)||r.platformDrafts.some(d=>!d||typeof d.body!=="string"))throw Error();
          return {...r,performanceSnapshots:r.performanceSnapshots??[]};
        }));}
      }catch{if(live)setError(true)}
    }
    void read();
    window.addEventListener("storage",read);
    return ()=>{live=false;window.removeEventListener("storage",read)};
  },[enabled]);
  return {records,error};
}

export function BrowserCharts({product}:{product:Product}){
  const {records,error}=useBrowserRecords(true);
  if(error||!records)return <p role="status">{error?"Browser packages unavailable.":"Reading browser packages…"}</p>;
  return <PerformanceCharts rows={buildSocialPerformanceRows(productView(records,product))} source="This browser"/>;
}

type Card=ReturnType<typeof libraryCards>[number];
function Cover({card}:{card:Card}){
  const [failed,setFailed]=useState(false);
  if(card.asset&&!failed){
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt="" loading="lazy" src={card.asset} onError={()=>setFailed(true)}/>;
  }
  return <div className="coverText" data-brand={card.brands[0]}>
    <small>{card.brands.map(b=>products[b]).join(" + ")||"Content package"}</small>
    <strong>{card.headline}</strong>
  </div>
}

export function ContentLibrary({product,cards,mode}:{product:Product;cards:Card[];mode:"database"|"browser"|"unavailable"}){
  const {records,error}=useBrowserRecords(mode==="browser");
  const [query,setQuery]=useState("");
  const [channel,setChannel]=useState("");
  const [list,setList]=useState(false);
  const all=records?libraryCards(productView(records,product)):cards;
  const channels=[...new Set(all.flatMap(c=>c.channels))].sort();
  const active=channels.find(c=>c===channel);
  const visible=all.filter(c=>(!active||c.channels.includes(active))&&
    [c.title,c.headline,c.status,...c.channels,...c.brands.map(b=>products[b])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="library">
    <nav aria-label="Content actions">{actions.map(([name,text,href,Icon])=>
      <Link key={href} href={href}><Icon/><ArrowUpRight/><b>{name}</b><span>{text}</span></Link>)}</nav>
    <div className="libraryTools">
      <h2>Saved packages <small>{visible.length}</small></h2>
      <label><Search size={16}/><input type="search" aria-label="Search packages" placeholder="Search packages" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <select aria-label="Platform" value={active??""} onChange={e=>setChannel(e.target.value)}>
        <option value="">All platforms</option>{channels.map(c=><option key={c}>{c}</option>)}
      </select>
      <button aria-label={list?"Grid view":"List view"} onClick={()=>setList(!list)}>{list?<LayoutGrid size={18}/>:<List size={18}/>}</button>
    </div>
    {error||mode==="unavailable"?<p role="alert">Unable to read saved packages. Try reloading this page.</p>:
      mode==="browser"&&!records?<p role="status">Reading browser packages…</p>:<>
      <p className="viewNote">{mode==="browser"?"This browser":"Shared database"} · {products[product]} · Newest updates first · Status applies to the full package</p>
      {visible.length?<div className="packageGrid" data-list={list}>{visible.map(c=>
        <Link key={c.id} href={"/ops/content/calendar?posted=1&package="+encodeURIComponent(c.id)}>
          <Cover card={c} key={c.asset}/>
          <div><small>{c.status} · {c.updated?.slice(0,10)}</small><h3>{c.title}</h3>
            <p>{c.channels.join(" · ")}</p><span>{c.count} {c.count===1?"draft":"drafts"} · {c.posted} posted <ArrowUpRight size={16}/></span></div>
        </Link>)}</div>:<div className="emptyOps">{all.length?<button onClick={()=>{setQuery("");setChannel("")}}>No matches. Clear search and platform</button>:
        <p>No saved packages for {products[product]}. <Link href="/ops/content/new">Create a draft</Link></p>}</div>}
    </>}
  </div>
}
