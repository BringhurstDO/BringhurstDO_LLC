import {z} from "zod";
import {db,hex} from "@/lib/ops/hosted-store";
import {holdBatch,previewBatch,receipts} from "@/lib/ops/studio-held-store";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
  if(process.env.VERCEL_ENV!=="production")return new Response(null,{status:404});
  const digest=new URL(request.url).searchParams.get("digest");
  try{return Response.json(digest?await previewBatch(hex.parse(digest)):await receipts(),{headers})}
  catch{return new Response(null,{status:409})}
}
const action=z.discriminatedUnion("action",[
  z.object({action:z.literal("hold"),digest:hex,approval:hex}).strict(),
  z.object({action:z.literal("withdraw"),approval:hex}).strict()
]);
export async function POST(request:Request){
  if(process.env.VERCEL_ENV!=="production"||request.headers.get("origin")!==new URL(request.url).origin||
    request.headers.get("content-type")!=="application/json"||!(Number(request.headers.get("content-length"))>0&&Number(request.headers.get("content-length"))<1024))
    return new Response(null,{status:403});
  try{
    const body=action.parse(await request.json());
    if(body.action==="hold")await holdBatch(body.digest,body.approval);
    else await db().query("update themela_drafts.held set withdrawn=now() where approval=$1 and withdrawn is null",[body.approval]);
    return Response.json(await receipts(),{headers});
  }catch{return new Response(null,{status:409})}
}
