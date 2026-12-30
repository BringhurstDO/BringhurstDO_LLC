import {publicCopy} from "./studio-planning";
import {z} from "zod";
export const reasons=["Review requested","Rework caption","Show product interface","Clarify clinician review","Correct clinical wording","Remove unsupported claim","Improve visual legibility","Revise accessibility text","Adapt for destination","Replace media"] as const;
const id=z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
export const feedbackSchema=z.object({
  version:z.literal(1),brand:z.literal("themela-health"),
  requests:z.array(z.object({
    packageId:id,revision:z.number().int().positive(),digest:z.string().regex(/^[a-f0-9]{64}$/),
    draft:id,version:z.number().int().positive(),reason:z.enum(reasons),
  }).strict())
}).strict();

export const creativeFeedback=z.string().trim().max(1500).refine(s=>!s||publicCopy(s),
  "Only publicly shareable creative instructions can go to Studio.");
export const feedbackV2=feedbackSchema.extend({
  version:z.literal(2),
  requests:z.array(feedbackSchema.shape.requests.element.extend({creativeFeedback}))
});
export function legacyFeedback(data:ReturnType<typeof feedbackV2.parse>){
  return feedbackSchema.parse({version:1,brand:data.brand,requests:data.requests.map(r=>({
    packageId:r.packageId,digest:r.digest,revision:r.revision,draft:r.draft,version:r.version,reason:r.reason
  }))});
}
