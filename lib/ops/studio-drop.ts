import {lstat,mkdir,open,readdir,rename,rmdir,unlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {parseStudioArchive} from "./studio-package";

const limit=64*1024*1024;
const pattern=/^pkg-([a-z][a-z0-9_-]{0,63})\.([1-9]\d{0,9})\.([a-f0-9]{64})\.zip$/;
async function folder(root:string,create=false){
  let path=root;
  for(const segment of ["studio-intake","packages"]){
    path=join(path,segment);
    if(create)await mkdir(path,{recursive:true});
    const stat=await lstat(path);
    if(stat.isSymbolicLink()||!stat.isDirectory())throw Error("Invalid inbox directory");
  }
  return path;
}

async function bounded(path:string){
  const stat=await lstat(path);
  if(!stat.isFile()||stat.nlink!==1||stat.size>limit)throw Error("Expected a regular ZIP up to 64 MiB");
  const handle=await open(path,"r");
  try{
    const data=Buffer.alloc(stat.size);
    let offset=0;
    while(offset<data.length){
      const {bytesRead}=await handle.read(data,offset,data.length-offset,offset);
      if(!bytesRead)throw Error("Incomplete file");
      offset+=bytesRead;
    }
    if((await handle.stat()).size!==offset)throw Error("File changed during transfer");
    return data;
  }finally{await handle.close()}
}

export async function inventory(root=process.cwd()){
  let dir;
  try{dir=await folder(root)}catch(e){
    if((e as NodeJS.ErrnoException).code==="ENOENT")return [];
    throw e;
  }
  const rows=[];
  for(const name of await readdir(dir)){
    const match=pattern.exec(name);
    if(!match)continue;
    const stat=await lstat(join(dir,name));
    if(!stat.isFile()||stat.nlink!==1||stat.size>limit||rows.length>=48)throw Error("Check local inbox files");
    rows.push({name,id:match[1],revision:Number(match[2]),digest:match[3],size:stat.size,received:stat.mtimeMs});
  }
  return rows.sort((a,b)=>a.revision-b.revision);
}

export async function archive(digest:string,root=process.cwd()){
  const row=(await inventory(root)).find(r=>r.digest===digest);
  if(!row)throw Error("Missing package");
  const data=await bounded(join(await folder(root),row.name));
  if(createHash("sha256").update(data).digest("hex")!==digest)throw Error("Package changed");
  return data;
}

export async function receive(path:string,root=process.cwd(),expected?:string){
  const data=await bounded(path);
  const {packageId:id,revision,digest}=await parseStudioArchive(new Blob([data]));
  if(expected&&((!id.startsWith("themela-five-")&&id!=="themela-encounter-soap")||expected!==id+"-r"+revision+".zip"))
    throw Error("Package identity mismatch");
  const dir=await folder(root,true);
  const lock=join(dir,".receiving");
  await mkdir(lock);
  try{
    const all=await inventory(root);
    const existing=all.filter(r=>r.id===id);
    if(existing.some(r=>r.digest===digest)){
      await archive(digest,root);
      return "Already received";
    }
    if(existing.some(r=>r.revision>=revision))throw Error("Use a newer package revision");
    if(all.length>=48||all.reduce((sum,r)=>sum+r.size,data.length)>512*1024*1024)throw Error("Local inbox full");
    const temp=join(dir,randomUUID()+".partial");
    await writeFile(temp,data,{flag:"wx"});
    try{await rename(temp,join(dir,"pkg-"+id+"."+revision+"."+digest+".zip"))}
    catch(error){await unlink(temp);throw error}
    return "Received for draft review";
  }finally{await rmdir(lock)}
}
