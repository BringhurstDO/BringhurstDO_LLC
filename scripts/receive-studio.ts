import {relay} from "../lib/ops/studio-relay";
import {resolve} from "node:path";
import {receive} from "../lib/ops/studio-drop";

const file=process.argv[2];
if(!file || !/\.zip$/i.test(file))throw Error("Supply a Studio ZIP path.");
receive(resolve(process.env.INIT_CWD || process.cwd(),file)).then(async result=>{await relay();console.log(result)}).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
