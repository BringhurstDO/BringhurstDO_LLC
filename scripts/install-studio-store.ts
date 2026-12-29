import {generateKeyPairSync,createPublicKey} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {db} from "../lib/ops/hosted-store";

async function setup(){
  const sql=db();
  const file=".studio-review/relay.private";
  const schema=await readFile("db/themela-drafts.sql","utf8");
  const [{existing}]=await sql.query("select to_regnamespace('themela_drafts') is not null as existing");
  if(existing)throw Error("Already installed. No credentials changed.");
  try{await writeFile(file,generateKeyPairSync("ed25519").privateKey.export({type:"pkcs8",format:"pem"}),{mode:0o600,flag:"wx"})}
  catch(e){if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e}
  const pub=createPublicKey(await readFile(file)).export({type:"spki",format:"pem"});
  await sql.transaction([...schema.split(";").filter(s=>s.trim()).map(s=>sql.query(s)),
    sql.query("insert into themela_drafts.sender(public_key) values($1)",[pub])]);
  console.log("New private draft tables and submission-only public key installed.");
}
void setup().catch(e=>{console.error("Installation stopped",e.code??e.name);process.exitCode=1});
