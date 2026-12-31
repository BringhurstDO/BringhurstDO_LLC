"use client";
import {CalendarViews} from "./calendar-views";
import {StudioHandoff} from "./studio-handoff";
import type {Delivery} from "@/lib/ops/studio-delivery";
import {calendarCardId,easternTime,packageEntries,studioEntry,studioPlatform} from "@/lib/ops/master-calendar";
import {calendarDateFromPostedAt} from "@/lib/ops/publish-calendar";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Megaphone,
  Pencil,
  Trash2,
} from "lucide-react";

import { CalendarPostPerformance } from "@/app/ops/_components/social-performance-panel";
import {linkedInScheduleSnapshot} from "@/lib/ops/linkedin-schedule-snapshot";
import {LinkedInCompanyMedia} from "./linkedin-company-media";
import { IgMediaAttachPanel } from "@/app/ops/_components/ig-media-attach-panel";
import { StatusPill } from "@/app/ops/_components/ops-ui";
import { opsFetch, readOpsJson } from "@/app/ops/_components/ops-fetch";
import { collectMetadataOnlyIssues } from "@/lib/ops/safety";
import {
  createLocalStorageOpsPersistenceAdapter,
  createRemoteOpsPersistenceAdapter,
  type OpsStorageMode,
} from "@/lib/ops/persistence";
import {
  autopublishDraftMissedWindow,
  buildPublishCalendarRows,
  filterPublishCalendarRows,
  formatScheduledPublishLabel,
  groupPublishCalendarRows,
  postedLookbackStartDate,
  POSTED_CALENDAR_LOOKBACK_DAYS,
  type PublishCalendarRow,
  type PublishCalendarTiming,
} from "@/lib/ops/publish-calendar";
import { removeDraftFromRecords } from "@/lib/ops/content-package-mutations";
import {
  bumpSundayToMonday,
  formatCalendarDateWithWeekday,
  isSundayDate,
} from "@/lib/ops/schedule-date-utils";
import {
  formatPlatformScheduleDefault,
  OPS_SCHEDULE_BUCKETS,
  platformScheduleBucketId,
} from "@/lib/ops/platform-schedule-defaults";
import { sanitizePublishableBody } from "@/lib/ops/publishable-copy";
import { platformSupportsAutopublish } from "@/lib/ops/autopublish-platforms";
import { platformSupportsSocialImage } from "@/lib/ops/social-image-utils";
import { mediaTypeFromAssetLocation } from "@/lib/ops/ops-media-kind";
import {
  findPublishedPostForDraft,
  resolveLatestPerformanceSnapshot,
} from "@/lib/ops/social-performance";
import type {
  OpsScheduleBucketId,
  OpsContentPackageRecord,
  PlatformDraft,
  PlatformDraftStatus,
  PublicationPlatform,
  PublicationTarget,
  SocialConnectionPublicStatus,
  SocialConnectionsStatusResponse,
  SocialPublishResult,
} from "@/lib/ops/types";

import {productView,type Product} from "@/lib/ops/product-view";
type PublishCalendarPanelProps = {
  hosted?:boolean;
  product?:Product;
  initialIncludePosted?:boolean;
  initialPackageId?: string;
  initialRecords: OpsContentPackageRecord[];
  publicationTargets: PublicationTarget[];
  storageMode: Extract<OpsStorageMode, "database" | "local-browser">;
};

type CalendarDraftEditState = {
  autopublishEnabled: boolean;
  body: string;
  publicationTargetId: string;
  suggestedScheduleBucketId: OpsScheduleBucketId;
  suggestedScheduledFor: string;
};

const storageKey = "bringhurstdo.ops.contentPackages.v1";

const timingTone: Record<
  PublishCalendarTiming,
  "blocked" | "good" | "neutral" | "watch"
> = {
  overdue: "blocked",
  posted: "good",
  today: "watch",
  unscheduled: "neutral",
  upcoming: "neutral",
};

const CALENDAR_BODY_PREVIEW_CHARS = 160;

