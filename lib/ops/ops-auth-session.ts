import { isOpsAuthRole, type OpsAuthRole } from "@/lib/ops/ops-reviewer";

const OPS_AUTH_SESSION_COOKIE = "ops_auth_session";
const OPS_AUTH_SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

function sessionSecret() {
  return (
    process.env.OPS_SOCIAL_TOKEN_SECRET?.trim() ||
    process.env.OPS_BASIC_AUTH_PASSWORD_SHA256?.trim() ||
    ""
  );
}

function bytesToHex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );

  return bytesToHex(signature);
}

function timingSafeEqual(left: string, right: string) {
  const leftBytes = new TextEncoder().encode(left);
  const rightBytes = new TextEncoder().encode(right);
  const maxLength = Math.max(leftBytes.length, rightBytes.length);
  let diff = leftBytes.length ^ rightBytes.length;

  for (let index = 0; index < maxLength; index += 1) {
    diff |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }

  return diff === 0;
}

export function opsAuthSessionCookieName() {
  return OPS_AUTH_SESSION_COOKIE;
}

export function opsAuthSessionMaxAgeSeconds() {
  return OPS_AUTH_SESSION_MAX_AGE_SECONDS;
}

export async function createOpsAuthSessionValue(role: OpsAuthRole = "operator") {
  const secret = sessionSecret();
  if (!secret) {
    return null;
  }

  const expiresAt = Date.now() + OPS_AUTH_SESSION_MAX_AGE_SECONDS * 1000;
  const nonce = crypto.randomUUID();
  const payload = `${expiresAt}.${nonce}.${role}`;
  const signature = await hmacSha256Hex(secret, payload);

  return `${payload}.${signature}`;
}

export async function verifyOpsAuthSession(value: string | undefined): Promise<
  { ok: false } | { ok: true; role: OpsAuthRole }
> {
  if (!value) {
    return { ok: false };
  }

  const parts = value.split(".");
  if (parts.length !== 4) {
    return { ok: false };
  }

  const [expiresAtRaw, nonce, role, signature] = parts;
  const expiresAt = Number(expiresAtRaw);

  if (
    !nonce ||
    !signature ||
    !isOpsAuthRole(role) ||
    !Number.isFinite(expiresAt) ||
    expiresAt < Date.now()
  ) {
    return { ok: false };
  }

  const secret = sessionSecret();
  if (!secret) {
    return { ok: false };
  }

  const payload = `${expiresAtRaw}.${nonce}.${role}`;
  const expected = await hmacSha256Hex(secret, payload);

  if (!timingSafeEqual(signature, expected)) {
    return { ok: false };
  }

  return { ok: true, role };
}

export async function verifyOpsAuthSessionValue(value: string | undefined) {
  return (await verifyOpsAuthSession(value)).ok;
}

export function opsAuthSessionCookieOptions(hostname: string, secure: boolean) {
  const base = {
    httpOnly: true,
    maxAge: OPS_AUTH_SESSION_MAX_AGE_SECONDS,
    path: "/ops",
    sameSite: "lax" as const,
    secure,
  };

  const normalized = hostname.toLowerCase();
  if (
    normalized === "bringhurstdo.com" ||
    normalized.endsWith(".bringhurstdo.com")
  ) {
    return { ...base, domain: ".bringhurstdo.com" };
  }

  return base;
}
