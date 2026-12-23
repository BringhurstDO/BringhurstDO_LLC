import {readFile,writeFile,rename,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {scanHandoffs} from "../lib/ops/studio-intake";

async function update(){
  await mkdir("studio-intake",{recursive:true});
  const inbox=join(".studio-review","inbox.html");
  const data=await scanHandoffs();
  const payload=Buffer.from(JSON.stringify(data)).toString("base64");
  const marker=/<script type="application\/octet-stream" id="updates">[A-Za-z0-9+/=]*<\/script>/;
  const html=await readFile(inbox,"utf8");
  if(!marker.test(html))throw Error("Regenerate the Phase 6 preview first.");
  const next=html.replace(marker,'<script type="application/octet-stream" id="updates">'+payload+'</script>');
  if(next!==html){
    const tmp=inbox+"."+process.pid+".tmp";
    await writeFile(tmp,next,{flag:"wx"});
    await rename(tmp,inbox);
  }
  console.log(data.items.length+" Themela handoffs · "+data.rejected+" excluded");
}
void update();
