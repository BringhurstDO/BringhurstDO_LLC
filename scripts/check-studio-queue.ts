import assert from "node:assert/strict";
import {reviewQueue,type Offer} from "../lib/ops/studio-delivery";

const rows=["Keep","Keep","Draft","Revise","Skip"].map((choice,i)=>({draft:"video--"+i,choice}));
const job=(state:string,digest="a")=>({state,item:{digest,draft:rows[0].draft} as Offer});
for(const state of ["Scheduled","Sending","Published"]){
  assert.deepEqual(reviewQueue("a",rows,[job(state)]),[1,2]);
  assert.deepEqual(reviewQueue("a",rows,[job(state)],true),[3,4]);
  assert.deepEqual(reviewQueue("b",rows,[job(state)]),[0,1,2]);
  assert.deepEqual(reviewQueue("a",rows.slice(0,1),[job(state)]),[]);
}
for(const state of ["Cancelled","Invalidated","Blocked","Missed window","Check provider"]){
  assert.deepEqual(reviewQueue("a",rows,[job(state)]),[0,1,2]);
}
console.log("Weekly queue checks passed");
