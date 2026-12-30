import {build} from "esbuild";
import {chromium} from "playwright";
import {mkdtemp} from "node:fs/promises";

import {require as load} from "tsx/cjs/api";
import assert from "node:assert/strict";
const {inventory,archive}=load("../lib/ops/studio-drop.ts",import.meta.url);
const {announcement}=load("../lib/ops/studio-five.ts",import.meta.url);
const size=2097152;
const packages=(await inventory()).map(p=>({...p,parts:Math.ceil(p.size/size)}));
const dir=await mkdtemp(".studio-review/hosted-");
await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {HostedStudio} from "./app/ops/_components/hosted-studio";
createRoot(document.querySelector("main")).render(<HostedStudio initialRequests={[]} now={${Math.min(...packages.filter(p=>p.id===announcement).map(p=>p.received))}} packages={${JSON.stringify(packages)}}/>);
`},bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},banner:{js:"window.process={env:{NODE_ENV:'production'}};"},outfile:dir+"/test.js"});
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({serviceWorkers:"block",viewport:{width:1380,height:1260}});
 const unexpected=[];
 const saved=new Map();
 page.on("pageerror",e=>unexpected.push(e.message));
 const origin="http://localhost:48765";
 await page.route("**/*",async route=>{
   const url=route.request().url();
   if(url===origin+"/")return route.fulfill({contentType:"text/html",body:'<meta charset="utf-8"><link rel="stylesheet" href="/test.css"><main></main><script src="/test.js"></script>'});
   if([origin+"/test.js",origin+"/test.css"].includes(url))return route.fulfill({path:dir+new URL(url).pathname});
   const parsed=new URL(url);
   if(parsed.pathname==="/ops/api/studio/delivery" && route.request().method()==="GET")return route.fulfill({json:[]});
   if(parsed.pathname==="/ops/api/studio/handoff" && route.request().method()==="GET" && !parsed.search)return route.fulfill({json:[]});
   if(parsed.pathname==="/ops/api/studio/hosted"){
     if(route.request().method()==="POST"){
       const {digest,...row}=route.request().postDataJSON();
       saved.set(digest,{...row,version:row.version+1});
       return route.fulfill({json:{version:row.version+1}});
     }
     const digest=parsed.searchParams.get("digest");
     if(!parsed.searchParams.has("part"))return route.fulfill({json:saved.has(digest)?[saved.get(digest)]:[]});
     const i=Number(parsed.searchParams.get("part"));
     return route.fulfill({body:(await archive(digest)).subarray(i*size,(i+1)*size),contentType:"application/octet-stream"});
   }
   unexpected.push(url);return route.abort();
 });
 page.setDefaultTimeout(15000);
 const click=name=>page.getByRole("button",{name}).click();
 async function open(){
   await page.goto(origin);
   await click(/Announcement week/);
   await click("listen");
 }
 await open();
 await page.locator("figure img").evaluate(img=>img.decode());
 await page.waitForTimeout(300);
 await page.screenshot({path:dir+"/review.png"});
 await page.getByRole("textbox",{name:"Caption",exact:true}).fill("Edited for review");
 await click("Request changes");
 await page.getByRole("textbox",{name:"Caption",exact:true}).press("Control+Enter");
 assert.equal(saved.size,0);
 await click("Save and share request with Studio");
 await page.getByText("Queued for Studio pickup. Private note stays in Ops.").waitFor();
 await open();
 assert.equal(await page.getByRole("textbox",{name:"Caption",exact:true}).inputValue(),"Edited for review");
 await page.locator("summary").filter({hasText:/^Reserve/}).click();
 await click(/Carousel alternative/);
 await click("Slide 2");
 await page.locator("figure img").evaluate(img=>img.decode());
 assert.deepEqual(unexpected,[]);
 console.log("Hosted review interface and restored edits passed",dir);
}finally{await browser.close()}
