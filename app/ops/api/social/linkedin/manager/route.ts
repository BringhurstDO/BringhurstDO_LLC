import {NextRequest,NextResponse} from "next/server";
import {resolveLinkedInConfig,findLinkedInAccount} from "@/lib/ops/linkedin-config";
import {opsRoleFromHeaders} from "@/lib/ops/ops-reviewer";
import {listManagerAttempts,reconcileManagerReceipt} from "@/lib/ops/linkedin-manager-publish";
import {managerOptions,selectManagerPage,verifyManagerConnection} from "@/lib/ops/linkedin-manager";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:NextRequest){
  if(request.headers.get("origin")!==request.nextUrl.origin)return response({error:"Same-origin request required."},403);
  const config=resolveLinkedInConfig(opsRoleFromHeaders(request.headers));
  if(!config.ok)return response({error:config.reason},503);
  let body;try{body=await request.json();}catch{return response({error:"Invalid request."},400);}
  const account=findLinkedInAccount(config.config,typeof body?.accountId==="string"?body.accountId:"");
  if(!account||account.oauthApp!=="manager")return response({error:"Select an explicit Company Page destination."},400);
  try{
    if(body.action==="discover")return response({pages:(await managerOptions(config.config,account)).pages});
    if(body.action==="select"&&body.confirm===true&&typeof body.urn==="string"){
      const page=await selectManagerPage(config.config,account,body.urn);
      return response({page});
    }
    if(body.action==="attempts")return response({attempts:await listManagerAttempts(account.accountId)});
    if(body.action==="reconcile"&&typeof body.attemptId==="string")return response({receipt:await reconcileManagerReceipt(account.accountId,body.attemptId)});
    if(body.action==="test"){
      const verified=await verifyManagerConnection(config.config,account,false);
      return response({page:verified.page,expiresAt:verified.record.expiresAt});
    }
    return response({error:"Unknown action or explicit confirmation missing."},400);
  }catch{return response({error:"Could not verify or associate this Page. Check authorization, eligible roles, existing Page assignments and API limits."},409);}
}
