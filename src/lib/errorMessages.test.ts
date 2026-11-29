import { describe, expect, it } from "vitest";

import { ApiError, type ApiErrorKind } from "@/lib/api";
import { errorMessage, isRetryable } from "@/lib/errorMessages";

const KINDS: ApiErrorKind[] = [
  "not_configured",
  "invalid_question",
  "rate_limited",
  "busy",
  "unavailable",
  "provider_error",
  "network",
  "timeout",
  "unexpected",
];

describe("errorMessage", () => {
  it.each(KINDS)("has a friendly message for %s", (kind) => {
    const message = errorMessage(new ApiError(kind));
    expect(message.length).toBeGreaterThan(10);
    // Never technical wording or the internal kind name.
    expect(message).not.toMatch(/\b(api|http)\b|\b[45]\d\d\b|error:|_/i);
  });

  it("never exposes the text of unknown errors", () => {
    expect(errorMessage(new Error("psycopg.OperationalError: secret"))).toBe(
      "Something went wrong. Please try again.",
    );
    expect(errorMessage("boom")).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("uses the exact wait time when Retry-After is known", () => {
    expect(
      errorMessage(new ApiError("rate_limited", { retryAfterSeconds: 42 })),
    ).toBe(
      "You've asked several questions in a short time. Please try again in 42 seconds.",
    );
    expect(errorMessage(new ApiError("busy", { retryAfterSeconds: 1 }))).toBe(
      "The assistant is handling a lot of questions right now. Please try again in 1 second.",
    );
    expect(
      errorMessage(new ApiError("rate_limited", { retryAfterSeconds: 3600 })),
    ).toContain("60 minutes");
  });

  it("falls back to a generic wait when Retry-After is unknown or zero", () => {
    for (const retryAfterSeconds of [null, 0]) {
      expect(
        errorMessage(new ApiError("rate_limited", { retryAfterSeconds })),
      ).toContain("about a minute");
    }
  });
});

describe("isRetryable", () => {
  it.each(KINDS)("%s", (kind) => {
    const expected = kind !== "invalid_question" && kind !== "not_configured";
    expect(isRetryable(new ApiError(kind))).toBe(expected);
  });

  it("allows retrying unknown errors", () => {
    expect(isRetryable(new Error("boom"))).toBe(true);
  });
});
