import {approvedWeekSchema,importConflicts,verifyApprovedWeek,weekRecords,type ApprovedWeek} from "./studio-week";
import type {OpsContentPackageRecord,PublicationTarget} from "./types";

export {studioCorsHeaders} from "./studio-cors";

export type ImportPlan=
  |{ok:false;status:number;error:string;issues?:string[]}
  |{ok:true;week:ApprovedWeek;skipped:number};

// Verify the approved week and drop posts already in Ops. A slot conflict stops the import.
export async function planStudioImport(payload:unknown,existing:OpsContentPackageRecord[],now=Date.now()):Promise<ImportPlan>{
  const parsed=approvedWeekSchema.safeParse(payload);
  if(!parsed.success)return {ok:false,status:400,error:"Approved week rejected.",issues:parsed.error.issues.map(issue=>issue.path.join(".")||"file")};
  const problems=await verifyApprovedWeek(parsed.data,now);
  const issues=problems.flatMap((list,index)=>list.map(problem=>`Post ${index+1}: ${problem}`));
  if(issues.length)return {ok:false,status:400,error:"Approved week rejected.",issues};
  const conflicts=importConflicts(parsed.data,existing);
  if(conflicts.includes("conflict"))return {ok:false,status:409,error:"An earlier approval for this slot is in Ops. Archive or delete it first."};
  const posts=parsed.data.posts.filter((_,index)=>conflicts[index]!=="already imported");
  return {ok:true,week:{...parsed.data,posts},skipped:parsed.data.posts.length-posts.length};
}

export function mergeStudioRecords(existing:OpsContentPackageRecord[],added:OpsContentPackageRecord[]){
  const ids=new Set(added.map(record=>record.contentPackage.id));
  return [...added,...existing.filter(record=>!ids.has(record.contentPackage.id))];
}

export function recordsForImport(week:ApprovedWeek,assets:Record<string,string>,targets:PublicationTarget[],importedAt:string){
  return weekRecords(week,assets,targets,importedAt);
}
