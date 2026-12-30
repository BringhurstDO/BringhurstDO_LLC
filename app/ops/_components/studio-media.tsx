"use client";

import { useEffect, useState } from "react";
import type { StudioPackage } from "@/lib/ops/studio-package";

export function Media({pkg,id,thumbnail=false}:{pkg:StudioPackage;id:string;thumbnail?:boolean}){
  const [src,setSrc]=useState("");
  const asset=pkg.assets.find(a=>a.id===id)!;
  useEffect(()=>{
    const url=URL.createObjectURL(pkg.blobs.get(id)!);
    setSrc(url);
    return ()=>URL.revokeObjectURL(url);
  },[pkg,id]);
  // Decorative thumbnail next to the asset name. Only the full preview has a caption.
  // eslint-disable-next-line @next/next/no-img-element
  if(thumbnail) return src ? <img src={src} alt="" width={44} height={44}/> : null;
  return <figure>
    {src && (asset.mime==="image/png"
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={src} alt={asset.alt}/>
      : <video controls playsInline muted src={src} aria-label={asset.alt}/>)}
    <figcaption>{asset.file} · {asset.width} × {asset.height}<br/>{asset.alt}</figcaption>
  </figure>;
}
