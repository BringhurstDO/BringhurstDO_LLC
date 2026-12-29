import {submit,registered} from "@/lib/ops/studio-transfer";
export const maxDuration=60;
export async function POST(request:Request){
  if(process.env.VERCEL_ENV!=="production")return new Response(null,{status:404});
  return submit(request,registered);
}
