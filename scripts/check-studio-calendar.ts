import assert from "node:assert/strict";
import {calendar,simulate} from "../lib/ops/studio-calendar";

for(const [reference,date,hour] of [
  ["2027-03-14T06:30Z","2027-03-15","13"],
  ["2027-11-07T06:30Z","2027-11-08","14"],
  ["2027-01-04T12:59Z","2027-01-04","14"],
  ["2027-01-04T13:00Z","2027-01-11","14"]
]){
  const now=Date.parse(reference);
  const plan=calendar(now,[]);
  assert.equal(plan.monday,date);
  assert.equal(plan.windows.length,30);
  assert.equal(plan.days[0].items[0].when,date+"T"+hour+":00:00.000Z");
  assert.ok(plan.days[2].items.every(i=>i.when===null));
  const when=plan.days[1].items[0].when!;
  const override={asset:"rename",intent:"brand-linkedin",when};
  const changed=calendar(now,[],[override]);
  assert.equal(changed.days[0].items[0].when,when);
  assert.notEqual(changed.days[1].items[0].when,when);
  assert.equal(changed.days[1].items[4].when,plan.windows[12]);
  assert.notEqual(changed.days[1].items[4].when,when);
  assert.equal(calendar(now,[override]).days[1].items[0].when,changed.days[1].items[0].when);
}
assert.equal(simulate("cancelled","run"),"cancelled");
assert.equal(simulate("simulated","fail"),"simulated");
assert.equal(simulate("failed","run"),"simulated");
console.log("Calendar cutoffs, DST, conflicts, holds and terminal simulation states passed.");
