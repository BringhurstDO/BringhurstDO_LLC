"use client";

import {usePathname} from "next/navigation";
import {useTransition} from "react";
import {Layers3} from "lucide-react";
import {products,type Product} from "@/lib/ops/product-view";
import {chooseProduct} from "../product";

export function ProductPicker({product}:{product:Product}){
  const [pending,start]=useTransition();
  const path=usePathname();
  const scope:Record<string,string>={
    "/ops":"Content totals only · health is global",
    "/ops/content":"Saved packages",
    "/ops/content/calendar":"Drafts only · scheduling settings are global",
    "/ops/metrics":"Social performance · imports and refresh cover all products",
    "/ops/projects":"Project health",
    "/ops/studio":"Studio collections are Themela Health only",
  };
  return <div className="productBar">
    <label><Layers3 size={17}/><select aria-label="Product" value={product} disabled={pending}
      onChange={e=>{const value=e.target.value;start(()=>chooseProduct(value))}}>
      {Object.entries(products).map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select></label>
    <span role="status">{pending?"Updating…":scope[path]??"Shared workspace · product selection does not change destinations"}</span>
  </div>
}
