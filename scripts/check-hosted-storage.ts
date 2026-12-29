import {readFile} from "node:fs/promises";
import {archive,inventory} from "../lib/ops/studio-drop";
import {submit,registered} from "../lib/ops/studio-transfer";
import {transfer} from "../lib/ops/studio-relay";
import {listPackages,readPart,checksum,reviews} from "../lib/ops/hosted-store";
import assert from "node:assert/strict";
async function run(){
  const rows=await inventory();
  const key=await readFile(".studio-review/relay.private","utf8");
  const transport:typeof fetch=async(url,init)=>{
    const request=new Request(url,init);
    request.headers.set("content-length",String((init?.body as Uint8Array).length));
    return submit(request,registered);
  };
  if(process.argv.includes("--first")){
    const first=rows.find(p=>p.id==="themela-five-reserve-01"&&p.revision===1)!;
    console.log(await transfer(key,first.digest,await archive(first.digest),transport));
    assert.equal(await transfer(key,first.digest,await archive(first.digest),transport),"duplicate");
  }
  const staged=await listPackages();
  for(const row of staged){
    const parts:Buffer[]=[];
    for(let part=0;part<row.parts;part++)parts.push(await readPart(row.digest,part));
    assert.equal(checksum(Buffer.concat(parts)),row.digest);
    assert.ok(rows.some(r=>r.digest===row.digest));
    await reviews(row.digest);
  }
  console.log(staged.length,"verified hosted archives;",rows.length,"local");
}
void run().catch(e=>{console.log("Storage check failed",e.code??e.message?.slice(0,55));process.exitCode=1});
