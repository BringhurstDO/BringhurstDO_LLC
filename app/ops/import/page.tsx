import { BoundaryPill, OpsPageHeader, OpsPanel, opsShellClass } from "@/app/ops/_components/ops-ui";
import { ImportJsonPanel } from "@/app/ops/_components/import-json-panel";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default function OpsImportPage() {
  return (
    <main>
      <OpsPageHeader
        eyebrow="Manual JSON import"
        title="Import Preview"
        description="Paste local JSON exports for metadata-only validation and preview. This page does not save, publish, or call external services."
      />

      <div className={`${opsShellClass} grid gap-6 py-6`}>
        <div className="flex flex-wrap gap-2">
          <BoundaryPill>Browser-local validation</BoundaryPill>
          <BoundaryPill>No storage or database writes</BoundaryPill>
          <BoundaryPill>No credentials, cookies, tokens, or raw logs</BoundaryPill>
        </div>

        <OpsPanel title="Validate a local export" eyebrow="Local/manual only">
          <ImportJsonPanel />
        </OpsPanel>
      </div>
    </main>
  );
}
