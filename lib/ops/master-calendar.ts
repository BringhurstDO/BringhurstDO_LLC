import type {Delivery} from "./studio-delivery";
import {intents} from "./studio-five";
import type {OpsContentPackageRecord,OpsProjectId,PublicationPlatform} from "./types";
import {autopublishDraftMissedWindow,calendarDateFromPostedAt,type PublishCalendarRow} from "./publish-calendar";
import {platformScheduleBucketId,scheduleBucketById} from "./platform-schedule-defaults";
import {previewAsset} from "./product-view";

export type Group="Pending"|"Published"|"Attention"|"Drafts"|"History";
export type CalendarEntry={
  id:string; group:Group; status:string; date?:string; time?:string; brand:OpsProjectId;
  title:string; platform:PublicationPlatform; destination:string; asset?:string; job?:Delivery;
};

export function calendarCardId(row:Pick<PublishCalendarRow,"contentPackageId"|"draftId">){
  return "entry-"+encodeURIComponent(JSON.stringify([row.contentPackageId,row.draftId]));
}

const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function easternTime(iso?:string|null){
  if(!iso||!iso.includes("T")||!Number.isFinite(Date.parse(iso)))return;
  return clock.format(new Date(iso));
}
export function studioPlatform(intent:Delivery["item"]["intent"]):PublicationPlatform {
  return intent.endsWith("linkedin")?"LinkedIn":intent==="instagram"?"Instagram":intent==="facebook"?"Facebook":"X";
}
export function studioEntry(job:Delivery):CalendarEntry{
  const {item,state,confirmedAt}=job;
  const published=state==="Published";
  const group=published?"Published":state==="Scheduled"||state==="Sending"?"Pending":
    state==="Cancelled"?"History":"Attention";
  const status=state==="Check provider"?"Unconfirmed · check provider":state==="Sending"?"Sending · unconfirmed":state;
  return {
    id:"studio-"+item.token,group,status,job,brand:"syncsoap",
    date:published?calendarDateFromPostedAt(confirmedAt??undefined):item.date,
    time:published?easternTime(confirmedAt):item.time,
    title:item.body.trim().split("\n")[0]||item.file,
    platform:studioPlatform(item.intent),destination:intents[item.intent],
  };
}
export function packageEntries(rows:PublishCalendarRow[],records:OpsContentPackageRecord[],enabled?:boolean):CalendarEntry[]{
  const drafts=new Map(records.flatMap(record=>record.platformDrafts.map(d=>
    [calendarCardId({contentPackageId:record.contentPackage.id,draftId:d.id}),d] as const)));
  return rows.map(row=>{
    const id=calendarCardId(row);
    const draft=drafts.get(id);
    const posted=row.postStatus==="posted";
    const archived=row.postStatus==="archived"||row.draftStatus==="archived";
    const auto=row.autopublishEnabled&&row.draftStatus==="approved"&&!!row.suggestedScheduledFor;
    const overdue=row.timing==="overdue"||autopublishDraftMissedWindow(row);
    const group=posted?"Published":archived?"History":overdue||auto&&!enabled?"Attention":auto?"Pending":"Drafts";
    const status=posted?"Published":archived?"Archived":overdue?(auto?"Missed window":"Review overdue"):
      auto?(enabled?"Scheduled":enabled===false?"Scheduler disabled":"Scheduler unverified"):
      row.draftStatus==="approved"?"Approved · manual":row.suggestedScheduledFor?"Suggested · not scheduled":"Draft";
    const time=posted?easternTime(row.postedAt):auto?scheduleBucketById(row.suggestedScheduleBucketId??platformScheduleBucketId(row.platform))?.localTime:undefined;
    return {id,group,status,date:row.calendarDate,time,brand:draft?.sourceProjectId??row.projectId,
      title:row.title||row.packageTitle,platform:row.platform,destination:row.accountName,asset:previewAsset(draft?.media?.assetLocation)};
  });
}
export function chronological(a:CalendarEntry,b:CalendarEntry){
  return ((a.date??"9999")+(a.time??"")).localeCompare((b.date??"9999")+(b.time??""));
}
