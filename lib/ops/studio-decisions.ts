import {claimDue} from "./studio-health";
import {createHash,randomUUID} from "node:crypto";
import {mkdir,rmdir,readdir,readFile,writeFile,link,unlink} from "node:fs/promises";
import {join} from "node:path";
import {z} from "zod";
import {archive,inventory} from "./studio-drop";
import {parseStudioArchive} from "./studio-package";
import {announcement,resolveFive} from "./studio-five";
import {opsDashboardData as registry} from "./mock-data";
import {claimIssue} from "./studio-planning";
import {calendar} from "./studio-calendar";

const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const key=z.object({digest,asset:z.enum(["rename","listen","thursday"])}).strict();
const command=key.extend({
  version:z.number().int().nonnegative(),action:z.enum(["approve","withdraw"]),
  selected:z.array(z.object({
    intent:z.string().max(32),binding:digest,body:z.string().max(5000),edit:z.string().max(100),when:z.string().datetime().optional()
  }).strict()).min(1).max(5)
}).strict();

type RecordEntry={intent:string;binding:string;body:string;edit:string;account:string;target:string;url:string;
  platform:string;when:string;at:string;operator:string;scope:"simulation"};
type State={version:number;entries:RecordEntry[]};

async function readState(directory:string){
  let files:string[]=[];
  try{files=await readdir(directory)}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e}
  const version=Math.max(0,...files.filter(f=>/^\d+\.json$/.test(f)).map(f=>Number(f.split(".")[0])));
  const state:State=version?JSON.parse(await readFile(join(directory,version+".json"),"utf8")):{version,entries:[]};
  if(state.version!==version)throw Error("Invalid history");
  return state;
}

export async function decisions(input:unknown,operator?:string,root=process.cwd(),now=Date.now()){
  const change=operator?command.parse(input):undefined;
  const {digest,asset}=change??key.parse(input);
  const pkg=await parseStudioArchive(new Blob([await archive(digest,root)]));
  const media=pkg.assets.find(a=>a.id===asset);
  if(pkg.packageId!==announcement||!media||pkg.digest!==digest)throw Error("Unavailable");
  const directory=join(root,".studio-review","decisions",digest,asset);
  const options=resolveFive(registry.publicationTargets,registry.accountRegistry).map(match=>{
    const id=match.intent==="personal-linkedin"?"account-founder-linkedin":
      "account-syncsoap-"+(match.intent==="brand-linkedin"?"linkedin":match.intent);
    const target=registry.publicationTargets.find(t=>t.accountId===id&&t.accountName===match.name);
    const landing="https://themelahealth.com/";
    const binding=hash([digest,asset,media.sha256,media.alt,match.intent,target,landing]);
    return {intent:match.intent,binding,name:match.name,url:landing,
      held:asset==="thursday"||!target||!match.name,target};
  });
  const latest=(await inventory(root)).filter(r=>r.id===announcement&&r.revision>=pkg.revision);
  if(latest.length!==1||latest[0].digest!==digest)throw Error("Stale revision");
  const stale=claimDue(latest[0].received,now);
  if(stale)for(const option of options)option.held=true;
  const parent=join(directory,"..");
  const lock=join(parent,".updating");
  if(change){
    await mkdir(parent,{recursive:true});
    await mkdir(lock);
  }
  try{
  const state=await readState(directory);
  const version=state.version;
  const other=asset==="rename"?"listen":"rename";
  const sibling=await readState(join(parent,other));
  const occupied=()=>[...state.entries.map(({intent,when})=>({asset,intent,when})),
    ...sibling.entries.map(({intent,when})=>({asset:other,intent,when}))];
  const plan=calendar(now,occupied());
  if(change&&operator){
    if(version!==change.version||new Set(change.selected.map(i=>i.intent)).size!==change.selected.length)throw Error("Conflict");
    const at=new Date(now).toISOString();
    for(const selected of change.selected){
      const option=options.find(o=>o.intent===selected.intent);
      if(!option||option.binding!==selected.binding)throw Error("Changed destination");
      const old=state.entries.find(r=>r.intent===selected.intent);
      if(change.action==="withdraw"){
        if(!old)throw Error("No decision");
        state.entries=state.entries.filter(r=>r!==old);
        continue;
      }
      const target=option.target;
      const {body,intent}=selected;
      const limit=intent==="x"?280:intent==="instagram"?2200:intent==="facebook"?5000:3000;
      if(old||option.held||!target||!selected.when||body!==body.trim()||body.length>limit||
         claimIssue(body,undefined,asset==="rename"))throw Error("Review required");
      const when=selected.when;
      if(!plan.windows.includes(when)||Date.parse(when)<=now+3600000||
        sibling.entries.some(e=>e.account===target.accountId&&e.when===when))throw Error("Unavailable test window");
      state.entries.push({...selected,account:target.accountId,target:target.id,url:option.url,
        platform:target.platform,when,at,operator,scope:"simulation"});
    }
    state.version++;
    await mkdir(directory,{recursive:true});
    const temp=join(directory,randomUUID()+".tmp");
    await writeFile(temp,JSON.stringify({...state,digest,asset,media,revision:pkg.revision,
      action:change.action,affected:change.selected.map(s=>s.intent),operator,at}),{flag:"wx"});
    // Only one concurrent writer can create the next immutable revision.
    try{await link(temp,join(directory,state.version+".json"))}finally{await unlink(temp)}
  }
  return {stale,calendar:calendar(now,occupied()),version:state.version,options:options.map(({intent,name,url,binding,held})=>({intent,name,url,binding,held})),
    entries:state.entries.map(({intent,binding,body,edit,when,at})=>({intent,binding,body,edit,when,at}))};
  }finally{if(change)await rmdir(lock)}
}
