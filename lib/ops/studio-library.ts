import {isFive,announcement,carousel} from "./studio-five";
import {renameAnnouncementKey} from "./studio-planning";
import { resolveOpsWeekBounds } from "./social-performance";
import type { StudioPackage } from "./studio-package";

export type Decision = {editId?:string; week?:string; body:string; note:string; choice:"Draft"|"Keep"|"Revise"|"Skip"};
export function reviewKey(pkg:StudioPackage,id:string){
  return "studio.v1."+pkg.digest+"."+id;
}
export function decision(pkg:StudioPackage,draft:StudioPackage["drafts"][number]):Decision{
  const stored=localStorage.getItem(reviewKey(pkg,draft.id));
  return stored?JSON.parse(stored):{body:draft.body,note:"",choice:"Draft"};
}

// Revision checks and insertion share one transaction, including across tabs.
export function library(incoming?:StudioPackage):Promise<{packages:StudioPackage[]; collections:StudioPackage[]; added:boolean}>{
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open("bringhurstdo.studio.v1",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("packages",{keyPath:["brand","packageId","revision"]});
    open.onerror=()=>reject(Error("Cannot open this browser’s Studio library."));
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction("packages",incoming?"readwrite":"readonly");
      db.close();
      const store=tx.objectStore("packages");
      const query=store.getAll();
      let added=false;
      let error="Could not save this library. Check browser storage.";
      tx.onabort=()=>reject(Error(error));
      tx.oncomplete=()=>{
        const all:StudioPackage[]=query.result.reverse();
        const collections=all.filter(p=>isFive(p)||p.packageId===carousel);
        const launch=collections.some(p=>p.packageId===announcement);
        const packages=all.filter(p=>!collections.includes(p)&&!(launch&&p.campaign?.planningKey===renameAnnouncementKey));
        resolve({packages,collections,added});
      };
      query.onsuccess=()=>{
        if(!incoming)return;
        const entries=query.result as StudioPackage[];
        const planningKey=incoming.campaign?.planningKey;
        const parent=incoming.campaign?.parent;
        if(planningKey===renameAnnouncementKey&&entries.some(p=>p.packageId===announcement)){
          error="The Studio announcement is already in Review week.";
          tx.abort();return;
        }
        if(planningKey && entries.some(p=>p.brand===incoming.brand&&p.campaign?.planningKey===planningKey)){
          error="This source already has a planned draft.";
          tx.abort();
          return;
        }
        if(parent){
          const source=entries.find(p=>p.brand===incoming.brand&&p.digest===parent.digest);
          if(!source||entries.some(p=>p.packageId===source.packageId&&p.revision>source.revision)){
            error="Refresh the Studio source before adding a campaign.";
            tx.abort();
            return;
          }
        }
        const previous=entries.filter(p=>p.brand===incoming.brand && p.packageId===incoming.packageId);
        const same=previous.find(p=>p.revision===incoming.revision);
        if(same?.digest===incoming.digest)return;
        if(same || previous.some(p=>p.revision>incoming.revision)){
          error="Revision conflict. Export a higher revision from Studio.";
          tx.abort();
          return;
        }
        const entry=isFive(incoming)||incoming.packageId===carousel?incoming:{...incoming, reviewWeek:incoming.reviewWeek??resolveOpsWeekBounds().weekStart};
        store.add(entry);
        query.result.push(entry);
        added=true;
      };
    };
  });
}

export function changedItems(pkg:StudioPackage,previous:StudioPackage){
  return (["assets","drafts"] as const).flatMap(key=>{
    const ids=new Set([...pkg[key],...previous[key]].map(item=>item.id));
    return [...ids].flatMap(id=>{
      const before=previous[key].find(item=>item.id===id);
      const after=pkg[key].find(item=>item.id===id);
      return JSON.stringify(before)===JSON.stringify(after)?[]:[id+" "+(!before?"added":!after?"removed":"changed")];
    });
  });
}
