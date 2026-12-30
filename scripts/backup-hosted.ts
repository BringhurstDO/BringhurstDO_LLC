import {mkdir,mkdtemp,writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
import {listPackages,db,readPart,checksum} from "../lib/ops/hosted-store";
import {parseStudioArchive} from "../lib/ops/studio-package";

async function backup(){
  await mkdir(".studio-review",{recursive:true});
  const dir=await mkdtemp(".studio-review/private-hosted-");
  const packages=await listPackages();
  if(!packages.length)throw Error("Empty");
  const manifest=[];
  for(const pkg of packages){
    const file=join(dir,pkg.digest+".zip");
    const parts:Buffer[]=[];
    for(let i=0;i<pkg.parts;i++)parts.push(await readPart(pkg.digest,i));
    await writeFile(file,Buffer.concat(parts),{flag:"wx"});
    const restored=await parseStudioArchive(new Blob([await readFile(file)]));
    if(restored.digest!==pkg.digest||restored.packageId!==pkg.id||restored.revision!==pkg.revision)throw Error("Integrity");
    const rows=await db().query("select draft,version,choice,body,note,reason,creative_feedback,changed from themela_drafts.review where digest=$1 order by draft,version",[pkg.digest]);
    const review=join(dir,pkg.digest+".json");
    await writeFile(review,JSON.stringify(rows),{flag:"wx",mode:0o600});
    const bytes=await readFile(review);
    if(bytes.toString()!==JSON.stringify(rows))throw Error("Reviews");
    manifest.push({...pkg,reviewHash:checksum(bytes),reviewVersions:rows.length});
  }
  await writeFile(join(dir,"verified.json"),JSON.stringify(manifest),{flag:"wx"});
  console.log(dir,manifest.length,"verified archives",manifest.reduce((n,r)=>n+r.reviewVersions,0),"review versions");
}
void backup().catch(()=>{console.error("Backup incomplete");process.exitCode=1});
