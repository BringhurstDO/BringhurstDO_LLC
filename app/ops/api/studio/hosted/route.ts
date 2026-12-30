import {pendingCreatives,listPackages,readPart,saveReview,reviews} from "@/lib/ops/hosted-store";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
export async function GET(request:Request){
  if(process.env.VERCEL_ENV!=="production")return new Response(null,{status:404});
  const query=new URL(request.url).searchParams;
  try{
    if(query.has("pending"))return Response.json({count:await pendingCreatives()},{headers});
    const rows=await listPackages();
    const row=rows.find(r=>r.digest===query.get("digest"));
    if(!row)return new Response(null,{status:404});
    if(!query.has("part"))return Response.json(await reviews(row.digest),{headers});
    const part=Number(query.get("part"));
    if(!Number.isInteger(part)||part<0||part>=row.parts)return new Response(null,{status:400});
    return new Response(new Uint8Array(await readPart(row.digest,part)),{headers:{...headers,"Content-Type":"application/octet-stream"}});
  }catch{return new Response(null,{status:503})}
}
export async function POST(request:Request){
  const size=Number(request.headers.get("content-length"));
  if(process.env.VERCEL_ENV!=="production"||!Number.isInteger(size)||size<=0||size>65536||
    request.headers.get("content-type")!=="application/json"||request.headers.get("origin")!==new URL(request.url).origin)
    return new Response(null,{status:403});
  try{return Response.json(await saveReview(await request.json()),{headers})}
  catch{return new Response(null,{status:409})}
}
