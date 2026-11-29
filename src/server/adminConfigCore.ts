/**
 * Admin configuration parsing (docs/ADR/0003), without the `server-only`
 * guard so that proxy.ts can use it too (proxy.ts runs on the server, but
 * outside the React Server Components build where that guard applies).
 *
 * Application code should import `getAdminConfig` from adminConfig.ts.
 * These variables have no NEXT_PUBLIC_ prefix, so Next.js never sends them
 * to browsers.
 */

import { parseApiBaseUrl } from "@/lib/config";
import { parsePasswordHash } from "@/server/password";

export interface AdminConfig {
  username: string;
  passwordHash: string;
  /** Key for signing session tokens. */
  sessionSecret: Uint8Array;
  /** Sent to the backend as X-Admin-API-Key. Never leaves the server. */
  apiKey: string;
  apiBaseUrl: string;
  maxUploadBytes: number;
}

export const MIN_SESSION_SECRET_BYTES = 32;
export const DEFAULT_MAX_UPLOAD_MB = 4;
/** The backend's own limit; a higher value would only fail later. */
export const MAX_UPLOAD_MB_LIMIT = 10;

export type AdminConfigResult =
  | { config: AdminConfig; problems: [] }
  | { config: null; problems: string[]; anySet: boolean };

/**
 * Validate the admin environment. On failure, lists the problem variable
 * NAMES (never values) and whether any admin variable was set at all.
 */
export function parseAdminConfig(
  env: Record<string, string | undefined>,
): AdminConfigResult {
  const problems: string[] = [];

  const username = env.ADMIN_USERNAME?.trim() ?? "";
  if (!username) problems.push("ADMIN_USERNAME");

  const passwordHash = env.ADMIN_PASSWORD_HASH?.trim() ?? "";
  if (!parsePasswordHash(passwordHash)) problems.push("ADMIN_PASSWORD_HASH");

  const sessionSecret = new TextEncoder().encode(env.SESSION_SECRET ?? "");
  if (sessionSecret.length < MIN_SESSION_SECRET_BYTES) {
    problems.push("SESSION_SECRET");
  }

  const apiKey = env.ADMIN_API_KEY?.trim() ?? "";
  if (!apiKey) problems.push("ADMIN_API_KEY");

  const apiBaseUrl = parseApiBaseUrl(
    env.API_BASE_URL || env.NEXT_PUBLIC_API_BASE_URL,
  );
  if (!apiBaseUrl) problems.push("API_BASE_URL or NEXT_PUBLIC_API_BASE_URL");

  const rawMaxMb = env.ADMIN_MAX_UPLOAD_MB?.trim();
  const maxUploadMb = rawMaxMb ? Number(rawMaxMb) : DEFAULT_MAX_UPLOAD_MB;
  if (
    !Number.isFinite(maxUploadMb) ||
    maxUploadMb <= 0 ||
    maxUploadMb > MAX_UPLOAD_MB_LIMIT
  ) {
    problems.push("ADMIN_MAX_UPLOAD_MB");
  }

  if (problems.length > 0 || !apiBaseUrl) {
    const anySet = [
      env.ADMIN_USERNAME,
      env.ADMIN_PASSWORD_HASH,
      env.SESSION_SECRET,
      env.ADMIN_API_KEY,
    ].some(Boolean);
    return { config: null, problems, anySet };
  }

  return {
    config: {
      username,
      passwordHash,
      sessionSecret,
      apiKey,
      apiBaseUrl,
      maxUploadBytes: Math.floor(maxUploadMb * 1024 * 1024),
    },
    problems: [],
  };
}
