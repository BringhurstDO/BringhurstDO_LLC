import {verify,sign,createPublicKey} from "node:crypto";
import {chunkSize,checksum,db,ingest} from "./hosted-store";
const message=(digest:string,part:number,total:number,at:number,hash:string)=>
  Buffer.from(JSON.stringify(["themela-health/draft-only/v1",digest,part,total,at,hash]));
export function signed(key:string,digest:string,part:number,total:number,data:Buffer){
  const at=Date.now(),hash=checksum(data);
  const signature=sign(null,message(digest,part,total,at,hash),key).toString("base64url");
  return {"content-type":"application/octet-stream","x-studio-proof":[digest,part,total,at,hash,signature].join(".")};
}
export async function submit(request:Request,authorize:()=>Promise<string>,store=ingest){
  const proof=request.headers.get("x-studio-proof")??"";
  const match=/^([a-f0-9]{64})\.([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{13})\.([a-f0-9]{64})\.([\w-]{86})$/.exec(proof);
  const size=Number(request.headers.get("content-length"));
  if(!match||(!request.headers.has("content-length")&&match[2]!==match[3])||!Number.isInteger(size)||size<0||size>chunkSize||
    request.headers.get("content-type")!=="application/octet-stream")return new Response(null,{status:401});
  const [,digest,index,count,time,hash,signature]=match;
  const part=Number(index),total=Number(count),at=Number(time);
  if(part>total||total<1||total>32||Math.abs(Date.now()-at)>120000)return new Response(null,{status:401});
  try{
    const key=createPublicKey(await authorize());
    if(key.asymmetricKeyType!=="ed25519"||!verify(null,message(digest,part,total,at,hash),key,Buffer.from(signature,"base64url")))
      return new Response(null,{status:401});
    const bytes=Buffer.from(await request.arrayBuffer());
    if(bytes.length!==size||checksum(bytes)!==hash)return new Response(null,{status:400});
    const status=await store(digest,part,total,bytes);
    return Response.json({status,digest},{headers:{"Cache-Control":"no-store"}});
  }catch{return new Response(null,{status:409})}
}
export async function registered(){
  const rows=await db().query("select public_key from themela_drafts.sender limit 2");
  if(rows.length!==1)throw Error("No sender");
  return String(rows[0].public_key);
}
