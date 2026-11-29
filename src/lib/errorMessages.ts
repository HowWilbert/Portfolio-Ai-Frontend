/**
 * User-facing wording for API failures. Raw backend messages and error
 * details are never shown to recruiters (docs/ARCHITECTURE.md section 4).
 */

import { ApiError, type ApiErrorKind, MAX_QUESTION_LENGTH } from "@/lib/api";

const MESSAGES: Record<ApiErrorKind, string> = {
  not_configured:
    "The assistant isn't set up correctly right now. Please try again later.",
  invalid_question: `Please enter a question of up to ${MAX_QUESTION_LENGTH.toLocaleString("en")} characters.`,
  rate_limited:
    "You've asked several questions in a short time. Please wait about a minute and try again.",
  busy: "The assistant is handling a lot of questions right now. Please try again in about a minute.",
  unavailable:
    "The assistant isn't available right now. Please try again later.",
  provider_error:
    "The assistant couldn't produce an answer just now. Please try again.",
  network: "Couldn't reach the assistant. Check your connection and try again.",
  timeout: "The assistant took too long to respond. Please try again.",
  unexpected: "Something went wrong. Please try again.",
};

function waitPhrase(seconds: number): string {
  if (seconds <= 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** A friendly, non-technical message for any error thrown by the API client. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return MESSAGES.unexpected;
  // Exact wait time when the browser can read Retry-After (see ADR-0001).
  if (
    (error.kind === "rate_limited" || error.kind === "busy") &&
    error.retryAfterSeconds !== null &&
    error.retryAfterSeconds > 0
  ) {
    const lead =
      error.kind === "rate_limited"
        ? "You've asked several questions in a short time."
        : "The assistant is handling a lot of questions right now.";
    return `${lead} Please try again in ${waitPhrase(error.retryAfterSeconds)}.`;
  }
  return MESSAGES[error.kind];
}

/** Errors that asking again can't fix: the question or the site setup. */
const NOT_RETRYABLE: ReadonlySet<ApiErrorKind> = new Set([
  "invalid_question",
  "not_configured",
]);

/** Whether offering "Try again" makes sense for this error. */
export function isRetryable(error: unknown): boolean {
  return !(error instanceof ApiError && NOT_RETRYABLE.has(error.kind));
}
