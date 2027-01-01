import {refreshStudio} from "@/lib/ops/studio-metrics";
export const maxDuration=120;
export async function POST(request:Request){
 if(process.env.VERCEL_ENV!=="production"||request.headers.get("origin")!==new URL(request.url).origin||
   request.headers.get("x-studio-action")!=="refresh-metrics")return new Response(null,{status:403});
 const result=await Promise.all((["meta","x"] as const).map(p=>refreshStudio(p).catch(()=>({
   updatedCount:0,candidateCount:0,errors:[p+" refresh unavailable."]
 }))));
 return Response.json(result,{headers:{"Cache-Control":"no-store"}});
}
