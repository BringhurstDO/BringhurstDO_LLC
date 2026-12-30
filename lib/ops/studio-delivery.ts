import type {Candidate} from "./studio-handoff";
export type Offer=Candidate & {token:string;digest:string;packageId:string;version:number;target:string;binding:string};
export type Delivery={item:Offer;state:string;url:string|null};
export function sameSelection(offers:Offer[],tokens:string[]){
  const selected=offers.filter(i=>tokens.includes(i.token));
  if(!tokens.length||selected.length!==tokens.length||selected.some(i=>i.block)) throw Error("Review changed");
  return selected;
}
