// Dev server only. Reads completed local drafts even with no browser or signed-in user.
export async function register(){
  if(process.env.NEXT_RUNTIME==="nodejs"&&process.env.NODE_ENV==="development"){
    const {pickup}=await import("./lib/ops/studio-pickup");
    const state=globalThis as typeof globalThis & {studioPickup?:NodeJS.Timeout};
    if(state.studioPickup)return;
    const check=()=>pickup().catch(()=>console.warn("Local Studio pickup unavailable"));
    state.studioPickup=setInterval(check,120000);
    state.studioPickup.unref();
    await check();
  }
}
