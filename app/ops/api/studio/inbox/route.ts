import {compareDraft} from "@/lib/ops/studio-server-check";
import {archive} from "@/lib/ops/studio-drop";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  if(process.env.NODE_ENV!=="development")return new Response(null,{status:404});
  try{
    const digest=new URL(request.url).searchParams.get("digest")??"";
    return new Response(await archive(digest),{headers:{
      "Content-Type":"application/zip","Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"
    }});
  }catch{return new Response(null,{status:404})}
}

export async function POST(request:Request){
  if(process.env.NODE_ENV!=="development")return new Response(null,{status:404});
  const length=Number(request.headers.get("content-length"));
  if(request.headers.get("origin")!==new URL(request.url).origin||
    request.headers.get("content-type")!=="application/json"||
    !Number.isSafeInteger(length)||length<1||length>32768)return new Response(null,{status:403});
  try{
    await compareDraft(await request.json());
    return new Response(null,{status:204});
  }catch{return new Response(null,{status:409})}
}
