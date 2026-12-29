import {z} from "zod";
import {reviewKey} from "./studio-library";
import type {StudioPackage} from "./studio-package";

const entry=z.object({digest:z.string().regex(/^[a-f0-9]{64}$/),id:z.string().max(64),
  body:z.string().max(5000),note:z.string().max(1500),choice:z.enum(["Draft","Keep","Skip","Revise"])}).strict();
const schema=z.object({version:z.literal(1),entries:z.array(entry).max(1536)}).strict();

export function backupEdits(packages:StudioPackage[],store:Storage=localStorage){
  const entries=packages.flatMap(p=>p.drafts.flatMap(d=>{
    const raw=store.getItem(reviewKey(p,d.id));
    if(!raw)return [];
    const {body,note,choice}=JSON.parse(raw);
    return [{digest:p.digest,id:d.id,body,note,choice}];
  }));
  const text=JSON.stringify(schema.parse({version:1,entries}));
  if(new Blob([text]).size>16777216)throw Error("Too large");
  return text;
}

export function restoreEdits(raw:string,packages:StudioPackage[],store:Storage=localStorage){
  const {entries}=schema.parse(JSON.parse(raw));
  const changes=new Map<string,string>();
  let skipped=0;
  for(const {digest,id,...edit} of entries){
    const pkg=packages.find(p=>p.digest===digest&&p.drafts.some(d=>d.id===id));
    if(!pkg)throw Error("Missing matching archive");
    const key=reviewKey(pkg,id);
    if(changes.has(key))throw Error("Duplicate decision");
    if(store.getItem(key)!==null){skipped++;continue}
    changes.set(key,JSON.stringify({...edit,editId:crypto.randomUUID()}));
  }
  const written:string[]=[];
  try{
    for(const [key,value] of changes){
      store.setItem(key,value);written.push(key);
    }
  }catch(error){
    for(const key of written)store.removeItem(key);
    throw error;
  }
  return {restored:written.length,skipped};
}
