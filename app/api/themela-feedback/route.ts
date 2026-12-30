import {checksum,db} from "@/lib/ops/hosted-store";
import {feedbackV2,legacyFeedback,reasons} from "@/lib/ops/studio-feedback";
export const dynamic="force-dynamic";
export async function GET(request:Request){
  const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get("authorization")??"")?.[1];
  if(!token||process.env.VERCEL_ENV!=="production")return new Response(null,{status:401});
  try{
    const sql=db();
    const rows=await sql.query("select 1 from themela_drafts.feedback_reader where token_hash=$1",[checksum(Buffer.from(token))]);
    if(!rows.length)return new Response(null,{status:401});
    const requests=await sql.query(`with latest as (
      select distinct on (package) package,revision,digest from themela_drafts.packages order by package,revision desc
    ), decisions as (
      select distinct on (digest,draft) package as "packageId",revision,digest,draft,version,choice,reason,creative_feedback
      from latest join themela_drafts.review using(digest) order by digest,draft,version desc
    ) select "packageId",revision,digest,draft,version,coalesce(reason,$1) as reason,coalesce(creative_feedback,'') as "creativeFeedback"
      from decisions where choice='Revise' order by digest,draft`,[reasons[0]]);
    const feed=feedbackV2.parse({version:2,brand:"themela-health",requests});
    return Response.json(new URL(request.url).searchParams.get("version")==="2"?feed:legacyFeedback(feed),
      {headers:{"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch{return new Response(null,{status:503})}
}
