import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  askQuestion,
  checkHealth,
  isChatAnswer,
  MAX_QUESTION_LENGTH,
  parseRetryAfter,
  type ChatAnswer,
} from "@/lib/api";
import {
  jsonResponse,
  resetTestConfig,
  TEST_API_BASE_URL,
  testConfig,
} from "@/test/mockConfig";

vi.mock(
  "@/lib/config",
  async () => (await import("@/test/mockConfig")).configModule,
);

const ANSWER: ChatAnswer = {
  answer: "The candidate's current CPI is 8.42.",
  status: "answered",
  sources: [
    {
      type: "profile",
      title: "Education: Bachelor of Technology",
      location: null,
      quote: "CPI 8.42",
    },
    {
      type: "document",
      title: "Resume",
      location: "page 1",
      quote: "CPI: 8.42 / 10",
    },
  ],
};

function mockFetch(result: Response | unknown) {
  const fn = vi.fn<typeof fetch>(() =>
    result instanceof Response
      ? Promise.resolve(result)
      : Promise.reject(result),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => {
      throw new Error("expected the call to fail");
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

afterEach(resetTestConfig);

describe("askQuestion", () => {
  it("POSTs the trimmed question as JSON without credentials", async () => {
    const fetchMock = mockFetch(jsonResponse(ANSWER));

    await expect(askQuestion("  What is the CPI?  ")).resolves.toEqual(ANSWER);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${TEST_API_BASE_URL}/api/v1/chat`);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({
      message: "What is the CPI?",
    });
    expect(init?.credentials).toBe("omit");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each(["", "   ", "x".repeat(MAX_QUESTION_LENGTH + 1)])(
    "rejects an invalid question without calling the API",
    async (question) => {
      const fetchMock = mockFetch(jsonResponse(ANSWER));
      expect((await apiError(askQuestion(question))).kind).toBe(
        "invalid_question",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("accepts a question of exactly the maximum length", async () => {
    mockFetch(jsonResponse(ANSWER));
    await expect(askQuestion("x".repeat(MAX_QUESTION_LENGTH))).resolves.toEqual(
      ANSWER,
    );
  });

  it("fails clearly when the backend URL is not configured", async () => {
    testConfig.apiBaseUrl = null;
    const fetchMock = mockFetch(jsonResponse(ANSWER));
    expect((await apiError(askQuestion("Hi"))).kind).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [422, "validation_error", "invalid_question"],
    [429, "rate_limited", "rate_limited"],
    [503, "llm_rate_limited", "busy"],
    [503, "chat_unavailable", "unavailable"],
    [503, "llm_not_configured", "unavailable"],
    [502, "llm_provider_error", "provider_error"],
    [502, "embedding_provider_error", "provider_error"],
    [500, "internal_error", "unexpected"],
    [404, "not_found", "unexpected"],
  ])("maps HTTP %i %s to %s", async (status, code, kind) => {
    mockFetch(
      jsonResponse({ error: { code, message: "backend text" } }, { status }),
    );
    const error = await apiError(askQuestion("Hi"));
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });

  it("reads Retry-After when the browser exposes it", async () => {
    mockFetch(
      jsonResponse(
        { error: { code: "rate_limited", message: "Too many" } },
        { status: 429, headers: { "Retry-After": "42" } },
      ),
    );
    expect((await apiError(askQuestion("Hi"))).retryAfterSeconds).toBe(42);
  });

  it("handles a non-JSON error body (e.g. a proxy error page)", async () => {
    mockFetch(new Response("<html>Bad gateway</html>", { status: 502 }));
    const error = await apiError(askQuestion("Hi"));
    expect(error.kind).toBe("provider_error");
    expect(error.code).toBeNull();
  });

  it("reports an unreachable backend (or a CORS block) as a network error", async () => {
    mockFetch(new TypeError("Failed to fetch"));
    expect((await apiError(askQuestion("Hi"))).kind).toBe("network");
  });

  it("reports a timeout", async () => {
    mockFetch(new DOMException("The operation timed out.", "TimeoutError"));
    expect((await apiError(askQuestion("Hi"))).kind).toBe("timeout");
  });

  it("re-throws a cancellation by the caller unchanged", async () => {
    const controller = new AbortController();
    controller.abort();
    const abort = new DOMException("Aborted", "AbortError");
    mockFetch(abort);
    await expect(askQuestion("Hi", { signal: controller.signal })).rejects.toBe(
      abort,
    );
  });

  it.each([
    ["not JSON", new Response("ok", { status: 200 })],
    ["missing fields", jsonResponse({ answer: "x" })],
    ["unknown status", jsonResponse({ ...ANSWER, status: "maybe" })],
    [
      "malformed source",
      jsonResponse({ ...ANSWER, sources: [{ type: "profile", title: 1 }] }),
    ],
  ])(
    "rejects a response that breaks the contract (%s)",
    async (_, response) => {
      mockFetch(response);
      expect((await apiError(askQuestion("Hi"))).kind).toBe("unexpected");
    },
  );
});

describe("checkHealth", () => {
  it("returns true for a healthy backend", async () => {
    const fetchMock = mockFetch(
      jsonResponse({ status: "healthy", application: "Portfolio AI" }),
    );
    await expect(checkHealth()).resolves.toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(`${TEST_API_BASE_URL}/health`);
  });

  it("returns false for an error status or an unexpected body", async () => {
    mockFetch(jsonResponse({ error: {} }, { status: 500 }));
    await expect(checkHealth()).resolves.toBe(false);
    mockFetch(new Response("<html></html>", { status: 200 }));
    await expect(checkHealth()).resolves.toBe(false);
  });

  it("throws a network error when the backend is unreachable", async () => {
    mockFetch(new TypeError("Failed to fetch"));
    expect((await apiError(checkHealth())).kind).toBe("network");
  });
});

describe("parseRetryAfter", () => {
  it("parses seconds and HTTP dates", () => {
    const now = Date.parse("2026-11-29T10:00:00Z");
    expect(parseRetryAfter("60", now)).toBe(60);
    expect(parseRetryAfter("Sun, 29 Nov 2026 10:00:30 GMT", now)).toBe(30);
    expect(parseRetryAfter("Sun, 29 Nov 2026 09:00:00 GMT", now)).toBe(0);
  });

  it.each([null, "", "soon", "-5"])("returns null for %j", (value) => {
    expect(parseRetryAfter(value)).toBeNull();
  });
});

describe("isChatAnswer", () => {
  it("accepts every status the backend can return", () => {
    for (const status of [
      "answered",
      "partially_answered",
      "not_found",
      "unverified",
    ]) {
      expect(isChatAnswer({ ...ANSWER, status })).toBe(true);
    }
  });

  it("accepts an answer without sources", () => {
    expect(
      isChatAnswer({ answer: "Not found.", status: "not_found", sources: [] }),
    ).toBe(true);
  });
});
