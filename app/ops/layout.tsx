import "./ops.css";
import {ProductPicker} from "./_components/product-picker";
import {selectedProduct} from "./product";
import type { Metadata } from "next";

import { OpsTopNav, OpsLegend } from "@/app/ops/_components/ops-ui";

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
  // TODO: Basic Auth is temporary. Before adding mutation features, use
  // Vercel Deployment Protection/SSO or a real auth provider with audit trails.
  return (
    <div className="opsFrame">
      <OpsTopNav />
      <div className="opsCanvas"><ProductPicker product={await selectedProduct()}/>{children}<OpsLegend /></div>
    </div>
  );
}
