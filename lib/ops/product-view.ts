import type {OpsContentPackageRecord, OpsProjectId} from "./types";

export const products = {
  all: "All products",
  syncsoap: "Themela Health",
  syncsafety: "SyncSafe",
  bringhurstdo: "BringhurstDO",
} satisfies Record<OpsProjectId | "all", string>;
export type Product = keyof typeof products;

export function parseProduct(value?: string): Product {
  return value && Object.hasOwn(products,value) ? value as Product : "all";
}

function source(draft:OpsContentPackageRecord["platformDrafts"][number],sources:OpsProjectId[]){
  return draft.sourceProjectId ?? (sources.length===1?sources[0]:draft.projectId);
}

// For display only. Never pass this projection to a persistence adapter.
export function productView(records: OpsContentPackageRecord[], product: Product) {
  if(product==="all") return records;
  return records.flatMap(record=>{
    const sources=record.contentPackage.sourceProjectIds ?? [];
    const platformDrafts=record.platformDrafts.filter(d=>
      source(d,sources)===product);
    if(!platformDrafts.length && (record.platformDrafts.length || !sources.includes(product)))return [];
    const ids=new Set(platformDrafts.map(d=>d.id));
    const publishedPosts=record.publishedPosts.filter(post=>ids.has(post.platformDraftId));
    const posts=new Set(publishedPosts.map(post=>post.id));
    return [{...record,platformDrafts,publishedPosts,
      performanceSnapshots:record.performanceSnapshots.filter(s=>posts.has(s.publishedPostId))}];
  });
}

export function previewAsset(url?:string){
  return url&&/^\/ops-ig\/[\w./-]+\.(png|jpg|jpeg|webp|gif)$/i.test(url)&&!url.includes("..") ? url : undefined;
}

export function libraryCards(records:OpsContentPackageRecord[]){
  return records.map(({contentPackage:p,platformDrafts:drafts,publishedPosts})=>{
    const asset=drafts.map(d=>d.media?.assetLocation).find(previewAsset);
    return {
      id:p.id,title:p.title,status:p.status,updated:p.updatedAt,
      count:drafts.length,posted:publishedPosts.filter(post=>post.status==="posted").length,
      channels:[...new Set(drafts.map(d=>d.platform))],
      brands:[...new Set(drafts.length?drafts.map(d=>source(d,p.sourceProjectIds??[])):p.sourceProjectIds)],
      headline:drafts.find(d=>d.media?.overlayApproved)?.media.overlayHeadline || drafts[0]?.title || p.title,
      asset,
    };
  }).sort((a,b)=>b.updated.localeCompare(a.updated));
}
