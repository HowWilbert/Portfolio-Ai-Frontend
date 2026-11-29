/**
 * Public configuration, read from NEXT_PUBLIC_* environment variables.
 *
 * Next.js copies NEXT_PUBLIC_* values into the browser bundle at BUILD time,
 * and only for literal `process.env.NEXT_PUBLIC_X` references (no dynamic
 * lookups). Changing a value therefore needs a rebuild/redeploy, and these
 * values are public: never put secrets here.
 */

/**
 * Validate and normalise the backend base URL. Returns null when it is
 * missing or not an http(s) URL, so the UI can show a clear configuration
 * message instead of sending requests to a broken address.
 */
export function parseApiBaseUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export const config = {
  /** e.g. "http://127.0.0.1:8000" (no trailing slash), or null if unset/invalid. */
  apiBaseUrl: parseApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL),
  /** Display name of the candidate the chat answers about, or null. */
  candidateName: process.env.NEXT_PUBLIC_CANDIDATE_NAME?.trim() || null,
} as const;