function CalendarDraftBody({ body, platform }: { body: string; platform: PublicationPlatform }) {
  const [expanded, setExpanded] = useState(false);
  const trimmed = sanitizePublishableBody(body);
  const isLong = trimmed.length > CALENDAR_BODY_PREVIEW_CHARS;
  const preview = isLong
    ? `${trimmed.slice(0, CALENDAR_BODY_PREVIEW_CHARS).trim()}…`
    : trimmed;
  const charLabel =
    platform === "X" ? `${trimmed.length}/280 characters` : `${trimmed.length} characters`;

  return (
    <div className="mt-2 w-full min-w-0">
      <div
        className={`max-w-full rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-6 text-slate-800 whitespace-pre-wrap break-words ${
          expanded ? "max-h-96 overflow-y-auto" : ""
        }`}
      >
        {expanded || !isLong ? trimmed : preview}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        <span className="text-xs text-slate-500">{charLabel}</span>
        {isLong ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="text-xs font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
          >
            {expanded ? "Show less" : "Show full post"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function issueText(value: unknown, path: string) {
  return collectMetadataOnlyIssues(value, path).map(
    (issue) => `${issue.path}: ${issue.message}`,
  );
}

function isContentPackageRecord(value: unknown): value is OpsContentPackageRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as OpsContentPackageRecord;

  return (
    Boolean(record.contentPackage?.id) &&
    Array.isArray(record.platformDrafts) &&
    Array.isArray(record.publishedPosts) &&
    Boolean(record.sourceUpdate?.id)
  );
}

export function PublishCalendarPanel({
  hosted=false,product="all", initialIncludePosted=false,
  initialPackageId = "",
  initialRecords,
  publicationTargets,
  storageMode,
}: PublishCalendarPanelProps) {
  const storageIsDatabase = storageMode === "database";
  const [records, setRecords] = useState(initialRecords);
  const [focusPackageId, setFocusPackageId] = useState(initialPackageId.trim());
  const [issues, setIssues] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [platformFilter, setPlatformFilter] = useState<PublicationPlatform | "all">(
    "all",
  );
  const [includePosted,setIncludePosted]=useState(true);
  const [loadingPackages,setLoadingPackages]=useState(true);
  const showStudio=hosted&&!focusPackageId&&(product==="all"||product==="syncsoap");
  const today=calendarDateFromPostedAt(new Date().toISOString())!;
  const [linkedinStatus, setLinkedinStatus] =
    useState<SocialConnectionsStatusResponse | null>(null);
  const [xStatus, setXStatus] = useState<SocialConnectionsStatusResponse | null>(
    null,
  );
  const [metaStatus, setMetaStatus] =
    useState<SocialConnectionsStatusResponse | null>(null);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [autopublishStatus, setAutopublishStatus] = useState<{
    cronConfigured: boolean;
    disabledReason: string | null;
    enabled: boolean;
    lastRun: {
      bucketId: OpsScheduleBucketId | null;
      createdAt: string;
      errorCount: number;
      publishedCount: number;
      runDate: string;
      skippedCount: number;
      status: "error" | "partial" | "success";
      trigger: "cron" | "manual";
    } | null;
    runDateToday: string;
    runTimeLabel: string;
    timeZone: string;
  } | null>(null);
  const [runningAutopublish, setRunningAutopublish] = useState(false);
  const [runningXMetricsRefresh, setRunningXMetricsRefresh] = useState(false);

  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftEdit, setDraftEdit] = useState<CalendarDraftEditState | null>(null);

  const createPersistenceAdapter = useCallback(() => {
    return storageIsDatabase
      ? createRemoteOpsPersistenceAdapter()
      : createLocalStorageOpsPersistenceAdapter({
          storage: window.localStorage,
          storageKey,
        });
  }, [storageIsDatabase]);

  useEffect(() => {
    let isMounted = true;
    const adapter = createPersistenceAdapter();

    async function loadStoredPackages() {
      try {
        const loaded = await adapter.loadContentPackages();

        if (loaded.contentPackages.length === 0) {
          if (isMounted) {
            setRecords([]);
          }
          return;
        }

        const migratedRecords = loaded.contentPackages.filter(isContentPackageRecord);
        let bodiesChanged = false;
        const cleanedRecords = migratedRecords.map((record) => {
          let recordChanged = false;
          const platformDrafts = record.platformDrafts.map((draft) => {
            const nextBody = sanitizePublishableBody(draft.body, {
              title: draft.title || record.contentPackage.title,
            });
            if (nextBody === draft.body) {
              return draft;
            }
            recordChanged = true;
            bodiesChanged = true;
            return { ...draft, body: nextBody };
          });

          return recordChanged ? { ...record, platformDrafts } : record;
        });

        if (isMounted && cleanedRecords.length > 0) {
          setRecords(cleanedRecords);
          if (bodiesChanged) {
            try {
              await adapter.saveContentPackages(cleanedRecords);
            } catch {
              // Display still uses sanitized calendar rows even if persist fails.
            }
          }
        }
      } catch {
        if (isMounted) {
          setIssues(["Stored content packages could not be loaded."]);
        }
      } finally { if(isMounted)setLoadingPackages(false); }
    }

    void loadStoredPackages();

    return () => {
      isMounted = false;
    };
  }, [createPersistenceAdapter]);

  useEffect(() => {
    async function loadLinkedInStatus() {
      try {
        const response = await opsFetch("/ops/api/social/linkedin/status", {
          cache: "no-store",
        });
        setLinkedinStatus((await response.json()) as SocialConnectionsStatusResponse);
      } catch {
        setLinkedinStatus(null);
      }
    }

    async function loadXStatus() {
      try {
        const response = await opsFetch("/ops/api/social/x/status", {
          cache: "no-store",
        });
        setXStatus((await response.json()) as SocialConnectionsStatusResponse);
      } catch {
        setXStatus(null);
      }
    }

    async function loadMetaStatus() {
      try {
        const response = await opsFetch("/ops/api/social/meta/status", {
          cache: "no-store",
        });
        setMetaStatus((await response.json()) as SocialConnectionsStatusResponse);
      } catch {
        setMetaStatus(null);
      }
    }

    void loadLinkedInStatus();
    void loadXStatus();
    void loadMetaStatus();
  }, []);

  useEffect(() => {
    async function loadAutopublishStatus() {
      try {
        const response = await opsFetch("/ops/api/autopublish/status", {
          cache: "no-store",
        });
        setAutopublishStatus(
          (await response.json()) as NonNullable<typeof autopublishStatus>,
        );
      } catch {
        setAutopublishStatus(null);
      }
    }

    void loadAutopublishStatus();
  }, []);

  const targetAccountIdById = useMemo(() => {
    const map = new Map<string, string>();

    for (const target of publicationTargets) {
      map.set(target.id, target.accountId);
    }

    return map;
  }, [publicationTargets]);

  const linkedInAccountStatus = useCallback(
    (accountId: string | undefined): SocialConnectionPublicStatus | null => {
      if (!accountId || !linkedinStatus) {
        return null;
      }

      return (
        linkedinStatus.accounts.find(
          (account) => account.accountId === accountId,
        ) ?? null
      );
    },
    [linkedinStatus],
  );

  const xAccountStatus = useCallback(
    (accountId: string | undefined): SocialConnectionPublicStatus | null => {
      if (!accountId || !xStatus) {
        return null;
      }

      return (
        xStatus.accounts.find((account) => account.accountId === accountId) ??
        null
      );
    },
    [xStatus],
  );

  const metaAccountStatus = useCallback(
    (accountId: string | undefined): SocialConnectionPublicStatus | null => {
      if (!accountId || !metaStatus) {
        return null;
      }

      return (
        metaStatus.accounts.find((account) => account.accountId === accountId) ??
        null
      );
    },
    [metaStatus],
  );

  const socialAccountStatusForTarget = useCallback(
    (target: PublicationTarget | undefined) => {
      if (!target) {
        return null;
      }

      if (target.platform === "LinkedIn") {
        return linkedInAccountStatus(target.accountId);
      }

      if (target.platform === "X") {
        return xAccountStatus(target.accountId);
      }

      if (target.platform === "Facebook" || target.platform === "Instagram") {
        return metaAccountStatus(target.accountId);
      }

      return null;
    },
    [linkedInAccountStatus, metaAccountStatus, xAccountStatus],
  );

  const calendarRows = useMemo(() => {
    const rows = buildPublishCalendarRows(productView(records,product),{today});
    const filtered = filterPublishCalendarRows(rows, {
      includePosted,today,
      includeOlderPosts: initialIncludePosted && Boolean(focusPackageId),
      platform: platformFilter,
    });

    if (!focusPackageId) {
      return filtered;
    }

    return filtered.filter((row) => row.contentPackageId === focusPackageId);
  }, [focusPackageId, includePosted, initialIncludePosted, platformFilter, records, product,today]);

  const todayRows = useMemo(
    () => calendarRows.filter((row) => row.timing === "today"),
    [calendarRows],
  );
  const overdueRows = useMemo(
    () => calendarRows.filter((row) => row.timing === "overdue"),
    [calendarRows],
  );
  const missedAutopublishRows = useMemo(
    () =>
      calendarRows.filter(
        (row) => row.timing === "today" && autopublishDraftMissedWindow(row),
      ),
    [calendarRows],
  );
  const dateGroups = useMemo(
    () =>
      groupPublishCalendarRows(
        calendarRows.filter(
          (row) => row.timing !== "today" && row.timing !== "overdue",
        ),
      ),
    [calendarRows],
  );

  const platforms = useMemo(
    () =>
      Array.from(new Set(buildPublishCalendarRows(records).map((row) => row.platform))).sort(),
    [records],
  );
  const platformScheduleDefaults = useMemo(
    () => platforms.map((platform) => formatPlatformScheduleDefault(platform)),
    [platforms],
  );
  const xDraftsPresent = platforms.includes("X");

  async function persistRecords(nextRecords: OpsContentPackageRecord[]) {
    const validationIssues = issueText(nextRecords, "contentPackageRecords");

    if (validationIssues.length > 0) {
      setIssues(validationIssues);
      setMessage("");
      return false;
    }

    try {
      const adapter = createPersistenceAdapter();
      await adapter.saveContentPackages(nextRecords);
      setRecords(nextRecords);
      setIssues([]);
      return true;
    } catch {
      setIssues(["Ops storage save failed."]);
      setMessage("");
      return false;
    }
  }

  function updateRecord(
    contentPackageId: string,
    updater: (record: OpsContentPackageRecord) => OpsContentPackageRecord,
  ) {
    const nextRecords = records.map((record) =>
      record.contentPackage.id === contentPackageId ? updater(record) : record,
    );

    void persistRecords(nextRecords);
  }

  function findDraftRecord(draftId: string) {
    for (const record of records) {
      const draft = record.platformDrafts.find((item) => item.id === draftId);

      if (draft) {
        return { draft, record };
      }
    }

    return null;
  }

  async function approveDraft(row: PublishCalendarRow) {
    const target = publicationTargets.find(
      (item) => item.id === row.publicationTargetId,
    );
    const canAutopublish = Boolean(
      target &&
        platformSupportsAutopublish(target.platform) &&
        socialAccountStatusForTarget(target)?.connected,
    );

    if (!canAutopublish || !autopublishStatus?.enabled || !row.suggestedScheduledFor ||
        row.postStatus==="posted" || autopublishDraftMissedWindow({...row,autopublishEnabled:true,draftStatus:"approved"})) {
      setIssues(["Scheduling unavailable. Check the destination, scheduler and future time. No approval was saved."]);
      return;
    }
    if(target && socialAccountStatusForTarget(target)?.manager){
      if(!socialAccountStatusForTarget(target)?.publishingEnabled){
        setIssues(["Company publishing requires Standard Tier and explicit enablement."]);
        return;
      }
      const managerAccount=socialAccountStatusForTarget(target);
      if(!managerAccount?.organizationBinding||!managerAccount.organizationUrn){setIssues(["Verify Company Page identity first."]);return;}
      if(!window.confirm(`Authorize the exact saved caption, media and schedule for ${managerAccount.accountLabel} (${managerAccount.organizationUrn})?`))return;
      const now=new Date().toISOString();
      const next=records.map(record=>record.contentPackage.id!==row.contentPackageId?record:{
        ...record,contentPackage:{...record.contentPackage,updatedAt:now},
        platformDrafts:record.platformDrafts.map(d=>d.id!==row.draftId?d:{...d,status:"approved" as const,autopublishEnabled:true,updatedAt:now})
      });
      const reviewed=next.find(r=>r.contentPackage.id===row.contentPackageId)?.platformDrafts.find(d=>d.id===row.draftId);
      if(!reviewed||!await persistRecords(next))return;
      try{
        const response=await opsFetch("/ops/api/social/linkedin/authorize",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({contentPackageId:row.contentPackageId,platformDraftId:row.draftId,accountId:target.accountId,confirmSchedule:true,expectedSnapshot:linkedInScheduleSnapshot(reviewed),expectedBinding:managerAccount.organizationBinding})});
        if(!response.ok)throw Error();
        setMessage("Company Page schedule authorized for the exact reviewed draft.");
      }catch{setIssues(["Company Page schedule authorization failed; no publication is authorized. Recheck Page and media, then approve and schedule again."]);}
      return;
    }
    updateRecord(row.contentPackageId, (record) => ({
      ...record,
      contentPackage: {
        ...record.contentPackage,
        updatedAt: new Date().toISOString(),
      },
      platformDrafts: record.platformDrafts.map((draft) =>
        draft.id === row.draftId
          ? {
              ...draft,
              autopublishEnabled:
                canAutopublish,
              status: "approved" as PlatformDraftStatus,
              updatedAt: new Date().toISOString(),
            }
          : draft,
      ),
    }));
    setMessage(
      canAutopublish
        ? `Approved and enabled autopublish for ${row.accountName} / ${row.platform}.`
        : `Approved ${row.accountName} / ${row.platform} draft.`,
    );
  }

  function startEditingDraft(row: PublishCalendarRow) {
    const match = findDraftRecord(row.draftId);

    if (!match) {
      setIssues(["Draft record not found."]);
      return;
    }

    setEditingDraftId(row.draftId);
    setDraftEdit({
      autopublishEnabled: Boolean(match.draft.autopublishEnabled),
      body: match.draft.body,
      publicationTargetId: match.draft.publicationTargetId,
      suggestedScheduleBucketId:
        match.draft.suggestedScheduleBucketId ??
        platformScheduleBucketId(match.draft.platform),
      suggestedScheduledFor: match.draft.suggestedScheduledFor ?? "",
    });
    setIssues([]);
    setMessage("");
  }

  function cancelEditingDraft() {
    setEditingDraftId(null);
    setDraftEdit(null);
  }

  async function saveDraftEdits(row: PublishCalendarRow) {
    if (!draftEdit || editingDraftId !== row.draftId) {
      return;
    }

    const match = findDraftRecord(row.draftId);
    const target = publicationTargets.find(
      (item) => item.id === draftEdit.publicationTargetId,
    );

    if (!match || !target || target.platform !== row.platform) {
      setIssues(["The selected publishing account is not valid for this draft."]);
      return;
    }

    const targetConnected = Boolean(
      socialAccountStatusForTarget(target)?.connected,
    );

    if (!targetConnected) {
      setIssues([`Connect ${target.accountName} before selecting it for publishing.`]);
      return;
    }

    const body = sanitizePublishableBody(draftEdit.body, {
      title: match.draft.title,
    });

    if (!body) {
      setIssues(["Post text cannot be empty."]);
      return;
    }

    if (row.platform === "X" && body.length > 280) {
      setIssues([`X posts must be 280 characters or fewer (currently ${body.length}).`]);
      return;
    }

    let scheduledFor = draftEdit.suggestedScheduledFor;
    if (
      scheduledFor &&
      draftEdit.autopublishEnabled &&
      isSundayDate(scheduledFor)
    ) {
      const bumped = bumpSundayToMonday(scheduledFor);
      if (
        window.confirm(
          `Autopublish does not run on Sundays. Move this draft to ${formatCalendarDateWithWeekday(bumped)} instead?`,
        )
      ) {
        scheduledFor = bumped;
      }
    }

    const bodyChanged = body !== sanitizePublishableBody(match.draft.body, {
      title: match.draft.title,
    });
    const destinationChanged = target.id !== match.draft.publicationTargetId;
    const approvalReset = bodyChanged || destinationChanged;
    const now = new Date().toISOString();
    const nextRecords = records.map((record) =>
      record.contentPackage.id === row.contentPackageId
        ? {
            ...record,
            contentPackage: {
              ...record.contentPackage,
              updatedAt: now,
            },
            platformDrafts: record.platformDrafts.map((draft) =>
              draft.id === row.draftId
                ? {
                    ...draft,
                    accountName: target.accountName,
                    autopublishEnabled:
                      !approvalReset && draftEdit.autopublishEnabled,
                    body,
                    projectId: target.projectId ?? draft.projectId,
                    publicationTargetId: target.id,
                    publishingProjectId:
                      target.projectId ?? draft.publishingProjectId,
                    status: approvalReset
                      ? ("needs review" as PlatformDraftStatus)
                      : draft.status,
                    suggestedScheduleBucketId:
                      draftEdit.suggestedScheduleBucketId,
                    suggestedScheduledFor: scheduledFor || undefined,
                    updatedAt: now,
                  }
                : draft,
            ),
          }
        : record,
    );

    if (await persistRecords(nextRecords)) {
      cancelEditingDraft();
      setMessage(
        approvalReset
          ? `Saved ${target.accountName} edits. Review and approve the post again before publishing.`
          : `Saved ${target.accountName} schedule and autopublish settings.`,
      );
    }
  }

  async function refreshXMetricsNow() {
    setRunningXMetricsRefresh(true);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/social/x/metrics/refresh", {
        cache: "no-store",
        method: "POST",
      });
      const payload = (await response.json()) as {
        candidateCount?: number;
        error?: string;
        errors?: string[];
        updatedCount?: number;
      };

      if (!response.ok) {
        setIssues([payload.error ?? `X metrics refresh failed (${response.status}).`]);
        setMessage("");
        return;
      }

      const adapter = createPersistenceAdapter();
      const loaded = await adapter.loadContentPackages();
      setRecords(loaded.contentPackages.filter(isContentPackageRecord));

      const errorNotes =
        payload.errors && payload.errors.length > 0
          ? ` Issues: ${payload.errors.join(" ")}`
          : "";

      setMessage(
        `X metrics refreshed for ${payload.updatedCount ?? 0} of ${payload.candidateCount ?? 0} recent posts.${errorNotes}`,
      );
    } catch {
      setIssues(["X metrics refresh request failed."]);
    } finally {
      setRunningXMetricsRefresh(false);
    }
  }

  async function runAutopublishNow() {
    setRunningAutopublish(true);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/autopublish/run", {
        cache: "no-store",
        method: "POST",
      });
      const payload = (await response.json()) as {
        error?: string;
        errorCount?: number;
        publishedCount?: number;
        runDate?: string;
        skippedCount?: number;
      };

      if (!response.ok) {
        setIssues([payload.error ?? `Autopublish run failed (${response.status}).`]);
        setMessage("");
        return;
      }

      const adapter = createPersistenceAdapter();
      const loaded = await adapter.loadContentPackages();
      setRecords(loaded.contentPackages.filter(isContentPackageRecord));
      setMessage(
        `Autopublish run for ${payload.runDate}: published ${payload.publishedCount ?? 0}, skipped ${payload.skippedCount ?? 0}, errors ${payload.errorCount ?? 0}.`,
      );
    } catch {
      setIssues(["Autopublish run request failed."]);
    } finally {
      setRunningAutopublish(false);
    }
  }

  async function removeScheduledDraft(row: PublishCalendarRow) {
    if (row.postStatus === "posted") {
      setIssues(["Posted drafts cannot be removed from the calendar."]);
      return;
    }

    const confirmed = window.confirm(
      `Remove "${row.title}" from the calendar? This deletes the draft slot and cannot be undone.`,
    );

    if (!confirmed) {
      return;
    }

    const nextRecords = removeDraftFromRecords(records, row.draftId);

    if (await persistRecords(nextRecords)) {
      setMessage(`Removed ${row.title} from the publish calendar.`);
    }
  }

  function mergeLinkedInPublishResult(
    record: OpsContentPackageRecord,
    draft: PlatformDraft,
    result: SocialPublishResult,
  ) {
    const existingPost = record.publishedPosts.find(
      (post) => post.platformDraftId === draft.id,
    );
    const publishNote = `Published to ${draft.platform} via Ops calendar. Post id: ${result.platformPostId}`;

    const nextPost = existingPost
      ? {
          ...existingPost,
          manualNotes: Array.from(
            new Set([...existingPost.manualNotes, publishNote]),
          ),
          platformPostId: result.platformPostId,
          postUrl: result.postUrl,
          postedAt: result.postedAt,
          postedManuallyAt: result.postedAt,
          postedUrl: result.postUrl,
          status: "posted" as const,
        }
      : {
          accountName: draft.accountName,
          id: `published-${draft.id}`,
          manualNotes: [publishNote],
          platform: draft.platform,
          platformDraftId: draft.id,
          platformPostId: result.platformPostId,
          postUrl: result.postUrl,
          postedAt: result.postedAt,
          postedManuallyAt: result.postedAt,
          postedUrl: result.postUrl,
          projectId: draft.publishingProjectId,
          publicationTargetId: draft.publicationTargetId,
          status: "posted" as const,
        };

    return {
      ...record,
      platformDrafts: record.platformDrafts.map((item) =>
        item.id === draft.id ? { ...item, status: "posted" as const } : item,
      ),
      publishedPosts: existingPost
        ? record.publishedPosts.map((post) =>
            post.id === nextPost.id ? nextPost : post,
          )
        : [...record.publishedPosts, nextPost],
    };
  }

  async function publishDraftToLinkedIn(row: PublishCalendarRow) {
    const match = findDraftRecord(row.draftId);

    if (!match) {
      setIssues(["Draft record not found."]);
      return;
    }

    const { draft, record } = match;
    const accountId = targetAccountIdById.get(draft.publicationTargetId);
    const accountStatus = linkedInAccountStatus(accountId);

    if (!accountStatus?.connected) {
      setIssues([
        "LinkedIn account is not connected. Connect it on the Accounts page first.",
      ]);
      return;
    }

    if (draft.status !== "approved") {
      setIssues(["Approve this draft before publishing to LinkedIn."]);
      return;
    }

    const confirmed = window.confirm(
      `Publish this approved draft to LinkedIn as ${accountStatus.accountLabel ?? draft.accountName}?${
        draft.media.assetLocation?.trim()
          ? " The attached social image will be published with your caption."
          : " No image is attached — Ops will pick a default from the post topic (source product), not the posting account brand."
      }`,
    );

    if (!confirmed) {
      return;
    }

    setPublishingDraftId(draft.id);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/social/linkedin/publish", {
        body: JSON.stringify({
          accountId,
          assetLocation: draft.media.assetLocation,
          body: sanitizePublishableBody(draft.body, { title: draft.title }),
          requiredHashtags: draft.requiredHashtags,
          socialMentions: draft.socialMentions,
          confirmApproved: true,
          contentPackageId: record.contentPackage.id,
          platformDraftId: draft.id,
          publicationTargetId: draft.publicationTargetId,
          publishingProjectId: draft.publishingProjectId,
          sourceProjectId: draft.sourceProjectId,
          title: draft.title,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const data = await readOpsJson<
        | SocialPublishResult
        | { error?: string }
      >(response, "LinkedIn publish failed.");

      if (!response.ok || !("postUrl" in data)) {
        throw new Error(
          "error" in data && data.error ? data.error : "LinkedIn publish failed.",
        );
      }

      const nextRecords = records.map((item) =>
        item.contentPackage.id === record.contentPackage.id
          ? mergeLinkedInPublishResult(item, draft, data)
          : item,
      );

      if (await persistRecords(nextRecords)) {
        setMessage(
          `Published ${draft.accountName} draft to LinkedIn. Public URL saved.`,
        );
      }
    } catch (error) {
      setIssues([
        error instanceof Error ? error.message : "LinkedIn publish failed.",
      ]);
    } finally {
      setPublishingDraftId(null);
    }
  }

  async function publishDraftToX(row: PublishCalendarRow) {
    const match = findDraftRecord(row.draftId);

    if (!match) {
      setIssues(["Draft record not found."]);
      return;
    }

    const { draft, record } = match;
    const accountId = targetAccountIdById.get(draft.publicationTargetId);
    const accountStatus = xAccountStatus(accountId);

    if (!accountStatus?.connected) {
      setIssues([
        "X account is not connected. Connect it on the Accounts page first.",
      ]);
      return;
    }

    if (draft.status !== "approved") {
      setIssues(["Approve this draft before publishing to X."]);
      return;
    }

    const confirmed = window.confirm(
      `Publish this approved draft to X as ${accountStatus.accountLabel ?? draft.accountName}?${
        draft.media.assetLocation?.trim()
          ? " The attached social image will be published with your tweet."
          : " No image is attached — this will post as text only."
      }`,
    );

    if (!confirmed) {
      return;
    }

    setPublishingDraftId(draft.id);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/social/x/publish", {
        body: JSON.stringify({
          accountId,
          assetLocation: draft.media.assetLocation,
          body: sanitizePublishableBody(draft.body, { title: draft.title }),
          requiredHashtags: draft.requiredHashtags,
          socialMentions: draft.socialMentions,
          confirmApproved: true,
          contentPackageId: record.contentPackage.id,
          platformDraftId: draft.id,
          publicationTargetId: draft.publicationTargetId,
          publishingProjectId: draft.publishingProjectId,
          sourceProjectId: draft.sourceProjectId,
          title: draft.title,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const data = await readOpsJson<
        | SocialPublishResult
        | { error?: string }
      >(response, "X publish failed.");

      if (!response.ok || !("postUrl" in data)) {
        throw new Error(
          "error" in data && data.error ? data.error : "X publish failed.",
        );
      }

      const nextRecords = records.map((item) =>
        item.contentPackage.id === record.contentPackage.id
          ? mergeLinkedInPublishResult(item, draft, data)
          : item,
      );

      if (await persistRecords(nextRecords)) {
        setMessage(`Published ${draft.accountName} draft to X. Public URL saved.`);
      }
    } catch (error) {
      setIssues([error instanceof Error ? error.message : "X publish failed."]);
    } finally {
      setPublishingDraftId(null);
    }
  }

  async function publishDraftToFacebook(row: PublishCalendarRow) {
    const match = findDraftRecord(row.draftId);

    if (!match) {
      setIssues(["Draft record not found."]);
      return;
    }

    const { draft, record } = match;
    const accountId = targetAccountIdById.get(draft.publicationTargetId);
    const accountStatus = metaAccountStatus(accountId);

    if (!accountStatus?.connected) {
      setIssues([
        "Facebook Page is not connected. Connect it on the Accounts page first.",
      ]);
      return;
    }

    if (draft.status !== "approved") {
      setIssues(["Approve this draft before publishing to Facebook."]);
      return;
    }

    const confirmed = window.confirm(
      `Publish this approved draft to Facebook as ${accountStatus.accountLabel ?? draft.accountName}?${
        draft.media.assetLocation?.trim()
          ? " The attached social image will be published with your caption."
          : " No image is attached — Ops will pick a default from the post topic (source product), not the posting account brand."
      }`,
    );

    if (!confirmed) {
      return;
    }

    setPublishingDraftId(draft.id);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/social/meta/publish", {
        body: JSON.stringify({
          accountId,
          assetLocation: draft.media.assetLocation,
          body: sanitizePublishableBody(draft.body, { title: draft.title }),
          requiredHashtags: draft.requiredHashtags,
          socialMentions: draft.socialMentions,
          confirmApproved: true,
          contentPackageId: record.contentPackage.id,
          platform: "Facebook",
          platformDraftId: draft.id,
          publicationTargetId: draft.publicationTargetId,
          publishingProjectId: draft.publishingProjectId,
          sourceProjectId: draft.sourceProjectId,
          title: draft.title,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const data = await readOpsJson<
        | SocialPublishResult
        | { error?: string }
      >(response, "Facebook publish failed.");

      if (!response.ok || !("postUrl" in data)) {
        throw new Error(
          "error" in data && data.error ? data.error : "Facebook publish failed.",
        );
      }

      const nextRecords = records.map((item) =>
        item.contentPackage.id === record.contentPackage.id
          ? mergeLinkedInPublishResult(item, draft, data)
          : item,
      );

      if (await persistRecords(nextRecords)) {
        setMessage(
          `Published ${draft.accountName} draft to Facebook. Public URL saved.`,
        );
      }
    } catch (error) {
      setIssues([
        error instanceof Error ? error.message : "Facebook publish failed.",
      ]);
    } finally {
      setPublishingDraftId(null);
    }
  }

  async function publishDraftToInstagram(row: PublishCalendarRow) {
    const match = findDraftRecord(row.draftId);

    if (!match) {
      setIssues(["Draft record not found."]);
      return;
    }

    const { draft, record } = match;
    const accountId = targetAccountIdById.get(draft.publicationTargetId);
    const accountStatus = metaAccountStatus(accountId);

    if (!accountStatus?.connected) {
      setIssues([
        "Instagram is not ready. Connect the linked Facebook Page on the Accounts page first.",
      ]);
      return;
    }

    if (draft.status !== "approved") {
      setIssues(["Approve this draft before publishing to Instagram."]);
      return;
    }

    const confirmed = window.confirm(
      `Publish this approved draft to Instagram as ${accountStatus.accountLabel ?? draft.accountName}?${
        draft.media.assetLocation?.trim()
          ? " The attached product screenshot will be published with your caption."
          : " No screenshot is attached — Ops will pick a default from the post topic (source product)."
      }`,
    );

    if (!confirmed) {
      return;
    }

    setPublishingDraftId(draft.id);
    setIssues([]);

    try {
      const response = await opsFetch("/ops/api/social/meta/publish", {
        body: JSON.stringify({
          accountId,
          assetLocation: draft.media.assetLocation,
          body: sanitizePublishableBody(draft.body, { title: draft.title }),
          requiredHashtags: draft.requiredHashtags,
          socialMentions: draft.socialMentions,
          confirmApproved: true,
          contentPackageId: record.contentPackage.id,
          platform: "Instagram",
          platformDraftId: draft.id,
          publicationTargetId: draft.publicationTargetId,
          publishingProjectId: draft.publishingProjectId,
          sourceProjectId: draft.sourceProjectId,
          title: draft.title,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const data = await readOpsJson<
        | SocialPublishResult
        | { error?: string }
      >(response, "Instagram publish failed.");

      if (!response.ok || !("postUrl" in data)) {
        throw new Error(
          "error" in data && data.error ? data.error : "Instagram publish failed.",
        );
      }

      const nextRecords = records.map((item) =>
        item.contentPackage.id === record.contentPackage.id
          ? mergeLinkedInPublishResult(item, draft, data)
          : item,
      );

      if (await persistRecords(nextRecords)) {
        setMessage(
          `Published ${draft.accountName} draft to Instagram. Public URL saved.`,
        );
      }
    } catch (error) {
      setIssues([
        error instanceof Error ? error.message : "Instagram publish failed.",
      ]);
    } finally {
      setPublishingDraftId(null);
    }
  }

  function updateDraftIgMedia(row: PublishCalendarRow, assetLocation: string) {
    updateRecord(row.contentPackageId, (record) => ({
      ...record,
      contentPackage: {
        ...record.contentPackage,
        updatedAt: new Date().toISOString(),
      },
      platformDrafts: record.platformDrafts.map((draft) =>
        draft.id === row.draftId
          ? {
              ...draft,
              media: {
                ...draft.media,
                linkedinAttachments:undefined,
                linkedinAltText:undefined,
                assetLocation: assetLocation.trim() || undefined,
                mediaSummary: assetLocation.trim()
                  ? "Approved social media attached."
                  : draft.media.mediaSummary,
                mediaType: assetLocation.trim()
                  ? mediaTypeFromAssetLocation(assetLocation)
                  : draft.media.mediaType,
              },
              updatedAt: new Date().toISOString(),
            }
          : draft,
      ),
    }));
    setMessage(
      assetLocation.trim()
        ? `Attached social media for ${row.title}.`
        : `Cleared social media for ${row.title}.`,
    );
  }

  function renderCalendarRowCard(row: PublishCalendarRow) {
    const packageRecord = records.find(
      (record) => record.contentPackage.id === row.contentPackageId,
    );
    const draft = packageRecord?.platformDrafts.find(
      (item) => item.id === row.draftId,
    );
    const publishedPost = packageRecord
      ? findPublishedPostForDraft(packageRecord, row.draftId)
      : undefined;
    const performanceSnapshot =
      packageRecord && publishedPost
        ? resolveLatestPerformanceSnapshot(packageRecord, publishedPost.id)
        : null;
    const accountId = targetAccountIdById.get(row.publicationTargetId);
    const compatibleTargets = publicationTargets.filter(
      (target) => target.platform === row.platform,
    );
    const accountStatus = linkedInAccountStatus(accountId);
    const isPosted = row.postStatus === "posted" || row.timing === "posted";
    const canPublishLinkedIn =
      row.platform === "LinkedIn" &&
      row.draftStatus === "approved" &&
      !isPosted &&
      accountStatus?.connected && !accountStatus.manager;
    const xStatusForRow = xAccountStatus(accountId);
    const canPublishX =
      row.platform === "X" &&
      row.draftStatus === "approved" &&
      !isPosted &&
      xStatusForRow?.connected;
    const metaStatusForRow = metaAccountStatus(accountId);
    const canPublishFacebook =
      row.platform === "Facebook" &&
      row.draftStatus === "approved" &&
      !isPosted &&
      metaStatusForRow?.connected;
    const canPublishInstagram =
      row.platform === "Instagram" &&
      row.draftStatus === "approved" &&
      !isPosted &&
      metaStatusForRow?.connected;
    const isEditing = editingDraftId === row.draftId && Boolean(draftEdit);
    const editingTarget = isEditing
      ? publicationTargets.find(
          (target) => target.id === draftEdit?.publicationTargetId,
        )
      : undefined;
    const editingTargetConnected = Boolean(
      socialAccountStatusForTarget(editingTarget)?.connected,
    );

    if (isPosted) {
      return (
        <article id={calendarCardId(row)} tabIndex={-1} className="agendaEntry rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-sans text-sm font-semibold text-slate-950">
                  {row.accountName.includes(row.platform)
                    ? row.accountName
                    : `${row.accountName} / ${row.platform}`}
                </h3>
                <StatusPill tone="good">posted</StatusPill>
                {row.seriesIndex ? (
                  <StatusPill tone="neutral">#{row.seriesIndex}</StatusPill>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {row.packageTitle === row.title
                  ? row.packageTitle
                  : `${row.packageTitle} · ${row.title}`}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {formatScheduledPublishLabel(row.calendarDate,{posted:true})}
                {easternTime(row.postedAt)&&" · "+easternTime(row.postedAt)+" ET"}
              </p>
            </div>
          </div>

          {row.postedUrl ? (
            <p className="mt-3 break-all text-xs text-slate-500">
              <a
                href={row.postedUrl}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-800"
              >
                {row.postedUrl}
              </a>
            </p>
          ) : null}

          {row.platform === "X" ||
          row.platform === "LinkedIn" ||
          row.platform === "Facebook" ||
          row.platform === "Instagram" ? (
            <CalendarPostPerformance
              comments={performanceSnapshot?.numericMetrics.comments ?? null}
              capturedAt={performanceSnapshot?.capturedAt ?? null}
              impressions={
                performanceSnapshot?.numericMetrics.impressions ?? null
              }
              platform={row.platform}
              reactions={performanceSnapshot?.numericMetrics.reactions ?? null}
              saves={performanceSnapshot?.numericMetrics.saves ?? null}
              source={performanceSnapshot?.source ?? null}
            />
          ) : null}
        </article>
      );
    }

    return (
      <article id={calendarCardId(row)} tabIndex={-1} className="agendaEntry rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-sans text-sm font-semibold text-slate-950">
                {row.accountName.includes(row.platform)
                  ? row.accountName
                  : `${row.accountName} / ${row.platform}`}
              </h3>
              <StatusPill tone={timingTone[row.timing]}>{row.timing}</StatusPill>
              <StatusPill tone="neutral">{row.draftStatus}</StatusPill>
              {row.seriesIndex ? (
                <StatusPill tone="neutral">#{row.seriesIndex}</StatusPill>
              ) : null}
              {row.autopublishEnabled ? (
                <StatusPill tone="watch">autopublish</StatusPill>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {row.packageTitle === row.title
                ? row.packageTitle
                : `${row.packageTitle} · ${row.title}`}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {formatScheduledPublishLabel(row.suggestedScheduledFor, {
                autopublishEnabled: row.autopublishEnabled,
                platform: row.platform,
                runTimeLabel: autopublishStatus?.runTimeLabel,
                scheduleBucketId: row.suggestedScheduleBucketId,
              })}
            </p>
            {isEditing && draftEdit ? (
              <div className="mt-3 border-t border-slate-200 pt-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700 md:col-span-2">
                    Post
                    <textarea
                      value={draftEdit.body}
                      onChange={(event) =>
                        setDraftEdit((current) =>
                          current
                            ? { ...current, body: event.target.value }
                            : current,
                        )
                      }
                      rows={8}
                      className="min-h-40 w-full resize-y rounded-md border border-slate-300 bg-white p-3 text-sm font-normal leading-6 text-slate-900"
                    />
                    <span className="font-normal text-slate-500">
                      {row.platform === "X"
                        ? `${draftEdit.body.length}/280 characters`
                        : `${draftEdit.body.length} characters`}
                    </span>
                  </label>

                  {platformSupportsAutopublish(row.platform) &&
                  compatibleTargets.length > 0 ? (
                    <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                      Account/Page
                      <select
                        value={draftEdit.publicationTargetId}
                        onChange={(event) => {
                          const nextTarget = publicationTargets.find(
                            (target) => target.id === event.target.value,
                          );
                          const connected = Boolean(
                            socialAccountStatusForTarget(nextTarget)?.connected,
                          );
                          setDraftEdit((current) =>
                            current
                              ? {
                                  ...current,
                                  autopublishEnabled:
                                    connected && current.autopublishEnabled,
                                  publicationTargetId: event.target.value,
                                }
                              : current,
                          );
                        }}
                        className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
                      >
                        {compatibleTargets.map((target) => {
                          const connected = Boolean(
                            socialAccountStatusForTarget(target)?.connected,
                          );

                          return (
                            <option
                              key={target.id}
                              value={target.id}
                              disabled={!connected}
                            >
                              {target.accountName}
                              {connected ? "" : " - not connected"}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  ) : null}

                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Date
                    <input
                      type="date"
                      value={draftEdit.suggestedScheduledFor}
                      onChange={(event) =>
                        setDraftEdit((current) =>
                          current
                            ? {
                                ...current,
                                suggestedScheduledFor: event.target.value,
                              }
                            : current,
                        )
                      }
                      className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
                    />
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
                    Time
                    <select
                      value={draftEdit.suggestedScheduleBucketId}
                      onChange={(event) =>
                        setDraftEdit((current) =>
                          current
                            ? {
                                ...current,
                                suggestedScheduleBucketId: event.target
                                  .value as OpsScheduleBucketId,
                              }
                            : current,
                        )
                      }
                      className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
                    >
                      {OPS_SCHEDULE_BUCKETS.map((bucket) => (
                        <option key={bucket.id} value={bucket.id}>
                          {bucket.localTime}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={draftEdit.autopublishEnabled}
                      disabled={!editingTargetConnected}
                      onChange={(event) =>
                        setDraftEdit((current) =>
                          current
                            ? {
                                ...current,
                                autopublishEnabled: event.target.checked,
                              }
                            : current,
                        )
                      }
                    />
                    Autopublish on schedule
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void saveDraftEdits(row)}
                    className="inline-flex h-9 items-center rounded-md bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    Save changes
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditingDraft}
                    className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <CalendarDraftBody body={row.body} platform={row.platform} />
            )}
            {accountStatus?.manager && <p className="mt-2 text-xs text-amber-800">
              {accountStatus.publishingEnabled?"Company Pages require “Approve and schedule” after any caption, media, destination or time change.":"Company publishing is locked until Standard Tier and explicit enablement."}
              {" "}Review the exact ordered assets or PDF in Company Page post media before scheduling.
            </p>}
            {row.scheduleWarnings.length > 0 ? (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
                {row.scheduleWarnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            ) : null}
            {accountStatus?.manager && draft && <LinkedInCompanyMedia key={draft.id+draft.updatedAt} media={draft.media}
              onSave={media=>updateRecord(row.contentPackageId,record=>({...record,contentPackage:{...record.contentPackage,updatedAt:new Date().toISOString()},
                platformDrafts:record.platformDrafts.map(d=>d.id!==draft.id?d:{...d,media,status:"needs review" as const,autopublishEnabled:false,updatedAt:new Date().toISOString()})}))}/>}
            {platformSupportsSocialImage(row.platform) && draft && !draft.media.linkedinAttachments ? (
              <div className="mt-3">
                <IgMediaAttachPanel
                  assetLocation={draft.media.assetLocation ?? ""}
                  compact
                  disabled={false}
                  projectId={row.projectId}
                  onChange={(assetLocation) =>
                    updateDraftIgMedia(row, assetLocation)
                  }
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isEditing}
            onClick={() => startEditingDraft(row)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:bg-slate-100"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {isEditing ? "Editing" : !isPosted && row.autopublishEnabled ? "Edit or reschedule" : "Edit"}
          </button>

          {!isPosted && (row.draftStatus !== "approved" || !row.autopublishEnabled || accountStatus?.manager) ? (
            <button
              type="button"
              onClick={() => approveDraft(row)}
              className="inline-flex h-9 items-center rounded-md border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Approve and schedule
            </button>
          ) : null}

          {canPublishLinkedIn ? (
            <button
              type="button"
              disabled={publishingDraftId === row.draftId}
              onClick={() => void publishDraftToLinkedIn(row)}
              className="inline-flex h-9 items-center rounded-md bg-[#0a66c2] px-3 text-xs font-semibold text-white hover:bg-[#004182] disabled:bg-slate-300"
            >
              {publishingDraftId === row.draftId
                ? "Publishing…"
                : "Publish to LinkedIn"}
            </button>
          ) : null}

          {canPublishX ? (
            <button
              type="button"
              disabled={publishingDraftId === row.draftId}
              onClick={() => void publishDraftToX(row)}
              className="inline-flex h-9 items-center rounded-md bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-700 disabled:bg-slate-300"
            >
              {publishingDraftId === row.draftId ? "Publishing…" : "Publish to X"}
            </button>
          ) : null}

          {canPublishFacebook ? (
            <button
              type="button"
              disabled={publishingDraftId === row.draftId}
              onClick={() => void publishDraftToFacebook(row)}
              className="inline-flex h-9 items-center rounded-md bg-[#1877F2] px-3 text-xs font-semibold text-white hover:bg-[#166fe5] disabled:bg-slate-300"
            >
              {publishingDraftId === row.draftId
                ? "Publishing…"
                : "Publish to Facebook"}
            </button>
          ) : null}

          {canPublishInstagram ? (
            <button
              type="button"
              disabled={publishingDraftId === row.draftId}
              onClick={() => void publishDraftToInstagram(row)}
              className="inline-flex h-9 items-center rounded-md bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:bg-slate-300"
            >
              {publishingDraftId === row.draftId
                ? "Publishing…"
                : "Publish to Instagram"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void removeScheduledDraft(row)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-800 hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Remove
          </button>

          <Link
            href="/ops/content/new"
            className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Open package builder
          </Link>
        </div>

        {row.postedUrl ? (
          <p className="mt-3 break-all text-xs text-slate-500">{row.postedUrl}</p>
        ) : null}
      </article>
    );
  }

  function master(jobs?:Delivery[],controls?:(job:Delivery)=>React.ReactNode){
    const studio=(jobs??[]).filter(job=>platformFilter==="all"||studioPlatform(job.item.intent)===platformFilter)
      .map(studioEntry).filter(e=>e.group!=="Published"||(includePosted&&(!e.date||e.date>=postedLookbackStartDate(today))));
    const packages=packageEntries(calendarRows,records,autopublishStatus?.enabled);
    return <CalendarViews key={product+platformFilter+String(includePosted)+focusPackageId} entries={[...studio,...packages]} today={today}
      loading={loadingPackages||(showStudio&&jobs===undefined)} controls={controls}/>;
  }

  return (
    <div className="grid gap-6">
      <div className="masterFilters">
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              Platform
              <select
                value={platformFilter}
                onChange={(event) =>
                  setPlatformFilter(event.target.value as PublicationPlatform | "all")
                }
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="all">All</option>
                {Array.from(new Set([...platforms,...(showStudio?["LinkedIn","Instagram","Facebook","X"]:[])])).map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex h-9 items-center gap-2 self-end text-sm text-slate-700">
              <input
                type="checkbox"
                checked={includePosted}
                onChange={(event) => setIncludePosted(event.target.checked)}
              />
              Show published
            </label>
          {includePosted ? (
            <p className="mt-2 text-xs text-slate-500">
              {initialIncludePosted && focusPackageId
                ? "Showing the full posting history for this package."
                : `Published · Last ${POSTED_CALENDAR_LOOKBACK_DAYS} days`}
            </p>
          ) : null}
      </div>
      {issues.length > 0 ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Issues
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            {message}
          </div>
        </div>
      ) : null}

      {focusPackageId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
          <p>
            Showing drafts from saved package{" "}
            <span className="font-mono text-xs">{focusPackageId}</span>.
          </p>
          <button
            type="button"
            onClick={() => setFocusPackageId("")}
            className="inline-flex h-8 items-center rounded-md border border-sky-300 bg-white px-3 text-xs font-semibold text-sky-900 hover:bg-sky-100"
          >
            Show all packages
          </button>
        </div>
      ) : null}

      {showStudio?<StudioHandoff renderCalendar={master}/>:master()}
      <details className="opsFold">
        <summary>Publishing settings · Package scheduler {autopublishStatus?.enabled?"enabled":autopublishStatus?"disabled":"unverified"}</summary>
      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-sans text-base font-semibold text-slate-950">
              Filters and publishing settings
            </h2>
            <details className="scheduleHelp"><summary>Scheduling guidance</summary>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Drafts with suggested dates from series splits and packages. Approve,
              optionally enable autopublish, or publish manually from here.
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Dates show the weekday (America/New_York). Generated series skip
              Sundays; manual dates on Sunday with autopublish will catch up on
              the next weekday morning run. Overdue autopublish drafts stay in the
              Overdue section until published or rescheduled.
            </p>
            {platformScheduleDefaults.length > 0 ? (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Suggested windows: {platformScheduleDefaults.join("; ")}. X manual
                posts use the window guidance and one operator-approved API call per
                post. Instagram autopublish uses your caption plus an attached
                product screenshot when one is selected; otherwise Ops picks a
                default from the source product and post copy.
              </p>
            ) : null}
            {xDraftsPresent ? (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                X API cost posture: publish uses a single write request per approved
                post. Metrics readback should run weekly only; the calendar does not
                poll X read endpoints for scheduling.
              </p>
            ) : null}
            </details>
            {autopublishStatus ? (
              <div className="mt-2 text-xs leading-5 text-slate-500">
                <p>
                  Autopublish:{" "}
                  {autopublishStatus.enabled ? (
                    <span className="font-semibold text-emerald-800">
                      enabled ({autopublishStatus.timeZone}, today{" "}
                      {autopublishStatus.runDateToday})
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-800">
                      disabled — {autopublishStatus.disabledReason}
                    </span>
                  )}
                </p>
                {autopublishStatus.lastRun ? (
                  <p>
                    Last run: {new Date(autopublishStatus.lastRun.createdAt).toLocaleString()} ·{" "}
                    {autopublishStatus.lastRun.trigger}
                    {autopublishStatus.lastRun.bucketId
                      ? ` · ${autopublishStatus.lastRun.bucketId}`
                      : ""}{" "}
                    · {autopublishStatus.lastRun.status} · published{" "}
                    {autopublishStatus.lastRun.publishedCount}, skipped{" "}
                    {autopublishStatus.lastRun.skippedCount}, errors{" "}
                    {autopublishStatus.lastRun.errorCount}
                  </p>
                ) : (
                  <p>No autopublish run has been recorded yet.</p>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            <span className="text-sm">Approve and schedule authorizes automatic publication at the displayed time.</span>

            {autopublishStatus?.enabled ? (
              <button
                type="button"
                disabled={runningAutopublish}
                onClick={() => void runAutopublishNow()}
                className="inline-flex h-9 items-center rounded-md bg-violet-700 px-3 text-xs font-semibold text-white hover:bg-violet-800 disabled:bg-slate-300"
              >
                {runningAutopublish ? "Running…" : "Run autopublish now"}
              </button>
            ) : null}

            {storageIsDatabase && xDraftsPresent ? (
              <button
                type="button"
                disabled={runningXMetricsRefresh}
                onClick={() => void refreshXMetricsNow()}
                className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:bg-slate-100"
              >
                {runningXMetricsRefresh ? "Refreshing…" : "Refresh X metrics"}
              </button>
            ) : null}

          </div>
        </div>
      </section>

      </details>
      {calendarRows.length>0&&<details className="opsFold packageAgenda" open={!!focusPackageId}>
        <summary>Package editing and publication details · {calendarRows.length}</summary>
      {todayRows.length > 0 ? (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-amber-950">
            <Megaphone className="h-4 w-4" aria-hidden />
            Today — {formatCalendarDateWithWeekday(today)} —{" "}
            {todayRows.length} draft
            {todayRows.length === 1 ? "" : "s"} ready to review
          </h2>
          <div className="mt-4 grid gap-3">
            {todayRows.map((row) => (
              <div key={row.draftId} className="contents">
                {renderCalendarRowCard(row)}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {overdueRows.length > 0 ? (
        <section className="rounded-lg border border-red-200 bg-red-50/60 p-5 shadow-sm">
          <h2 className="font-sans text-base font-semibold text-red-950">
            Overdue — {overdueRows.length} draft{overdueRows.length === 1 ? "" : "s"}
          </h2>
          <p className="mt-1 text-sm text-red-900">
            These missed their scheduled date. Autopublish catch-up runs on the
            next weekday morning bucket (up to 14 days). You can also publish
            manually or reschedule here.
          </p>
          <div className="mt-4 grid gap-3">
            {overdueRows.map((row) => (
              <div key={row.draftId} className="contents">
                {renderCalendarRowCard(row)}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {missedAutopublishRows.length > 0 ? (
        <section className="rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Autopublish attention needed
          </div>
          <p className="mt-2">
            {missedAutopublishRows.length} approved draft
            {missedAutopublishRows.length === 1 ? " remains" : "s remain"} unpublished
            after the scheduled window. Review the last run above, then publish manually
            or use Run autopublish now.
          </p>
        </section>
      ) : null}

      {dateGroups.map((group) => (
        <section
          key={group.date}
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-slate-950">
            <CalendarDays className="h-4 w-4 text-slate-500" aria-hidden />
            {group.label}
          </h2>
          <div className="mt-4 grid gap-3">
            {group.rows.map((row) => (
              <div key={row.draftId} className="contents">
                {renderCalendarRowCard(row)}
              </div>
            ))}
          </div>
        </section>
      ))}

      </details>}
    </div>
  );
}
