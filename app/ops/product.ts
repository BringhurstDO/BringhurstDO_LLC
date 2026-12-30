"use server";

import {cookies} from "next/headers";
import {parseProduct} from "@/lib/ops/product-view";

const key="ops-product";
export async function selectedProduct(){
  return parseProduct((await cookies()).get(key)?.value);
}
export async function chooseProduct(value:string){
  (await cookies()).set(key,parseProduct(value),{path:"/ops",sameSite:"lax",httpOnly:true,maxAge:60*60*24*90});
}
