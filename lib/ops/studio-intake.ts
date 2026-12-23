import { readdir, lstat, open, link, unlink, mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { handoffSchema, type Handoff } from "./studio-planning";
import { comparable } from "./studio-reserve";

const limit=16384;

// Count property tokens before JSON.parse can silently collapse duplicate keys.
export function parseHandoff(raw:string):Handoff{
  const parsed=JSON.parse(raw);
  if(raw.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length!==Object.keys(parsed).length)throw Error("Duplicate or nested fields.");
  const item=handoffSchema.parse(parsed);
  if(item.brand!=="themela-health")throw Error("Only Themela Health handoffs are active.");
  return item;
}

// A single, non-recursive local drop folder. Never expose filenames or raw JSON.
export async function scanHandoffs(root=process.cwd()){
  const items:Handoff[]=[];
  let rejected=0;
  const seen=new Set<string>();
  const dir=join(root,"studio-intake");
  try{
    const folder=await lstat(dir);
    if(!folder.isDirectory()||folder.isSymbolicLink())return {items,rejected:1};
    const entries=(await readdir(dir,{withFileTypes:true})).filter(f=>f.name.endsWith(".public.json"));
    rejected+=Math.max(0,entries.length-100);
    for(const entry of entries.slice(0,100)){
      if(!entry.isFile()||entry.isSymbolicLink()){rejected++;continue}
      try{
        const path=join(dir,entry.name);
        const stat=await lstat(path);
        if(!stat.isFile()||stat.nlink!==1||stat.size>limit)throw Error();
        const handle=await open(path,"r");
        try{
          const actual=await handle.stat();
          if(actual.ino!==stat.ino||actual.dev!==stat.dev||actual.size!==stat.size)throw Error();
          const buffer=Buffer.alloc(limit+1);
          const {bytesRead}=await handle.read(buffer,0,buffer.length,0);
          if(bytesRead!==stat.size)throw Error();
          const item=parseHandoff(new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,bytesRead)));
          const key=comparable(item.publicSummary);
          if(!seen.has(key)){items.push(item);seen.add(key)}
        }finally{await handle.close()}
      }catch{rejected++}
    }
  }catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")rejected++}
  return {items,rejected};
}

// Product-repository agents queue a version 2 handoff. Never overwrite: a
// changed release gets a new id so the earlier review stays intact.
export async function queueHandoff(source:string,root=process.cwd()){
  const bytes=await readFile(source);
  if(bytes.length>limit)throw Error("Handoff exceeds 16 KiB.");
  const item=parseHandoff(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(item.version!==2)throw Error("Product agents must write version 2 handoffs.");
  const {items}=await scanHandoffs(root);
  if(items.some(other=>other.id===item.id))throw Error("This handoff id is already queued.");
  if(items.some(other=>comparable(other.publicSummary)===comparable(item.publicSummary)))
    throw Error("The same public summary is already queued.");
  const dir=join(root,"studio-intake");
  await mkdir(dir,{recursive:true});
  const target=join(dir,item.id+".public.json");
  const temporary=join(dir,"."+item.id+"."+process.pid+".tmp");
  await writeFile(temporary,JSON.stringify(item,null,2)+"\n",{flag:"wx"});
  try{await link(temporary,target)}
  catch(e){
    if((e as NodeJS.ErrnoException).code==="EEXIST")throw Error("This handoff id is already queued.");
    throw e;
  }finally{await unlink(temporary)}
  return item;
}
