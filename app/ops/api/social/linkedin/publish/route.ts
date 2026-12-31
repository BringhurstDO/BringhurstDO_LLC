import { NextResponse, type NextRequest } from "next/server";

import { publishLinkedInDraft } from "@/lib/ops/linkedin-publish-service";
import { resolveLinkedInConfig } from "@/lib/ops/linkedin-config";
import { LINKEDIN_TEXT_ONLY_LINK_CARD_ERROR } from "@/lib/ops/linkedin-publish-rules";
import type { OpsProjectId, OpsSocialMention, SocialPublishResult } from "@/lib/ops/types";
import { normalizeRequiredHashtags, normalizeSocialMentions } from "@/lib/ops/social-metadata";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";
export const maxDuration = 120;

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

type PublishBody = {
  assetLocation?: unknown;
  contentPackageId?: unknown;
  platformDraftId?: unknown;
  publicationTargetId?: unknown;
  accountId?: unknown;
  publishingProjectId?: unknown;
  sourceProjectId?: unknown;
  title?: unknown;
  body?: unknown;
  linkUrl?: unknown;
  confirmApproved?: unknown;
  requiredHashtags?: unknown;
  socialMentions?: unknown;
};

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asProjectId(value: unknown): OpsProjectId | undefined {
  const trimmed = asString(value);
  return trimmed === "syncsoap" ||
    trimmed === "syncsafety" ||
    trimmed === "bringhurstdo"
    ? trimmed
    : undefined;
}

function socialMetadata(payload: PublishBody) {
  return {
    requiredHashtags: normalizeRequiredHashtags(
      Array.isArray(payload.requiredHashtags)
        ? payload.requiredHashtags.filter((value): value is string => typeof value === "string")
        : [],
    ),
    socialMentions: normalizeSocialMentions(
      Array.isArray(payload.socialMentions)
        ? (payload.socialMentions.filter(
            (value) => value && typeof value === "object",
          ) as OpsSocialMention[])
        : [],
    ),
  };
}

export async function POST(request: NextRequest) {
  const config = resolveLinkedInConfig();

  if (!config.ok) {
    return jsonNoStore({ error: config.reason }, 503);
  }

  let payload: PublishBody;
  try {
    payload = (await request.json()) as PublishBody;
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const contentPackageId = asString(payload.contentPackageId);
  const platformDraftId = asString(payload.platformDraftId);
  const publicationTargetId = asString(payload.publicationTargetId);
  const requestedAccountId =
    asString(payload.accountId);
  const title = asString(payload.title);
  const rawBody = asString(payload.body);
  const linkUrl = asString(payload.linkUrl);

  if (payload.confirmApproved !== true) {
    return jsonNoStore(
      {
        error:
          "Manual approval is required. Set confirmApproved=true only after an operator approves this draft.",
      },
      400,
    );
  }

  if (!requestedAccountId || !publicationTargetId || !contentPackageId || !platformDraftId || !rawBody) {
    return jsonNoStore(
      {
        error:
          "contentPackageId, platformDraftId, and a non-empty body are required.",
      },
      400,
    );
  }

  if (linkUrl) {
    return jsonNoStore(
      {
        error: LINKEDIN_TEXT_ONLY_LINK_CARD_ERROR,
      },
      400,
    );
  }

  const account=config.config.accounts.find(a=>a.accountId===requestedAccountId);
  if(!account||account.authorType!=="member")return jsonNoStore({error:"Company Pages require explicit schedule authorization."},409);
  const published = await publishLinkedInDraft({
    accountId: requestedAccountId,
    assetLocation: asString(payload.assetLocation) || undefined,
    body: rawBody,
    contentPackageId,
    platformDraftId,
    publicationTargetId,
    publishingProjectId: asProjectId(payload.publishingProjectId),
    sourceProjectId: asProjectId(payload.sourceProjectId),
    title: title || undefined,
    trigger: "manual",
    ...socialMetadata(payload),
  });

  if (!published.ok) {
    const httpStatus =
      published.error.code === "connection"
        ? published.error.message.includes("not connected")
          ? 409
          : 502
        : published.error.code === "not_found"
          ? 400
          : published.error.code === "body_invalid"
            ? 400
            : 502;

    return jsonNoStore({ error: published.error.message }, httpStatus);
  }

  return jsonNoStore(published.result satisfies SocialPublishResult);
}
