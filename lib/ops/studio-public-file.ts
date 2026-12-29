import {handoffSchema,type Handoff} from "./studio-planning";
// Count property tokens before JSON.parse can silently collapse duplicate keys.
export function parseHandoff(raw:string):Handoff{
  const parsed=JSON.parse(raw);
  if(raw.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length!==Object.keys(parsed).length)throw Error("Duplicate or nested fields.");
  const item=handoffSchema.parse(parsed);
  if(item.brand!=="themela-health")throw Error("Only Themela Health handoffs are active.");
  return item;
}
