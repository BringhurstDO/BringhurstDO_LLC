import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createOpsAuthSessionValue} from "../lib/ops/ops-auth-session";
import {NextRequest} from "next/server";
import {neonConfig} from "@neondatabase/serverless";
import {resolveLinkedInConfig,configForLinkedInAccount,findLinkedInAccount,managerPublishingEnabled,MANAGER_ACCOUNTS} from "../lib/ops/linkedin-config";
import {createOAuthState,verifyOAuthState,oauthBinding} from "../lib/ops/linkedin-oauth-state";
import {discoverManagerPages,eligibleRoles,managerBinding,managerFingerprint,validateManagerRecord,missingManagerScopes} from "../lib/ops/linkedin-manager";
import {exchangeCodeForToken,publishLinkedInPost,resolveAuthorUrn,uploadLinkedInDocument,uploadLinkedInImage,uploadLinkedInVideo} from "../lib/ops/linkedin-client";
import {draftFingerprint,reserveManagerAttempt,finishManagerAttempt,targetMatches,validateCompanyMedia,validateManagerPublication} from "../lib/ops/linkedin-manager-publish";
import {GET as callback} from "../app/ops/api/social/linkedin/callback/route";
import {POST as authorize} from "../app/ops/api/social/linkedin/authorize/route";
import {POST as manualPublish} from "../app/ops/api/social/linkedin/publish/route";
import {publishLinkedInDraft} from "../lib/ops/linkedin-publish-service";
import {opsDashboardData} from "../lib/ops/mock-data";
import type {PlatformDraft,SocialConnectionRecord} from "../lib/ops/types";

