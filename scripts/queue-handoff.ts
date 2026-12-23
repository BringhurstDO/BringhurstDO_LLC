import {resolve} from "node:path";
import {ZodError} from "zod";
import {queueHandoff} from "../lib/ops/studio-intake";

// npm sets INIT_CWD to the caller's directory, so product repositories can pass
// a path relative to themselves with `npm --prefix <BringhurstDO> run ops:handoff`.
async function main(){
  const file=process.argv[2];
  if(!file)throw Error("Usage: npm run ops:handoff -- <handoff.json>");
  const item=await queueHandoff(resolve(process.env.INIT_CWD??process.cwd(),file));
  console.log("Queued "+item.id+" ("+item.featureStatus+") for the next weekly review. Nothing was scheduled or published.");
}
main().catch(e=>{
  // Report field paths only; never echo submitted text.
  console.error(e instanceof ZodError
    ?"Rejected: "+[...new Set(e.issues.map(i=>i.path.join(".")||i.message))].join(", ")
    :e instanceof SyntaxError?"Rejected: not valid JSON."
    :"Rejected: "+(e instanceof Error?e.message:"unknown error"));
  process.exitCode=1;
});
