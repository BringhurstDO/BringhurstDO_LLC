import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {db} from "../lib/ops/hosted-store";
async function test(){
 const sql=db();
 const source=await readFile("lib/ops/studio-held-store.ts","utf8");
 const match=source.match(/insert into themela_drafts\.held[\s\S]*?returning approval/);
 if(!match)throw Error();
 const statement=match[0].replaceAll("themela_drafts.","pg_temp.");
 const insert=(key:string,n=0,withdrawals=0)=>sql.query(statement,[key,"fixture",n,"{}",new Date(Date.now()+600000).toISOString(),withdrawals]);
 const result=await sql.transaction([
  sql.query("create temp table packages(package text,revision int,digest text) on commit drop"),
  sql.query("create temp table review(digest text) on commit drop"),
  sql.query("create temp table held(approval text primary key,digest text,versions int,snapshot jsonb, withdrawn timestamptz) on commit drop"),
  sql.query("insert into pg_temp.packages values('example',1,'fixture')"),
  insert("a"),insert("a"),sql.query("select count(*)::int as n from pg_temp.held"),
  sql.query("update pg_temp.held set withdrawn=now()"),insert("a"),insert("b",0,1),
  sql.query("insert into pg_temp.review values('fixture')"),insert("c",0,1),
  sql.query("insert into pg_temp.packages values('example',2,'other')"),insert("d",1,1)
 ]);
 assert.equal(result[6][0].n,1);
 assert.deepEqual([4,5,8,9,11,13].map(i=>result[i].length),[1,1,0,1,0,0]);
 console.log("Disposable held receipts, duplicate, withdrawal, fresh approval, stale edit and superseded revision passed");
}
test().catch(e=>{console.error(e.message);process.exitCode=1});
