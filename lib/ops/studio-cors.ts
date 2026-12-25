export const studioImportOrigins=new Set(["http://127.0.0.1:3002","http://localhost:3002"]);

export function studioCorsHeaders(origin:string|null):Record<string,string>{
  if(!origin||!studioImportOrigins.has(origin))return {};
  return {
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Headers":"authorization, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    Vary:"Origin",
  };
}
