import assert from "node:assert/strict";
import {libraryCards,parseProduct,productView} from "../lib/ops/product-view";
import {buildSocialPerformanceRows} from "../lib/ops/social-performance";
import {buildPublishCalendarRows,filterPublishCalendarRows} from "../lib/ops/publish-calendar";
import type {OpsContentPackageRecord} from "../lib/ops/types";

const sources=["syncsoap","syncsafety"];
const records=[{
  contentPackage:{id:"shared",title:"Sample",updatedAt:"2025-01-01",sourceProjectIds:sources},
  platformDrafts:sources.map(id=>({
    id,sourceProjectId:id,publishingProjectId:"bringhurstdo",platform:"LinkedIn",body:"Example",
    media:{assetLocation:id==="syncsoap"?"/ops-ig/example.png":"https://example.org/external.png"}
  })),
  publishedPosts:sources.map(id=>({id,platformDraftId:id,status:"posted",postedAt:"2025-01-01",platform:"LinkedIn"})),
  performanceSnapshots:[{publishedPostId:"syncsoap",numericMetrics:{impressions:100}}]
}] as unknown as OpsContentPackageRecord[];
const original=structuredClone(records);
const selected=productView(records,"syncsoap");
const other=productView(records,"syncsafety");
assert.equal(parseProduct("constructor"),"all");
assert.equal(productView(records,"bringhurstdo").length,0);
assert.equal(other[0].performanceSnapshots.length,0);
assert.equal(buildSocialPerformanceRows(other)[0].impressions,null);
assert.equal(buildSocialPerformanceRows(selected)[0].impressions,100);
assert.equal(libraryCards(selected)[0].posted,1);
assert.equal(libraryCards(selected)[0].asset,"/ops-ig/example.png");
assert.equal(libraryCards(other)[0].asset,undefined);
const rows=buildPublishCalendarRows(selected);
const options={today:"2026-01-01",includePosted:true};
assert.equal(filterPublishCalendarRows(rows,options).length,0);
assert.equal(filterPublishCalendarRows(rows,{...options,includeOlderPosts:true}).length,1);
assert.deepEqual(records,original);
console.log("Mixed-product drafts, measurements, previews and posted history passed.");
