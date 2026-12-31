import {NextRequest,NextResponse} from "next/server";
import {authorizeManagerDraft} from "@/lib/ops/linkedin-manager-publish";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:NextRequest){
  if(request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Same-origin request required."},403);
  try{
    const b=await request.json();
    if(b.confirmSchedule!==true||![b.contentPackageId,b.platformDraftId,b.accountId,b.expectedSnapshot,b.expectedBinding].every(x=>typeof x==="string"&&x.length>0))
      return reply({error:"Explicit scheduling authorization required."},400);
    await authorizeManagerDraft(b.contentPackageId,b.platformDraftId,b.accountId,b.expectedSnapshot,b.expectedBinding);
    return reply({authorized:true});
  }catch{return reply({error:"Company scheduling authorization failed. Verify saved draft, future time, exact media, Page access and production tier."},409);}
}
