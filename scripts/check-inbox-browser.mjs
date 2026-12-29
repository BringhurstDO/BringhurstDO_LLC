import {build} from "esbuild";
import {chromium} from "playwright";
import {readFile,mkdtemp} from "node:fs/promises";
import {createHash} from "node:crypto";
import {require as load} from "tsx/cjs/api";
import assert from "node:assert/strict";
const {parseStudioArchive}=load("../lib/ops/studio-package.ts",import.meta.url);
const zip=await readFile(".studio-review/pilot.zip");
const {packageId:id,revision}=await parseStudioArchive(new Blob([zip]));
const digest=createHash("sha256").update(zip).digest("hex");
const dir=await mkdtemp(".studio-review/pickup-");
await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {StudioInbox} from "./app/ops/_components/studio-inbox";
createRoot(document.querySelector("main")).render(<StudioInbox incoming={${JSON.stringify([{digest,id,revision}])}}/>);
`},bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},banner:{js:"window.process={env:{NODE_ENV:'production'}};"},outfile:dir+"/test.js"});
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({serviceWorkers:"block"});
 const unexpected=[];
 let reads=0;
 page.on("pageerror",e=>unexpected.push(e.message));
 const origin="http://localhost:48765";
 await page.route("**/*",async route=>{
   const url=route.request().url();
   if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<meta charset="utf-8"><link rel="stylesheet" href="/test.css"><main></main><script src="/test.js"></script>'});
   if([origin+"/test.js",origin+"/test.css"].includes(url))return route.fulfill({path:dir+new URL(url).pathname});
   if(url===origin+"/ops/api/studio/inbox?digest="+digest&&route.request().method()==="GET"){
     reads++;
     return route.fulfill({body:zip,contentType:"application/zip"});
   }
   unexpected.push(url);return route.abort();
 });
 page.setDefaultTimeout(15000);
 async function review(){
   await page.goto(origin);
   await page.getByText(/Studio deliveries.*1 in library/).click();
   await page.getByRole("button",{name:"Review "+id}).click();
   await page.getByText(/6 drafts.*9 assets/).first().waitFor();
 }
 await review();
 await page.screenshot({path:dir+"/preview.png"});
 const caption=page.locator("textarea").first();
 await caption.fill("Local review copy");
 await caption.blur();
 await review();
 assert.equal(await caption.inputValue(),"Local review copy");
 assert.equal(reads,1);
 assert.deepEqual(unexpected,[]);
 console.log("Automatic pickup and edited-caption reload passed",dir);
}finally{await browser.close()}
