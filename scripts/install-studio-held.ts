import {readFile,writeFile} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {db,checksum} from "../lib/ops/hosted-store";
async function install(){
  const file=".studio-review/feedback.private";
  try {await writeFile(file,randomBytes(32).toString("hex"),{flag:"wx",mode:0o600})}
  catch(e){if((e as NodeJS.ErrnoException).code!=="EEXIST") throw e}
  const value=await readFile(file);
  if(!/^[a-f0-9]{64}$/.test(value.toString()))throw Error();
  const sql=db();
  const statements=(await readFile("db/studio-held.sql","utf8")).split(";").filter(x=>x.trim());
  await sql.transaction([...statements.map(q=>sql.query(q)),sql.query(
    "insert into themela_drafts.feedback_reader values($1) on conflict do nothing",[checksum(value)])]);
  console.log("Private held queue and feedback reader ready");
}
install().catch(()=>{process.exitCode=1;console.error("Installation failed")});
