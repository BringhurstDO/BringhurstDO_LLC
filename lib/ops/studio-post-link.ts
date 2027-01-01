export const landing="https://themelahealth.com/?thp=";
export const trackedHome=/(?<!\S)https:\/\/themelahealth\.com\/\?thp=([0-9a-f]{24})(?=[.,!]?($|\s))/;
const plainHome=/(?<!\S)(?:https:\/\/)?(?:www\.)?themelahealth\.com\/?(?=[.,!]?(?:$|\s))/i;
export function tagHome(body:string,url:string){
 return body.replace(plainHome,url);
}
export async function postLink(digest:string,draft:string){
 const bytes=new TextEncoder().encode(digest+":"+draft);
 const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
 return landing+Array.from(hash.slice(0,12),x=>x.toString(16).padStart(2,"0")).join("");
}
