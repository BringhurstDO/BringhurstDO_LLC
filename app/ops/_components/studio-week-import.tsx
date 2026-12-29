"use client";

import { useState, type ChangeEvent } from "react";
import { upload } from "@vercel/blob/client";
import { CalendarCheck, AlertTriangle } from "lucide-react";

import { opsFetch } from "@/app/ops/_components/ops-fetch";
import { createOpsMediaBlobPath } from "@/lib/ops/ops-media-upload-policy";
import {
  approvedWeekSchema,
  studioWeekPreviewOnly,
  decodeMedia,
  importConflicts,
  verifyApprovedWeek,
  weekRecords,
  zonedParts,
  type ApprovedWeek,
} from "@/lib/ops/studio-week";
import type { OpsContentPackageRecord, PublicationTarget } from "@/lib/ops/types";

const maxBytes = 48 * 1024 * 1024;

type Review = { week: ApprovedWeek; problems: string[][] };

async function uploadMedia(bytes: Uint8Array, contentType: string, name: string) {
  const catalog = (await (
    await opsFetch("/ops/api/media/catalog?projectId=syncsoap", { cache: "no-store" })
  ).json()) as { upload?: { configured?: boolean; mode?: string; reason?: string } };

  if (!catalog.upload?.configured) {
    throw new Error(catalog.upload?.reason ?? "Media upload is not configured.");
  }

  const file = new File([bytes as BlobPart], name, { type: contentType });

  if (catalog.upload.mode === "vercel-blob") {
    const blob = await upload(
      createOpsMediaBlobPath({ contentType, originalName: name, projectId: "syncsoap" }),
      file,
      {
        access: "public",
        clientPayload: JSON.stringify({ contentType, projectId: "syncsoap", size: file.size }),
        contentType,
        handleUploadUrl: "/ops/api/media/upload",
        multipart: file.size > 5 * 1024 * 1024,
      },
    );
    return blob.url;
  }

  const body = new FormData();
  body.set("file", file);
  body.set("projectId", "syncsoap");
  const response = await opsFetch("/ops/api/media/upload", { body, cache: "no-store", method: "POST" });
  const payload = (await response.json().catch(() => ({}))) as { assetLocation?: string; error?: string };

  if (!response.ok || !payload.assetLocation) {
    throw new Error(payload.error ?? `Media upload failed (${response.status}).`);
  }

  return payload.assetLocation;
}

export function StudioWeekImport({
  publicationTargets,
  records,
  persist,
}: {
  publicationTargets: PublicationTarget[];
  records: OpsContentPackageRecord[];
  persist: (next: OpsContentPackageRecord[]) => Promise<boolean>;
}) {
  const [review, setReview] = useState<Review>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<string[]>([]);

  const conflicts = review ? importConflicts(review.week, records) : [];
  const importable = review
    ? review.week.posts.filter((_, i) => !review.problems[i].length && !conflicts[i])
    : [];

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setReview(undefined);
    setConfirmed(false);
    setMessage("");
    setIssues([]);

    if (!file) return;

    try {
      if (file.size > maxBytes) throw new Error("Approved weeks must be 48 MB or smaller.");
      const parsed = approvedWeekSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error("Choose an approved-week file downloaded from the Studio's Approve week screen.");
      setReview({ week: parsed.data, problems: await verifyApprovedWeek(parsed.data) });
    } catch (error) {
      setIssues([error instanceof Error ? error.message : "Could not read this file."]);
    }
  }

  async function importWeek() {
    if (studioWeekPreviewOnly) return;
    if (!review || !confirmed || busy || !importable.length) return;
    setBusy(true);
    setIssues([]);

    try {
      const week = { ...review.week, posts: importable };
      // Re-check against the latest time before anything is uploaded.
      if ((await verifyApprovedWeek(week)).some((problems) => problems.length)) {
        throw new Error("A post changed status while you were reviewing. Choose the file again.");
      }
      const assets: Record<string, string> = {};
      for (const media of week.posts.flatMap((post) => post.media)) {
        if (assets[media.sha256]) continue;
        const extension = media.mime === "video/mp4" ? "mp4" : "png";
        assets[media.sha256] = await uploadMedia(decodeMedia(media.data), media.mime, `studio-${media.sha256.slice(0, 12)}.${extension}`);
      }
      const added = weekRecords(week, assets, publicationTargets, new Date().toISOString());
      if (await persist([...added, ...records])) {
        setMessage(`${added.length} approved post${added.length === 1 ? "" : "s"} scheduled for autopublish. Unapprove or delete a post here to cancel it.`);
        setReview(undefined);
      } else {
        setIssues(["Ops storage rejected the import. Nothing was scheduled; uploaded media may remain unused."]);
      }
    } catch (error) {
      setIssues([error instanceof Error ? error.message : "Import failed. Nothing was scheduled."]);
    } finally {
      setBusy(false);
      setConfirmed(false);
    }
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <CalendarCheck className="h-4 w-4" />
          Studio approved week
        </div>
        <h2 className="mt-1 font-sans text-base font-semibold text-slate-950">Import A Themela Week Approved In The Studio</h2>
        <p className="mt-1 text-sm text-slate-500">
          {studioWeekPreviewOnly ? "Read-only preview. This legacy file does not bind a destination account. No uploads or jobs are allowed here." :
            "Each eligible post is saved as approved with autopublish on at its approved date and window."}
        </p>
      </div>
      <div className="grid gap-4 p-5">
        <label className="text-sm font-medium text-slate-700">
          Approved-week file
          <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => void choose(e)}
            aria-label="Approved-week file" className="mt-2 block w-full text-sm" />
        </label>
        {review ? (
          <ul className="grid gap-3">
            {review.week.posts.map((post, i) => {
              const { date, time } = zonedParts(post.when);
              const blocked = [...review.problems[i], ...(conflicts[i] === "already imported" ? ["Already imported."] :
                conflicts[i] === "conflict" ? ["An earlier approval for this slot is in Ops. Archive or delete it first."] : [])];
              return (
                <li key={post.approval} className="rounded-md border border-slate-200 p-3 text-sm">
                  <strong>{post.platform} · {date} {time} New York</strong>
                  {post.media.length ? <span> · {post.media.length} media</span> : <span> · text</span>}
                  <p className="mt-2 whitespace-pre-wrap text-slate-700">{post.caption}</p>
                  {blocked.map((problem) => (
                    <p key={problem} role="alert" className="mt-1 text-amber-800">{problem}</p>
                  ))}
                </li>
              );
            })}
          </ul>
        ) : null}
        {review && !studioWeekPreviewOnly ? (
          <>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={confirmed} disabled={!importable.length}
                onChange={(e) => setConfirmed(e.target.checked)} />
              These {importable.length} posts will publish automatically to the listed Themela accounts at the listed times unless I unapprove or delete them here.
            </label>
            <button type="button" disabled={!confirmed || busy || !importable.length} onClick={() => void importWeek()}
              className="inline-flex h-10 items-center justify-center rounded-md bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
              {busy ? "Importing…" : `Schedule ${importable.length} approved post${importable.length === 1 ? "" : "s"}`}
            </button>
          </>
        ) : null}
        {message ? <p role="status" className="text-sm font-medium text-emerald-800">{message}</p> : null}
        {issues.map((issue) => (
          <p key={issue} role="alert" className="flex items-start gap-2 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />{issue}
          </p>
        ))}
      </div>
    </section>
  );
}
