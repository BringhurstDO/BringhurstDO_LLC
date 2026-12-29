import {relay} from "../lib/ops/studio-relay";
void relay().then(count=>console.log(count,"hosted draft receipts")).catch(e=>{console.log(e.message);process.exitCode=1});
