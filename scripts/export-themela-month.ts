import {writeFile} from "node:fs/promises";
import {themes,month,alternateOpenings} from "../lib/ops/themela-month";
import {firstMonth,reviewSheet,revision} from "../lib/ops/themela-writing";
const media:Record<string,string>={demo:"25-second walkthrough",labels:"Table graphic",pattern:"Fishbone graphic",context:"Five-slide carousel",portable:"Plain-text graphic"};
const lines=["# Themela Health · More present with patients","",
  "Four weeks of proposed copy for editorial review. No publication dates or accounts are assigned.",""];
for(const [i,post] of month.entries()){
  if(i%3===0)lines.push("## Week "+(1+Math.floor(i/3))+" · "+themes[Math.floor(i/3)],"");
  lines.push("### "+(i+1)+". "+post.title,"",post.channel+" · "+(post.source?media[post.source]:"Text"),"",post.body,"","**Alternate opening**",""," > "+alternateOpenings[i],"");
}
if(process.argv.includes("--review")){
  // A reviewer's annotated sheet must never be overwritten by the generator.
  void writeFile(`.studio-review/themela-month-01-r${revision}.md`,reviewSheet(firstMonth.map(p=>p.body)),{encoding:"utf8",flag:"wx"});
}else{
  void writeFile(".studio-review/themela-month.md",lines.join("\n"),"utf8");
}
