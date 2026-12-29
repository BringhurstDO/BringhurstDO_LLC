import {isFive,validateFive} from "./studio-five";
import { z } from "zod";

const id = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const dimension = z.number().int().positive().max(4096);
const copy = (max: number) => z.string().max(max).refine(v => !!v.trim() && !v.includes("\0"));
const schema = z.object({
  version: z.literal(1), brand: z.literal("themela-health"), synthetic: z.literal(true),
  packageId: id, revision: z.number().int().positive().max(2147483647), status: z.literal("draft"),
  assets: z.array(z.object({
    id, file: z.string(), mime: z.enum(["image/png","video/mp4"]),
    width: dimension, height: dimension, bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/), alt: copy(1000),
  }).strict()).max(32),
  drafts: z.array(z.object({id, body: copy(5000), media: z.array(id).max(32)}).strict()).min(1).max(32),
}).strict();

import type { Brand, Campaign } from "./studio-reserve";

export type StudioPackage = Omit<z.infer<typeof schema>, "brand"|"synthetic"> & {
  brand:Brand;
  synthetic?:true;
  campaign?:Campaign;
  reviewWeek?: string; // Local library metadata, never accepted from the ZIP.
  digest: string;
  blobs: Map<string,Blob>;
};
const mb = 1024*1024;
function check(ok: unknown, reason = "Invalid or unsupported Studio ZIP."): asserts ok {
  if (!ok) throw Error(reason);
}

async function hash(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,"0")).join("");
}

const table = Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc32(data: Uint8Array) {
  let crc = -1;
  for(const b of data) crc = table[(crc^b)&255]^(crc>>>8);
  return (crc^-1)>>>0;
}

// Narrow Studio ZIP profile. Never extract paths. Check both headers and cap
// streamed output independently of the declared uncompressed length.
async function unpack(raw: ArrayBuffer) {
  const view = new DataView(raw);
  const u16 = (i:number)=>view.getUint16(i,true);
  const u32 = (i:number)=>view.getUint32(i,true);
  const end = raw.byteLength-22;
  check(end>=0 && u32(end)===0x06054b50 && !u32(end+4) && !u16(end+20));
  const count = u16(end+10), offset = u32(end+16);
  check(count>0 && count<=33 && u16(end+8)===count && offset+u32(end+12)===end && end-offset<=65536);
  const files = new Map<string,ArrayBuffer>();
  let p=offset, local=0, total=0;
  for(let n=0;n<count;n++){
    check(u32(p)===0x02014b50 && u32(p+42)===local && !u16(p+34));
    const mode = u32(p+38)>>>28;
    const flags=u16(p+8), method=u16(p+10), length=u16(p+28);
    check((mode===0||mode===8) && !(flags & ~0x808) && (method===0||method===8));
    const name = String.fromCharCode(...new Uint8Array(raw,p+46,length));
    check(/^(manifest\.json|[a-z0-9_-]{1,80}\.(png|mp4))$/.test(name) && !files.has(name));
    check(u32(local)===0x04034b50 && u16(local+6)===flags && u16(local+8)===method &&
      u16(local+26)===length && String.fromCharCode(...new Uint8Array(raw,local+30,length))===name);
    const size=u32(p+24), compressed=u32(p+20), crc=u32(p+16);
    total+=size;
    check(size>0 && size<=(name==="manifest.json"?131072:32*mb) && total<=96*mb);
    const start=local+30+length+u16(local+28);
    const stop=start+compressed;
    check(stop<=offset);
    const descriptor=flags&8 ? stop+4 : local+14;
    if(flags&8) check(u32(stop)===0x08074b50);
    check(u32(descriptor)===crc && u32(descriptor+4)===compressed && u32(descriptor+8)===size);
    const output=new Uint8Array(size);
    let written=0;
    const stream=new Blob([raw.slice(start,stop)]).stream();
    const decoded=method?stream.pipeThrough(new DecompressionStream("deflate-raw")):stream;
    await decoded.pipeTo(new WritableStream({write(chunk:Uint8Array){
      check(written+chunk.length<=size);
      output.set(chunk,written);
      written+=chunk.length;
    }}));
    check(written===size && crc32(output)===crc);
    files.set(name,output.buffer);
    local=flags&8?stop+16:stop;
    p+=46+length+u16(p+30)+u16(p+32);
  }
  check(local===offset && p===end);
  return files;
}

async function inspect(blob:Blob, width:number, height:number) {
  if(blob.type==="image/png"){
    const image=await createImageBitmap(blob);
    const valid=image.width===width && image.height===height;
    image.close();
    check(valid);
    return;
  }
  const video=document.createElement("video");
  const url=URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Video decode timed out.")),12000);
      video.onloadeddata=()=>{clearTimeout(timer);resolve()};
      video.onerror=()=>{clearTimeout(timer);reject(Error("Cannot decode video."))};
      video.muted=true;
      video.src=url;
    });
    check(video.videoWidth===width && video.videoHeight===height && Number.isFinite(video.duration));
  } finally { URL.revokeObjectURL(url); }
}

export async function readStudio(file:Blob):Promise<StudioPackage> {
  const pkg=await parseStudioArchive(file);
  for(const a of pkg.assets)await inspect(pkg.blobs.get(a.id)!,a.width,a.height);
  return pkg;
}

// Staging only. Browser decoding remains mandatory before editorial import.
export async function parseStudioArchive(file:Blob):Promise<StudioPackage>{
  check(file.size<=64*mb,"ZIP exceeds 64 MiB.");
  const raw=await file.arrayBuffer();
  const files=await unpack(raw);
  const manifest=files.get("manifest.json");
  check(manifest);
  const source=new TextDecoder("utf-8",{fatal:true}).decode(manifest);
  // Count all property tokens before JSON.parse can silently collapse duplicate keys.
  const keys=source.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length;
  let seen=0;
  const parsed=JSON.parse(source,(_,value)=>{
    if(value && typeof value==="object" && !Array.isArray(value)) seen+=Object.keys(value).length;
    return value;
  });
  const result=schema.safeParse(parsed);
  check(seen===keys && result.success,"Expected a synthetic Themela v1 draft with only supported fields.");
  const m=result.data;
  files.delete("manifest.json");
  const blobs=new Map<string,Blob>();
  for(const a of m.assets){
    const data=files.get(a.file);
    check(data && !blobs.has(a.id) && data.byteLength===a.bytes && await hash(data)===a.sha256,"Media integrity check failed.");
    const view=new DataView(data);
    if(a.mime==="image/png"){
      check(a.file.endsWith(".png") && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
        view.getUint32(16)===a.width && view.getUint32(20)===a.height &&
        view.getUint32(data.byteLength-8)===0x49454e44 && view.getUint32(data.byteLength-4)===0xae426082);
    } else check(a.file.endsWith(".mp4") && view.getUint32(4)===0x66747970);
    const blob=new Blob([data],{type:a.mime});
    blobs.set(a.id,blob);
    files.delete(a.file);
  }
  check(!files.size && new Set(m.drafts.map(d=>d.id)).size===m.drafts.length);
  const refs=m.drafts.flatMap(d=>d.media);
  check(m.drafts.every(d=>new Set(d.media).size===d.media.length) &&
    refs.every(k=>blobs.has(k)) && new Set(refs).size===blobs.size,"Invalid media references.");
  const pkg={...m,blobs,digest:await hash(raw)};
  if(isFive(pkg))validateFive(pkg);
  return pkg;
}
