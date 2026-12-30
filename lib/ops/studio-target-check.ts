import {createHash} from "node:crypto";
import "server-only";
import {loadSocialConnection,decryptAccessToken} from "./social-connections-db";
import {resolveLinkedInConfig} from "./linkedin-config";
import {resolveAuthorUrn} from "./linkedin-client";
import {META_GRAPH_URL} from "./meta-client";
import {resolveMetaConfig} from "./meta-config";
import {resolveXConfig} from "./x-config";
import {resolveAuthorIdentity} from "./x-client";
import {resolveFive} from "./studio-five";
import {opsDashboardData} from "./mock-data";

export async function checkDestinations(){
 const mappings=resolveFive(opsDashboardData.publicationTargets,opsDashboardData.accountRegistry);
 const checks=[
  ["brand-linkedin","LinkedIn","account-syncsoap-linkedin","w_organization_social"],
  ["personal-linkedin","LinkedIn","account-founder-linkedin","w_member_social"],
  ["facebook","Meta","account-syncsoap-facebook","pages_manage_posts"],
  ["instagram","Meta","account-syncsoap-instagram","instagram_content_publish"],
  ["x","X","account-syncsoap-x","tweet.write"]
 ] as const;
 return Promise.all(checks.map(async ([intent,platform,id,scope])=>{
  const report=(status:string,binding="")=>({intent,status,binding});
  if(!mappings.find(m=>m.intent===intent)?.name)return report("Ambiguous mapping");
  try{
    const r=await loadSocialConnection(platform,id);
    if(!r)return report("No stored connection");
    if(r.accountId!==id||r.platform!==platform)return report("Identity mismatch");
    if(!(Date.parse(r.expiresAt)>Date.now()+300000))return report("Expired or expiry unavailable");
    const permission=r.scopes.includes(scope)?"Posting scope on file":"Posting scope unconfirmed";
    const identity=(match:boolean)=>report((match?"Provider ID matches stored ID":"Provider ID mismatch")+" · "+permission,match&&r.scopes.includes(scope)&&r.authorUrn?createHash("sha256").update(JSON.stringify([id,r.authorUrn])).digest("hex"):"");
    if(platform==="LinkedIn"){
      const c=resolveLinkedInConfig();
      const accounts=c.ok?c.config.accounts.filter(a=>a.accountId===id):[];
      if(accounts.length!==1)return report("Configuration unavailable");
      if(intent==="brand-linkedin"&&r.authorType==="organization"&&accounts[0].authorType==="organization"&&accounts[0].organizationUrn===r.authorUrn)return identity(true);
      if(intent==="brand-linkedin")return report("Check organization administrator rights · "+permission);
      if(accounts[0].authorType!=="member"||r.authorType!=="member")return report("Personal profile mismatch");
      return identity((await resolveAuthorUrn(accounts[0],decryptAccessToken(r))).authorUrn===r.authorUrn);
    }
    if(platform==="Meta"){
      const c=resolveMetaConfig();
      const accounts=c.ok?c.config.accounts.filter(a=>a.accountId===id):[];
      const expected=intent==="instagram"?accounts[0]?.instagramBusinessAccountId:accounts[0]?.pageId;
      if(accounts.length!==1||!expected||r.authorUrn!==expected||!/^\d+$/.test(expected))return report("Check configured page or business profile");
      const response=await fetch(META_GRAPH_URL+"/"+expected+"?fields=id,name",{headers:{Authorization:"Bearer "+decryptAccessToken(r)},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(!response.ok)return report("Provider verification unavailable");
      const data=await response.json();
      if(!/themela/i.test(data.name??""))return report("Check legacy profile branding · "+permission);
      return identity(data.id===expected);
    }
    const c=resolveXConfig();
    const accounts=c.ok?c.config.accounts.filter(a=>a.accountId===id):[];
    if(accounts.length!==1)return report("Check X configuration");
    return identity((await resolveAuthorIdentity(accounts[0],decryptAccessToken(r))).authorUrn===r.authorUrn);
  }catch{return report("Provider verification unavailable")}
 }));
}
