import {creativeFeedback,reasons} from "./studio-feedback";
import {neon} from "@neondatabase/serverless";
import {createHash} from "node:crypto";
import {z} from "zod";
import {parseStudioArchive} from "./studio-package";
import {proposalPlan} from "./studio-proposals";
import {isFive,carousel} from "./studio-five";

export const chunkSize=2097152;
export const checksum=(data:Uint8Array)=>createHash("sha256").update(data).digest("hex");
export const hex=z.string().regex(/^[a-f0-9]{64}$/);
export function db(){
  if(!process.env.DATABASE_URL)throw Error("No draft storage");
  return neon(process.env.DATABASE_URL);
}
export async function listPackages(){
  const sql=db();
  const rows=await sql.query("select package,revision,digest,received,parts from themela_drafts.packages order by package,revision desc");
  return rows.map(r=>({id:String(r.package),revision:Number(r.revision),digest:String(r.digest),received:new Date(r.received).getTime(),parts:Number(r.parts)}));
}
export async function readPart(digest:string,part:number){
  const sql=db();
  const [row]=await sql.query("select encode(data,'base64') as bytes from themela_drafts.parts where digest=$1 and part=$2",[digest,part]);
  if(!row)throw Error("Missing part");
  return Buffer.from(row.bytes,"base64");
}
export async function ingest(digest:string,part:number,total:number,data:Buffer){
  const sql=db();
  const [prior]=await sql.query("select digest from themela_drafts.packages where digest=$1",[digest]);
  if(prior)return "duplicate";
  if(part<total){
    if(!data.length||data.length>chunkSize||(part<total-1&&data.length!==chunkSize))throw Error("Size");
    const rows=await sql.query("insert into themela_drafts.parts(digest,part,data) values($1,$2,decode($3,'base64')) on conflict do nothing returning part",[digest,part,data.toString("base64")]);
    if(!rows.length&&!(await readPart(digest,part)).equals(data))throw Error("Conflict");
    return "staged";
  }
  if(data.length)throw Error("Unexpected data");
  const parts:Buffer[]=[];
  for(let i=0;i<total;i++)parts.push(await readPart(digest,i));
  const raw=Buffer.concat(parts);
  if(checksum(raw)!==digest)throw Error("Mismatch");
  const pkg=await parseStudioArchive(new Blob([new Uint8Array(raw)]));
  if(!isFive(pkg)&&(pkg.packageId!==carousel||pkg.drafts.length!==1||pkg.drafts[0].media.length<2))throw Error("Unsupported");
  const manifest={version:1,brand:pkg.brand,packageId:pkg.packageId,revision:pkg.revision,
    status:pkg.status,synthetic:pkg.synthetic,assets:pkg.assets,drafts:pkg.drafts};
  const results=await sql.transaction([
    sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
    sql.query("insert into themela_drafts.packages(digest,package,revision,parts,manifest) select $1,$2,$3,$4,$5::jsonb where not exists(select 1 from themela_drafts.packages where package=$2 and revision>=$3) on conflict do nothing returning digest",[digest,pkg.packageId,pkg.revision,total,JSON.stringify(manifest)]),
    sql.query("select digest from themela_drafts.packages where package=$1 and revision=$2",[pkg.packageId,pkg.revision]),
    sql.query(`with previous as (
      select * from themela_drafts.packages where package=$1 and revision<$2 order by revision desc limit 1
    )
    insert into themela_drafts.review(digest,draft,version,body,note,choice,reason,creative_feedback)
    select distinct on (r.draft) n.digest,r.draft,1,r.body,r.note,r.choice,r.reason,r.creative_feedback
    from previous p join themela_drafts.review r on r.digest=p.digest
    join themela_drafts.packages n on n.digest=$3
    cross join lateral jsonb_array_elements(p.manifest->'drafts') d
    where d->>'id'=r.draft and (n.manifest->'drafts') @> jsonb_build_array(d)
    and not exists(select 1 from jsonb_array_elements(p.manifest->'assets') a
      where (d->'media') ? (a->>'id') and not ((n.manifest->'assets') @> jsonb_build_array(a)))
    order by r.draft,r.version desc on conflict do nothing`,[pkg.packageId,pkg.revision,digest])
  ]);
  if(results[2][0]?.digest!==digest)throw Error("Revision conflict");
  return results[1].length?"accepted":"duplicate";
}

const review=z.object({digest:hex,draft:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
  version:z.number().int().min(0).max(1000000),choice:z.enum(["Draft","Keep","Revise","Skip"]),
  body:z.string().max(5000),note:z.string().max(1500),reason:z.enum(reasons).nullish(),creativeFeedback:creativeFeedback.optional()}).strict();
export async function saveReview(input:unknown){
  const r=review.parse(input);
  if(r.choice==="Keep"&&!r.body.trim())throw Error("Empty caption");
  const sql=db();
  const result=await sql.transaction([
    sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
    sql.query(`insert into themela_drafts.review(digest,draft,version,body,note,choice,reason,creative_feedback)
      select $1,$2,$3::int+1,$4,$5,$6,$7,$8 from themela_drafts.packages p
      where p.digest=$1 and not exists(select 1 from themela_drafts.packages n where n.package=p.package and n.revision>p.revision)
      and exists(select 1 from jsonb_array_elements(p.manifest->'drafts') d where d->>'id'=$2)
      and $3::int=coalesce((select max(version) from themela_drafts.review where digest=$1 and draft=$2),0)
      on conflict do nothing returning version`,[r.digest,r.draft,r.version,r.body,r.note,r.choice,r.choice==="Revise"?r.reason??reasons[0]:null,r.choice==="Revise"?r.creativeFeedback??"":null])
  ]);
  if(!result[1].length)throw Error("Stale edit");
  return {version:r.version+1};
}
export async function reviews(digest:string){
  return db().query(`select distinct on (draft) draft,body,note,choice,version,reason,coalesce(creative_feedback,'') as "creativeFeedback" from themela_drafts.review where digest=$1 order by draft,version desc`,[hex.parse(digest)]);
}

// A single creative stays open until all its destination captions have decisions.
export async function pendingCreatives() {
  const {weekly} = proposalPlan(await listPackages(),Date.now());
  if (!weekly.length) return 0;
  const [row] = await db().query(`
    with current_packages as (
      select distinct on (package) digest, manifest
      from themela_drafts.packages where package = any($1::text[]) order by package, revision desc
    )
    select count(distinct (p.digest, d->'media'))::int as pending
    from current_packages p
    cross join lateral jsonb_array_elements(p.manifest->'drafts') d
    where coalesce((
      select r.choice from themela_drafts.review r
      where r.digest = p.digest and r.draft = d->>'id'
      order by r.version desc limit 1
    ), 'Draft') = 'Draft'
  `, [weekly]);
  return Number(row.pending);
}

export async function openRequests():Promise<{digest:string;draft:string}[]> {
  const rows = await db().query(`
    with latest as (
      select distinct on (package) digest from themela_drafts.packages
      order by package, revision desc
    ), decisions as (
      select distinct on (digest,draft) digest,draft,choice
      from themela_drafts.review join latest using (digest)
      order by digest,draft,version desc
    )
    select digest,draft from decisions where choice='Revise' order by digest,draft
  `);
  return rows.map(r=>({digest:String(r.digest),draft:String(r.draft)}));
}
