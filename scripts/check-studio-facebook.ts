import assert from "node:assert/strict";
import {studioFacebookBody,sanitizePublishableBody} from "../lib/ops/publishable-copy";
import {buildFacebookTextPayload} from "../lib/ops/social-publish-payload";
import {appendRequiredSocialMetadata} from "../lib/ops/social-metadata";

const copy="Two details to find in this follow-up. How long has the patient felt dizzy? When did they stop taking lisinopril?\n\nSee how a clinician can review a SOAP draft in the Themela Health pilot.";
const link="https://themelahealth.com/";
const body=copy+"\n"+link;
assert.equal(sanitizePublishableBody(body),copy);
const message=appendRequiredSocialMetadata({body:studioFacebookBody(body),hashtags:[],mentions:[],platform:"Facebook"});
assert.deepEqual(buildFacebookTextPayload(message,"photo"),{caption:body});
assert.equal(studioFacebookBody(copy),copy);
const disclosure=copy+" "+link+"\n\nSimulated encounter";
assert.equal(studioFacebookBody(disclosure),disclosure);
for(const invalid of [link,body+"?id=1",body+"extra",body+"\n"+link,"Status: pending\n"+body,copy+"\nhttps://themelahealth.com.example.org/",body+"\n",body.replace("Two details","Two  details")]){
  assert.notEqual(studioFacebookBody(invalid),invalid);
}
console.log("Facebook Thursday caption preserved, unexpected changes rejected");
