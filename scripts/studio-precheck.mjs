import {neon} from "@neondatabase/serverless";
const sql=neon(process.env.DATABASE_URL);
try{
const [stats]=await sql.query("select has_database_privilege(current_database(),'CREATE') as create_schema, to_regnamespace('themela_drafts') is not null as existing, (select count(*) from ops_platform_drafts where data->>'autopublishEnabled'='true') as opted_in_drafts, (select count(*) from ops_content_packages where data->>'status'='scheduled') as scheduled_packages");
console.log(stats);
}catch(e){console.log("Database precheck unavailable",e.code)}
