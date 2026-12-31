export const OPS_LOGIN_PATH = "/ops/login";
export const OPS_LOGIN_DEFAULT_NEXT = "/ops/accounts#linkedin";

export function safeOpsNextPath(raw: string | null | undefined) {
  const value = raw?.trim() ?? "";
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.includes("://")
  ) {
    return OPS_LOGIN_DEFAULT_NEXT;
  }

  const pathOnly = value.split("#")[0]?.split("?")[0] ?? value;
  if (
    pathOnly !== "/ops" &&
    !pathOnly.startsWith("/ops/")
  ) {
    return OPS_LOGIN_DEFAULT_NEXT;
  }
  if (pathOnly === OPS_LOGIN_PATH || pathOnly === "/ops/logout") {
    return OPS_LOGIN_DEFAULT_NEXT;
  }

  return value;
}

export function opsLoginRedirectTarget(next: string) {
  const [withoutHash, hash] = next.split("#");
  if (hash) {
    return next;
  }
  const pathOnly = withoutHash.split("?")[0];
  if (pathOnly === "/ops/accounts") {
    return `${withoutHash}#linkedin`;
  }
  return next;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderOpsLoginPage(options: {
  next: string;
  error?: boolean;
}) {
  const next = escapeHtml(options.next);
  const error = options.error
    ? `<p class="error" role="alert">That username or password did not match. Use the LinkedIn review credentials, not a saved operator login.</p>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Sign in - BringhurstDO Ops</title>
    <style>
      body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #f5f7fa; color: #0f172a; margin: 0; }
      main { max-width: 28rem; margin: 12vh auto; padding: 2rem; background: #fff; border: 1px solid #e2e8f0; border-radius: 0.75rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.35rem; }
      .lede { color: #475569; line-height: 1.5; margin: 0 0 1.25rem; }
      label { display: block; font-size: 0.8rem; font-weight: 600; margin: 0 0 0.35rem; }
      input { width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 0.5rem; padding: 0.65rem 0.75rem; margin-bottom: 0.9rem; font: inherit; }
      button { width: 100%; border: 0; border-radius: 0.5rem; padding: 0.75rem; background: #b91c1c; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
      .error { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 0.7rem 0.8rem; border-radius: 0.5rem; margin: 0 0 1rem; }
    </style>
  </head>
  <body>
    <main>
      <h1>BringhurstDO Ops</h1>
      <p class="lede">Sign in with the test username and password from the LinkedIn application. This preview cannot open production drafts or publish.</p>
      ${error}
      <form method="post" action="${OPS_LOGIN_PATH}" autocomplete="on">
        <input type="hidden" name="next" value="${next}" />
        <label for="username">Username</label>
        <input id="username" name="username" autocomplete="username" required autofocus />
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required />
        <button type="submit">Sign in</button>
      </form>
    </main>
  </body>
</html>`;
}
