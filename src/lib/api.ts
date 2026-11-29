/**
 * Client for the Portfolio AI backend (portfolio-ai-backend).
 *
 * Contract: backend docs/06-api/API_SPECIFICATION.md
 *   POST /api/v1/chat  {message} -> {answer, status, sources}
 *   GET  /health       -> {status: "healthy", application}
 *   Errors             -> {error: {code, message, details?}} with an HTTP status
 *
 * The browser calls the backend directly (CORS allow-list on the backend);
 * see docs/ADR/0001. Every failure becomes an ApiError with a `kind` the UI
 * can turn into a friendly message: raw backend or network errors are never
 * shown to recruiters.
 */

import { config } from "@/lib/config";

export type ChatStatus =
  "answered" | "partially_answered" | "not_found" | "unverified";

export interface ChatSource {
  type: "profile" | "document";
  /** Profile fact label or document title. */
  title: string;
  /** "page 1" or a section heading for documents; null for profile facts. */
  location: string | null;
  /** Exact text from the source, verified by the backend. */
  quote: string;
}

export interface ChatAnswer {
  answer: string;
  status: ChatStatus;
  sources: ChatSource[];
}

/** Matches the backend's ChatRequest limit (1..1000 characters). */
export const MAX_QUESTION_LENGTH = 1000;
/** Retrieval + LLM normally take 2-10 s; give up well before a user would. */
export const CHAT_TIMEOUT_MS = 60_000;
export const HEALTH_TIMEOUT_MS = 10_000;

export type ApiErrorKind =
  | "not_configured" // NEXT_PUBLIC_API_BASE_URL missing or invalid
  | "invalid_question" // 422: empty or too long
  | "rate_limited" // 429: this visitor asked too many questions
  | "busy" // 503 llm_rate_limited: the AI provider's capacity is used up
  | "unavailable" // other 503: chat not configured on the server
  | "provider_error" // 502: embedding or LLM provider failed
  | "network" // backend unreachable (down, wrong URL, CORS blocked)
  | "timeout"
  | "unexpected";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly code: string | null;
  /** From the Retry-After header, when the browser is allowed to read it. */
  readonly retryAfterSeconds: number | null;

  constructor(
    kind: ApiErrorKind,
    options: {
      status?: number | null;
      code?: string | null;
      retryAfterSeconds?: number | null;
    } = {},
  ) {
    super(`API error: ${kind}`);
    this.name = "ApiError";
    this.kind = kind;
    this.status = options.status ?? null;
    this.code = options.code ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

const CHAT_STATUSES: ReadonlySet<string> = new Set([
  "answered",
  "partially_answered",
  "not_found",
  "unverified",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isChatSource(value: unknown): value is ChatSource {
  return (
    isRecord(value) &&
    (value.type === "profile" || value.type === "document") &&
    typeof value.title === "string" &&
    (value.location === null || typeof value.location === "string") &&
    typeof value.quote === "string"
  );
}

/** Runtime check: never render a response that doesn't match the contract. */
export function isChatAnswer(value: unknown): value is ChatAnswer {
  return (
    isRecord(value) &&
    typeof value.answer === "string" &&
    typeof value.status === "string" &&
    CHAT_STATUSES.has(value.status) &&
    Array.isArray(value.sources) &&
    value.sources.every(isChatSource)
  );
}

/** Retry-After is either delay-seconds or an HTTP date (RFC 9110). */
export function parseRetryAfter(
  header: string | null,
  now: number = Date.now(),
): number | null {
  if (!header) return null;
  const value = header.trim();
  if (/^\d+$/.test(value)) return Number(value);
  // An HTTP date always contains letters (day and month names); this also
  // stops Date.parse from accepting values such as "-5".
  if (!/[a-z]/i.test(value)) return null;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && isRecord(body.error)) {
      const code = body.error.code;
      return typeof code === "string" ? code : null;
    }
  } catch {
    // Not JSON (e.g. a proxy's HTML error page): the status is enough.
  }
  return null;
}

async function toApiError(response: Response): Promise<ApiError> {
  const status = response.status;
  const code = await errorCode(response);
  const retryAfterSeconds = parseRetryAfter(
    response.headers.get("Retry-After"),
  );
  const details = { status, code, retryAfterSeconds };

  if (status === 422) return new ApiError("invalid_question", details);
  if (status === 429) return new ApiError("rate_limited", details);
  if (status === 503 && code === "llm_rate_limited")
    return new ApiError("busy", details);
  if (status === 503) return new ApiError("unavailable", details);
  if (status === 502) return new ApiError("provider_error", details);
  return new ApiError("unexpected", details);
}

function requireBaseUrl(): string {
  if (!config.apiBaseUrl) throw new ApiError("not_configured");
  return config.apiBaseUrl;
}

/** Combine the caller's signal (e.g. component unmount) with a timeout. */
function withTimeout(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * fetch() that turns network failures and timeouts into ApiError. A
 * cancellation by the caller is re-thrown as-is (AbortError), so callers can
 * ignore it.
 */
async function request(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      // No cookies or credentials: the public chat needs none.
      credentials: "omit",
      cache: "no-store",
      signal: withTimeout(timeoutMs, signal),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (isRecord(error) && error.name === "TimeoutError") {
      throw new ApiError("timeout");
    }
    // fetch rejects with a TypeError when the server is unreachable or the
    // browser blocks the response (CORS); the two can't be told apart.
    throw new ApiError("network");
  }
}

/** Ask a question about the candidate. Throws ApiError on failure. */
export async function askQuestion(
  message: string,
  options: { signal?: AbortSignal } = {},
): Promise<ChatAnswer> {
  const question = message.trim();
  if (!question || question.length > MAX_QUESTION_LENGTH) {
    throw new ApiError("invalid_question");
  }
  const response = await request(
    `${requireBaseUrl()}/api/v1/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question }),
    },
    CHAT_TIMEOUT_MS,
    options.signal,
  );
  if (!response.ok) throw await toApiError(response);

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError("unexpected", { status: response.status });
  }
  if (!isChatAnswer(body)) {
    throw new ApiError("unexpected", { status: response.status });
  }
  return body;
}

/** True if the backend process is reachable and reports itself healthy. */
export async function checkHealth(
  options: { signal?: AbortSignal } = {},
): Promise<boolean> {
  const response = await request(
    `${requireBaseUrl()}/health`,
    { method: "GET" },
    HEALTH_TIMEOUT_MS,
    options.signal,
  );
  if (!response.ok) return false;
  try {
    const body: unknown = await response.json();
    return isRecord(body) && body.status === "healthy";
  } catch {
    return false;
  }
}
