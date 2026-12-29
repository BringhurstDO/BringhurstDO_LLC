import {decisions} from "@/lib/ops/studio-decisions";

export const dynamic="force-dynamic";
// /ops middleware authenticates the single configured operator before this route.
export async function POST(request:Request){
  if(process.env.NODE_ENV!=="development")return new Response(null,{status:404});
  const operator=process.env.OPS_BASIC_AUTH_USERNAME?.trim();
  const length=Number(request.headers.get("content-length"));
  if(!operator||request.headers.get("origin")!==new URL(request.url).origin||
    request.headers.get("content-type")!=="application/json"||!Number.isSafeInteger(length)||length<1||length>65536)
    return new Response(null,{status:403});
  try{
    const input=await request.json();
    return Response.json(await decisions(input,input.action?operator:undefined),{headers:{"Cache-Control":"private, no-store"}});
  }catch{return new Response(null,{status:409})}
}
