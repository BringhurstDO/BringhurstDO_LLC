import {lstat,readdir,readFile,writeFile,rename,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {receive} from "./studio-drop";

export type Receipt={file:string;status:"accepted"|"duplicate"|"rejected";reason?:string};
const log=(root:string)=>join(root,".studio-review","pickup.json");
export async function receipts(root=process.cwd()):Promise<Receipt[]>{
  try{return JSON.parse(await readFile(log(root),"utf8"))}
  catch{return []}
}
const ready=join(process.cwd(),"..","SyncSOAP","output","studio","ops-outbox","ready");
let scanning:Promise<Receipt[]>|undefined;
export function pickup(){
  return scanning??=scanReady().then(async rows=>{await (await import("./studio-relay")).relay();return rows}).finally(()=>{scanning=undefined});
}
export async function scanReady(dir=ready,root=process.cwd()){
  const results:Receipt[]=[];
  try{
    const info=await lstat(dir);
    if(!info.isDirectory()||info.isSymbolicLink())throw Error();
    const files=(await readdir(dir,{withFileTypes:true})).filter(f=>!f.isDirectory()&&/\.zip$/i.test(f.name))
      .sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true}));
    if(files.length>96)throw Error();
    for(const {name} of files){
      if(!/^(?:themela-five-[a-z0-9_-]{1,51}|themela-encounter-soap)-r[1-9]\d{0,9}\.zip$/.test(name)){
        results.push({file:/^[a-z0-9_-]{1,80}\.zip$/.test(name)?name:"Unsupported ZIP",status:"rejected",reason:"Unrecognized delivery or legacy packet."});
        continue;
      }
      try{
        const result=await receive(join(dir,name),root,name);
        results.push({file:name,status:result==="Already received"?"duplicate":"accepted"});
      }catch(e){
        results.push({file:name,status:"rejected",reason:e instanceof Error&&/^(Use a newer|Local inbox full|Expected three|Package identity)/.test(e.message)
          ?e.message:"Check archive, media, or receiver availability."});
      }
    }
  }catch{
    results.push({file:"Studio outbox",status:"rejected",reason:"Ready folder unavailable or over 96 ZIPs."});
  }
  await mkdir(join(root,".studio-review"),{recursive:true});
  const temp=log(root)+"."+randomUUID();
  await writeFile(temp,JSON.stringify(results,null,2),{flag:"wx"});
  await rename(temp,log(root));
  return results;
}
