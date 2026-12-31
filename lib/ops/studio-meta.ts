import {createHash} from "node:crypto";
import {z} from "zod";
import type {MetaAccountConfig} from "./meta-config";

const identifier=z.string().regex(/^[0-9]+$/);
const profile=z.object({
  id:identifier,name:z.string().optional(),
  instagram_business_account:z.object({id:identifier,username:z.string().optional()}).nullable().optional()
});

export function verifyStudioMeta(account:MetaAccountConfig,page:MetaAccountConfig,
  storedPage:string,scopes:string[],data:unknown){
  const fail=(status:string)=>({status,binding:"",label:""});
  const instagram=account.kind==="instagram_business";
  if(page.kind!=="facebook_page"||page.accountId!=="account-syncsoap-facebook"||
     page.pageId!==storedPage||account.pageId!==storedPage||
     account.accountId!==(instagram?"account-syncsoap-instagram":page.accountId))
    return fail("Check configured Facebook Page");
  const parsed=profile.safeParse(data);
  if(!parsed.success||parsed.data.id!==storedPage)return fail("Facebook Page identity mismatch");
  const linked=parsed.data.instagram_business_account;
  if(instagram&&(!linked||linked.id!==account.instagramBusinessAccountId))
    return fail("Configured Instagram profile does not match the business account linked to this Page");
  const permission=instagram?"instagram_content_publish":"pages_manage_posts";
  if(!scopes.includes(permission))return fail("Posting scope unconfirmed");
  const label=instagram?(linked?.username?"@"+linked.username:""):parsed.data.name??"";
  const ids=instagram?[account.accountId,storedPage,linked!.id]:[account.accountId,storedPage];
  return {
    status:(instagram?"Linked Instagram account verified":"Facebook Page verified")+
      (label?" - "+label:"")+" - Posting scope on file",
    binding:createHash("sha256").update(JSON.stringify(ids)).digest("hex"),label
  };
}
