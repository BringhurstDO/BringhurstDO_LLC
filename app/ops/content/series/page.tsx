import { BoundaryPill, OpsPageHeader, opsShellClass } from "@/app/ops/_components/ops-ui";
import { ContentSeriesBuilder } from "@/app/ops/_components/content-series-builder";
import { getOpsAiPublicStatus } from "@/lib/ops/ai-config";
import { opsDashboardData } from "@/lib/ops/mock-data";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default function OpsContentSeriesPage() {
  const aiStatus = getOpsAiPublicStatus();
  const storageMode =
    process.env.OPS_STORAGE_MODE === "database" && process.env.DATABASE_URL
      ? "database"
      : "local-browser";
  const storageIsDatabase = storageMode === "database";
  const { projects, publicationTargets } = opsDashboardData;

  return (
    <main>
      <OpsPageHeader
        eyebrow="Content series"
        title="Weekly series"
        description="Turn a public weekly summary into platform drafts. Review the suggested dates and approve each post separately."
      />

      <div className={`${opsShellClass} grid gap-6 py-6`}>
        <div className="flex flex-wrap gap-2">
          <BoundaryPill>
            {storageIsDatabase ? "Durable database save" : "Local browser save"}
          </BoundaryPill>
          <BoundaryPill>AI split — manual review required</BoundaryPill>
          <BoundaryPill>Suggested dates only — no autopost</BoundaryPill>
          <BoundaryPill>No PHI or clinical payloads</BoundaryPill>
        </div>

        <ContentSeriesBuilder
          aiStatus={aiStatus}
          initialRecords={[]}
          projects={projects}
          publicationTargets={publicationTargets}
          storageMode={storageMode}
        />
      </div>
    </main>
  );
}
