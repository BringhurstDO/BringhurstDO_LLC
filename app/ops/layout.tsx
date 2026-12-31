import "./ops.css";
import {ProductPicker} from "./_components/product-picker";
import {selectedProduct} from "./product";
import type { Metadata } from "next";

import {headers} from "next/headers";
import { OpsTopNav, OpsLegend } from "@/app/ops/_components/ops-ui";
import {opsRoleFromHeaders} from "@/lib/ops/ops-reviewer";

export const metadata: Metadata = {
  title: "Operator Console",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function OpsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const reviewer = opsRoleFromHeaders(await headers()) === "reviewer";
  return (
    <div className="opsFrame">
      <OpsTopNav reviewer={reviewer} />
      <div className="opsCanvas">
        {reviewer ? (
          <p className="mx-auto mb-4 max-w-6xl rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            LinkedIn reviewer preview. Production drafts, other social accounts, and publishing are disabled. Connect a test Company Page and run the read-only check.
          </p>
        ) : <ProductPicker product={await selectedProduct()}/>}
        {children}
        {reviewer ? null : <OpsLegend />}
      </div>
    </div>
  );
}
