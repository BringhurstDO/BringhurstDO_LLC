"use client";

import { useEffect, useState } from "react";

export function MarketingBadge() {
  const [count, setCount] = useState<number | null>();
  useEffect(() => {
    let controller: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch("/ops/api/studio/hosted?pending", {
          cache: "no-store", signal,
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Number.isSafeInteger(data.count) || data.count < 0) throw Error();
        if (!signal.aborted) setCount(data.count);
      } catch {
        if (!signal.aborted) setCount(null);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 120000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("marketing-review-saved", refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("marketing-review-saved", refresh);
    };
  }, []);

  const label = count === undefined ? "Checking reviews" : count === null
    ? "Review count unavailable"
    : count + (count === 1 ? " creative needs review" : " creatives need review") +
      " across all collections, including reserves";
  return (
    <span title={label} aria-live="polite"
      className="rounded-full bg-teal-800 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
      <span aria-hidden>{count === undefined ? "…" : count ?? "?"}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
