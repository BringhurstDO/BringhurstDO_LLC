import {checksum,db,listPackages} from "./hosted-store";
import {prepare,type Batch,type Receipt} from "./studio-handoff";
import {proposalPlan} from "./studio-proposals";
import {resolveFive} from "./studio-five";
import {opsDashboardData} from "./mock-data";

export async function previewBatch(digest:string):Promise<Batch>{
  const packages=await listPackages(),now=Date.now();
  const plan=proposalPlan(packages,now);
  const p=packages.find(row=>row.digest===digest);
  if(!p||packages.some(q=>q.id===p.id&&q.revision>p.revision))throw Error("Superseded");
  const week=plan.weekly.includes(p.id)?plan.start:plan.next.includes(p.id)?plan.nextStart:plan.past.find(w=>w.id===p.id)?.start;
  if(!week)throw Error("Outside proposal");
  const sql=db();
  const [[pkg],rows]=await sql.transaction([
    sql.query("select manifest,(select count(*) from themela_drafts.held where digest=$1 and withdrawn is not null) as withdrawals from themela_drafts.packages where digest=$1",[digest]),
    sql.query("select distinct on (draft) draft,version,choice,body from themela_drafts.review where digest=$1 order by draft,version desc",[digest])
  ]);
  const accounts=resolveFive(opsDashboardData.publicationTargets,opsDashboardData.accountRegistry);
  const decisions=rows.map(r=>({draft:String(r.draft),version:Number(r.version),choice:String(r.choice),body:String(r.body)}));
  const data={withdrawals:Number(pkg.withdrawals),digest,week,id:p.id,revision:p.revision,...prepare(pkg.manifest,decisions,accounts,week,p.received,now)};
  return {...data,approval:checksum(Buffer.from(JSON.stringify(data)))};
}

// No runner reads this table. Only the approved subset is persisted here.
export async function holdBatch(digest:string,approval:string){
  const batch=await previewBatch(digest);
  if(batch.approval!==approval||batch.pending)throw Error("Review changed");
  batch.items=batch.items.filter(i=>!i.block);
  if(!batch.items.length)throw Error("Empty");
  const sql=db();
  const [,result]=await sql.transaction([
    sql.query("select pg_advisory_xact_lock(hashtext('themela-draft-intake'))"),
    sql.query(`insert into themela_drafts.held(approval,digest,versions,snapshot)
      select $1,$2,$3::int,$4::jsonb from themela_drafts.packages p
      where p.digest=$2 and not exists(select 1 from themela_drafts.packages n where n.package=p.package and n.revision>p.revision)
      and (select count(*) from themela_drafts.review where digest=$2)=$3::int
      and $5::timestamptz>clock_timestamp()
      and (select count(*) from themela_drafts.held where digest=$2 and withdrawn is not null)=$6::int
      on conflict(approval) do update set approval=excluded.approval where themela_drafts.held.withdrawn is null
      returning approval`,[approval,digest,batch.versions,JSON.stringify(batch),batch.items.map(i=>i.when).sort()[0],batch.withdrawals])
  ]);
  if(!result.length)throw Error("Stale");
}
export async function receipts():Promise<Receipt[]>{
  const rows=await db().query(`select h.snapshot,h.recorded,h.withdrawn,
    (h.versions=(select count(*) from themela_drafts.review r where r.digest=h.digest)
      and not exists(select 1 from themela_drafts.packages n where n.package=p.package and n.revision>p.revision)) as valid
    from themela_drafts.held h join themela_drafts.packages p using(digest) order by h.recorded desc`);
  return rows.map(r=>({batch:r.snapshot,recorded:new Date(r.recorded).toISOString(),
    state:r.withdrawn?"Withdrawn":!r.valid||r.snapshot.items.some((i:Batch["items"][number])=>Date.parse(i.when)<=Date.now())?"Review again":"Held"}));
}
