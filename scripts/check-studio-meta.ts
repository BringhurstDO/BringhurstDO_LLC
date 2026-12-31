import assert from "node:assert/strict";
import {verifyStudioMeta} from "../lib/ops/studio-meta";
import type {MetaAccountConfig} from "../lib/ops/meta-config";
const scopes=["instagram_content_publish","pages_manage_posts"];
const page:MetaAccountConfig={kind:"facebook_page",accountId:"account-syncsoap-facebook",pageId:"123",instagramBusinessAccountId:null,authorType:"organization",label:"SyncSOAP",scopes};
const ig:MetaAccountConfig={...page,kind:"instagram_business",accountId:"account-syncsoap-instagram",instagramBusinessAccountId:"456"};
const data={id:"123",name:"SyncSOAP",instagram_business_account:{id:"456",username:"syncsoap"}};
const facebook=verifyStudioMeta(page,page,"123",scopes,data);
const instagram=verifyStudioMeta(ig,page,"123",scopes,data);
assert.ok(facebook.binding&&instagram.binding);
assert.equal(instagram.label,"@syncsoap");
assert.notEqual(facebook.binding,instagram.binding);
assert.equal(verifyStudioMeta(page,page,"123",scopes,{...data,name:"Themela Health"}).binding,facebook.binding);
for(const account of [ig,page]){
 assert.ok(!verifyStudioMeta(account,page,"999",scopes,data).binding);
 assert.ok(!verifyStudioMeta(account,page,"123",scopes,{...data,id:"999",name:"Themela"}).binding);
 assert.ok(!verifyStudioMeta(account,page,"123",[],data).binding);
}
assert.ok(!verifyStudioMeta(ig,page,"123",scopes,{id:"123"}).binding);
assert.ok(!verifyStudioMeta({...ig,instagramBusinessAccountId:"789"},page,"123",scopes,data).binding);
assert.ok(!verifyStudioMeta(ig,page,"123",["pages_manage_posts"],data).binding);
console.log("Verified legacy labels, linked profile, distinct identities, missing scopes and wrong IDs.");
