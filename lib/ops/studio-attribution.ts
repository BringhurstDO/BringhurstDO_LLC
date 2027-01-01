import {createPublicKey,verify} from "node:crypto";
import {z} from "zod";

const total=z.number().int().nonnegative().max(2147483647);
export const reportSchema=z.object({
 version:z.literal(1),post:z.string().regex(/^[a-f0-9]{24}$/),
 visits:total,pilotSignups:total
}).strict();
export type Report=z.infer<typeof reportSchema>;
export function validSignature(body:string,stamp:string,signature:string,pem:string,now=Date.now()){
 if(!/^\d{10}$/.test(stamp)||Math.abs(Number(stamp)*1000-now)>300000||!/^[-_a-zA-Z0-9]{86}$/.test(signature))return false;
 const key=createPublicKey(pem);
 return key.asymmetricKeyType==="ed25519"&&verify(null,Buffer.from("themela-attribution-v1."+stamp+"."+body),key,Buffer.from(signature,"base64url"));
}

// A retry replaces cumulative totals only if neither count decreases.
export const upsertReport=`insert into themela_drafts.web_totals as t(delivery_token,visits,signups,reported_at)
 select token,$2::int,$3::int,now() from themela_drafts.delivery
 where state='Published' and left(encode(sha256(convert_to(digest||':'||draft,'UTF8')),'hex'),24)=$1
 on conflict(delivery_token) do update set visits=excluded.visits,signups=excluded.signups,reported_at=now()
 where t.visits<=excluded.visits and t.signups<=excluded.signups
 returning 1`;
