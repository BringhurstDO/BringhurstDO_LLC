import {build} from "esbuild";
import {mkdir,readFile,writeFile} from "node:fs/promises";

import {chromium} from "playwright";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {require as requireTs} from "tsx/cjs/api";

const {pilotDigest}=requireTs("../lib/ops/themela-month.ts",import.meta.url);
const {firstMonth,planningKey}=requireTs("../lib/ops/themela-writing.ts",import.meta.url);
const dir=".studio-review";
await mkdir(dir,{recursive:true});
const zip=await readFile(process.argv[2]);
assert.equal(createHash("sha256").update(zip).digest("hex"),pilotDigest,"Use the original pilot ZIP before regenerating the preview.");
const pageFile=dir+"/inbox.html";
const bundle=async (name,code)=>build({
  stdin:{contents:code,loader:"tsx",resolveDir:process.cwd()},
  bundle:true,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'},
  banner:{js:"window.process={env:{NODE_ENV:'development'}};"},
  outfile:dir+"/"+name+".js"
});
await bundle("inbox",`
import {createRoot} from "react-dom/client";
import {StudioInbox} from "./app/ops/_components/studio-inbox";
import {readStudio} from "./lib/ops/studio-package";
import {library} from "./lib/ops/studio-library";
async function start(){
  if(location.hash!=="#manual" && !(await library()).packages.length){
    const bytes=Uint8Array.from(atob(document.getElementById("pilot").textContent), c=>c.charCodeAt(0));
    await library(await readStudio(new Blob([bytes])));
  }
}
start().catch(()=>alert("Choose the Studio ZIP to start.")).finally(()=>createRoot(document.getElementById("root")).render(<StudioInbox initialView={location.hash==="#month"?"month":"weekly"} intake={JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.getElementById("updates").textContent),c=>c.charCodeAt(0))))}/>));
`);
const policy=`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src blob:; media-src blob:; connect-src 'none'">`;
await writeFile(pageFile,`<!doctype html>${policy}<title>BringhurstDO · Studio inbox</title><link rel="stylesheet" href="inbox.css"><body style="margin:0;background:#f2f6f8"><div id="root">Opening local library…</div><script type="application/octet-stream" id="pilot">${zip.toString("base64")}</script><script type="application/octet-stream" id="updates">eyJpdGVtcyI6W10sInJlamVjdGVkIjowfQ==</script><script src="inbox.js"></script>`);
execFileSync(process.execPath,["--import","tsx","scripts/studio-intake.ts"]);
await bundle("editor-test",`
import {createRoot} from "react-dom/client";
import {ContentPackageBuilder} from "./app/ops/_components/content-package-builder";
import {opsDashboardData as data} from "./lib/ops/mock-data";
window.fetch=async()=>{throw Error("offline")};
createRoot(document.getElementById("root")).render(<ContentPackageBuilder {...data} publicationTargets={[{...data.publicationTargets.find(t=>t.platform==="LinkedIn"),id:"offline-only",accountId:"offline-only",accountName:"Offline test destination",accountStatus:"active",publicHandle:"offline",defaultDestinationUrl:"https://example.invalid",projectId:"syncsoap"}]} focus={location.hash==="#saved"?"full":"create"} aiStatus={{enabled:false}} storageMode="local-browser" initialRecords={[]}/>);
`);
await writeFile(dir+"/editor-test.html",`<!doctype html>${policy}<div id="root"></div><script src="editor-test.js"></script>`);
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
  const page=await browser.newPage({offline:true,viewport:{width:1300,height:900}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const origin="http://localhost:33991/";
  const allowed=["inbox.html","inbox.js","inbox.css","editor-test.html","editor-test.js"];
  await page.route("**/*",async route=>{
    const url=route.request().url();
    const name=allowed.find(n=>origin+n===url);
    if(name) return route.fulfill({path:dir+"/"+name});
    errors.push(url);await route.abort();
  });
  page.on("dialog",async d=>{if(d.type()==="alert") errors.push(d.message());await d.accept()});
  page.setDefaultTimeout(10000);
  const url=origin+"inbox.html";
  await page.goto(url);
  const board=page.getByRole("button",{name:"Weekly board"});
  const detail=page.getByRole("button",{name:"Package review"});
  await page.getByText("0 of 6 reviewed").waitFor();
  assert.equal(await page.locator("article").count(),6);
  await page.locator("article img").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
  await page.locator("article video").evaluate(async v=>{v.currentTime=6;await new Promise(resolve=>v.onseeked=resolve)});
  await page.getByLabel("Select demo",{exact:true}).check();
  await page.getByLabel("Select labels",{exact:true}).check();
  await page.locator("video").evaluate(v=>{v.controls=false});
  await page.screenshot({path:dir+"/weekly.png",fullPage:true});
  await page.locator("video").evaluate(v=>{v.controls=true});
  await page.getByText("Keep selected",{exact:true}).click();
  await page.getByText("2 of 6 reviewed").waitFor();
  await page.getByLabel("Filter review decisions").selectOption("Keep");
  assert.equal(await page.locator("article").count(),2);
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Move to next week").click();
  await page.getByRole("button",{name:"Next week",exact:true}).click();
  await page.getByText("2 of 2 reviewed").waitFor();
  await page.reload();
  await page.getByText("0 of 4 reviewed").waitFor();
  await page.getByRole("button",{name:"Next week",exact:true}).click();
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Reset selected",{exact:true}).click();
  await page.getByText("0 of 2 reviewed").waitFor();
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  await page.setViewportSize({width:1300,height:900});
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Move to prior week").click();
  await page.getByText("This week").click();
  await page.getByText("0 of 6 reviewed").waitFor();
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Revise selected").click();
  await page.getByText("6 of 6 reviewed").waitFor();
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Skip selected").click();
  assert.equal(await page.locator('article button[aria-pressed=true]').filter({hasText:"Skip"}).count(),6);
  await page.getByLabel("Select visible drafts").check();
  await page.getByText("Reset selected").click();
  await detail.click();
  const upload=page.locator('input[type="file"]');
  await upload.setInputFiles(process.argv[2]);
  await page.getByText(/Already imported/).waitFor();
  await page.getByRole("button",{name:/05.*context/}).click();
  for(const [n,id] of ["meaning","current","past","plan","review"].entries()){
    await page.getByRole("button",{name:String(n+1),exact:true}).click();
    await page.locator("figcaption").filter({hasText:id+".png"}).waitFor();
  }
  await page.locator("img").evaluate(img=>img.decode());
  await page.screenshot({path:dir+"/inbox.png",fullPage:true});
  await page.getByLabel("Revision note").fill("private test note");
  await page.getByRole("button",{name:"Keep",exact:true}).click();
  const rehearsal=page.getByRole("button",{name:"Rehearsal",exact:true});
  await rehearsal.click();
  const approve=page.getByRole("button",{name:"Approve rehearsal only"});
  const verify=async()=>{
    await page.getByLabel(/Clinical wording/).check();
    await page.getByLabel(/Media rights/).check();
    await page.getByLabel(/Destination, time/).check();
  };
  assert(await approve.isDisabled());
  await page.getByLabel("Rehearsal platform").selectOption("X");
  await page.getByText(/manual layout/).waitFor();
  await page.getByLabel("Rehearsal platform").selectOption("Instagram");
  await page.getByLabel("Rehearsal time").fill("2099-05-02T16:00");
  await verify();
  await page.getByLabel("Mock destination").selectOption("education");
  assert(await approve.isDisabled());
  await verify();
  await page.getByText("Writing review",{exact:true}).click();
  await page.getByRole("button",{name:"Review exercise"}).click();
  assert.match(await page.getByLabel("Suggested caption").inputValue(),/current use/);
  await page.getByText("Writing review",{exact:true}).click();
  await page.getByText("Request media from Themela Studio").click();
  await page.getByLabel("Public media brief").fill("patient name: blocked");
  await page.getByLabel(/This brief is public/).check();
  assert(await page.getByRole("button",{name:"Download request"}).isDisabled());
  await page.getByLabel("Public media brief").fill("Show a fictional example of medication timing.");
  await page.getByLabel(/This brief is public/).check();
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download request"}).click();
  const request=JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.deepEqual(Object.keys(request).sort(),["approvalRequired","brand","deliverable","format","kind","platform","publicBrief","syntheticOnly","version"]);
  assert(!JSON.stringify(request).includes("private test note"));
  await page.getByText("Request media from Themela Studio").click();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:dir+"/rehearsal.png"});
  await approve.click();
  const cancel=page.getByRole("button",{name:"Cancel rehearsal"});
  await cancel.waitFor();
  await page.reload();
  await rehearsal.click();
  assert.equal(await page.getByLabel("Mock destination").inputValue(),"education");
  assert.equal(await page.getByLabel("Rehearsal time").inputValue(),"2099-05-02T16:00");
  await cancel.click();
  await page.getByText("Rehearsal cancelled.").waitFor();
  await page.getByLabel("Rehearsal time").fill("2099-05-02T16:00");
  await verify();
  await approve.click();
  await cancel.waitFor();
  await detail.click();
  await page.getByRole("button",{name:/05.*context/}).click();
  await page.getByLabel("Caption").fill("Public copy");
  await page.getByText("0 of 6 reviewed").waitFor();
  await page.getByRole("button",{name:"Keep",exact:true}).click();
  await page.reload();
  await detail.click();
  await page.getByText("1 of 6 reviewed").waitFor();
  await rehearsal.click();
  await page.getByText(/previous approval has expired/).waitFor();
  assert.equal(await cancel.count(),0);
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  await page.goto(origin+"editor-test.html");
  await page.getByText("Find kept captions").click();
  await page.getByText("themela-lab-review r1 · context").click();
  await page.getByText("Loaded for editing. No destination selected.").waitFor();
  assert(await page.evaluate(()=>[...document.querySelectorAll("textarea")].some(t=>t.value==="Public copy")));
  assert.equal(await page.locator("figure img").count(),5);
  assert(!await page.locator("body").innerText().then(s=>s.includes("private test note")));
  assert.equal(await page.evaluate(()=>localStorage.getItem("bringhurstdo.ops.contentPackages.v1")),null);
  await page.getByText("Offline test destination",{exact:true}).first().click();
  await page.getByRole("button",{name:"Save Post",exact:true}).first().click();
  await page.getByText(/Post saved[.]/).first().waitFor();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("bringhurstdo.ops.contentPackages.v1")));
  assert.equal(saved.length,1);
  assert.equal(saved[0].sourceUpdate.studioRef.id,"context");
  assert(saved[0].platformDrafts.every(d=>!d.suggestedScheduledFor&&!d.autopublishEnabled&&d.status!=="approved"));
  await page.goto(origin+"editor-test.html#saved");
  await page.reload();
  await page.getByText("View Studio media").click();
  await page.locator("figure img").nth(4).waitFor();
  await page.goto(origin+"inbox.html#manual");
  await detail.click();
  await page.getByText("1 of 6 reviewed").waitFor();
  await page.setViewportSize({width:1300,height:940});
  const reserve=page.getByRole("button",{name:"Content reserve"});
  await reserve.click();
  await page.getByText("Use context with media").click();
  await page.getByLabel("Public update").fill("A medication can be current, past or only discussed. Which words help you tell the difference?");
  assert.equal(await page.locator("button[title^='Review week'][aria-pressed=true]").evaluate(b=>getComputedStyle(b).backgroundColor),"rgb(7, 110, 101)");
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("LinkedIn").click();
  await button("Instagram").click();
  await page.getByLabel("Campaign name").fill("Timeline review");
  await page.getByLabel("Instagram copy").fill("Read each verb. Which detail changes your interpretation?");
  await page.getByLabel(/I checked public use/).check();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:dir+"/reserve.png",fullPage:true});
  await button("Add to review week").click();
  await page.getByText(/Saved 2 unscheduled/).waitFor();
  await board.click();
  await page.getByText("1 of 8 reviewed").waitFor();
  const variant=page.locator("article").filter({hasText:"Timeline review"}).first();
  assert.equal(await variant.locator("figure img").count(),1);
  await variant.getByRole("button",{name:"5",exact:true}).click();
  await variant.locator("figcaption").filter({hasText:"review.png"}).waitFor();
  await variant.getByRole("button",{name:"Keep",exact:true}).click();
  await page.reload();
  await page.getByText("2 of 8 reviewed").waitFor();
  await reserve.click();
  const history={sourceUpdate:{projectId:"syncsoap",notes:["private note"]},
    platformDrafts:[{id:"public",body:"What is your starting point?",platform:"LinkedIn"},
      {id:"private",body:"Unpublished draft",platform:"LinkedIn"},
      {id:"blocked",body:"patient name: sample",platform:"LinkedIn"}],
    publishedPosts:["public","blocked"].map(platformDraftId=>({platformDraftId,status:"posted",platform:"LinkedIn",postedAt:"2026-01-02"}))};
  await page.getByLabel("Read history JSON").setInputFiles({name:"history.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(history))});
  await page.getByText("Refresh this post").click();
  assert(!/private note|Unpublished draft|patient name: sample/.test(await page.locator("body").innerText()));
  await button("LinkedIn").click();
  await page.getByText(/Rewrite repeated/).waitFor();
  assert(await button("Add to review week").isDisabled());
  await page.getByLabel("Campaign name").fill("Updated approach");
  await page.getByLabel(/I checked public use/).check();
  assert(await button("Add to review week").isDisabled());
  await page.getByLabel("LinkedIn copy").fill("How do you review a draft before sharing it with your team?");
  await page.getByLabel(/I checked public use/).check();
  assert(await button("Add to review week").isEnabled());
  await page.getByLabel("Reserve brand").selectOption("syncsafe");
  assert.equal(await page.getByText("Refresh this post").count(),0);
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  await detail.click();
  // Text-only fixtures exercise exactly the same browser intake without
  // re-encoding the large media package on every rejection test.
  const fixture={version:1, brand:"themela-health", packageId:"themela-lab-review",
    revision:1, synthetic:true, status:"draft", assets:[],drafts:[{id:"demo",body:"New version",media:[]}]};
  async function submit(update,expected){
    const buffer=execFileSync("python",["-c",`
import io,zipfile,sys
b=io.BytesIO()
with zipfile.ZipFile(b,"w") as z:
    z.writestr("manifest.json",sys.stdin.buffer.read())
sys.stdout.buffer.write(b.getvalue())`],{input:JSON.stringify({...fixture,...update})});
    await upload.setInputFiles({name:"test.zip",mimeType:"application/zip",buffer});
    await page.getByRole("status").filter({hasText:expected}).waitFor();
  }
  await submit({brand:"wrong"},/Expected a synthetic/);
  await submit({drafts:[{...fixture.drafts[0],media:["absent"]}]},/Invalid media/);
  await submit({approved:true},/Expected a synthetic/);
  await submit({},/Revision conflict/);
  await upload.setInputFiles({name:"bad.zip",mimeType:"application/zip",buffer:Buffer.from("invalid")});
  await page.getByText("Invalid or unsupported Studio ZIP.").waitFor();
  await submit({revision:2},/Imported as unscheduled/);
  await page.getByText(/Since revision 1/).waitFor();
  await page.getByText("0 of 1 reviewed").waitFor();
  await board.click();
  await page.getByText("0 of 1 reviewed").waitFor();
  assert.equal(await page.locator("article").count(),1);
  await page.goto(origin+"editor-test.html");
  await page.getByText("Find kept captions").click();
  await page.getByText("No kept captions in the latest revisions.").waitFor();
  await page.goto(origin+"inbox.html#manual");
  await reserve.click();
  await page.getByLabel("Reserve brand").selectOption("syncsafe");
  await page.getByText(/Campaign creation is paused/).waitFor();
  assert.equal(await button("Editorial planner").count(),0);
  await page.getByLabel("Reserve brand").selectOption("bringhurstdo");
  await page.getByText(/Project repost or research update/).waitFor();
  assert.equal(await button("Editorial planner").count(),0);
  await board.click();
  await page.getByText("0 of 1 reviewed").waitFor();
  await page.setViewportSize({width:1300,height:1050});
  await reserve.click();
  const metricsHistory={...history,
    platformDrafts:[{id:"past",body:"What do you check when a lab result moves to a new format?",platform:"LinkedIn"}],
    publishedPosts:[{id:"p1",platformDraftId:"past",platform:"LinkedIn",status:"posted",postedAt:"2024-01-02"}],
    performanceSnapshots:[{publishedPostId:"p1",capturedAt:"2024-02-01",numericMetrics:{clicks:4,saves:2,comments:3,impressions:350}}]};
  await page.getByLabel("Read history JSON").setInputFiles({name:"post.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(metricsHistory))});
  await page.getByText("Refresh this post").waitFor();
  await button("Editorial planner").click();
  await page.getByText(/9 actions . 350 impressions/).waitFor();
  const example=JSON.parse(await readFile("docs/themela-public-handoff.json","utf8"));
  const handoff=page.getByLabel("Read public handoff");
  await handoff.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...example,notes:"private"}))});
  await page.getByText(/Rejected handoff/).waitFor();
  await handoff.setInputFiles("docs/themela-public-handoff.json");
  await button("Confirm public handoff").click();
  await page.getByText("Public handoff added.").waitFor();
  await button("Prepare missing drafts").click();
  await page.getByText("2 suggested. 0 open slots remain.").waitFor();
  assert(await button("Add selected drafts").isDisabled());
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:dir+"/planner.png",fullPage:true});
  await page.getByLabel(/I verified public use/).check();
  await button("Add selected drafts").click();
  await page.getByText(/2 drafts added to the week/).waitFor();
  await page.reload();
  await page.getByText("0 of 3 reviewed").waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("bringhurstdo.ops.contentPackages.v1")).length),1);
  await reserve.click();
  await button("Editorial planner").click();
  const planWeeks=page.locator("button[title^='Plan ']");
  assert.equal(await planWeeks.nth(1).getAttribute("aria-pressed"),"true");
  await planWeeks.first().click();
  await page.getByText("Review target reached").waitFor();
  assert(await button("Prepare missing drafts").isDisabled());
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  const pilot=await browser.newPage({offline:true,viewport:{width:1300,height:960}});
  pilot.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  pilot.on("pageerror",e=>errors.push(e.message));
  pilot.on("dialog",async d=>{if(d.type()!=="confirm")errors.push(d.message());await d.accept()});
  pilot.setDefaultTimeout(10000);
  const {pathToFileURL}=await import("node:url");
  await pilot.goto(pathToFileURL(pageFile).href+"#month");
  await pilot.getByText("Select available").waitFor();
  assert.equal(await pilot.locator("article").count(),12);
  assert.equal(await pilot.locator("article figure").count(),1);
  assert.equal(await pilot.getByText(/Studio media to request/).count(),3);
  await pilot.locator("article img").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
  await pilot.screenshot({path:dir+"/month.png",fullPage:true});
  const captions=()=>pilot.locator("article textarea[aria-label]").evaluateAll(nodes=>nodes.map(n=>n.value));
  const recommended=await captions();
  assert.deepEqual(recommended,firstMonth.map(p=>p.body));
  const saveCopy=pilot.getByRole("button",{name:"Save working copy"});
  const downloadSheet=pilot.getByRole("button",{name:"Download review sheet"});
  for(const [i,post] of firstMonth.entries()){
    const card=pilot.locator("article").nth(i);
    const box=card.locator("textarea[aria-label]");
    await box.fill(post.body+"\n\nEdited.");
    await card.getByRole("button",{name:"Writing desk"}).click();
    await card.getByText("Recommended copy",{exact:true}).click();
    await card.getByRole("button",{name:"Restore recommended copy"}).click();
    assert.equal(await box.inputValue(),post.body);
    assert(await downloadSheet.isEnabled());
  }
  // Restoring in the desk is not a save.
  await pilot.reload();
  await pilot.getByText("Select available").waitFor();
  assert.deepEqual(await captions(),recommended);
  const first=pilot.locator("article").first();
  const caption=first.getByLabel("What gets your attention? copy",{exact:true});
  const initial=await caption.inputValue();
  await first.getByRole("button",{name:"Try another opening"}).click();
  assert.notEqual(initial,await caption.inputValue());
  await first.getByRole("button",{name:"Original opening"}).click();
  assert.equal(initial,await caption.inputValue());
  const pickFirst=first.getByRole("checkbox");
  const option=name=>first.getByRole("button",{name,exact:true});
  await pickFirst.check();
  await option("Writing desk").click();
  await option("Discussion").click();
  assert.equal(initial,await caption.inputValue());
  await pilot.screenshot({path:dir+"/writing-desk.png"});
  await pilot.setViewportSize({width:390,height:844});
  assert(await pilot.evaluate(()=>document.documentElement.scrollWidth<=390));
  await pilot.setViewportSize({width:1300,height:960});
  await first.getByText("Adapt the public brief").click();
  const fact=first.getByLabel("Fact paragraph");
  await fact.fill("Themela Health private note");
  assert(await option("Use this version").isDisabled());
  const custom="Themela Health is being built to give clinicians a draft for review.";
  await fact.fill(custom);
  await option("Use this version").click();
  assert(!await pickFirst.isChecked());
  const edited=await caption.inputValue();
  assert(edited.endsWith(custom));
  assert.notEqual(initial,edited);
  await saveCopy.click();
  await pilot.getByText("Working copy saved in this browser.").waitFor();
  await pickFirst.check();
  await pilot.reload();
  assert.equal(await caption.inputValue(),edited);
  assert(!await pickFirst.isChecked());
  const sheetDownload=pilot.waitForEvent("download");
  await downloadSheet.click();
  const sheet=await readFile(await (await sheetDownload).path(),"utf8");
  assert(sheet.includes(edited));
  assert.equal(sheet.match(/^### /gm)?.length,12);
  await caption.fill("patient name: blocked");
  assert(await saveCopy.isDisabled());
  assert(await downloadSheet.isDisabled());
  await pilot.addInitScript(()=>{
    Object.defineProperty(window,"LanguageModel",{configurable:true,value:{
      availability:async()=>"available",create:async()=>({
        prompt:async()=>"Themela Health is being built around a question. How do we make room for the conversation and still give the clinician a draft to review?",
        destroy:()=>{},
      }),
    }});
  });
  await pilot.reload();
  await option("Writing desk").click();
  await option("Rewrite on device").click();
  await first.getByText(/On-device suggestion/).waitFor();
  assert.equal(await caption.inputValue(),edited);
  await option("Use this version").click();
  assert.match(await caption.inputValue(),/being built around/);
  await option("Writing desk").click();
  await option("Recommended").click();
  await option("Use this version").click();
  assert.equal(await caption.inputValue(),initial);
  assert.equal(await pilot.evaluate(()=>localStorage.getItem("studio.rehearsals.v1")),null);
  await pilot.reload();
  await pilot.getByText("Select available").waitFor();
  const submitted=await captions();
  assert.deepEqual(submitted,[edited,...recommended.slice(1)]);
  for(const text of submitted)assert(sheet.includes(text));
  await pilot.getByLabel("Select available").check();
  await pilot.getByRole("button",{name:"Add 12 to weekly review"}).click();
  await pilot.getByText(/12 unscheduled drafts added/).waitFor();
  await pilot.reload();
  await pilot.getByText("Select available").waitFor();
  assert(await pilot.getByLabel("Select available").isDisabled());
  await pilot.getByLabel("Start review").selectOption("2");
  assert(await pilot.getByLabel("Select available").isDisabled());
  const records=await pilot.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open("bringhurstdo.studio.v1");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const query=db.transaction("packages").objectStore("packages").getAll();
      db.close();
      query.onerror=()=>reject(query.error);
      query.onsuccess=()=>resolve(query.result.map(({blobs,...record})=>({...record,mediaIds:[...blobs.keys()]})));
    };
  }));
  const source=records.find(r=>r.digest===pilotDigest);
  assert(source);
  assert.equal(records.length,13);
  for(const [i,post] of firstMonth.entries()){
    const key=planningKey(i);
    const record=records.find(r=>r.campaign?.planningKey===key);
    assert(record,key);
    const media=post.source?source.drafts.find(d=>d.id===post.source).media:[];
    assert.equal(record.brand,"themela-health");
    assert.equal(record.status,"draft");
    assert.deepEqual(record.campaign.channels,[post.channel]);
    assert.deepEqual(record.campaign.parent,post.source?{digest:pilotDigest,id:post.source}:undefined);
    assert.deepEqual(record.drafts,[{id:post.channel.toLowerCase(),body:submitted[i],media}]);
    assert.deepEqual(record.mediaIds,media);
    assert.deepEqual(record.assets,media.map(id=>source.assets.find(a=>a.id===id)));
    assert.doesNotMatch(JSON.stringify(record),/"(?:accountId|approvedAt|approvedBy|scheduledFor|suggestedScheduledFor|autopublishEnabled|destination|choice)"\s*:/);
  }
  assert.deepEqual(await pilot.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("studio.v1.")||k==="studio.rehearsals.v1")),[]);
  await pilot.getByRole("button",{name:"Weekly board"}).click();
  for(let i=0;i<4;i++){
    await pilot.getByRole("button",{name:"Next week",exact:true}).click();
    await pilot.getByText("0 of 3 reviewed").waitFor();
    assert.equal(await pilot.locator("article").count(),3);
    assert.deepEqual((await pilot.locator("article textarea").evaluateAll(nodes=>nodes.map(n=>n.value))).sort(),
      submitted.slice(i*3,i*3+3).sort());
  }
  assert.equal(await pilot.evaluate(()=>localStorage.getItem("bringhurstdo.ops.contentPackages.v1")),null);
  await pilot.setViewportSize({width:390,height:844});
  await pilot.getByRole("button",{name:"Four-week campaign"}).click();
  assert(await pilot.evaluate(()=>document.documentElement.scrollWidth<=390));
  const incoming=Buffer.from(JSON.stringify({items:[{...example,publicSummary:"Fictional lab results are shown in two layouts."}],rejected:0})).toString("base64");
  const preview=await readFile(pageFile,"utf8");
  const snap=preview.replace(/id="updates">[A-Za-z0-9+/=]*</,'id="updates">'+incoming+'<');
  await page.route(origin+"intake.html",r=>r.fulfill({contentType:"text/html",body:snap}));
  await page.goto(origin+"intake.html");
  await button("Product updates (1)").click();
  await page.getByText("1 awaiting review",{exact:false}).waitFor();
  await button("Confirm public use").click();
  await page.reload();
  await button("Product updates (1)").click();
  await page.getByText("0 awaiting review",{exact:false}).waitFor();
  // Phase 9: product-agent handoffs are drafted once, approved as a week, and any edit voids approval.
  const flow=await browser.newPage({offline:true,viewport:{width:1300,height:960}});
  flow.on("pageerror",e=>errors.push(e.message));
  flow.on("dialog",async d=>{if(d.type()==="alert")errors.push(d.message());await d.accept()});
  flow.setDefaultTimeout(10000);
  const v2=(id,change)=>({...example,version:2,id,featureStatus:"shipped",...change});
  const queued=[v2("medication-verbs",{}),v2("highlight-review",{featureStatus:"in-development",
    publicSummary:"We are building a review layer that highlights statements that need clarification beside the draft. It is still being refined."})];
  const pipelinePage=preview.replace(/id="updates">[A-Za-z0-9+/=]*</,'id="updates">'+Buffer.from(JSON.stringify({items:queued,rejected:0})).toString("base64")+"<");
  await flow.route("**/*",async route=>{
    const url=route.request().url();
    if(url===origin+"pipeline.html")return route.fulfill({contentType:"text/html",body:pipelinePage});
    const name=["inbox.js","inbox.css"].find(n=>origin+n===url);
    if(name)return route.fulfill({path:dir+"/"+name});
    errors.push(url);await route.abort();
  });
  const tab=name=>flow.getByRole("button",{name,exact:true});
  const studioRecords=()=>flow.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open("bringhurstdo.studio.v1");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const query=db.transaction("packages").objectStore("packages").getAll();
      db.close();
      query.onsuccess=()=>resolve(query.result.map(r=>({key:r.campaign?.planningKey,week:r.reviewWeek,body:r.drafts[0].body})));
    };
  }));
  await flow.goto(origin+"pipeline.html");
  await flow.getByText("2 product updates drafted into weekly review.").waitFor();
  const drafted=(await studioRecords()).filter(r=>r.key);
  assert.equal(drafted.length,2);
  assert.equal(new Set(drafted.map(r=>r.week)).size,1);
  assert(drafted.some(r=>/building/.test(r.body)&&/refined/.test(r.body)));
  await flow.reload();
  await tab("Product updates (2)").click();
  await flow.getByText("0 awaiting review · 0 waiting for a week · 2 drafted",{exact:false}).waitFor();
  assert.equal((await studioRecords()).length,3);
  await tab("Approve week").click();
  await flow.getByText("0 approved · 2 ready · 0 held").waitFor();
  const approveButton=flow.getByRole("button",{name:"Approve 2 for this week"});
  assert(await approveButton.isDisabled());
  await flow.getByText("I read every included caption",{exact:false}).click();
  await approveButton.click();
  await flow.getByText(/^2 approved for the week/).waitFor();
  const slots=await flow.evaluate(()=>JSON.parse(localStorage.getItem("studio.rehearsals.v1")));
  assert.equal(slots.length,2);
  assert.equal(new Set(slots.map(s=>s.when)).size,2);
  const weekFile=flow.waitForEvent("download");
  await tab("Download approved week").click();
  const approvedFile=JSON.parse(await readFile(await (await weekFile).path(),"utf8"));
  assert.equal(approvedFile.kind,"approved-week");
  assert.equal(approvedFile.posts.length,2);
  assert.equal(approvedFile.version,2);
  assert.doesNotMatch(JSON.stringify(approvedFile),/practice|local\.|note|blob/i);
  assert(approvedFile.posts.every(p=>/^[a-f0-9]{64}$/.test(p.approval)));
  await tab("Weekly board").click();
  await tab("Next week").click();
  const firstCaption=flow.locator("article textarea").first();
  await firstCaption.fill(await firstCaption.inputValue()+" Edited.");
  await tab("Approve week").click();
  await flow.getByText("1 approval expired because the draft changed.",{exact:false}).waitFor();
  await flow.getByText("1 approved · 1 ready · 0 held").waitFor();
  await flow.setViewportSize({width:390,height:844});
  assert(await flow.evaluate(()=>document.documentElement.scrollWidth<=390));
  await flow.screenshot({path:dir+"/approve-week.png",fullPage:true});
  // Phase 10: the approved week enters Ops as approved autopublish drafts, once, and only unaltered.
  await page.setViewportSize({width:1300,height:900});
  // Production's /ops/content/new renders the builder in create focus.
  await page.goto(origin+"editor-test.html");
  const weekInput=page.getByLabel("Approved-week file");
  const weekBytes=Buffer.from(JSON.stringify(approvedFile));
  await weekInput.setInputFiles({name:"week.approved.json",mimeType:"application/json",buffer:weekBytes});
  const schedule=page.getByRole("button",{name:"Schedule 2 approved posts"});
  await schedule.waitFor();
  assert(await schedule.isDisabled());
  await page.getByText("These 2 posts will publish automatically",{exact:false}).click();
  await schedule.click();
  await page.getByText("2 approved posts scheduled for autopublish.",{exact:false}).waitFor();
  const opsRecords=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("bringhurstdo.ops.contentPackages.v1")??"[]")
    .filter(r=>r.contentPackage.id.startsWith("content-package-studio-")));
  const imported=await opsRecords();
  assert.equal(imported.length,2);
  for(const r of imported){
    const [d]=r.platformDrafts;
    assert.deepEqual([d.status,d.autopublishEnabled,d.suggestedScheduleBucketId,d.publicationTargetId],["approved",true,"morning","offline-only"]);
    assert(approvedFile.posts.some(p=>p.caption===d.body&&p.when.startsWith(d.suggestedScheduledFor.slice(0,4))));
  }
  await page.reload();
  await weekInput.setInputFiles({name:"week.approved.json",mimeType:"application/json",buffer:weekBytes});
  await page.getByText("Already imported.").first().waitFor();
  assert(await page.getByRole("button",{name:"Schedule 0 approved posts"}).isDisabled());
  const tampered={...approvedFile,posts:approvedFile.posts.map(p=>({...p,caption:p.caption+" Edited after approval."}))};
  await weekInput.setInputFiles({name:"tampered.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(tampered))});
  await page.getByText("Changed after approval.",{exact:false}).first().waitFor();
  assert.equal((await opsRecords()).length,2);
  assert.deepEqual(errors,[]);
  console.log("Offline approvals, cancellation, invalidation, media briefs, writing, planner, handoffs, replenishment, reserve, campaigns, history, duplicates, weekly review, ZIP, revisions, mobile, media-linked editor save, automatic handoff drafting, weekly approval and approved-week import passed");
}finally{await browser.close()}
