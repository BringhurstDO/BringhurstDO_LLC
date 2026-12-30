import {pullFeedback} from "./studio-feedback-pull";
import {readFile,writeFile,mkdir,lstat} from "node:fs/promises";
import {join} from "node:path";
import {inventory,archive} from "./studio-drop";
import {signed} from "./studio-transfer";
import {chunkSize} from "./hosted-store";
import {parseStudioArchive} from "./studio-package";
import {carousel,isFive} from "./studio-five";

const endpoint="https://www.bringhurstdo.com/api/themela-drafts";
export async function transfer(key:string,digest:string,raw:Buffer,send=fetch){
  const pkg=await parseStudioArchive(new Blob([new Uint8Array(raw)]));
  if(pkg.digest!==digest||(!isFive(pkg)&&pkg.packageId!==carousel))throw Error("Unsupported package");
  const total=Math.ceil(raw.length/chunkSize);
  for(let part=0;part<=total;part++){
    const data=raw.subarray(part*chunkSize,(part+1)*chunkSize);
    const response=await send(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(65000),
      headers:signed(key,digest,part,total,data),body:new Uint8Array(data)});
    if(!response.ok)throw Error("Submission rejected "+response.status);
    const ack=await response.json();
    if(ack.digest!==digest)throw Error("Wrong receipt");
    if(ack.status==="duplicate"||part===total&&ack.status==="accepted")return ack.status as string;
    if(ack.status!=="staged")throw Error("No receipt");
  }
  throw Error("No receipt");
}
let pending:Promise<number>|undefined;
export function relay(){
  return pending??=flush().finally(()=>{pending=undefined});
}
async function flush(){
  const base=join(process.cwd(),".studio-review");
  const receipts=join(base,"hosted-receipts");
  try{await lstat(join(base,"relay.enabled"))}catch{return 0}
  const key=await readFile(join(base,"relay.private"),"utf8");
  await mkdir(receipts,{recursive:true});
  let sent=0,failed=0;
  for(const row of await inventory()){
    if(!row.id.startsWith("themela-five-")&&row.id!==carousel)continue;
    const marker=join(receipts,row.digest+".json");
    try{
      if(JSON.parse(await readFile(marker,"utf8")).digest===row.digest)continue;
    }catch{/* Retry missing or incomplete acknowledgements. */}
    try{
      const status=await transfer(key,row.digest,await archive(row.digest));
      await writeFile(marker,JSON.stringify({digest:row.digest,status,at:new Date().toISOString()}));
      sent++;
    }catch{failed++}
  }
  await pullFeedback().catch(()=>console.warn("Studio feedback refresh pending"));
  if(failed)throw Error(failed+" drafts still waiting for hosted receipt");
  return sent;
}
