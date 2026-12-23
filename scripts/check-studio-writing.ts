import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {month} from "../lib/ops/themela-month";
import {briefs,compose,copyIssue,firstMonth,layouts,monthIssues,planningKey,readWorkingCopy,reviewSheet,rewriteMonth,workingCopyKey} from "../lib/ops/themela-writing";
import {ready} from "../lib/ops/studio-planning";

async function check(){
  const copy=firstMonth.map(p=>p.body);
  const pilot=JSON.parse(await readFile(".studio-review/themela-health/pkg-themela-lab-review/1/manifest.json","utf8"));
  assert.equal(copy.length,12);
  assert.equal(briefs.length,copy.length);
  assert.deepEqual(firstMonth.map(p=>p.channel),month.map(p=>p.channel));
  assert.deepEqual(firstMonth.flatMap(p=>p.source??[]),["context"]);
  assert.equal(firstMonth.filter(p=>p.request).length,3);
  assert(firstMonth.every(p=>!(p.source&&p.request)));
  assert(!planningKey(0).includes("v1")&&!workingCopyKey.includes("v1"));
  // Month-one copy stays on the conversation, not lab display.
  assert(!/sodium|potassium|creatinine|fishbone|chemistry panel/i.test(copy.join("\n")));
  const versions=new Set<string>();
  for(const [i,post] of firstMonth.entries()){
    if(post.source)assert(pilot.drafts.some((draft:{id:string;media:string[]})=>draft.id===post.source&&draft.media.length));
    assert.equal(copyIssue(i,post.body.replace(briefs[i].lead,briefs[i].alternate)),"",post.title);
    for(const layout of layouts){
      const text=compose(briefs[i],layout);
      assert.equal(copyIssue(i,text),"",post.title+" "+layout);
      assert(briefs[i].anchor.test(text));
      assert(text.includes(briefs[i].fact));
      versions.add(text);
    }
  }
  assert.equal(versions.size,48);
  // Development features may not be described as finished.
  assert(copyIssue(7,"We built highlights that show contradictory statements beside the SOAP draft on Monday."));
  assert(copyIssue(2,"Speaker distinction keeps the father’s words separate."));
  assert(copyIssue(7,copy[7]+" It improves accuracy."));
  assert(copyIssue(1,copy[1].replace("fictional","")));
  assert(copyIssue(1,"a".repeat(2201)));
  const sheet=reviewSheet(copy);
  assert.equal(sheet.match(/^### /gm)?.length,12);
  assert.equal(sheet.match(/^## Week/gm)?.length,4);
  assert.equal(sheet.match(/^\*\*Media request:\*\*/gm)?.length,3);
  assert(!/studioRef|private note|syncsoap|approvedAt|scheduledFor/i.test(sheet));
  const repeated=copy.slice();
  repeated[0]=copy[2];
  assert(monthIssues(repeated)[0]&&monthIssues(repeated)[2]);
  assert.throws(()=>reviewSheet(repeated));
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>JSON.stringify(copy)}});
  assert.deepEqual(readWorkingCopy(),copy);
  Object.defineProperty(globalThis,"localStorage",{value:{getItem:()=>'["wrong size"]'}});
  assert.throws(readWorkingCopy);
  let response="",calls=0,destroyed=0;
  const local={
    availability:async()=>"downloadable",
    create:async()=>{calls++;return {
      prompt:async(prompt:string)=>{
        assert(prompt.includes("Monday"));
        assert(prompt.includes("one concrete moment")||prompt.includes("one practical review exercise"));
        assert(!/father|metformin|notes|studioRef|rehearsals/.test(prompt));
        if(!response)throw Error("Local inference failure");
        return response;
      },
      destroy:()=>{destroyed++},
    }},
  };
  Object.assign(globalThis,{LanguageModel:local});
  assert.equal(await ready(),false);
  await assert.rejects(rewriteMonth(7,copy[7]));
  local.availability=async()=>"available";
  for(const text of ["private note","patient name: example","https://example.invalid","available now"]){
    await assert.rejects(rewriteMonth(7,copy[7]+" "+text));
  }
  assert.equal(calls,0);
  for(response of ["",copy[7],"Unrelated text about notes.",
    "Monday changed. Our highlights catch contradictory statements.",
    "On Monday the patient corrected it. We are refining highlights, now 95 out of 100.",
    "Monday: we highlight contradictions. It is still being refined. Sign up now.","patient name: example"]){
    await assert.rejects(rewriteMonth(7,copy[7]));
  }
  response="“I started Monday.” Then: “Actually, I haven’t started.” We’re still refining a review layer that highlights contradictory statements beside the draft. It is in development.";
  assert.equal(await rewriteMonth(7,copy[7],"Exercise"),response);
  assert.equal(destroyed,calls);
  console.log("Revision 2: 12 proposals, 48 grounded layouts, in-development guards, media requests, review sheet, local storage and simulated rewrite checks passed.");
}
void check();
