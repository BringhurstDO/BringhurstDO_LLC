import {pickup} from "../lib/ops/studio-pickup";
async function run(){
  const results=await pickup();
  console.log(JSON.stringify(results,null,2));
  if(results.some(r=>r.status==="rejected"))process.exitCode=1;
}
void run();
