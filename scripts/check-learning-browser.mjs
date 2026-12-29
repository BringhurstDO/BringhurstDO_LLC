import {build} from "esbuild";
import {chromium} from "playwright";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const dir=".studio-review/learning";
await mkdir(dir,{recursive:true});
const now=Date.parse("2027-01-18T20:00Z");
const capturedAt="2027-01-18T15:00:00Z";
const posts=Array.from({length:10},(_,i)=>({channel:["Company LinkedIn","Personal LinkedIn","Instagram","Facebook","X"][i%5],
  postedAt:i<5?"2027-01-06T14:00:00Z":"2027-01-13T14:00:00Z",capturedAt,impressions:800+50*i,engagement:i+4,
  campaign:"example",content:"post-"+i}));
const outcomes=posts.map(({campaign,content},i)=>({campaign,content,capturedAt,qualifiedVisits:i+1,demoRequests:i%2,pilotInquiries:i===9?1:0}));
await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import {createRoot} from "react-dom/client";
import {CampaignLearning} from "./app/ops/_components/campaign-learning";
createRoot(document.querySelector("main")).render(<CampaignLearning now={${now}} connected posts={${JSON.stringify(posts)}}/>);
`},bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},outfile:dir+"/test.js"});
const {css}=await postcss([tailwind()]).process('@import "tailwindcss" source(none); @source "./app/ops/_components/campaign-learning.tsx";',{from:resolve("test.css")});
await writeFile(dir+"/test.css",css);
await writeFile(dir+"/index.html",'<meta charset=utf-8><link rel="stylesheet" href="test.css"><body style="padding:30px;background:#eff5f9"><p style="margin-bottom:16px;font-weight:bold">Illustrative data only · Local review</p><main></main><script src="test.js"></script>');
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({offline:true,viewport:{width:1250,height:940}});
 await page.clock.setFixedTime(new Date(now));
 page.setDefaultTimeout(6000);
 await page.goto(pathToFileURL(resolve(dir,"index.html")).href);
 const load=rows=>page.getByLabel("Campaign outcomes").setInputFiles({name:"example.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(rows))});
 await page.locator("summary").click();
 await load(outcomes);
 await page.getByText("10 rows loaded in this tab.").waitFor();
 await page.locator("summary").click();
 await page.screenshot({path:dir+"/example.png",fullPage:true});
 await page.getByText("Accept experiment").click();
 await page.getByText(/Accepted · No calendar changes/).waitFor();
 await page.getByText(/Earlier week/).click();
 await page.getByText(/Later week/).click();
 await page.getByText(/Accepted · No calendar changes/).waitFor();
 await page.locator("summary").click();
 await load([...outcomes,outcomes[0]]);
 await page.getByText(/Import rejected/).waitFor();
 assert.equal(await page.getByText(/Accepted · No calendar changes/).count(),1);
 console.log("Metrics preview, week comparison, local decision and rejected import passed");
}finally{await browser.close()}
