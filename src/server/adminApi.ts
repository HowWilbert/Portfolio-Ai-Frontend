import "server-only";

import { z } from "zod";

import { getAdminConfig } from "@/server/adminConfig";
import { verifySession } from "@/server/session";

/**
 * Data Access Layer for the backend's admin API (docs/ADR/0003).
 *
 * The ONLY module that holds ADMIN_API_KEY and calls admin endpoints. Every
 * exported function verifies the admin session first, so a missing check
 * elsewhere (a page, an action, proxy.ts) can't expose data.
 */

const REQUEST_TIMEOUT_MS = 30_000;

export type AdminApiErrorKind =
  | "backend_auth" // 401/403: wrong ADMIN_API_KEY, or admin API disabled on the backend
  | "unreachable" // network error or timeout
  | "unexpected"; // other status, or a response that breaks the contract

export type AdminApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AdminApiErrorKind; status: number | null };

/** Owner-facing wording: the admin may need to fix configuration. */
export const ADMIN_API_ERROR_MESSAGES: Record<AdminApiErrorKind, string> = {
  backend_auth:
    "The backend rejected the dashboard's credentials. Check that ADMIN_API_KEY matches the backend's ADMIN_API_KEY and that the backend's admin API is enabled.",
  unreachable:
    "Couldn't reach the backend. Check that it is running and that API_BASE_URL (or NEXT_PUBLIC_API_BASE_URL) is correct.",
  unexpected:
    "The backend returned an unexpected response. Check the server logs.",
};

async function adminRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<AdminApiResult<T>> {
  await verifySession();
  const config = getAdminConfig();
  if (!config) return { ok: false, error: "unexpected", status: null };

  let response: Response;
  try {
    response = await fetch(`${config.apiBaseUrl}${path}`, {
      ...init,
      headers: { ...init.headers, "X-Admin-API-Key": config.apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: "unreachable", status: null };
  }

  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: "backend_auth", status: response.status };
  }
  if (!response.ok) {
    return { ok: false, error: "unexpected", status: response.status };
  }
  try {
    const parsed = schema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, error: "unexpected", status: response.status };
  } catch {
    return { ok: false, error: "unexpected", status: response.status };
  }
}

const candidateSummarySchema = z.object({
  id: z.uuid(),
  full_name: z.string(),
});
export type CandidateSummary = z.infer<typeof candidateSummarySchema>;

/** GET /api/v1/admin/candidates */
export function listCandidates(): Promise<AdminApiResult<CandidateSummary[]>> {
  return adminRequest(
    "/api/v1/admin/candidates",
    z.array(candidateSummarySchema),
  );
}
