import {build} from "esbuild";
import {chromium} from "playwright";
import {mkdir,writeFile,readFile,mkdtemp} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {require as requireTs} from "tsx/cjs/api";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const {launch,chapters,captureRule}=requireTs("../lib/ops/themela-launch.ts",import.meta.url);
const {claimIssue}=requireTs("../lib/ops/studio-planning.ts",import.meta.url);
const {scanHandoffs}=requireTs("../lib/ops/studio-intake.ts",import.meta.url);
const dir=".studio-review/launch";
await mkdir(dir,{recursive:true});
const intake=await scanHandoffs();
assert.equal(launch.length,12);
for(const p of launch)assert.equal(claimIssue(p.body),"",p.title);
await writeFile(dir+"/campaign.md",["# Themela Health | Four-week launch","Drafts for review only. Verify release status and rights.",...launch.flatMap((p,i)=>[
 ...(i%3?[]:["## Week "+p.week+" | "+chapters[p.week-1]]),"### "+p.title,p.channel+" / "+p.format,p.body,...(p.shot?["Studio | "+p.shot]:[])
])].join("\n\n")+"\n");
await writeFile(dir+"/shot-list.json",JSON.stringify({brand:"themela-health",instructions:captureRule,
 items:launch.filter(p=>p.shot).map(p=>({packageId:p.key,platform:p.channel,format:p.format,shot:p.shot}))},null,2));
await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {StudioInbox} from "./app/ops/_components/studio-inbox";
const intake=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.getElementById("updates").textContent),c=>c.charCodeAt(0))));
createRoot(document.querySelector("#root")).render(<StudioInbox initialView="launch" offline intake={intake}/>);
`},bundle:true,minify:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},banner:{js:"window.process={env:{NODE_ENV:'production'}};"},outfile:dir+"/launch.js"});
const file=dir+"/index.html";
await writeFile(file,`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; media-src blob:; img-src blob:; connect-src 'none'; form-action 'none'">
<title>Themela Health | Launch review</title><link rel="stylesheet" href="launch.css">
<body style="background:#f3f7f9;margin:0"><div id="root">Opening local drafts...</div><script id="updates" type="application/octet-stream">${Buffer.from(JSON.stringify(intake)).toString("base64")}</script><script src="launch.js"></script></body></html>`);
if(process.argv.includes("--build-only"))process.exit(0);
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({offline:true,viewport:{width:1320,height:1160}});
 const errors=[];
 page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 page.setDefaultTimeout(6000);
 await page.goto(pathToFileURL(file).href);
 const button=name=>page.getByRole("button",{name,exact:typeof name==="string"});
 const cards=page.locator("article");
 await cards.nth(2).waitFor();
 await page.screenshot({path:dir+"/preview.png",fullPage:true});
 assert.equal(await button("Approve week").count(),0);
 for(let i=1;i<=4;i++){
   await button(new RegExp("^Week "+i)).click();
   assert.equal(await cards.count(),3);
   for(let j=0;j<3;j++)assert.equal(await cards.nth(j).locator("textarea").inputValue(),launch[(i-1)*3+j].body);
 }
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator("section").first().screenshot({path:dir+"/mobile.png"});
 await button(/^Week 2/).click();
 const copy=cards.first().locator("textarea");
 await copy.fill("Edited launch caption.");
 await page.reload();
 await button(/^Week 2/).click();
 assert.equal(await copy.inputValue(),"Edited launch caption.");
 await button("Add to weekly review").click();
 await button("Open saved draft").click();
 assert.equal(await cards.locator("textarea").first().inputValue(),"Edited launch caption.");
 await button("Launch campaign").click();
 const auto=intake.items.some(i=>i.publicSummary===launch[2].body);
 if(auto)await button("Open saved draft").click();
 if(!auto){await button(/^Week 2/).click();await button("Open saved draft").click()}
 {
   assert.equal(await page.locator('input[type="password"]').count(),0);
   await cards.first().locator('input[type="checkbox"]').check();
   await page.getByLabel(/I read every/).check();
   await button("Approve 1 for this week").click();
   const target=page.getByLabel("Test destination");
   await target.selectOption({index:1});
   await button("Check exact post").click();
   await button("Confirm test destination").click();
   await page.getByText(/Local check passed/).waitFor();
   await cards.first().screenshot({path:dir+"/delivery-check.png"});
   await button("Cancel local check").click();
   await target.selectOption({index:2});
   await button("Check exact post").click();
   await button("Confirm test destination").click();
   await page.getByText(/Local check passed/).waitFor();
   await cards.first().locator("textarea").fill("A new local edit.");
   await page.getByText(/Earlier approval expired/).waitFor();
   assert.equal(await target.count(),0);
 }
 if(!auto){await button("Launch campaign").click();await button("Review this week").click()}
 const zip=execFileSync("python",["-c",`
