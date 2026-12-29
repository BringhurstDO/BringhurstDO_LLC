import assert from "node:assert/strict";
import {generateKeyPairSync} from "node:crypto";
import {submit,signed} from "../lib/ops/studio-transfer";
import {transfer} from "../lib/ops/studio-relay";
import {inventory,archive} from "../lib/ops/studio-drop";
import {checksum} from "../lib/ops/hosted-store";
import {NextRequest} from "next/server";
import {middleware} from "../middleware";
async function run(){
  const pair=generateKeyPairSync("ed25519");
  const key=pair.privateKey.export({type:"pkcs8",format:"pem"}).toString();
  const pub=async()=>pair.publicKey.export({type:"spki",format:"pem"}).toString();
  const row=(await inventory()).find(p=>p.id==="themela-five-launch-20261228")!;
  const data=await archive(row.digest);
  const parts:Buffer[]=[];
  const store=async (digest:string,part:number,count:number,bytes:Buffer)=>{
    if(part===count){assert.equal(checksum(Buffer.concat(parts)),digest);return "accepted" as const}
    parts.push(bytes);return "staged" as const;
  };
  const transport:typeof fetch=async(url,init)=>{
    const r=new Request(url,init);
    r.headers.set("content-length",String((init?.body as Uint8Array).length));
    return submit(r,pub,store);
  };
  const url="https://example.invalid";
  assert.equal((await submit(new Request(url),pub,store)).status,401);
  const bytes=Buffer.from("abc");
  const headers=signed(key,row.digest,0,1,bytes);
  assert.equal((await transport(url,{headers,method:"POST",body:new Uint8Array([1,2,3])})).status,400);
  assert.equal((await submit(new Request(url,{headers:{...headers,"content-length":"3"}}),async()=>generateKeyPairSync("ed25519").publicKey.export({type:"spki",format:"pem"}).toString(),store)).status,401);
  assert.equal(parts.length,0);
  assert.equal(await transfer(key,row.digest,data,transport),"accepted");
  assert.ok(parts.length>1);
  for(const path of ["studio","api/studio/hosted","api/studio/destinations"]){
    const response=await middleware(new NextRequest("http://localhost/ops/"+path));
    assert.equal(response.status,401);
  }
  console.log("Signed multipart intake, tamper, wrong key, missing login and unauthorized submission passed");
}
void run();
