import {neon} from "@neondatabase/serverless";
import {readFile,writeFile} from "node:fs/promises";
const sql=neon(process.env.DATABASE_URL);
try{
 const [result]=await sql.query("select count(*) as n,md5(string_agg(data::text,',' order by data->>'id')) as fingerprint from ops_platform_drafts where data->>'autopublishEnabled'='true'");
 const path=".studio-review/pre-hosted-schedules.json";
 if(process.argv.includes("--baseline"))await writeFile(path,JSON.stringify(result),{flag:"wx"});
 const prior=JSON.parse(await readFile(path,"utf8"));
 console.log(result.n,"previously opted-in draft rows; unchanged:",prior.n===result.n&&prior.fingerprint===result.fingerprint);
}catch(e){console.log("Comparison failed",e.code);process.exitCode=1}
