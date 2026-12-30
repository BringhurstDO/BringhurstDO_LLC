import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {db} from "../lib/ops/hosted-store";
async function test(){
 const sql=db();
 const source=await readFile("lib/ops/studio-delivery-store.ts","utf8");
 const current=source.split("const current=`")[1].split("`")[0];
 const statements=source.split("`").filter(x=>x.includes("themela_drafts.delivery")).map(x=>x.replace("${current}",current).replaceAll("themela_drafts.","pg_temp."));
 const find=(match:string)=>statements.find(x=>x.includes(match))!;
 const insert=find("insert into");
 const validate=find("select 1 /");
 const claim=find("state='Sending'");
 const schema=(await readFile("db/studio-delivery.sql","utf8")).split(";").filter(x=>x.trim()&&!x.includes("revoke")).map(x=>x.replace("create table if not exists themela_drafts.delivery","create temp table delivery").replaceAll("themela_drafts.","pg_temp."));
 const input=["test","digest","package","draft",1,"destination",new Date(Date.now()+3600000).toISOString(),JSON.stringify({body:"sample"})];
 const result=await sql.transaction([
  sql.query("create temp table packages(package text,revision int,digest text primary key) on commit drop"),
  sql.query("create temp table review(digest text,draft text,version int,choice text,body text) on commit drop"),
  ...schema.map(q=>sql.query(q)),
  sql.query("insert into pg_temp.packages values('package',1,'digest')"),
  sql.query("insert into pg_temp.review values('digest','draft',1,'Keep','sample')"),
  sql.query(insert,input),sql.query(validate,[["test"],1]),
  sql.query(insert+" on conflict do nothing returning token",input),
  sql.query(claim,["test"]),
  sql.query("update pg_temp.delivery set due=now(),state='Cancelled'"),sql.query(claim,["test"]),
  sql.query("update pg_temp.delivery set state='Scheduled'"),sql.query(claim,["test"]),sql.query(claim,["test"]),
  sql.query("update pg_temp.delivery set state='Scheduled'"),sql.query("insert into pg_temp.review values('digest','draft',2,'Revise','edit')"),sql.query(claim,["test"]),
  sql.query("drop table pg_temp.delivery")
 ]);
 assert.deepEqual(result.slice(-11,-1).map(r=>r.length),[0,0,0,0,0,1,0,0,0,0]);
 console.log("Temporary tables only. Future, cancelled, stale and duplicate claims blocked. One due claim passed.");
}
test().catch(e=>{console.error(e.message);process.exitCode=1});
