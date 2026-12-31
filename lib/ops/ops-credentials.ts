import {
  reviewerCredentials,
  type OpsAuthRole,
} from "@/lib/ops/ops-reviewer";

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function constantTimeEqual(left: string, right: string) {
  const leftBytes = new TextEncoder().encode(left);
  const rightBytes = new TextEncoder().encode(right);
  const maxLength = Math.max(leftBytes.length, rightBytes.length);
  let diff = leftBytes.length ^ rightBytes.length;

  for (let index = 0; index < maxLength; index += 1) {
    diff |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }

  return diff === 0;
}

export function getBasicAuthCredentials(authorization: string | null) {
  if (!authorization?.startsWith("Basic ")) {
    return null;
  }

  try {
    const decoded = atob(authorization.slice("Basic ".length));
    const separatorIndex = decoded.indexOf(":");

    if (separatorIndex < 0) {
      return null;
    }

    return {
      username: decoded.slice(0, separatorIndex),
      password: decoded.slice(separatorIndex + 1),
    };
  } catch {
    return null;
  }
}

export async function authenticateOpsCredentials(
  username: string,
  password: string,
): Promise<OpsAuthRole | null> {
  const configuredUsername = process.env.OPS_BASIC_AUTH_USERNAME?.trim();
  const configuredPasswordHash =
    process.env.OPS_BASIC_AUTH_PASSWORD_SHA256?.trim().toLowerCase();

  if (!configuredUsername || !configuredPasswordHash) {
    return null;
  }

  const suppliedPasswordHash = await sha256Hex(password);
  const operatorUsername = constantTimeEqual(
    username.trim(),
    configuredUsername,
  );
  const operatorPassword = constantTimeEqual(
    suppliedPasswordHash,
    configuredPasswordHash,
  );
  const reviewer = reviewerCredentials();
  const reviewerUsername =
    !!reviewer &&
    username.trim() !== configuredUsername &&
    constantTimeEqual(username.trim(), reviewer.username);
  const reviewerPassword =
    !!reviewer && constantTimeEqual(suppliedPasswordHash, reviewer.passwordHash);

  if (operatorUsername && operatorPassword) {
    return "operator";
  }
  if (reviewerUsername && reviewerPassword) {
    return "reviewer";
  }
  return null;
}
