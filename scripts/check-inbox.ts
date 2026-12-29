import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {inventory,receive,archive} from "../lib/ops/studio-drop";
import {compareDraft} from "../lib/ops/studio-server-check";
import {parseStudioArchive} from "../lib/ops/studio-package";
import {fixtures,inspect} from "../lib/ops/studio-preflight";
import {reviewKey} from "../lib/ops/studio-library";
import {snapshot} from "../lib/ops/studio-rehearsal";
import {middleware} from "../middleware";
import {NextRequest} from "next/server";

async function run(){
  global.fetch=async()=>{throw Error("Unexpected network request")};
  const root=await mkdtemp(".studio-review/inbox-test-");
  const pilot=".studio-review/pilot.zip";
  assert.equal(await receive(pilot,root),"Received for draft review");
  assert.equal(await receive(pilot,root),"Already received");
  const [row]=await inventory(root);
  const data=await archive(row.digest,root);
  assert.deepEqual(data,await readFile(pilot));
  const sample=await parseStudioArchive(new Blob([data]));
  assert.equal(sample.drafts.length,6);
  assert.equal(sample.assets.length,9);
  const file=join(root,"test.zip");
  await writeFile(file,data.subarray(0,500));
  await assert.rejects(receive(file,root));
  function send(fields:object){
    const manifest={version:1,brand:"themela-health",packageId:"check-demo",revision:1,status:"draft",synthetic:true,
      assets:[],drafts:[{id:"linkedin",body:"Review the SOAP draft before copying the note.",media:[]}],...fields};
    execFileSync("python",["-c","import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'w'); z.writestr('manifest.json',sys.stdin.buffer.read()); z.close()",file],{input:JSON.stringify(manifest)});
    return receive(file,root);
  }
  await assert.rejects(send({approved:true}));
  await assert.rejects(send({brand:"syncsafe"}));
  await send({});
  await assert.rejects(send({drafts:[{id:"linkedin",body:"Changed",media:[]}]}),/newer/);
  const digest=(await inventory(root)).find(r=>r.id==="check-demo")!.digest;
  const pkg=await parseStudioArchive(new Blob([await archive(digest,root)]));
  const draft=pkg.drafts[0],body=draft.body;
  const source={pkg,draft,key:reviewKey(pkg,draft.id),review:{body,choice:"Keep" as const,note:""}};
  const dest={platform:"LinkedIn" as const,account:"practice" as const,when:"2027-01-11T14:00:00.000Z"};
  const approvedAt="2027-01-01T15:00:00.000Z",now=Date.parse(approvedAt);
  const slot={...dest,key:source.key,approvedAt,signature:snapshot(source,dest)};
  const target=fixtures.find(t=>t.platform==="LinkedIn")!;
  const {fingerprint}=await inspect({source,slot,target},now);
  const payload={digest,draft:draft.id,body,approvedAt,when:dest.when,platform:dest.platform,target:target.id,fingerprint};
  await compareDraft(payload,root,now);
  await assert.rejects(compareDraft({...payload,body:"Different caption"},root,now));
  await assert.rejects(compareDraft({...payload,approved:true},root,now));
  await send({revision:2});
  await assert.rejects(compareDraft(payload,root,now),/Stale/);
  for(const method of ["GET","POST"]){
    const response=await middleware(new NextRequest("http://localhost/ops/api/studio/inbox",{method}));
    assert.equal(response.status,401);
  }
  console.log("Local receiver, pilot, duplicate, malformed ZIP, brand, injection, revision, binding and login checks passed.");
}
void run();