async function run(){
  // Only synthetic configuration, absolutely no outbound calls.
  Object.assign(process.env,{OPS_LINKEDIN_ENABLED:"true",OPS_STORAGE_MODE:"database",DATABASE_URL:"postgresql://mock:mock@mock.invalid/mock",
    OPS_SOCIAL_TOKEN_SECRET:"synthetic-secret-for-test-only",LINKEDIN_CLIENT_ID:"personal-mock",
    LINKEDIN_CLIENT_SECRET:"personal-mock-secret",LINKEDIN_REDIRECT_URI:"https://localhost:3002/ops/api/social/linkedin/callback",
    LINKEDIN_ACCOUNTS:JSON.stringify([{accountId:"account-founder-linkedin",authorType:"member",label:"Founder"},
      {accountId:"account-syncsoap-linkedin",authorType:"organization",organizationUrn:"urn:li:organization:999"}]),
    OPS_LINKEDIN_MANAGER_ENABLED:"true",LINKEDIN_MANAGER_CLIENT_ID:"manager-mock",LINKEDIN_MANAGER_CLIENT_SECRET:"manager-mock-secret",
    LINKEDIN_MANAGER_REDIRECT_URI:"https://localhost:3002/ops/api/social/linkedin/callback",LINKEDIN_MANAGER_ACCESS_TIER:"development",
    OPS_LINKEDIN_MANAGER_PUBLISH_ENABLED:"true"});
  const status=resolveLinkedInConfig();assert.ok(status.ok);
  assert.equal(status.config.accounts.length,4);
  const company=findLinkedInAccount(status.config,"account-syncsoap-linkedin")!,personal=findLinkedInAccount(status.config,"account-founder-linkedin")!;
  const app=configForLinkedInAccount(status.config,company);
  assert.equal(app.clientId,"manager-mock");
  assert.equal(configForLinkedInAccount(status.config,personal).clientId,"personal-mock");
  assert.deepEqual(personal.scopes,["w_member_social","openid","profile"]);
  assert.deepEqual(company.scopes,["w_organization_social","r_organization_social","rw_organization_admin"]);
  assert.equal(managerPublishingEnabled(),false);
  assert.equal(MANAGER_ACCOUNTS.length,3);
  assert.equal(findLinkedInAccount(status.config,"unknown"),null);
  const binding=oauthBinding(company.accountId,app.clientId,app.redirectUri);
  const now=Date.now(),state=createOAuthState(binding,now);
  assert.equal(verifyOAuthState(state,state,binding,now),true);
  for(const b of [oauthBinding(personal.accountId,app.clientId,app.redirectUri),oauthBinding(company.accountId,"wrong-app",app.redirectUri),binding+"!"])
    assert.equal(verifyOAuthState(state,state,b,now),false);
  assert.equal(verifyOAuthState(state,state,binding,now+601000),false);
  assert.equal(verifyOAuthState(state,state+"x",binding,now),false);
  assert.equal(verifyOAuthState(state+".x",state+".x",binding,now),false);
  const connected:SocialConnectionRecord={id:"mock",accountId:company.accountId,accountLabel:"Themela",platform:"LinkedIn",authorType:"organization",
    authorUrn:"urn:li:organization:123",accessTokenCipher:"mock",refreshTokenCipher:null,refreshTokenExpiresAt:null,
    scopes:company.scopes,connectedAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString(),expiresAt:new Date(now+5184000000).toISOString(),
    sourceBoundary:"test",linkedinAppFingerprint:managerFingerprint(app),linkedinAuthorizationId:"test-a"};
  assert.equal(validateManagerRecord(app,company,connected),connected);
  assert.throws(()=>validateManagerRecord(app,company,{...connected,authorUrn:"urn:li:person:123"}));
  assert.throws(()=>validateManagerRecord(app,company,{...connected,accountId:personal.accountId}));
  assert.throws(()=>validateManagerRecord(app,company,{...connected,linkedinAppFingerprint:"personal"}));
  assert.throws(()=>validateManagerRecord(app,company,{...connected,expiresAt:new Date(now-1).toISOString()}));
  assert.throws(()=>validateManagerRecord(app,company,{...connected,scopes:["w_organization_social"]}));
  assert.deepEqual(missingManagerScopes(["w_organization_social,r_organization_social rw_organization_admin"],company),[]);
  assert.notEqual(managerBinding(connected),managerBinding({...connected,authorUrn:"urn:li:organization:124"}));
  assert.notEqual(managerBinding(connected),managerBinding({...connected,linkedinAuthorizationId:"test-b"}));
  const roleRows=[
    {organization:"urn:li:organization:123",role:"CONTENT_ADMIN",state:"APPROVED"},
    {organization:"urn:li:organization:124",role:"DIRECT_SPONSORED_CONTENT_POSTER",state:"APPROVED"},
    {organization:"urn:li:organization:125",role:"ADMINISTRATOR",state:"REQUESTED"},
    {organization:"urn:li:person:123",role:"ADMINISTRATOR",state:"APPROVED"}];
  assert.deepEqual(eligibleRoles(roleRows),[{urn:"urn:li:organization:123",role:"CONTENT_ADMIN"}]);
  let posts=0,tokenCalls=0;const payloads:Record<string,unknown>[]=[];
  globalThis.fetch=async(input,init)=>{
    const url=String(input);const method=init?.method??"GET";
    if(url.includes("/organizationAcls?"))return Response.json({elements:roleRows});
    if(url.endsWith("/organizations/123"))return Response.json({id:123,localizedName:"Themela Health",vanityName:"themela-health"});
    if(url.endsWith("/userinfo"))return Response.json({sub:"person-mock",name:"Founder"});
    if(url.endsWith("/accessToken")){tokenCalls++;assert.match(String(init?.body),/client_id=manager-mock/);return Response.json({access_token:"synthetic-token",expires_in:5184000,scope:company.scopes.join(" ")});}
    if(url.includes("/images?action=initializeUpload"))return Response.json({value:{image:"urn:li:image:mock",uploadUrl:"https://www.linkedin.com/mock-upload"}});
    if(url.includes("/documents?action=initializeUpload"))return Response.json({value:{document:"urn:li:document:mock",uploadUrl:"https://www.linkedin.com/mock-upload"}});
    if(url.includes("/videos?action=initializeUpload"))return Response.json({value:{video:"urn:li:video:mock",uploadToken:"mock",uploadInstructions:[{firstByte:0,lastByte:15,uploadUrl:"https://www.linkedin.com/mock-upload"}]}});
    if(url.includes("/videos?action=finalizeUpload"))return new Response(null,{status:200});
    if(url.endsWith("/mock-upload")&&method==="PUT")return new Response(null,{status:200,headers:{etag:"mock-etag"}});
    if(url.includes("/images/")||url.includes("/videos/")||url.includes("/documents/"))return Response.json({status:"AVAILABLE"});
    if(url.endsWith("/rest/posts")&&method==="POST"){posts++;payloads.push(JSON.parse(String(init?.body)));return new Response(null,{status:201,headers:{"x-restli-id":"urn:li:share:123"}});}
    throw Error("Unexpected mock request");
  };
  // Mock database query transport; verify durable idempotency conflict behavior.
  let studioItem:Record<string,unknown>|undefined;
  const attempts=new Set<string>();
  const connections=new Map<string,SocialConnectionRecord>();
  neonConfig.fetchFunction=async(_url: RequestInfo | URL,init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body));
    const query=body.query as string,params=body.params as string[];
    let rows:string[][]=[],fields:{name:string;dataTypeID:number}[]=[];
    if(query.includes("insert into ops_linkedin_manager_attempts")){
      const key=params.slice(0,2).join("|");fields=[{name:"attempt_id",dataTypeID:25}];
      if(!attempts.has(key)){attempts.add(key);rows=[[params[4]]];}
    }else if(query.includes("insert into ops_social_connections")){
      const record=JSON.parse(params[7]) as SocialConnectionRecord;
      assert.ok(record.accessTokenCipher&&!record.accessTokenCipher.includes("synthetic-token"));
      connections.set(record.id,record);fields=[{name:"id",dataTypeID:25}];rows=[[record.id]];
    }else if(query.includes("select data from ops_social_connections")){
      fields=[{name:"data",dataTypeID:3802}];const r=connections.get(params[0]);if(r)rows=[[JSON.stringify(r)]];
    }else if(query.includes("delete from ops_social_connections"))connections.delete(params[0]);
    else if(query.includes("select j.item from themela_drafts.delivery")){fields=[{name:"item",dataTypeID:3802}];if(studioItem)rows=[[JSON.stringify(studioItem)]];}
    else if(query.includes("insert into ops_social_publish_log")){ /* metadata-only audit mock */ }
    else if(!query.includes("update ops_linkedin_manager_attempts"))throw Error("Unexpected mock SQL");
    return Response.json({rows,fields,rowCount:rows.length,command:"MOCK"});
  };
  const bad=await callback(new NextRequest(app.redirectUri+"?code=mock&state="+state,{headers:{cookie:`ops_li_oauth_state=${state}; ops_li_oauth_account=${personal.accountId}`}}));
  assert.match(bad.headers.get("location")??"",/state\+validation\+failed/);
  assert.equal(tokenCalls,0);
  const session=await createOpsAuthSessionValue();
  const success=await callback(new NextRequest(app.redirectUri+"?code=mock&state="+state,{headers:{cookie:`ops_li_oauth_state=${state}; ops_li_oauth_account=${company.accountId}; ops_auth_session=${session}`}}));
  assert.match(success.headers.get("location")??"",/linkedin=select-page/);
  assert.equal(tokenCalls,1);
  const {POST:manage}=await import("../app/ops/api/social/linkedin/manager/route");
  const req=(action:string,extra:object={})=>new NextRequest("https://localhost:3002/ops/api/social/linkedin/manager",{method:"POST",headers:{origin:"https://localhost:3002"},body:JSON.stringify({accountId:company.accountId,action,...extra})});
  const discovered=await manage(req("discover"));assert.equal(discovered.status,200);
  const pageData=await discovered.json();assert.equal(pageData.pages[0].urn,"urn:li:organization:123");
  assert.equal((await manage(req("select",{urn:"urn:li:organization:124",confirm:true}))).status,409);
  assert.equal((await manage(req("select",{urn:"urn:li:organization:123",confirm:false}))).status,400);
  const selected=await manage(req("select",{urn:"urn:li:organization:123",confirm:true}));assert.equal(selected.status,200);
  assert.equal((await manage(req("test"))).status,200);
  assert.equal((await manage(req("discover"))).status,409);
  const pages=await discoverManagerPages(app,"synthetic-token");
  assert.equal(pages[0].name,"Themela Health");
  assert.equal(pages.length,1);
  assert.equal((await discoverManagerPages(app,"synthetic-token","urn:li:organization:124")).length,0);
  assert.equal((await exchangeCodeForToken(app,"mock-code")).scope,company.scopes.join(" "));
  assert.equal((await resolveAuthorUrn(personal,"mock-token")).authorUrn,"urn:li:person:person-mock");
  const companyTarget=opsDashboardData.publicationTargets.find(t=>t.accountId===company.accountId&&t.platform==="LinkedIn")!;
  assert.ok(targetMatches(company.accountId,companyTarget.id));
  assert.equal(targetMatches(personal.accountId,companyTarget.id),false);
  const input={accountId:company.accountId,contentPackageId:"test",platformDraftId:"test",publicationTargetId:companyTarget.id,body:"Test only",trigger:"manual" as const};
  await assert.rejects(validateManagerPublication(input,connected),/explicitly scheduled/);
  const blocked=await publishLinkedInDraft(input);assert.equal(blocked.ok,false);assert.equal(posts,0);
  const requestBody={...input,confirmApproved:true};
  const manual=await manualPublish(new NextRequest("https://localhost:3002/ops/api/social/linkedin/publish",{method:"POST",body:JSON.stringify(requestBody)}));
  assert.equal(manual.status,409);assert.equal(posts,0);
  assert.equal((await authorize(new NextRequest("https://localhost:3002/ops/api/social/linkedin/authorize",{method:"POST",body:"{}"}))).status,403);
  assert.equal((await authorize(new NextRequest("https://localhost:3002/ops/api/social/linkedin/authorize",{method:"POST",headers:{origin:"https://localhost:3002"},body:"{}"}))).status,400);
  const fakeDraft={id:"test",body:"A",media:{mediaType:"none"}} as PlatformDraft;
  assert.notEqual(draftFingerprint(fakeDraft,managerBinding(connected),"hash1"),draftFingerprint({...fakeDraft,body:"B"},managerBinding(connected),"hash1"));
  assert.notEqual(draftFingerprint(fakeDraft,managerBinding(connected),"hash1"),draftFingerprint(fakeDraft,managerBinding(connected),"hash2"));
  const png={bytes:new Uint8Array([137,80,78,71,13,10,26,10,0]),contentType:"image/png",altText:"Diagram"};
  const pdf={bytes:Buffer.from("%PDF-1.4 mock"),contentType:"application/pdf",title:"Reviewed PDF"};
  const video={bytes:Buffer.from("0000ftyp00000000"),contentType:"video/mp4"};
  assert.equal(validateCompanyMedia(png),"image");assert.equal(validateCompanyMedia(pdf),"document");assert.equal(validateCompanyMedia(video),"video");
  assert.throws(()=>validateCompanyMedia({...png,contentType:"image/webp"}));
  assert.throws(()=>validateCompanyMedia({...pdf,title:undefined}));
  const upload={config:app,accessToken:"mock",authorUrn:connected.authorUrn};
  assert.equal(await uploadLinkedInImage({...upload,...png}),"urn:li:image:mock");
  assert.equal(await uploadLinkedInDocument({...upload,bytes:pdf.bytes}),"urn:li:document:mock");
  assert.equal(await uploadLinkedInVideo({...upload,...video}),"urn:li:video:mock");
  const pub={...upload,commentary:"Mock caption"};
  await publishLinkedInPost(pub);
  await publishLinkedInPost({...pub,mediaUrn:"urn:li:image:mock",altText:"Diagram"});
  await publishLinkedInPost({...pub,images:[{id:"urn:li:image:one",altText:"First"},{id:"urn:li:image:two",altText:"Second"}]});
  await publishLinkedInPost({...pub,mediaUrn:"urn:li:video:mock"});
  await publishLinkedInPost({...pub,mediaUrn:"urn:li:document:mock",documentTitle:"Reviewed PDF"});
  await publishLinkedInPost({...pub,config:status.config,authorUrn:"urn:li:person:person-mock"});
  assert.equal(posts,6);assert.equal(payloads[0].author,connected.authorUrn);
  assert.deepEqual(payloads[1].content,{media:{id:"urn:li:image:mock",altText:"Diagram"}});
  assert.deepEqual(payloads[2].content,{multiImage:{images:[{id:"urn:li:image:one",altText:"First"},{id:"urn:li:image:two",altText:"Second"}]}});
  assert.deepEqual(payloads[4].content,{media:{id:"urn:li:document:mock",title:"Reviewed PDF"}});
  assert.equal(payloads[5].author,"urn:li:person:person-mock");
  // Full scheduled Studio -> service -> company Posts integration with synthetic
  // approved claim and verified Manager record. No real provider or DB calls.
  roleRows[0].role="ADMINISTRATOR";
  process.env.LINKEDIN_MANAGER_ACCESS_TIER="standard";
  const r=[...connections.values()].find(v=>v.accountId===company.accountId)!;
  const token="mock-delivery-token",digest="d".repeat(64);
  studioItem={token,digest,packageId:"mock-studio-package",draft:"mock--brand-linkedin",
    intent:"brand-linkedin",accountId:company.accountId,target:companyTarget.id,
    body:"Mock approved Studio caption.",alt:png.altText,when:new Date(Date.now()-1000).toISOString(),
    binding:managerBinding(r),mediaHash:createHash("sha256").update(png.bytes).digest("hex")};
  const scheduled={accountId:company.accountId,contentPackageId:"studio-"+digest,
    platformDraftId:"studio-"+token,publicationTargetId:companyTarget.id,
    trigger:"autopublish" as const,body:String(studioItem.body),studioDeliveryToken:token,companyMedia:png};
  const wrong=await publishLinkedInDraft({...scheduled,body:"Changed caption."});assert.equal(wrong.ok,false);assert.equal(posts,6);
  const result=await publishLinkedInDraft(scheduled);assert.equal(result.ok,true);assert.equal(posts,7);
  const duplicate=await publishLinkedInDraft(scheduled);assert.equal(duplicate.ok,false);assert.equal(posts,7);
  process.env.LINKEDIN_MANAGER_ACCESS_TIER="development";
  await assert.rejects(publishLinkedInPost({...pub,images:[{id:"urn:li:image:one"}]}));
  const attempt={packageId:"mock",draftId:"mock",accountId:company.accountId,authorUrn:connected.authorUrn};
  const first=await reserveManagerAttempt(attempt);
  await finishManagerAttempt(first,null);
  await assert.rejects(reserveManagerAttempt(attempt),/already exists/);
  console.log("PASS Manager configuration, state binding, callback rejection, eligible roles, expiry, destination isolation, schedule/manual gates, media uploads and post payloads, personal payload, duplicate reservation (all mocked).");
}
void run();
