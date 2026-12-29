import type {SocialConnectionPublicStatus} from "./types";
import type {OpsRunHistorySummary} from "./run-history";

export const month=30*86400000;
export function claimDue(received:number,now:number){
  return !Number.isFinite(received)||received>now+60000||now-received>=month;
}
export function connectionWarning(rows:Pick<SocialConnectionPublicStatus,"connected"|"expired"|"expiresAt">[],now=Date.now()){
  let expired=0,soon=0,missing=0,unknown=0;
  for(const r of rows){
    const end=Date.parse(r.expiresAt??"");
    if(r.expired||end<=now)expired++;
    else if(!r.connected)missing++;
    else if(!Number.isFinite(end))unknown++;
    else if(end-now<=7*86400000)soon++;
  }
  return [expired&&expired+" expired or expiring now",soon&&soon+" expire within seven days",
    missing&&missing+" disconnected",unknown&&unknown+" without a verified expiry"].filter(Boolean).join(" · ");
}

export function deliveryWarning(history:Pick<OpsRunHistorySummary,"items"|"source">){
  if(history.source!=="database")return "Delivery history unavailable. Verify prior attempts before retrying.";
  const attempts=history.items.filter(i=>i.type!=="ai");
  const problems=attempts.filter(i=>i.tone==="blocked"||i.tone==="watch");
  if(!attempts.length)return "No delivery attempts in the recent run sample.";
  return problems.length?problems.length+" of "+attempts.length+" recent delivery records need review. Check provider receipts and existing posts before retrying.":"";
}
