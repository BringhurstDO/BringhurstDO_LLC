import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {readFileSync} from "node:fs";
import {landing,postLink,tagHome,trackedHome} from "../lib/ops/studio-post-link";
import {reviewedStudioBody} from "../lib/ops/publishable-copy";
import {reportSchema,validSignature,upsertReport} from "../lib/ops/studio-attribution";
async function check(){
 const link=await postLink("demo","launch--facebook");
 assert.notEqual(link,await postLink("demo","launch--instagram"));
 assert.notEqual(link,await postLink("revision","launch--facebook"));
 const post=link.slice(landing.length);
 for(const home of ["themelahealth.com","https://themelahealth.com/","www.themelahealth.com."]){
  const tagged=tagHome("Visit "+home,link);
  assert.equal(trackedHome.exec(tagged)?.[1],post);
  assert.equal(tagHome(tagged,link),tagged);
  assert.equal(reviewedStudioBody(tagged),tagged);
 }
 for(const foreign of ["https://themelahealth.com/other","https://themelahealth.com.example.com","user@themelahealth.com","https://themelahealth.com/?other=1"])assert.equal(tagHome(foreign,link),foreign);
 const {privateKey,publicKey}=generateKeyPairSync("ed25519");
 const key=publicKey.export({format:"pem",type:"spki"}).toString();
 const report={version:1,post,visits:12,pilotSignups:2};
 assert.ok(reportSchema.safeParse(report).success);
 for(const change of [{version:2},{visits:-1},{pilotSignups:0.1},{email:"example"},{post:"fake"}])
  assert.ok(!reportSchema.safeParse({...report,...change}).success);
 const body=JSON.stringify(report),stamp=String(Math.floor(Date.now()/1000));
 const sig=sign(null,Buffer.from("themela-attribution-v1."+stamp+"."+body),privateKey).toString("base64url");
 assert.ok(validSignature(body,stamp,sig,key));
 assert.ok(!validSignature(body+" ",stamp,sig,key));
 assert.ok(!validSignature(body,stamp,sig,key,Date.now()+310000));
 console.log("Tracking links, post isolation, report validation and signatures passed");
 if(!process.env.PGLITE_MODULE)return;
 const {PGlite}=await import(process.env.PGLITE_MODULE);
 const db=new PGlite();
 await db.exec("create schema themela_drafts;create table themela_drafts.delivery(token text primary key,digest text,draft text,state text);insert into themela_drafts.delivery values('t','demo','launch--facebook','Scheduled')");
 await db.exec(readFileSync("db/studio-attribution.sql","utf8"));
 const apply=async(code:string,v:number,s:number)=>(await db.query(upsertReport,[code,v,s])).rows.length;
 assert.equal(await apply(post,12,2),0);
 await db.exec("update themela_drafts.delivery set state='Published'");
 assert.equal(await apply("0".repeat(24),12,2),0);
 assert.equal(await apply(post,12,2),1);
 assert.equal(await apply(post,12,2),1);
 assert.equal(await apply(post,11,3),0);
 assert.equal(await apply(post,12,3),1);
 assert.deepEqual((await db.query("select visits,signups from themela_drafts.web_totals")).rows,[{visits:12,signups:3}]);
 await db.close();
 console.log("Postgres matching, retries, delayed signup and stale data checks passed");
}
void check();
