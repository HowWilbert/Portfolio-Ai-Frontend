"use client";

import { useEffect, useState } from "react";

import { checkHealth } from "@/lib/api";
import { config } from "@/lib/config";

type Status = "not_configured" | "checking" | "online" | "offline";

const LABELS: Record<Status, string> = {
  not_configured: "Backend URL not configured",
  checking: "Connecting to the assistant...",
  online: "Assistant online",
  offline: "Assistant offline",
};

const DOT_CLASSES: Record<Status, string> = {
  not_configured: "bg-amber-500",
  checking: "bg-zinc-400 motion-safe:animate-pulse",
  online: "bg-emerald-500",
  offline: "bg-red-500",
};

/**
 * Small indicator showing whether the backend is reachable (GET /health).
 * The health check is cheap: it doesn't touch the database or the AI models.
 */
export function BackendStatus() {
  const [status, setStatus] = useState<Status>(
    config.apiBaseUrl ? "checking" : "not_configured",
  );

  useEffect(() => {
    if (!config.apiBaseUrl) return;
    const controller = new AbortController();
    checkHealth({ signal: controller.signal })
      .then((healthy) => setStatus(healthy ? "online" : "offline"))
      .catch(() => {
        if (!controller.signal.aborted) setStatus("offline");
      });
    return () => controller.abort();
  }, []);

  return (
    <p
      role="status"
      className="inline-flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${DOT_CLASSES[status]}`}
      />
      {LABELS[status]}
    </p>
  );
}
