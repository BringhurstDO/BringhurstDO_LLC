export const OPS_ROLE_HEADER="x-ops-role";
export type OpsAuthRole="operator"|"reviewer";
export const REVIEWER_LINKEDIN_ACCOUNT_ID="account-reviewer-linkedin";
export const REVIEWER_USERNAME_ENV="OPS_REVIEWER_USERNAME";
export const REVIEWER_PASSWORD_HASH_ENV="OPS_REVIEWER_PASSWORD_SHA256";

export function reviewerCredentials(){
  const username=process.env[REVIEWER_USERNAME_ENV]?.trim();
  const passwordHash=process.env[REVIEWER_PASSWORD_HASH_ENV]?.trim().toLowerCase();
  if(!username||!passwordHash||passwordHash.length!==64)return null;
  return {username,passwordHash};
}

export function opsRoleFromHeaders(headers:Headers):OpsAuthRole{
  return headers.get(OPS_ROLE_HEADER)==="reviewer"?"reviewer":"operator";
}

export function isOpsAuthRole(value:string):value is OpsAuthRole{
  return value==="operator"||value==="reviewer";
}

const reviewerPages=new Set(["/ops/accounts","/ops/logout","/ops/login"]);
const reviewerApis=[
  "/ops/api/social/linkedin/status",
  "/ops/api/social/linkedin/connect",
  "/ops/api/social/linkedin/callback",
  "/ops/api/social/linkedin/disconnect",
  "/ops/api/social/linkedin/manager",
];

export function reviewerPathAllowed(pathname:string){
  if(reviewerPages.has(pathname))return true;
  return reviewerApis.some(path=>pathname===path||pathname.startsWith(path+"/"));
}
