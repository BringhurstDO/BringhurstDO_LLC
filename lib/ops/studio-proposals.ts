import {announcement} from "./studio-five";

type Entry = {id:string; received:number; revision:number};
const day = 86400000;
const week = 7 * day;
const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone:"America/New_York", year:"numeric", month:"2-digit", day:"2-digit",
});
function monday(ms:number) {
  const fields = Object.fromEntries(localDate.formatToParts(ms).map(p=>[p.type,p.value]));
  const date = Date.UTC(+fields.year,+fields.month-1,+fields.day);
  return date - ((new Date(date).getUTCDay()+6)%7)*day;
}
const label = (ms:number) => new Date(ms).toISOString().slice(0,10);

// Weekly proposals are derived from immutable first receipts. Never use a
// revision timestamp, a publication slot, or a review decision to reorder them.
export function proposalPlan(packages:Entry[], now:number) {
  const current = monday(now);
  const first = new Map<string,number>();
  for (const p of packages) first.set(p.id,Math.min(first.get(p.id)??Infinity,p.received));
  const launch = first.get(announcement);
  const slots = new Map<string,number>();
  if (launch !== undefined) {
    let cursor = monday(launch);
    slots.set(announcement,cursor);
    const pool = [...first].filter(([id])=>/^themela-five-reserve-[a-z0-9_-]+$/.test(id))
      .sort(([a,x],[b,y])=>x-y || a.localeCompare(b,"en",{numeric:true}));
    for (const [id,received] of pool) {
      cursor = Math.max(cursor+week,monday(received));
      slots.set(id,cursor);
    }
  }
  const ids = (ms:number)=>[...slots].filter(([,date])=>date===ms).map(([id])=>id);
  return {
    start:label(current), weekly:ids(current), next:ids(current+week), nextStart:label(current+week),
    past:[...slots].filter(([,date])=>date<current).reverse().map(([id,date])=>({id,start:label(date)})),
    remaining:[...slots.values()].filter(date=>date>current+week).length,
  };
}
