import {checkDestinations} from "@/lib/ops/studio-target-check";
export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin||request.headers.get("x-review")!=="identity")
    return new Response(null,{status:403});
  return Response.json(await checkDestinations(),{headers:{"Cache-Control":"no-store"}});
}
