import {build} from "esbuild";
import {chromium} from "playwright";
import {mkdtemp} from "node:fs/promises";
import {createHash} from "node:crypto";
import {require as load} from "tsx/cjs/api";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,copyFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {NextRequest} from "next/server.js";
const local=path=>load("../"+path+".ts",import.meta.url);
const {scanReady}=local("lib/ops/studio-pickup");
const {inventory,archive}=local("lib/ops/studio-drop");
const {resolveFive,announcement}=local("lib/ops/studio-five");
const {opsDashboardData:d}=local("lib/ops/mock-data");
const matches=resolveFive(d.publicationTargets,d.accountRegistry);
assert.ok(matches.every(m=>m.name));
const founder=d.publicationTargets.find(t=>t.accountId==="account-founder-linkedin");
for(const targets of [d.publicationTargets.filter(t=>t!==founder),[...d.publicationTargets,founder]])
 assert.equal(resolveFive(targets,d.accountRegistry).at(-1).name,null);
const dir=await mkdtemp(".studio-review/outbox-");
const ready=join(dir,"ready");
await mkdir(ready);
const files=["themela-encounter-soap",announcement,...[1,2,3,4,5].map(i=>"themela-five-reserve-0"+i)];
for(const id of files){
 const file=id+"-r1.zip";
 await copyFile(join("../SyncSOAP/output/studio/ops-outbox/ready",file),join(ready,file));
}
await writeFile(join(ready,"themela-week-r1.zip"),"legacy");
const scan=()=>scanReady(ready,dir);
assert.equal((await scan()).filter(r=>r.status==="accepted").length,7);
assert.equal((await scan()).filter(r=>r.status==="duplicate").length,7);
const first=await inventory(dir);
function revision(n,mode){
 execFileSync("python",["-c",`
import json,zipfile,sys
src,dst,n,mode=sys.argv[1:]
with zipfile.ZipFile(src) as z: files={f:z.read(f) for f in z.namelist()}
m=json.loads(files["manifest.json"])
m["revision"]=int(n)
m["drafts"][0]["body"]="Revised company copy"
if mode=="bad":m["drafts"][1]["id"]="rename--unknown"
files["manifest.json"]=json.dumps(m).encode()
with zipfile.ZipFile(dst,"w") as z:
 for k,v in files.items():z.writestr(k,v)
`,join("../SyncSOAP/output/studio/ops-outbox/ready",announcement+"-r1.zip"),join(ready,announcement+"-r"+n+".zip"),String(n),mode]);
}
const intake=await local("lib/ops/studio-intake").scanHandoffs();
process.env.NODE_ENV="development";
process.env.OPS_BASIC_AUTH_USERNAME="local-fixture";
process.env.OPS_BASIC_AUTH_PASSWORD_SHA256=createHash("sha256").update("fixture-only").digest("hex");
const {middleware}=local("middleware");
const origin="http://localhost:48765";
const auth=async (url,login)=>middleware(new NextRequest(url,{headers:login?{authorization:"Basic "+Buffer.from("local-fixture:fixture-only").toString("base64")}: {}}));
assert.equal((await auth(origin+"/ops/api/studio/inbox",false)).status,401);
const {decisions}=local("lib/ops/studio-decisions");
const launchDigest=first.find(r=>r.id===announcement).digest;
const endpoint=origin+"/ops/api/studio/decisions";
assert.equal((await auth(endpoint,false)).status,401);
const {POST}=local("app/ops/api/studio/decisions/route");
async function requestDecision(input,source=origin){
 const body=JSON.stringify(input);
 const request=new Request(endpoint,{method:"POST",headers:{"origin":source,"content-type":"application/json","content-length":String(Buffer.byteLength(body))},body});
 const cwd=process.cwd();
 try{process.chdir(dir);return await POST(request)}
 finally{process.chdir(cwd)}
}
assert.equal((await requestDecision({digest:launchDigest,asset:"rename"},"https://wrong.invalid")).status,403);
assert.equal((await requestDecision({digest:launchDigest,asset:"rename",schedule:true})).status,409);
const loadState=asset=>decisions({digest:launchDigest,asset},undefined,dir);
const held=await loadState("thursday");
const testTime=(await loadState("listen")).calendar.days[1].items[0].when;
const payload=(asset,option)=>({digest:launchDigest,asset,action:"approve",version:0,
 selected:[{when:testTime,intent:option.intent,binding:option.binding,body:"Review the note.",edit:""}]});
