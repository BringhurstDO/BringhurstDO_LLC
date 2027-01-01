export const metricNames=["views","impressions","reach","reactions","comments","shares","saves","quotes"] as const;
export type Counts=Partial<Record<typeof metricNames[number],number>>;
export function counts(values:Partial<Record<keyof Counts,unknown>>){
 const result:Counts={};
 for(const key of metricNames){
   const n=values[key];
   if(typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)result[key]=n;
 }
 return result;
}
export function metaCounts(values:Record<string,unknown>,ig:boolean){
 if(ig)return counts({views:values.views,reach:values.reach,reactions:values.likes,comments:values.comments,
   shares:values.shares,saves:values.saved});
 const reactions=values.post_reactions_by_type_total;
 const activity=values.post_activity_by_action_type as {comment?:number;share?:number}|undefined;
 const total=reactions&&typeof reactions==="object"&&Object.keys(reactions).length>0&&Object.values(reactions).every(Number.isFinite)
   ?Object.values(reactions).reduce((sum:number,n:number)=>sum+n,0):reactions;
 return counts({views:values.post_media_view,reach:values.post_total_media_view_unique,
   reactions:total,comments:activity?.comment,shares:activity?.share});
}
export function xCounts(m:Record<string,unknown>){
 return counts({impressions:m.impression_count,reactions:m.like_count,comments:m.reply_count,
   shares:m.retweet_count,saves:m.bookmark_count,quotes:m.quote_count});
}
