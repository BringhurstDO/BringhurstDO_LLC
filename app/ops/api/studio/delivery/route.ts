import {slotSchema,slotsSchema} from "@/lib/ops/studio-delivery";
import {z} from "zod";
import {calendar,offers,schedule,reschedule} from "@/lib/ops/studio-delivery-store";
import {db,hex} from "@/lib/ops/hosted-store";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 if(process.env.VERCEL_ENV!=="production")return new Response(null,{status:404});
 const digest=new URL(request.url).searchParams.get("digest");
 try{return Response.json(digest?await offers(hex.parse(digest),false,slotsSchema.parse(JSON.parse(new URL(request.url).searchParams.get("slots")??"[]"))):await calendar(),{headers})}
 catch{return new Response(null,{status:409})}
}
const action=z.discriminatedUnion("action",[
 z.object({action:z.literal("schedule-and-publish"),digest:hex,slots:slotsSchema.default([]),tokens:z.array(hex).min(1).max(15)}).strict(),
 slotSchema.pick({date:true,time:true}).extend({action:z.literal("reschedule"),token:hex}).strict(),
 z.object({action:z.literal("cancel"),token:hex}).strict()
]);
export async function POST(request:Request){
 const size=Number(request.headers.get("content-length"));
 if(process.env.VERCEL_ENV!=="production"||request.headers.get("origin")!==new URL(request.url).origin||
   request.headers.get("content-type")!=="application/json"||size<=0||size>4096||!Number.isInteger(size))
   return new Response(null,{status:403});
 try{
   const body=action.parse(await request.json());
   if(body.action==="schedule-and-publish")await schedule(body.digest,body.tokens,body.slots);
   else if(body.action==="reschedule"){
    const issue=await reschedule(body.token,body.date,body.time);
    if(issue)return Response.json({issue},{status:409,headers});
   }
   else{
    const rows=await db().query("update themela_drafts.delivery set state='Cancelled',updated=now() where token=$1 and state='Scheduled' returning token",[body.token]);
    if(!rows.length)throw Error();
   }
   return Response.json(await calendar(),{headers});
 }catch{return new Response(null,{status:409})}
}