const save=data=>decisions(data,"fixture",dir);
await assert.rejects(save(payload("thursday",held.options[0])));
const trial=payload("listen",(await loadState("listen")).options[0]);
await assert.rejects(save({...trial,approved:true}));
await assert.rejects(save({...trial,selected:[{...trial.selected[0],when:"2001-01-01T10:00:00.000Z"}]}));
await assert.rejects(save({...trial,selected:[...trial.selected,{...trial.selected[0],intent:"personal-linkedin"}]}));
assert.equal((await loadState("listen")).version,0);
const concurrent=await Promise.allSettled([save(trial),save(trial)]);
assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1);
const conflict=payload("rename",(await loadState("rename")).options[0]);
await assert.rejects(save(conflict),/window/);
let incoming=first;
await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {StudioInbox} from "./app/ops/_components/studio-inbox";
createRoot(document.querySelector("main")).render(<StudioInbox matches={${JSON.stringify(matches)}} intake={${JSON.stringify(intake)}} incoming={window.incoming}/>);
`},bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},banner:{js:"window.process={env:{NODE_ENV:'production'}};"},outfile:dir+"/test.js"});
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({serviceWorkers:"block",viewport:{width:1380,height:1390}});
 const unexpected=[];
 let reads=0;
 page.on("pageerror",e=>unexpected.push(e.message));

 await page.route("**/*",async route=>{
   const url=route.request().url();
   if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<script>window.incoming='+JSON.stringify(incoming)+'</script><meta charset="utf-8"><link rel="stylesheet" href="/test.css"><main></main><script src="/test.js"></script>'});
   if([origin+"/test.js",origin+"/test.css"].includes(url))return route.fulfill({path:dir+new URL(url).pathname});
   if(url===endpoint&&route.request().method()==="POST"){
     assert.equal((await auth(url,true)).status,200);
     const input=route.request().postDataJSON();
     const result=await requestDecision(input);
     return route.fulfill({status:result.status,json:await result.json()});
   }
   const digest=new URL(url).searchParams.get("digest");
   if(digest&&url===origin+"/ops/api/studio/inbox?digest="+digest&&route.request().method()==="GET"){
     assert.equal((await auth(url,true)).status,200);
     const zip=await archive(digest,dir);
     reads++;
     return route.fulfill({body:zip,contentType:"application/zip"});
   }
   unexpected.push(url);return route.abort();
 });
 page.setDefaultTimeout(15000);
 const button=name=>page.getByRole("button",{name,exact:true});
 const caption=page.locator("textarea").first();
 async function review(){
   await page.goto(origin);
   await button("Company LinkedIn").waitFor();
   assert.equal(await page.locator('nav[aria-label="Creatives"] button').count(),3);
   assert.equal(await page.locator('nav[aria-label="Caption variants"] button').count(),5);
   assert.equal(await page.locator('nav[aria-label="Collections"] button').count(),7);
 }
 await review();
 await page.locator("figure video").first().waitFor();
 const expand=()=>button("Review five captions together").click();
 await expand();
 await button("Select all eligible (5)").click();

 const companyTime=page.getByLabel("Test time · Company LinkedIn");
 const original=await companyTime.inputValue();
 assert.notEqual(original,await page.getByLabel("Test time · Instagram").inputValue());
 await companyTime.selectOption({index:1});
 assert.notEqual(await companyTime.inputValue(),original);
 const founderTime=page.getByLabel("Test time · Personal LinkedIn");
 assert.notEqual(await founderTime.inputValue(),original);
 await founderTime.selectOption({index:12});
 assert.match(await page.locator("article").nth(1).locator("b").last().innerText(),/6:00 PM/);
 await button("Restore suggested times").click();
 assert.equal(await companyTime.inputValue(),original);
 await page.getByText("Proposed week · New York time").locator("..").locator("div").first().screenshot({path:dir+"/calendar.png"});
 await page.locator("section").filter({has:button("Approve selected locally (5)")}).last().screenshot({path:dir+"/approval.png"});
 await button("Approve selected locally (5)").click();
 await button("Withdraw Personal LinkedIn").waitFor();
 assert.equal((await loadState("rename")).entries.length,5);
 await review();
 await expand();
 await button("Simulate failure").first().click();
 await button("Retry simulation").click();
 await page.getByText("Test delivery · simulated").waitFor();
 await button("Cancel simulation").first().click();
 await page.getByText("Test delivery · cancelled").waitFor();
 await button("Withdraw Personal LinkedIn").click();
 await page.getByText("Local decision withdrawn.").waitFor();
 assert.equal((await loadState("rename")).entries.length,4);
 const {drill}=local("scripts/studio-recovery");
 const recovery=await drill(dir);
 assert.equal(recovery.summary.decisionVersions,3);
 const recovered=await decisions({digest:launchDigest,asset:"rename"},undefined,recovery.restored);
 assert.equal(recovered.entries.length,4);
 assert.ok(!recovered.entries.some(e=>e.intent==="personal-linkedin"));
 await button("Edit Company LinkedIn").click();
 await caption.fill("Changed after approval");
 await expand();
 await page.getByText(/Previous decision no longer matches/).waitFor();
 await button("Withdraw Company LinkedIn").click();
 await page.getByText("Local decision withdrawn.").waitFor();
 await button("Close group review").click();
 await page.getByRole("button",{name:/^The encounter dashboard/}).click();
 await page.locator("figure img").first().evaluate(async image=>{await image.decode();if(!image.naturalWidth)throw Error("Missing image")});
 await page.waitForTimeout(350);
 await page.screenshot({path:dir+"/weekly.png"});

 await button("Carousel alternative").click();
 await page.getByRole("button",{name:"2",exact:true}).click();
 await page.locator("figure img").first().evaluate(image=>image.decode());
 await page.waitForTimeout(300);
 await page.screenshot({path:dir+"/carousel.png"});
 await button("Proposed week · Dec 28, 2026").click();
 await page.getByRole("button",{name:/^Introducing Themela/}).click();
 await button("Personal LinkedIn").click();
 await page.getByText(/Registry · Kyle Bringhurst LinkedIn/).waitFor();
 await caption.fill("Founder edit");
 await button("Revise").first().click();
 await button("Company LinkedIn").click();
 await caption.fill("Previous edit");
 await page.getByRole("button",{name:/^Stopped on Thursday/}).click();
 await page.getByText(/Held · Await release verification/).waitFor();
 await button("Undated · Reserve 1").click();
 await page.getByText(/Undated reserve · 3/).waitFor();
 await button("Undated · Reserve 2").click();
 await page.getByText(/Undated reserve · 3/).waitFor();
 for(const i of [3,4,5]){
   await button("Undated · Reserve "+i).click();
   await page.getByText(/Undated reserve · 3/).waitFor();
 }
revision(1,"conflict");revision(2,"valid");revision(3,"bad");
const results=await scan();
assert.deepEqual(results.filter(r=>r.file.startsWith(announcement)).map(r=>r.status),["rejected","accepted","rejected"]);
const later=await inventory(dir);
assert.equal(later.length,8);
 await assert.rejects(decisions({digest:launchDigest,asset:"rename"},undefined,dir));
 incoming=later;
 await review();
 assert.equal(await caption.inputValue(),"Revised company copy");
 await page.getByText(/Changed · Compare/).click();
 await page.getByText("Previous edit").waitFor();
 await page.getByRole("button",{name:/^Introducing Themela/}).click();
 await button("Personal LinkedIn").click();
 assert.equal(await caption.inputValue(),"Founder edit");
 await page.getByText("Recover Studio edits").click();
 const downloaded=page.waitForEvent("download");
 await button("Download private edits").click();
 const backup=await (await downloaded).path();
 await page.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.endsWith(".rename--personal-linkedin"))localStorage.removeItem(k)});
 await page.getByLabel("Restore missing edits").setInputFiles(backup);
 await page.getByText(/1 restored ·/).waitFor();
 await button("Personal LinkedIn").click();
 assert.equal(await caption.inputValue(),"Founder edit");
 await page.getByText("UNSCHEDULED　/　REVISE").waitFor();
 await review();
 assert.equal(reads,8);
 assert.deepEqual(unexpected,[]);
 console.log("Pickup, auth, groups, reserve, holds, account separation, revision and edits passed",dir);
}finally{await browser.close()}
