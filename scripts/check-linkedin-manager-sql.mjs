// Optional isolated PostgreSQL WASM verification. No DATABASE_URL is used.
// Install PGlite in a temporary directory and set PGLITE_MODULE to its dist/index.js.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const modulePath=process.env.PGLITE_MODULE;
if(!modulePath)throw Error("Set PGLITE_MODULE to an isolated @electric-sql/pglite module path.");
const {PGlite}=await import(modulePath);
const db=new PGlite();
try{
  const {pathname:root}=new URL("../",import.meta.url);
  const migration=await readFile(root+"db/migrations/0005_ops_linkedin_manager.sql","utf8");
  await db.exec(await readFile(root+"db/migrations/0003_ops_social_connections.sql","utf8"));
  // Re-running migrations must preserve existing records and be idempotent.
  await db.exec(migration);await db.exec(migration);
  const connectionSource=await readFile(root+"lib/ops/social-connections-db.ts","utf8");
  const save=connectionSource.match(/\x60(insert into ops_social_connections[\s\S]*?returning id)\x60/i)?.[1];
  assert.ok(save);
  const now=new Date().toISOString();
  const bind=(id,urn,manager=true)=>db.query(save,[id,"LinkedIn",id,"organization",urn,now,"test boundary",
    JSON.stringify({id,authorUrn:urn,accessTokenCipher:"mock-encrypted",...(manager?{linkedinAppFingerprint:"mock-app"}:{})})]);
  assert.equal((await bind("legacy","urn:li:organization:123",false)).rows.length,1);
  assert.equal((await bind("brand-a","urn:li:organization:123")).rows.length,1);
  await assert.rejects(bind("brand-b","urn:li:organization:123"),/duplicate key/);
  assert.equal((await bind("brand-a","urn:li:organization:124")).rows.length,0);
  assert.equal((await bind("brand-a","urn:li:organization:123")).rows.length,1);
  assert.equal((await bind("brand-b","urn:li:organization:124")).rows.length,1);
  assert.equal((await bind("pending-1","pending-selection")).rows.length,1);
  assert.equal((await bind("pending-2","pending-selection")).rows.length,1);
  const publisherSource=await readFile(root+"lib/ops/linkedin-manager-publish.ts","utf8");
  const reserve=publisherSource.match(/\x60(insert into ops_linkedin_manager_attempts[\s\S]*?returning attempt_id)\x60/i)?.[1];
  assert.ok(reserve);
  const reserveTest=(attempt,account="brand-a")=>db.query(reserve,["pkg","draft",account,"urn:li:organization:123",attempt]);
  const results=await Promise.all([reserveTest("attempt-one"),reserveTest("attempt-two")]);
  assert.equal(results.reduce((n,result)=>n+result.rows.length,0),1);
  await db.query("update ops_linkedin_manager_attempts set state='uncertain'");
  assert.equal((await reserveTest("attempt-three","brand-b")).rows.length,0);
  await db.query("insert into ops_social_publish_log(id,platform,content_package_id,platform_draft_id,status,created_at,updated_at,source_boundary,data) values('old','LinkedIn','old-pkg','old-draft','success',now(),now(),'test','{}')");
  assert.equal((await db.query(reserve,["old-pkg","old-draft","brand-a","urn:li:organization:123","old-attempt"])).rows.length,0);
  console.log("PASS actual PostgreSQL WASM: idempotent migration, legacy preservation, unique Page mapping, remap rejection, concurrent reservation, uncertain and historical duplicate protection.");
}finally{await db.close();}
