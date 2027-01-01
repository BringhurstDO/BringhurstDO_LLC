import {postLink} from "./studio-post-link";
import "server-only";
import {db} from "./hosted-store";
import {resolveMetaConfig,findMetaAccount} from "./meta-config";
import {getReadyInstagramPublishConnection,getReadyMetaConnection} from "./meta-connection";
import {META_GRAPH_URL} from "./meta-client";
import {fetchInsightMetrics} from "./meta-insights-client";
import {resolveXConfig,findXAccount} from "./x-config";
import {getReadyXConnection} from "./x-connection";
import {readXPublicMetrics} from "./x-client";
import {counts,metaCounts,xCounts,type Counts} from "./studio-metric-values";

type Receipt={token:string;account:string;channel:string;file:string;id:string|null};
export type StudioResult={link:string;included:boolean;visits:number|null;signups:number|null;reported:string|null;channel:string;file:string;title:string;published:string;captured:string|null;values:Counts;url:string|null};

export async function studioResults():Promise<StudioResult[]>{
 const rows=await db().query(`select d.digest,d.draft,d.item->>'body' caption,w.visits,w.signups,w.reported_at,d.item->>'intent' channel,d.item->>'file' file,
   left(d.item->>'body',180) title,d.updated published,d.url,m.captured_at captured,m.counts
   from themela_drafts.delivery d left join themela_drafts.web_totals w on w.delivery_token=d.token left join lateral (
    select counts,captured_at from themela_drafts.post_metrics where delivery_token=d.token
    order by captured_at desc limit 1
   ) m on true where d.state='Published' and d.item->>'intent' in ('facebook','instagram','x','brand-linkedin','personal-linkedin')
   order by d.updated desc limit 100`);
 return Promise.all(rows.map(async r=>{
   const link=await postLink(r.digest,r.draft);
   return {link,included:r.caption.includes(link),visits:r.visits,signups:r.signups,
   reported:r.reported_at?new Date(r.reported_at).toISOString():null,channel:r.channel,file:r.file,title:r.title,published:new Date(r.published).toISOString(),
   captured:r.captured?new Date(r.captured).toISOString():null,values:counts(r.counts??{}),url:r.url};}));
}

async function metaPost(r:Receipt,id:string){
 const c=resolveMetaConfig();
 if(!c.ok)throw Error();
 const account=findMetaAccount(c.config,r.account);
 const ig=r.channel==="instagram";
 if(!account||account.kind!==(ig?"instagram_business":"facebook_page"))throw Error();
 const ready=ig?await getReadyInstagramPublishConnection(c.config,account):await getReadyMetaConnection(account);
 if(!ready.ok)throw Error();
 const {accessToken}=ready.value;
 const read=async(path:string)=>{
   const response=await fetch(META_GRAPH_URL+"/"+path,{headers:{Authorization:"Bearer "+accessToken},cache:"no-store",signal:AbortSignal.timeout(8000)});
   return response.ok?await response.json():{};
 };
 const video=!ig&&r.file.toLowerCase().endsWith(".mp4")&&!id.includes("_");
 let objectId=id;
 if(video){
   const info=await read(id+"?fields=post_id").catch(()=>({}));
   if(/^\d+_\d+$/.test(info.post_id))objectId=info.post_id;
   else if(account.pageId&&/^\d+$/.test(account.pageId))objectId=account.pageId+"_"+id;
 }
 const metrics=ig?["views","reach","likes","comments","saved","shares"]:
   ["post_media_view","post_total_media_view_unique","post_reactions_by_type_total","post_activity_by_action_type"];
 const rows=await fetchInsightMetrics({accessToken,objectId,metrics,period:ig?undefined:"lifetime"}).catch(()=>[]);
 const result=metaCounts(Object.fromEntries(rows.map(row=>[row.name,row.values?.[0]?.value])),ig);
 if(!ig){
   const summary=await read(objectId+"?fields=reactions.limit(0).summary(true),comments.limit(0).summary(true),shares").catch(()=>({}));
   Object.assign(result,counts({reactions:summary.reactions?.summary?.total_count,comments:summary.comments?.summary?.total_count,shares:summary.shares?.count}));
   if(video&&result.views===undefined){
     const data=await read(id+"/video_insights?metric=total_video_views").catch(()=>({}));
     Object.assign(result,counts({views:data.data?.[0]?.values?.[0]?.value}));
   }
 }
 return result;
}

export async function refreshStudio(provider:"meta"|"x",days=28){
 const sql=db();
 const channels=provider==="meta"?["facebook","instagram"]:["x"];
 const rows=await sql.query(`select d.token,d.account,d.item->>'intent' channel,d.item->>'file' file,
   (select l.data->>'platformPostId' from ops_social_publish_log l
    where l.platform_draft_id='studio-'||d.token and l.content_package_id='studio-'||d.digest
    and l.status='success' and l.data->>'accountId'=d.account order by l.created_at desc limit 1) id
   from themela_drafts.delivery d where d.state='Published' and d.item->>'intent'=any($1::text[])
    and d.updated>=now()-$2::int*interval '1 day' order by d.updated desc`,[channels,days]) as Receipt[];
 let updatedCount=0;
 const errors:string[]=[];
 const save=async(r:Receipt,values:Counts)=>{
   if(!Object.keys(values).length)throw Error();
   await sql.query("insert into themela_drafts.post_metrics(delivery_token,counts) values($1,$2::jsonb)",[r.token,JSON.stringify(values)]);
   updatedCount++;
 };
 if(provider==="x"){
   const c=resolveXConfig();
   for(const accountId of new Set(rows.map(r=>r.account))){
     const group=rows.filter(r=>r.account===accountId);
     try{
       const account=c.ok&&findXAccount(c.config,accountId);
       if(!c.ok||!account)throw Error();
       const ready=await getReadyXConnection(c.config,account);
       if(!ready.ok)throw Error();
       for(let n=0;n<group.length;n+=100){
         const chunk=group.slice(n,n+100);
         const data=await readXPublicMetrics({accessToken:ready.value.accessToken,tweetIds:chunk.flatMap(r=>r.id&&/^\d+$/.test(r.id)?[r.id]:[])});
         for(const r of chunk){
           const m=data.find(x=>x.id===r.id)?.public_metrics;
           try{await save(r,xCounts(m??{}))}catch{errors.push("X metrics unavailable for "+r.file)}
         }
       }
     }catch{errors.push("Studio X lookup failed. Check read access and API credits.")}
   }
 }else{
   for(let n=0;n<rows.length;n+=3)await Promise.all(rows.slice(n,n+3).map(async r=>{
     try{
       if(!r.id||!/^\d+(_\d+)?$/.test(r.id))throw Error();
       await save(r,await metaPost(r,r.id));
     }catch{errors.push(r.channel+" metrics unavailable for "+r.file)}
   }));
 }
 return {candidateCount:rows.length,updatedCount,errors};
}
