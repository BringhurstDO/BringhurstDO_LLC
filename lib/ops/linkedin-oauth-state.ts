import "server-only";
import {createHmac,randomBytes,timingSafeEqual} from "node:crypto";
export const LINKEDIN_OAUTH_STATE_COOKIE="ops_li_oauth_state";
export const LINKEDIN_OAUTH_ACCOUNT_COOKIE="ops_li_oauth_account";
export const LINKEDIN_OAUTH_STATE_MAX_AGE_SECONDS=600;
function stateSecret(){
  const secret=process.env.OPS_SOCIAL_TOKEN_SECRET?.trim();
  if(!secret)throw Error("LinkedIn OAuth state secret not configured.");
  return secret;
}
function sign(payload:string,binding:string){return createHmac("sha256",stateSecret()).update(JSON.stringify([payload,binding])).digest("hex");}
export function createOAuthState(binding:string,now=Date.now()){
  const payload=now+"."+randomBytes(24).toString("hex");
  return payload+"."+sign(payload,binding);
}
function equal(a:string,b:string){const l=Buffer.from(a),r=Buffer.from(b);return l.length===r.length&&timingSafeEqual(l,r);}
export function verifyOAuthState(query:string|null,cookie:string|null,binding:string,now=Date.now()){
  if(!query||!cookie||!equal(query,cookie))return false;
  const parts=query.split(".");
  if(parts.length!==3||!/^\d{13}$/.test(parts[0])||!/^[a-f0-9]{48}$/.test(parts[1])||!/^[a-f0-9]{64}$/.test(parts[2]))return false;
  const created=Number(parts[0]);
  return created<=now&&now-created<=LINKEDIN_OAUTH_STATE_MAX_AGE_SECONDS*1000&&equal(parts[2],sign(parts.slice(0,2).join("."),binding));
}
export function oauthBinding(accountId:string,clientId:string,redirectUri:string){
  return JSON.stringify([accountId,clientId,redirectUri]);
}
