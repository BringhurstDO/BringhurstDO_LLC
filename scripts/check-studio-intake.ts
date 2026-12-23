import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,rm,readdir} from "node:fs/promises";
import {join} from "node:path";
import {queueHandoff,scanHandoffs} from "../lib/ops/studio-intake";
import example from "../docs/themela-public-handoff.json";
import {month} from "../lib/ops/themela-month";
import {publicCopy} from "../lib/ops/studio-planning";

async function check(){
  const base=await mkdtemp(join(".studio-review","intake-test-"));
  try{
    const dir=join(base,"studio-intake");
    await mkdir(dir);
    const values=[example,example,{...example,brand:"syncsafe"},{...example,approvalRequired:false},
      {...example,notes:"internal only"},{...example,publicSummary:"patient name: example"}];
    for(const [i,v] of values.entries())await writeFile(join(dir,i+".public.json"),JSON.stringify(v));
    await writeFile(join(dir,"other.json"),JSON.stringify({...example,publicSummary:"ignored"}));
    await writeFile(join(dir,"large.public.json"),"x".repeat(16385));
    await writeFile(join(dir,"broken.public.json"),"{");
    await writeFile(join(dir,"dup.public.json"),'{"topic":"shadow",'+JSON.stringify(example).slice(1));
    const result=await scanHandoffs(base);
    assert.deepEqual(result,{items:[example],rejected:7});
    // Producer path: version 2 only, declared status, no overwrite, no repeats.
    const producer=await mkdtemp(join(base,"producer-"));
    const queued=join(producer,"queued");
    const draft=(name:string,change:object)=>{
      const path=join(producer,name);
      return writeFile(path,JSON.stringify({...example,version:2,id:"medication-verbs",featureStatus:"shipped",...change})).then(()=>path);
    };
    const rejects=[
      await draft("v1.json",{version:1}),
      await draft("no-status.json",{featureStatus:undefined}),
      await draft("bad-id.json",{id:"../escape"}),
      await draft("unqualified.json",{featureStatus:"in-development",publicSummary:"Themela highlights contradictory statements."}),
      await draft("private.json",{publicSummary:"internal only release notes"}),
      await draft("other-brand.json",{brand:"syncsafe"}),
      await draft("extra.json",{repo:"themela"}),
    ];
    for(const path of rejects)await assert.rejects(queueHandoff(path,queued),path);
    const first=await queueHandoff(await draft("ok.json",{}),queued);
    assert.equal(first.id,"medication-verbs");
    const developing=await draft("developing.json",{id:"highlight-review",featureStatus:"in-development",
      publicSummary:"We are building a review layer that highlights statements that need clarification. It is still being refined."});
    await queueHandoff(developing,queued);
    await assert.rejects(queueHandoff(await draft("same-id.json",{publicSummary:"Different public text about verbs."}),queued),/already queued/);
    await assert.rejects(queueHandoff(await draft("same-text.json",{id:"medication-verbs-2"}),queued),/already queued/);
    const intake=await scanHandoffs(queued);
    assert.deepEqual(intake.items.map(i=>i.id).sort(),["highlight-review","medication-verbs"]);
    assert.equal(intake.rejected,0);
    assert.equal((await readdir(join(queued,"studio-intake"))).length,2);
    assert.equal(month.length,12);
    assert.equal(month.filter(p=>p.source).length,5);
    assert(month.every(p=>publicCopy(p.body)));
    assert.equal(new Set(month.map(p=>p.body)).size,12);
    console.log("Folder filtering, handoff validation, producer queueing and 12 campaign drafts passed.");
  }finally{
    // Only the disposable directory produced by mkdtemp above.
    await rm(base,{recursive:true,force:true});
  }
}
void check();
