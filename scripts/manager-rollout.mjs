import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = process.env;
if (env.VERCEL_ENV !== "production") {
  if (env.VERCEL && !env.VERCEL_ENV) throw Error("Missing deployment target");
  process.exit(0);
}
if (env.OPS_LINKEDIN_MANAGER_PUBLISH_ENABLED !== "false" ||
    env.LINKEDIN_MANAGER_ACCESS_TIER !== "development" ||
    env.OPS_STORAGE_MODE !== "database" ||
    !env.LINKEDIN_MANAGER_CLIENT_ID?.trim() || !env.LINKEDIN_MANAGER_CLIENT_SECRET?.trim() ||
    env.LINKEDIN_MANAGER_CLIENT_ID.trim() === env.LINKEDIN_CLIENT_ID?.trim() ||
    env.LINKEDIN_MANAGER_REDIRECT_URI !== "https://www.bringhurstdo.com/ops/api/social/linkedin/callback") {
  throw Error("Manager production configuration check failed");
}
try {
  const sql = neon(env.DATABASE_URL.trim());
  const statements = readFileSync("db/migrations/0005_ops_linkedin_manager.sql","utf8")
    .replace(/^--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean);
  if (statements.length !== 3) throw Error();
  await sql.transaction([
    sql.query("set local lock_timeout = '5s'"),
    ...statements.map(s=>sql.query(s)),
    sql.query("select 'ops_linkedin_manager_unique_page'::regclass"),
    sql.query("select attempt_id, state from ops_linkedin_manager_attempts limit 0"),
    sql.query("select fingerprint, media_hash from ops_linkedin_manager_schedule limit 0")
  ]);
  console.log("Manager migration 0005 verified, publishing disabled");
} catch {
  console.error("Manager migration 0005 failed");
  process.exit(1);
}
