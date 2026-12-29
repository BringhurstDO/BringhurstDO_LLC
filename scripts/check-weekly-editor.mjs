import {execFileSync} from "node:child_process";
import {build} from "esbuild";
import {chromium} from "playwright";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {require as requireTs} from "tsx/cjs/api";
const {pilotDigest}=requireTs("../lib/ops/themela-month.ts",import.meta.url);
const zip=await readFile(process.argv[2]??".studio-review/pilot.zip");
assert.equal(createHash("sha256").update(zip).digest("hex"),pilotDigest);
 const original="A parent may describe the first symptom while a child describes how it feels. Preserve who said what in the history.";
 const sample=[{sourceUpdate:{sourceProjectId:"syncsoap"},platformDrafts:[{id:"old",body:original,platform:"LinkedIn"}],
   publishedPosts:[{id:"public",platformDraftId:"old",platform:"LinkedIn",status:"posted",postedAt:"2024-02-01"}]}];
const dir=".studio-review/weekly";
await mkdir(dir,{recursive:true});
await build({stdin:{loader:"tsx",resolveDir:process.cwd(),contents:`
import {createRoot} from "react-dom/client";
import {StudioInbox} from "./app/ops/_components/studio-inbox";
import {library} from "./lib/ops/studio-library";
import {readStudio} from "./lib/ops/studio-package";
import {addCalendarDays,resolveOpsWeekBounds} from "./lib/ops/social-performance";
import example from "./docs/themela-public-handoff.json";
const intake={items:[{...example,version:2,id:"pilot-context",featureStatus:"shipped",
 topic:"Medication history and metformin",suggestedAssets:["instagram-post","educational-carousel"]}],rejected:0};
import {postedCandidates} from "./lib/ops/studio-reserve";
const archiveDemo=location.pathname.endsWith("/archive.html");
async function openPreview(){
 if(!archiveDemo&&!(await library()).packages.length){
  const bytes=Uint8Array.from(atob(document.querySelector("#pilot").textContent),c=>c.charCodeAt(0));
  const pkg=await readStudio(new Blob([bytes]));
  await library({...pkg,reviewWeek:addCalendarDays(resolveOpsWeekBounds().weekStart,7)});
 }
 createRoot(document.querySelector("#root")).render(<StudioInbox intake={archiveDemo?undefined:intake} previewHistory={archiveDemo?postedCandidates(${JSON.stringify(sample)}):undefined}/>);
}
openPreview();`},bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'},banner:{js:"window.process={env:{NODE_ENV:'development'}};"},outfile:dir+"/week.js"});
const file=dir+"/index.html";
await writeFile(file,`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; img-src blob:; media-src blob:; connect-src 'none'"><title>Themela | Weekly review</title><link rel="stylesheet" href="week.css"><body style="background:#f2f6f8;margin:0"><div id="root">Opening the local pilot...</div><script type="application/octet-stream" id="pilot">${zip.toString("base64")}</script><script src="week.js"></script>`);
await writeFile(dir+"/archive.html", (await readFile(file,"utf8")).replace(/<script type="application\/octet-stream".*?<\/script>/,""));
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({offline:true});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await page.goto(pathToFileURL(file).href);
 const cards=page.locator("article");
 await cards.nth(5).waitFor();
 assert.equal(await cards.count(),6);
 assert.equal(await page.locator('input[type=password]').count(),0);
 assert.equal(await page.locator("article input:checked").count(),0);
 const carousel=cards.filter({hasText:"5 slides"});
 await carousel.getByLabel("Slide 5").click();
 await carousel.locator("img").waitFor();
 assert.ok(await carousel.locator("img").getAttribute("alt"));
 await page.screenshot({path:dir+"/desktop.png"});
 await carousel.getByLabel("Private revision note").fill("Check wording");
 await page.reload();
 await carousel.getByRole("button",{name:"Return to draft"}).click();
 const card=cards.filter({has:page.locator('input[aria-label="Include demo"]')});
 await carousel.locator("input[type=checkbox]").check();
 await card.locator("input[type=checkbox]").check();
 await page.getByLabel(/I read every/).check();
 await page.getByText("Approve 2 for this week").click();
 await card.getByText("Withdraw approval").waitFor();
 await page.locator("summary").first().click();
 await page.getByRole("button",{name:"Approve week",exact:true}).click();
 await page.getByText(/Carousels stay local/).waitFor();
 const [download]=await Promise.all([page.waitForEvent("download"),page.getByText("Download approved week").click()]);
 const data=JSON.parse(await readFile(await download.path(),"utf8"));
 assert.equal(data.posts.length,1);
 assert.equal(data.posts[0].media[0].mime,"video/mp4");
 assert.ok(!JSON.stringify(data).includes("Check wording"));
 await page.getByRole("button",{name:"Review week",exact:true}).click();
 await card.locator("textarea").fill("Edited public caption");
 await page.getByText(/Earlier approval expired/).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await carousel.screenshot({path:dir+"/mobile.png"});
 const opportunities=page.getByRole("button",{name:/Review marketing opportunities/});
 await opportunities.click();
 await page.getByText(/Possible carousel match/).waitFor();
 await page.screenshot({path:dir+"/opportunities.png",fullPage:true});
 const [brief]=await Promise.all([page.waitForEvent("download"),page.getByText("Download media request").click()]);
 const request=JSON.parse(await readFile(await brief.path(),"utf8"));
 assert.match(request.requestId,/^thm-[0-9a-f]{32}$/);
 assert.equal(request.platform,"Instagram");
 assert.doesNotMatch(JSON.stringify(request),/Check wording|Edited public caption/);
 const archives={};
 const upload=async platform=>{
   const buffer=archives[platform]??=execFileSync("python",["-c",`
import sys,io,json,zipfile
src=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
m=json.loads(src.read("manifest.json"))
d=next(d for d in m["drafts"] if d["id"]=="context")
d.update(id=sys.argv[2],body="Check medication timing in this fictional example.")
m.update(packageId=sys.argv[1],drafts=[d],assets=[a for a in m["assets"] if a["id"] in d["media"]])
out=io.BytesIO()
with zipfile.ZipFile(out,"w") as z:
 z.writestr("manifest.json",json.dumps(m))
 for a in m["assets"]:z.writestr(a["file"],src.read(a["file"]))
sys.stdout.buffer.write(out.getvalue())
`,request.requestId,platform],{input:zip,maxBuffer:32000000});
   await page.locator("input[type=file]").setInputFiles({name:"return.zip",mimeType:"application/zip",buffer});
 };
 await upload("linkedin");
 await page.getByText(/Return needs one matching/).waitFor();
 await upload("instagram");
 await page.getByText("Imported as unscheduled drafts.").waitFor();
 await upload("instagram");
 await page.getByText(/Already imported/).waitFor();
 await page.getByRole("button",{name:/Product updates/}).click();
 await page.getByText(/Matched Studio return/).waitFor();
 assert.equal(await page.getByText("Download media request").count(),0);
 const reuse=await browser.newPage({offline:true});
 reuse.setDefaultTimeout(8000);
 reuse.on("pageerror",e=>errors.push(e.message));
 reuse.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await reuse.goto(pathToFileURL(file).href);
 await reuse.getByRole("button",{name:/Review marketing opportunities/}).click();
 await reuse.getByText(/Possible carousel match/).click();
 await reuse.getByText("Use this media in a new draft").click();
 await reuse.getByText(/Draft with linked media saved/).waitFor();
 await reuse.reload();
 await reuse.locator("article").nth(6).waitFor();
 assert.equal(await reuse.locator("article").count(),7);
 const archive=await browser.newPage({offline:true,viewport:{width:1200,height:1050}});
 archive.setDefaultTimeout(8000);
 archive.on("pageerror",e=>errors.push(e.message));
 archive.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await archive.goto(pathToFileURL(file).href);
 await archive.getByText("Manage posted history").click();
 const buffer=Buffer.from(JSON.stringify(sample));
 await writeFile(dir+"/example-history.json",buffer);
 await archive.getByLabel("Read history JSON").setInputFiles({name:"example-history.json",mimeType:"application/json",buffer});
 await archive.getByText(/Read posted copy for this session/).waitFor();
 await archive.getByRole("button",{name:"Review week",exact:true}).click();
 await archive.getByLabel("Next approval week").click();
 await archive.getByLabel("Search past posts").fill("parent");
 await archive.getByText(/Patient history .* LinkedIn/).click();
 await archive.screenshot({path:dir+"/archive.png",fullPage:true});
 await archive.getByText("Add to this week").click();
 await archive.getByText(/Added a LinkedIn draft/).waitFor();
 const post=archive.locator("article");
 assert.equal(await post.count(),1);
 assert.ok((await post.locator("textarea").inputValue()).endsWith(original));
 await post.locator("input[type=checkbox]").check();
 await archive.getByLabel(/I read every/).check();
 await archive.getByText("Approve 1 for this week").click();
 await post.getByText("Withdraw approval").waitFor();
 await post.getByText("Compare editorial approaches").click();
 await post.getByText(/Use Founder/).click();
 await archive.getByText(/Earlier approval expired/).waitFor();
 assert.ok((await post.locator("textarea").inputValue()).endsWith(original));
 await post.getByText("Restore previous caption").click();
 await archive.reload();
 await archive.getByLabel("Next approval week").click();
 await post.getByText(/Original LinkedIn post/).click();
 assert.equal(await post.count(),1);
 assert.ok((await post.locator("textarea").inputValue()).endsWith(original));
 const demo=await browser.newPage({offline:true,viewport:{width:1200,height:1000}});
 demo.setDefaultTimeout(6000);
 await demo.goto(pathToFileURL(dir+"/archive.html").href);
 await demo.getByText(/Patient history .* LinkedIn/).click();
 assert.equal(await demo.getByText("Approve 0 for this week").count(),0);
 await demo.screenshot({path:dir+"/archive.png",fullPage:true});
 assert.deepEqual(errors,[]);
 console.log("Offline review passed");
}finally{await browser.close()}
