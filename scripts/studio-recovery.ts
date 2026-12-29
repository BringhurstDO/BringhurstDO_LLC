import {createHash} from "node:crypto";
import {join} from "node:path";
import {lstat,mkdir,mkdtemp,readFile,readdir,writeFile,utimes} from "node:fs/promises";
import {inventory,archive} from "../lib/ops/studio-drop";
import {parseStudioArchive} from "../lib/ops/studio-package";
import {claimDue} from "../lib/ops/studio-health";

const hash=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
async function directory(path:string){
  try{
    const stat=await lstat(path);
    if(!stat.isDirectory()||stat.isSymbolicLink())throw Error("Invalid recovery source");
    return true;
  }catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return false;throw e}
}
async function history(root:string,digest:string,revision:number,asset:string){
  let dir=root;
  for(const part of [".studio-review","decisions",digest,asset]){
    dir=join(dir,part);
    if(!await directory(dir))return [];
  }
  const names=(await readdir(dir)).filter(n=>n.endsWith(".json")).sort((a,b)=>parseInt(a)-parseInt(b));
  const files=[];
  for(const [i,name] of names.entries()){
    if(name!==String(i+1)+".json")throw Error("Decision history gap");
    const file=join(dir,name),stat=await lstat(file);
    if(!stat.isFile()||stat.nlink!==1||stat.size>256*1024)throw Error("Invalid record");
    const bytes=await readFile(file);
    const r=JSON.parse(bytes.toString());
    if(r.digest!==digest||r.revision!==revision||r.asset!==asset||r.version!==i+1||
       !Array.isArray(r.entries)||r.entries.some((v:{scope:string})=>v.scope!=="simulation"))
      throw Error("Decision record mismatch");
    files.push({file,checksum:hash(bytes)});
  }
  return files;
}

async function copyVerified(source:string,destination:string){
  const list=await inventory(source);
  if(!list.length)throw Error("No packages found");
  const dir=join(destination,"studio-intake","packages");
  await mkdir(dir,{recursive:true});
  const identities=new Set<string>();
  const summary=[];
  for(const item of list){
    const data=await archive(item.digest,source);
    const pkg=await parseStudioArchive(new Blob([data]));
    const identity=item.id+"."+item.revision;
    if(pkg.packageId!==item.id||pkg.revision!==item.revision||identities.has(identity))throw Error("Revision conflict");
    identities.add(identity);
    const path=join(dir,item.name);
    await writeFile(path,data,{flag:"wx"});
    await utimes(path,new Date(item.received),new Date(item.received));
    if(hash(await readFile(path))!==item.digest)throw Error("Restore checksum failed");
    const checksums=[];
    for(const asset of ["rename","listen","thursday"]){
      const records=await history(source,item.digest,item.revision,asset);
      if(!records.length)continue;
      const target=join(destination,".studio-review","decisions",item.digest,asset);
      await mkdir(target,{recursive:true});
      for(const [index,record] of records.entries()){
        const file=join(target,String(index+1)+".json");
        await writeFile(file,await readFile(record.file),{flag:"wx"});
        if(hash(await readFile(file))!==record.checksum)throw Error("Decision changed during recovery");
        checksums.push(record.checksum);
      }
    }
    summary.push({identity,digest:item.digest,received:Math.floor(item.received),assets:pkg.assets.length,drafts:pkg.drafts.length,checksums});
  }
  return summary;
}

// Never target an existing library. Only the drill can choose the isolated destination.
export async function drill(root=process.cwd()){
  const base=join(root,".studio-review");
  if(!await directory(base))await mkdir(base);
  const drill=await mkdtemp(join(base,"recovery-"));
  const backup=join(drill,"backup"),restored=join(drill,"isolated");
  const manifest=await copyVerified(root,backup);
  await writeFile(join(drill,"manifest.json"),JSON.stringify(manifest),{flag:"wx"});
  const restoredManifest=await copyVerified(backup,restored);
  if(JSON.stringify(restoredManifest)!==JSON.stringify(manifest))throw Error("Restore inventory mismatch");
  const rows=await inventory(restored);
  const active=rows.filter(row=>!rows.some(r=>r.id===row.id&&r.revision>row.revision));
  const summary={revisions:rows.length,current:active.length,superseded:rows.length-active.length,
    stale:active.filter(r=>claimDue(r.received,Date.now())).length,
    assets:manifest.reduce((n,m)=>n+m.assets,0),drafts:manifest.reduce((n,m)=>n+m.drafts,0),
    decisionVersions:manifest.reduce((n,m)=>n+m.checksums.length,0)};
  await writeFile(join(drill,"verified.json"),JSON.stringify(summary),{flag:"wx"});
  return {drill,restored,summary};
}
