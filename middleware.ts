import { NextResponse, type NextRequest } from "next/server";

import { studioCorsHeaders } from "@/lib/ops/studio-cors";

import {
  createOpsAuthSessionValue,
  opsAuthSessionCookieName,
  opsAuthSessionCookieOptions,
  verifyOpsAuthSession,
} from "@/lib/ops/ops-auth-session";
import {
  authenticateOpsCredentials,
  getBasicAuthCredentials,
} from "@/lib/ops/ops-credentials";
import { OPS_LOGIN_PATH, safeOpsNextPath } from "@/lib/ops/ops-login";
import {
  OPS_ROLE_HEADER,
  reviewerPathAllowed,
  type OpsAuthRole,
} from "@/lib/ops/ops-reviewer";

const OPS_REALM = "BringhurstDO Ops";

const OAUTH_CALLBACK_PATHS = new Set([
  "/ops/api/social/linkedin/callback",
  "/ops/api/social/meta/callback",
  "/ops/api/social/x/callback",
]);

function resolveCanonicalOpsOrigin() {
  for (const raw of [
    process.env.X_REDIRECT_URI,
    process.env.LINKEDIN_REDIRECT_URI,
    process.env.META_REDIRECT_URI,
    process.env.OPS_PUBLIC_ORIGIN,
    process.env.LINKEDIN_MANAGER_REDIRECT_URI,
  ]) {
    const value = raw?.trim();
    if (!value) {
      continue;
    }

    try {
      return new URL(value).origin;
    } catch {
      continue;
    }
  }

  return null;
}

function wantsHtmlDocument(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return false;
  }
  if (request.nextUrl.pathname.startsWith("/ops/api/")) {
    return false;
  }
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html");
}

function unauthorized(request?: NextRequest) {
  if (request && wantsHtmlDocument(request)) {
    const login = request.nextUrl.clone();
    login.pathname = OPS_LOGIN_PATH;
    login.search = "";
    login.hash = "";
    const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    const safeNext = safeOpsNextPath(next);
    if (safeNext) {
      login.searchParams.set("next", safeNext.split("#")[0] ?? safeNext);
    }
    return NextResponse.redirect(login);
  }

  return new NextResponse(null, {
    status: 401,
    headers: {
      "WWW-Authenticate": `Basic realm="${OPS_REALM}", charset="UTF-8"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      ...(request?.nextUrl.pathname === "/ops/api/studio/approved-week"
        ? studioCorsHeaders(request.headers.get("origin"))
        : {}),
    },
  });
}

async function attachSessionCookie(
  request: NextRequest,
  response: NextResponse,
  role: OpsAuthRole,
) {
  const session = await createOpsAuthSessionValue(role);
  if (!session) {
    return response;
  }

  response.cookies.set(
    opsAuthSessionCookieName(),
    session,
    opsAuthSessionCookieOptions(
      request.nextUrl.hostname,
      request.nextUrl.protocol === "https:",
    ),
  );

  return response;
}

function nextAuthorizedResponse(request?: NextRequest, role: OpsAuthRole = "operator") {
  const requestHeaders = request ? new Headers(request.headers) : undefined;
  requestHeaders?.set(OPS_ROLE_HEADER, role);
  const response = requestHeaders
    ? NextResponse.next({ request: { headers: requestHeaders } })
    : NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

function restrictReviewer(request: NextRequest, response: NextResponse, role: OpsAuthRole) {
  if (role !== "reviewer") {
    return response;
  }
  const pathname = request.nextUrl.pathname;
  if (reviewerPathAllowed(pathname)) {
    return response;
  }
  if (pathname.startsWith("/ops/api/")) {
    return NextResponse.json(
      { error: "Reviewer preview cannot access this." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.redirect(new URL("/ops/accounts", request.url));
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Local development keeps production OAuth redirect URIs in .env.local.
  const canonicalOrigin =
    process.env.NODE_ENV === "development" ? null : resolveCanonicalOpsOrigin();
  if (canonicalOrigin && request.nextUrl.origin !== canonicalOrigin) {
    const target = new URL(request.url);
    const canonical = new URL(canonicalOrigin);
    target.protocol = canonical.protocol;
    target.host = canonical.host;
    return NextResponse.redirect(target, 308);
  }

  // The Studio is development-only browser storage; production returns 404 for it.
  if (
    process.env.NODE_ENV === "development" &&
    (pathname === "/ops/studio" || pathname.startsWith("/ops/studio/"))
  ) {
    return nextAuthorizedResponse();
  }

  // Local Studio sends an approved week with the Ops login. The browser preflight has no credentials.
  if (pathname === "/ops/api/studio/approved-week" && request.method === "OPTIONS") {
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Cache-Control": "no-store",
        ...studioCorsHeaders(request.headers.get("origin")),
      },
    });
  }

  if (OAUTH_CALLBACK_PATHS.has(pathname) || pathname === OPS_LOGIN_PATH) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  const configuredUsername = process.env.OPS_BASIC_AUTH_USERNAME?.trim();
  const configuredPasswordHash =
    process.env.OPS_BASIC_AUTH_PASSWORD_SHA256?.trim().toLowerCase();

  if (!configuredUsername || !configuredPasswordHash) {
    return unauthorized(request);
  }

  const sessionValue = request.cookies.get(opsAuthSessionCookieName())?.value;
  const session = await verifyOpsAuthSession(sessionValue);
  if (session.ok) {
    return restrictReviewer(
      request,
      nextAuthorizedResponse(request, session.role),
      session.role,
    );
  }

  const credentials = getBasicAuthCredentials(request.headers.get("authorization"));
  if (credentials) {
    const role = await authenticateOpsCredentials(
      credentials.username,
      credentials.password,
    );
    if (!role) {
      return unauthorized(request);
    }

    return restrictReviewer(
      request,
      await attachSessionCookie(request, nextAuthorizedResponse(request, role), role),
      role,
    );
  }

  return unauthorized(request);
}

export const config = {
  matcher: ["/ops/:path*"],
};
