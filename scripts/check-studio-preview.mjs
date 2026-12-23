import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";

import {writeFile} from "node:fs/promises";
import {build} from "esbuild";

if (process.argv.includes("--builder")){
  await writeFile(".studio-review/test.html", '<div id="root"></div><script src="test.js"></script>');
await build({stdin:{contents:`
import {createRoot} from 'react-dom/client';
import {ContentPackageBuilder} from './app/ops/_components/content-package-builder';
import {opsDashboardData as data} from './lib/ops/mock-data';
window.fetch=async()=>{throw Error("offline")};
createRoot(document.getElementById('root')).render(<ContentPackageBuilder {...data} publicationTargets={[]} focus="create" aiStatus={{enabled:false}} storageMode="local-browser" initialRecords={[]}/>);
`,loader:"tsx",resolveDir:process.cwd()},bundle:true,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'},banner:{js:"window.process={env:{NODE_ENV: 'development'}};"},outfile:".studio-review/test.js"});

}
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ offline: true, viewport: {width:1280,height:860} });
  const requests = [];
  page.on("request", r => {if (!r.url().startsWith("file:")) requests.push(r.url())});
  page.on("pageerror", e => console.error(e.stack));
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL(".studio-review/themela-health/pkg-themela-lab-review/1/index.html").href);
  const cards = page.locator("article");
  assert.equal(await cards.count(),6);
  await page.waitForFunction(()=>document.querySelector("video")?.videoWidth===1080);
  await page.locator("video").evaluate(async v=>{v.currentTime=6;await new Promise(resolve=>v.onseeked=resolve)});
  await page.screenshot({path:".studio-review/preview.png"});
  const carousel = cards.nth(4);
  for (const [i,name] of ["meaning","current","past","plan","review"].entries()){
    await carousel.locator("figure button").nth(i).click();
    assert.equal(await carousel.locator("img").getAttribute("src"),name+".png");
  }
  const card = cards.first();
  await card.locator("input").fill("private test note");
  await card.getByText("Keep",{exact:true}).click();
  await card.locator("textarea").fill("Public sample");
  assert(await card.locator(".primary").isDisabled());
  await card.getByText("Keep",{exact:true}).click();
  await page.reload();
  assert.equal(await card.locator("textarea").inputValue(),"Public sample");
  const download = page.waitForEvent("download");
  await card.locator(".primary").click();
  const data=JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.deepEqual(data,{brand:"themela-health",packageId:"themela-lab-review",revision:1,id:"demo",body:"Public sample"});
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  if (process.argv.includes("--builder")){
    page.on("dialog", dialog=>dialog.accept());
    await page.goto(pathToFileURL(".studio-review/test.html").href);
    await page.locator('input[type=file][accept=".json"]').first().setInputFiles(await (await download).path());
    await page.getByText("Loaded for editing. No destination selected.").waitFor();
    assert(await page.evaluate(()=>[...document.querySelectorAll("textarea")].some(t=>t.value==="Public sample")));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("bringhurstdo.ops.contentPackages.v1")||"[]").length),0);
    console.log("Builder received caption without creating scheduled records");
  }
  assert.deepEqual(requests,[]);
  console.log("Offline preview, slides, review reset, persistence, caption isolation and mobile width passed");
} finally {await browser.close()}