import sys,io,json,zipfile
src=zipfile.ZipFile(".studio-review/pilot.zip")
m=json.loads(src.read("manifest.json"))
d=next(d for d in m["drafts"] if d["id"]=="context")
d.update(id="instagram",body="Test draft for local media validation.")
m.update(packageId="themela-launch-v1-2",drafts=[d],assets=[a for a in m["assets"] if a["id"] in d["media"]])
out=io.BytesIO()
with zipfile.ZipFile(out,"w") as z:
 z.writestr("manifest.json",json.dumps(m))
 for a in m["assets"]:z.writestr(a["file"],src.read(a["file"]))
sys.stdout.buffer.write(out.getvalue())
`],{maxBuffer:32000000});
 const upload=()=>page.locator('input[accept=".zip"]').setInputFiles({name:"demo.zip",mimeType:"application/zip",buffer:zip});
 await upload();
 await page.getByText("Imported as unscheduled drafts.").waitFor();
 assert.equal(await cards.count(),auto?2:1);
 await cards.first().locator("textarea").fill("Local carousel edit.");
 await upload();
 await page.getByText(/Already imported/).waitFor();
 assert.equal(await cards.first().locator("textarea").inputValue(),"Local carousel edit.");
 assert.equal(await page.locator("input:checked").count(),0);
 const drop=await mkdtemp(resolve(dir,"test-drop-"));
 await writeFile(drop+"/repeat.zip",zip);
 await writeFile(drop+"/rejected.public.json","{}");
 await page.getByText("Studio tools",{exact:true}).click();
 await page.locator("input[webkitdirectory]").setInputFiles(drop);
 await page.getByText(/0 new packages/).waitFor();
 await button("Content reserve").click();
 const history=[{sourceUpdate:{sourceProjectId:"syncsoap"},platformDrafts:[{id:"a",platform:"LinkedIn",body:"Keep the speaker and date together in a clinical history."}],publishedPosts:[{status:"posted",platform:"LinkedIn",platformDraftId:"a",postedAt:"2024-01-01"}],privateNotes:"never retained"}];
 await page.getByLabel("Read history JSON").setInputFiles({name:"sample.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(history))});
 await button("Remember posted history locally").click();
 const remembered=await page.evaluate(()=>localStorage.getItem("studio.themela.posted.v1"));
 assert.doesNotMatch(remembered,/never retained/);
 await page.reload();
 await page.getByText("Studio tools",{exact:true}).click();
 await button("Content reserve").click();
 await page.getByText("Keep the speaker and date together in a clinical history.",{exact:true}).waitFor();
 await button("Forget remembered history").click();
 assert.equal(await page.evaluate(()=>localStorage.getItem("studio.themela.posted.v1")),null);
 assert.deepEqual(errors,[]);
 console.log("Launch passed: 12 drafts, 4 weeks, narrow layout, test destination, cancellation, edit expiry, ZIP association and replay, no network requests.");
}finally{await browser.close()}
