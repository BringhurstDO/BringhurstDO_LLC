import {readFile,mkdir,writeFile,rename} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {feedbackSchema} from "./studio-feedback";
let pending:Promise<number>|undefined;
export function pullFeedback(){
  return pending??=refresh().finally(()=>{pending=undefined});
}
async function refresh(){
  const dir=".studio-review/feedback";
  const token=await readFile(".studio-review/feedback.private","utf8");
  const response=await fetch("https://www.bringhurstdo.com/api/themela-feedback",{
    headers:{Authorization:"Bearer "+token},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error("Feedback unavailable");
  const data=feedbackSchema.parse(await response.json());
  await mkdir(dir,{recursive:true});
  const tmp=dir+"/"+randomUUID()+".tmp";
  await writeFile(tmp,JSON.stringify(data,null,2),{flag:"wx",mode:0o600});
  await rename(tmp,dir+"/themela-health.json");
  return data.requests.length;
}
