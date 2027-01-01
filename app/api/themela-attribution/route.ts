import {db} from "@/lib/ops/hosted-store";
import {reportSchema,validSignature,upsertReport} from "@/lib/ops/studio-attribution";

export const runtime="nodejs";
const reply=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
const keyUrl="https://themelahealth.com/.well-known/bringhurstdo-attribution.pem";
export async function POST(request:Request){
 if(process.env.VERCEL_ENV!=="production")return reply(404);
 const stamp=request.headers.get("x-themela-timestamp")??"";
 const signature=request.headers.get("x-themela-signature")??"";
 if(!/^\d{10}$/.test(stamp)||Math.abs(Number(stamp)*1000-Date.now())>300000||!/^[-_a-zA-Z0-9]{86}$/.test(signature))return reply(401);
 const size=Number(request.headers.get("content-length"));
 if(!Number.isInteger(size)||size<1||size>512||request.headers.get("content-type")!=="application/json")return reply(400);
 const body=await request.text();
 if(Buffer.byteLength(body)!==size)return reply(400);
 const parsed=reportSchema.safeParse((()=>{try{return JSON.parse(body)}catch{return null}})());
 if(!parsed.success)return reply(400);
 try{
   const key=await fetch(keyUrl,{redirect:"error",next:{revalidate:300},signal:AbortSignal.timeout(5000)});
   if(!key.ok)return reply(503);
   const pem=await key.text();
   if(pem.length>256||!pem.startsWith("-----BEGIN PUBLIC KEY-----"))return reply(503);
   if(!validSignature(body,stamp,signature,pem))return reply(401);
   const {post,visits,pilotSignups}=parsed.data;
   const rows=await db().query(upsertReport,[post,visits,pilotSignups]);
   return reply(rows.length===1?204:409);
 }catch{return reply(503)}
}
