import { opsShellClass } from "@/app/ops/_components/ops-ui";
import { PublishCalendarPanel } from "@/app/ops/_components/publish-calendar-panel";
import { opsDashboardData } from "@/lib/ops/mock-data";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

import {selectedProduct} from "../../product";
export default async function OpsPublishCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ package?: string; posted?:string }>;
}) {
  const params = await searchParams;
  const storageMode =
    process.env.OPS_STORAGE_MODE === "database" && process.env.DATABASE_URL
      ? "database"
      : "local-browser";

  const { publicationTargets } = opsDashboardData;

  return (
    <main>
      <div className={`${opsShellClass} calendarWorkspace grid gap-4 pb-6`}>
        <h1>Master calendar</h1>
        <PublishCalendarPanel
          hosted={process.env.VERCEL_ENV==="production"}
          product={await selectedProduct()}
          initialIncludePosted={params.posted==="1"}
          initialPackageId={params.package ?? ""}
          initialRecords={[]}
          publicationTargets={publicationTargets}
          storageMode={storageMode}
        />
      </div>
    </main>
  );
}
