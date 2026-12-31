import { NextResponse, type NextRequest } from "next/server";

import {
  createOpsAuthSessionValue,
  opsAuthSessionCookieName,
  opsAuthSessionCookieOptions,
  verifyOpsAuthSession,
} from "@/lib/ops/ops-auth-session";
import { authenticateOpsCredentials } from "@/lib/ops/ops-credentials";
import {
  opsLoginRedirectTarget,
  renderOpsLoginPage,
  safeOpsNextPath,
} from "@/lib/ops/ops-login";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

function loginHtmlResponse(next: string, error = false) {
  return new NextResponse(renderOpsLoginPage({ next, error }), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

function attachSession(
  request: NextRequest,
  response: NextResponse,
  session: string,
) {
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

export async function GET(request: NextRequest) {
  const next = safeOpsNextPath(request.nextUrl.searchParams.get("next"));
  const session = await verifyOpsAuthSession(
    request.cookies.get(opsAuthSessionCookieName())?.value,
  );
  if (session.ok) {
    return NextResponse.redirect(
      new URL(opsLoginRedirectTarget(next), request.nextUrl.origin),
    );
  }

  return loginHtmlResponse(next, request.nextUrl.searchParams.has("error"));
}

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeOpsNextPath(String(form.get("next") ?? ""));
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const role = await authenticateOpsCredentials(username, password);

  if (!role) {
    return loginHtmlResponse(next, true);
  }

  const session = await createOpsAuthSessionValue(role);
  const response = NextResponse.redirect(
    new URL(opsLoginRedirectTarget(next), request.nextUrl.origin),
    303,
  );
  if (session) {
    attachSession(request, response, session);
  }
  return response;
}
