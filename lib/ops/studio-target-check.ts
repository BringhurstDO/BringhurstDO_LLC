import {createHash} from "node:crypto";
import "server-only";
import {loadSocialConnection,decryptAccessToken} from "./social-connections-db";
import {verifyManagerConnection} from "./linkedin-manager";
import {resolveLinkedInConfig} from "./linkedin-config";
import {resolveAuthorUrn} from "./linkedin-client";
import {META_GRAPH_URL} from "./meta-client";
import {verifyStudioMeta} from "./studio-meta";
import {findLinkedFacebookPageAccount,resolveMetaConfig} from "./meta-config";
import {getReadyXConnection} from "./x-connection";
import {resolveXConfig} from "./x-config";
import {resolveAuthorIdentity} from "./x-client";
import {resolveFive} from "./studio-five";
import {opsDashboardData} from "./mock-data";

export async function checkDestinations(renewX=false){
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
    if(platform==="Meta"){
      const c=resolveMetaConfig();
      if(!c.ok)return report("Meta configuration unavailable");
      const accounts=c.config.accounts.filter(a=>a.accountId===id);
      const account=accounts[0];
      if(accounts.length!==1||account.kind!==(intent==="instagram"?"instagram_business":"facebook_page"))
        return report("Check configured Meta destination");
      const page=intent==="instagram"?findLinkedFacebookPageAccount(c.config,account):account;
      if(!page?.pageId||page.accountId!=="account-syncsoap-facebook"||!/^\d+$/.test(page.pageId)||
        c.config.accounts.filter(a=>a.kind==="facebook_page"&&a.pageId===page.pageId).length!==1)
        return report("Check linked Facebook Page configuration");
      const stored=await loadSocialConnection("Meta",page.accountId);
      if(!stored)return report("Connect the linked Facebook Page");
      if(stored.platform!=="Meta"||stored.accountId!==page.accountId||stored.authorUrn!==page.pageId)
        return report("Facebook Page identity mismatch");
      if(!(Date.parse(stored.expiresAt)>Date.now()+300000))return report("Facebook Page connection expired or expiry unavailable");
      const url=new URL(META_GRAPH_URL+"/"+page.pageId);
      url.searchParams.set("fields",intent==="instagram"?"id,instagram_business_account{id,username}":"id,name");
      const response=await fetch(url,{headers:{Authorization:"Bearer "+decryptAccessToken(stored)},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(!response.ok)return report("Could not verify "+(intent==="instagram"?"the linked Instagram profile":"the Facebook Page")+" with Meta");
      return {intent,...verifyStudioMeta(account,page,stored.authorUrn,stored.scopes,await response.json())};
    }
    const r=await loadSocialConnection(platform,id);
    if(!r)return report("No stored connection");
    if(r.accountId!==id||r.platform!==platform)return report("Identity mismatch");
    const expired=!(Date.parse(r.expiresAt)>Date.now()+300000);
    if(expired&&platform!=="X")return report("Expired or expiry unavailable");
    const permission=r.scopes.includes(scope)?"Posting scope on file":"Posting scope unconfirmed";
    const identity=(match:boolean)=>report((match?"Provider ID matches stored ID":"Provider ID mismatch")+" · "+permission,match&&r.scopes.includes(scope)&&r.authorUrn?createHash("sha256").update(JSON.stringify([id,r.authorUrn])).digest("hex"):"");
    if(platform==="LinkedIn"){
      const c=resolveLinkedInConfig();
      const accounts=c.ok?c.config.accounts.filter(a=>a.accountId===id):[];
      if(accounts.length!==1)return report("Configuration unavailable");
      if(intent==="brand-linkedin"&&accounts[0].oauthApp==="manager"&&c.ok){
        let verified;
        try{verified=await verifyManagerConnection(c.config,accounts[0]);}catch(error){return report(error instanceof Error?error.message:"Company Page verification unavailable");}
        if(verified.page.role!=="ADMINISTRATOR")return report("Studio media requires approved Company Page administrator permissions.");
        return {intent,status:"Verified Company Page and organic publishing role",binding:verified.binding,label:verified.page.name};
      }
      if(intent==="brand-linkedin")return report("Check organization administrator rights · "+permission);
      if(accounts[0].authorType!=="member"||r.authorType!=="member")return report("Personal profile mismatch");
      return identity((await resolveAuthorUrn(accounts[0],decryptAccessToken(r))).authorUrn===r.authorUrn);
    }
    const c=resolveXConfig();
    const accounts=c.ok?c.config.accounts.filter(a=>a.accountId===id):[];
    if(!c.ok||accounts.length!==1)return report("Check X configuration");
    if(!r.scopes.includes("media.write")||!r.scopes.includes(scope))return report("Reconnect X for media and posting permissions");
    if(!/^urn:x:user:[0-9]+$/.test(r.authorUrn))return report("Verify X identity");
    if(expired){
      if(!r.refreshTokenCipher||!r.scopes.includes("offline.access"))return report("Reconnect X to renew publishing access");
      // A preview never rotates credentials. Verify the renewed identity on send and dispatch.
      if(!renewX)return {...identity(true),status:"Stored X connection - renewal and identity check required on send"};
      const ready=await getReadyXConnection(c.config,accounts[0]);
      if(!ready.ok)return report("Reconnect X - access renewal failed");
      return identity(ready.value.authorUrn===r.authorUrn&&
        (await resolveAuthorIdentity(accounts[0],ready.value.accessToken)).authorUrn===r.authorUrn);
    }
    return identity((await resolveAuthorIdentity(accounts[0],decryptAccessToken(r))).authorUrn===r.authorUrn);
  }catch{return report("Provider verification unavailable")}
 }));
}
