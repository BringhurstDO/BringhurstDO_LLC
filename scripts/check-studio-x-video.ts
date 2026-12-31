import assert from "node:assert/strict";
import {uploadXMediaChunked} from "../lib/ops/x-media-upload";
import {prepareXMediaForUpload} from "../lib/ops/social-media-normalize";
import {maxUploadBytesForContentType} from "../lib/ops/ops-media-kind";
import {inventory,archive} from "../lib/ops/studio-drop";
import {announcement} from "../lib/ops/studio-five";
import {parseStudioArchive} from "../lib/ops/studio-package";

async function test(){
 const local=(await inventory()).find(p=>p.id===announcement);
 const file=local?await parseStudioArchive(new Blob([new Uint8Array(await archive(local.digest))])):null;
 const clip=file?.blobs.get("rename");
 const bytes=clip?new Uint8Array(await clip.arrayBuffer()):new Uint8Array(6000000);
 assert.ok(bytes.length<=maxUploadBytesForContentType("video/mp4"));
 const prepared=await prepareXMediaForUpload({kind:"video",bytes,contentType:"video/mp4"});
 assert.equal(prepared.transformed,false);
 let chunks=0;
 const run=(state:string)=>uploadXMediaChunked({...prepared,uploadUrl:"https://example.invalid/upload",accessToken:"fixture"},{
  sleep:async()=>{},fetch:async(url,init)=>{
    if(String(url).endsWith("/initialize")){
      const payload=JSON.parse(String(init?.body));
      assert.equal(payload.media_category,"tweet_video");
      assert.equal(payload.total_bytes,bytes.length);
      return Response.json({data:{id:"123"}});
    }
    if(String(url).endsWith("/append")){chunks++;return new Response(null,{status:204})}
    return Response.json({data:{processing_info:{state:String(url).endsWith("/finalize")?"pending":state}}});
  }
 });
 assert.equal(await run("succeeded"),"123");
 assert.ok(chunks>0);
 console.log(clip?"rename.mp4":"fixture",bytes.length,"bytes",chunks,"mock chunks");
 await assert.rejects(run("failed"));
 await assert.rejects(run("pending"));
 console.log("Failed and unfinished processing rejected");
}
void test();
