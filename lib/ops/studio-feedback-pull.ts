import {readFile,mkdir,writeFile,rename} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {feedbackV2,legacyFeedback} from "./studio-feedback";
let pending:Promise<number>|undefined;
export function pullFeedback(){
  return pending??=refresh().finally(()=>{pending=undefined});
}
async function refresh(){
  const dir=".studio-review/feedback";
  const token=await readFile(".studio-review/feedback.private","utf8");
  const response=await fetch("https://www.bringhurstdo.com/api/themela-feedback?version=2",{
    headers:{Authorization:"Bearer "+token},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error("Feedback unavailable");
  const full=feedbackV2.parse(await response.json());
  const data=legacyFeedback(full);
  await mkdir(dir,{recursive:true});
  const companion=dir+"/"+randomUUID()+".tmp";
  await writeFile(companion,JSON.stringify(full,null,2),{flag:"wx",mode:0o600});
  await rename(companion,dir+"/themela-health-v2.json");
  const tmp=dir+"/"+randomUUID()+".tmp";
  await writeFile(tmp,JSON.stringify(data,null,2),{flag:"wx",mode:0o600});
  await rename(tmp,dir+"/themela-health.json");
  return data.requests.length;
}
