import "server-only";
import {createHash,randomUUID} from "node:crypto";
import {configForLinkedInAccount,managerPublishingEnabled,type LinkedInResolvedConfig,type LinkedInAccountConfig} from "./linkedin-config";
import {connectionExpired,decryptAccessToken,loadSocialConnection,saveSocialConnection,deleteSocialConnection} from "./social-connections-db";
import {linkedInScopes} from "./linkedin-scopes";
import type {SocialConnectionRecord} from "./types";

export const organizationUrnPattern=/^urn:li:organization:[1-9]\d*$/;
export const pendingId=(id:string)=>"linkedin-manager-pending-"+id;
export const managerFingerprint=(config:LinkedInResolvedConfig)=>createHash("sha256").update(config.clientId).digest("hex");
export const managerBinding=(r:SocialConnectionRecord)=>createHash("sha256").update(JSON.stringify([r.accountId,r.authorUrn,r.linkedinAppFingerprint,r.linkedinAuthorizationId])).digest("hex");
export const missingManagerScopes=(scopes:string[],account:LinkedInAccountConfig)=>account.scopes.filter(s=>!linkedInScopes(scopes).includes(s));
export type EligiblePage={urn:string;name:string;vanityName:string;role:string};

export function eligibleRoles(elements:unknown):{urn:string;role:string}[]{
  if(!Array.isArray(elements))throw Error("LinkedIn returned an invalid administrator response.");
  const result=new Map<string,string>();
  for(const x of elements){
    if(x&&x.state==="APPROVED"&&organizationUrnPattern.test(String(x.organization))&&
      ["ADMINISTRATOR","CONTENT_ADMIN"].includes(x.role))if(result.get(x.organization)!=="ADMINISTRATOR")result.set(x.organization,x.role);
  }
  return [...result].map(([urn,role])=>({urn,role}));
}

export async function managerGet(config:LinkedInResolvedConfig,token:string,path:string){
  const response=await fetch("https://api.linkedin.com/rest/"+path,{headers:{
    Authorization:"Bearer "+token,"LinkedIn-Version":config.apiVersion,"X-Restli-Protocol-Version":"2.0.0"
  },cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("LinkedIn verification unavailable (HTTP "+response.status+").");
  return response.json();
}

export async function discoverManagerPages(config:LinkedInResolvedConfig,token:string,onlyUrn?:string):Promise<EligiblePage[]>{
  const eligible=new Map<string,string>();
  const count=50;
  for(let start=0;start<500;start+=count){
    const data=await managerGet(config,token,"organizationAcls?q=roleAssignee&state=APPROVED&count="+count+"&start="+start);
    for(const entry of eligibleRoles(data.elements))eligible.set(entry.urn,entry.role);
    if(onlyUrn&&eligible.has(onlyUrn))break;
    if(data.elements.length<count)break;
    if(start===450)throw Error("Too many LinkedIn Pages to verify safely.");
  }
  const selected=[...eligible].filter(([urn])=>!onlyUrn||urn===onlyUrn);
  return Promise.all(selected.map(async ([urn,role])=>{
    const id=urn.split(":").pop()!;
    const org=await managerGet(config,token,"organizations/"+id);
    if(String(org.id)!==id||typeof org.localizedName!=="string"||!org.localizedName.trim())throw Error("LinkedIn Page identity could not be verified.");
    return {urn,role,name:org.localizedName,vanityName:typeof org.vanityName==="string"?org.vanityName:""};
  }));
}

export function validateManagerRecord(config:LinkedInResolvedConfig,account:LinkedInAccountConfig,r:SocialConnectionRecord|null,allowPending=false){
  if(!r || r.accountId!==(allowPending?pendingId(account.accountId):account.accountId)||r.platform!=="LinkedIn"||
    r.authorType!=="organization"||r.linkedinAppFingerprint!==managerFingerprint(config)||
    !r.linkedinAuthorizationId||(allowPending?r.authorUrn!=="pending-selection":!organizationUrnPattern.test(r.authorUrn)))throw Error("Connect and select the exact Company Page using BringhurstDO Manager.");
  if(connectionExpired(r))throw Error("LinkedIn authorization expired; reauthorize the Company Page.");
  const missing=missingManagerScopes(r.scopes,account);
  if(missing.length)throw Error("Missing LinkedIn permissions: "+missing.join(", "));
  return r;
}

export async function verifyManagerConnection(config:LinkedInResolvedConfig,account:LinkedInAccountConfig,requirePublish=true){
  if(requirePublish&&!managerPublishingEnabled())throw Error("Company publishing is disabled: LinkedIn Standard Tier and explicit operator enablement required.");
  const app=configForLinkedInAccount(config,account);
  const r=validateManagerRecord(app,account,await loadSocialConnection("LinkedIn",account.accountId));
  const token=decryptAccessToken(r);
  const page=(await discoverManagerPages(app,token,r.authorUrn))[0];
  if(!page)throw Error("The authenticated member no longer has an approved organic publishing Page role.");
  return {record:r,token,page,config:app,binding:managerBinding(r)};
}

export async function savePendingManager(config:LinkedInResolvedConfig,account:LinkedInAccountConfig,token:{accessToken:string;expiresAt:string;scope:string}){
  const scopes=linkedInScopes([token.scope]);
  const missing=missingManagerScopes(scopes,account);
  if(missing.length)throw Error("LinkedIn did not confirm the required permissions.");
  // Do not store refresh credentials until programmatic refresh is explicitly authorized.
  await saveSocialConnection({platform:"LinkedIn",accountId:pendingId(account.accountId),accountLabel:account.label,
    authorType:"organization",authorUrn:"pending-selection",accessToken:token.accessToken,refreshToken:null,
    refreshTokenExpiresAt:null,expiresAt:token.expiresAt,scopes,linkedinAppFingerprint:managerFingerprint(config),linkedinAuthorizationId:randomUUID()});
}

export async function managerOptions(config:LinkedInResolvedConfig,account:LinkedInAccountConfig){
  const app=configForLinkedInAccount(config,account);
  const r=validateManagerRecord(app,account,await loadSocialConnection("LinkedIn",pendingId(account.accountId)),true);
  // Pending selection expires independently of the access token.
  if(Date.now()-Date.parse(r.connectedAt)>600000)throw Error("Page selection expired. Start authorization again.");
  return {record:r,pages:await discoverManagerPages(app,decryptAccessToken(r)),app};
}

export async function selectManagerPage(config:LinkedInResolvedConfig,account:LinkedInAccountConfig,urn:string){
  if(!organizationUrnPattern.test(urn))throw Error("Invalid Company Page URN.");
  const {record,pages,app}=await managerOptions(config,account);
  const page=pages.find(p=>p.urn===urn);
  if(!page)throw Error("This Page is not eligible for organic publishing.");
  const old=await loadSocialConnection("LinkedIn",account.accountId);
  if(old?.linkedinAppFingerprint&&old.authorUrn!==urn)throw Error("Disconnect the old identity before associating a different Page.");
  await saveSocialConnection({platform:"LinkedIn",accountId:account.accountId,accountLabel:page.name,
    authorType:"organization",authorUrn:page.urn,accessToken:decryptAccessToken(record),refreshToken:null,
    refreshTokenExpiresAt:null,expiresAt:record.expiresAt,scopes:record.scopes,
    linkedinAppFingerprint:managerFingerprint(app),linkedinAuthorizationId:randomUUID()});
  await deleteSocialConnection("LinkedIn",pendingId(account.accountId));
  return page;
}
