import {z} from "zod";
import {inventory,archive} from "./studio-drop";
import {parseStudioArchive} from "./studio-package";
import {fixtures,inspect} from "./studio-preflight";
import {channels} from "./studio-reserve";
import {reviewKey} from "./studio-library";
import {snapshot} from "./studio-rehearsal";

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const request=z.object({
  digest:hash,draft:z.string().max(64),body:z.string().max(5000),
  editId:z.string().max(100).optional(),week:z.string().max(10).optional(),
  approvedAt:z.string().datetime(),when:z.string().datetime(),
  platform:z.enum(channels),target:z.string().max(100),fingerprint:hash
}).strict();

// Stateless comparison only. No authorization or delivery record is minted.
export async function compareDraft(value:unknown,root=process.cwd(),now=Date.now()){
  const input=request.parse(value);
  const target=fixtures.find(f=>f.id===input.target&&f.platform===input.platform&&f.id.endsWith("-practice"));
  if(!target||Date.parse(input.approvedAt)>now)throw Error("Invalid rehearsal");
  const pkg=await parseStudioArchive(new Blob([await archive(input.digest,root)]));
  const draft=pkg.drafts.find(d=>d.id===input.draft);
  if(!draft)throw Error("Missing draft");
  const review={choice:"Keep" as const,body:input.body,editId:input.editId,week:input.week,note:""};
  const source={pkg,draft,review,key:reviewKey(pkg,draft.id)};
  const dest={platform:input.platform,when:input.when,account:"practice" as const};
  const slot={...dest,key:source.key,approvedAt:input.approvedAt,signature:snapshot(source,dest)};
  const result=await inspect({source,slot,target},now);
  if(result.fingerprint!==input.fingerprint)throw Error("Changed content");
  const matches=(await inventory(root)).filter(r=>r.id===pkg.packageId&&r.revision>=pkg.revision);
  if(matches.length!==1||matches[0].digest!==pkg.digest)throw Error("Stale revision");
}
