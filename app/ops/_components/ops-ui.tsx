import {headers} from "next/headers";
import {BarChart3, ShieldCheck} from "lucide-react";
import {opsRoleFromHeaders} from "@/lib/ops/ops-reviewer";
import {OpsNavigation} from "./ops-navigation";
import type { OpsTone } from "@/lib/ops/types";

import { OpsDataLegend } from "@/app/ops/_components/ops-data-status";

export const toneClasses: Record<OpsTone, string> = {
  good: "border-emerald-200 bg-emerald-50 text-emerald-800",
  watch: "border-amber-200 bg-amber-50 text-amber-900",
  blocked: "border-red-200 bg-red-50 text-red-800",
  neutral: "border-slate-200 bg-slate-100 text-slate-700",
};

export const toneDotClasses: Record<OpsTone, string> = {
  good: "bg-emerald-500",
  watch: "bg-amber-500",
  blocked: "bg-red-500",
  neutral: "bg-slate-400",
};

/** Ops pages use a slightly narrower shell than site marketing pages for readability. */
export const opsShellClass = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

export async function OpsTopNav() {
  const hosted = process.env.VERCEL_ENV === "production";
  const reviewer = opsRoleFromHeaders(await headers()) === "reviewer";
  return <OpsNavigation hosted={hosted} studio={!reviewer && (hosted || process.env.NODE_ENV === "development")} reviewer={reviewer} />;
}

export function OpsLegend(){
  return <details className="opsLegend">
    <summary>Data sources & approval rules</summary>
    Manual approval before posting, spend, or mutation.
    <OpsDataLegend />
  </details>
}

export function StatusPill({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: OpsTone;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold ${toneClasses[tone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${toneDotClasses[tone]}`} />
      {children}
    </span>
  );
}

export function BoundaryPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
      <ShieldCheck className="h-3.5 w-3.5 text-slate-500" aria-hidden />
      {children}
    </span>
  );
}

export function OpsPageHeader({
  description,
  eyebrow,
  title,
}: {
  description: string;
  eyebrow: string;
  title: string;
}) {
  return (
    <section className="border-b border-slate-200 bg-white">
      <div className={`${opsShellClass} py-6`}>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <BarChart3 className="h-4 w-4" aria-hidden />
          {eyebrow}
        </div>
        <h1 className="mt-3 font-sans text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          {description}
        </p>
      </div>
    </section>
  );
}

export function OpsPanel({
  actions,
  children,
  eyebrow,
  title,
}: {
  actions?: React.ReactNode;
  children: React.ReactNode;
  eyebrow?: string;
  title: string;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="font-sans text-base font-semibold text-slate-950">
            {title}
          </h2>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
