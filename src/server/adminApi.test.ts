// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  adminErrorMessage,
  deleteDocument,
  listCandidates,
  listDocuments,
  replaceDocument,
  uploadDocument,
} from "@/server/adminApi";
import { RedirectError, stubAdminEnv, TEST_ADMIN } from "@/test/adminEnv";

const verifySession = vi.hoisted(() => vi.fn());
vi.mock("@/server/session", () => ({ verifySession }));

const CANDIDATE_ID = "01a22424-5fa5-759d-9354-2b6e074b2d3e";
const DOCUMENT_ID = "01a2261e-65d8-77f2-bd46-172cc9b41105";

const BACKEND_DOCUMENT = {
  id: DOCUMENT_ID,
  candidate_id: CANDIDATE_ID,
  title: "Resume",
  file_name: "resume.pdf",
  file_type: "pdf",
  document_type: "resume",
  size_bytes: 182_000,
  page_count: 2,
  character_count: 4200,
  chunk_count: 7,
  sha256: "ab".repeat(32),
  embedding_model: "voyage-4",
  embedding_dimensions: 1024,
  created_at: "2026-11-29T07:00:00Z",
  updated_at: "2026-11-29T07:19:00Z",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function backendError(status: number, code: string): Response {
  return json({ error: { code, message: "raw backend text" } }, status);
}

function mockFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn<typeof fetch>();
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r);
    else fn.mockResolvedValueOnce(r);
  }
  vi.stubGlobal("fetch", fn);
  return fn;
}

function pdf(name = "resume.pdf"): File {
  return new File(["%PDF-1.7 test"], name, { type: "application/pdf" });
}

beforeEach(async () => {
  await stubAdminEnv();
  verifySession.mockReset();
  verifySession.mockResolvedValue({ username: TEST_ADMIN.username });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("session enforcement", () => {
  it("never calls the backend without a valid session", async () => {
    verifySession.mockRejectedValue(new RedirectError("/admin/login"));
    const fetchMock = mockFetch(json([]));
    await expect(listCandidates()).rejects.toBeInstanceOf(RedirectError);
    await expect(deleteDocument(DOCUMENT_ID)).rejects.toBeInstanceOf(
      RedirectError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("listDocuments", () => {
  it("sends the admin key server-side and drops internal fields", async () => {
    const fetchMock = mockFetch(json([BACKEND_DOCUMENT]));
    const result = await listDocuments(CANDIDATE_ID);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${TEST_ADMIN.apiBaseUrl}/api/v1/admin/candidates/${CANDIDATE_ID}/documents`,
    );
    expect(new Headers(init?.headers).get("X-Admin-API-Key")).toBe(
      TEST_ADMIN.apiKey,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data[0]).not.toHaveProperty("sha256");
      expect(result.data[0]).not.toHaveProperty("embedding_model");
      expect(result.data[0]).toMatchObject({ title: "Resume", chunk_count: 7 });
    }
  });

  it("refuses ids that aren't UUIDs without calling the backend", async () => {
    const fetchMock = mockFetch(json([]));
    const result = await listDocuments("../documents/x");
    expect(result).toMatchObject({ ok: false, code: "candidate_not_found" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats a response that breaks the contract as unexpected", async () => {
    mockFetch(json([{ id: "not-a-uuid" }]));
    expect(await listDocuments(CANDIDATE_ID)).toMatchObject({
      ok: false,
      error: "unexpected",
    });
  });
});

describe("uploadDocument", () => {
  it("posts multipart form data with the file, type and title", async () => {
    const fetchMock = mockFetch(json(BACKEND_DOCUMENT, 201));
    const result = await uploadDocument(CANDIDATE_ID, {
      file: pdf(),
      documentType: "resume",
      title: "My resume",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${TEST_ADMIN.apiBaseUrl}/api/v1/admin/candidates/${CANDIDATE_ID}/documents`,
    );
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect((body.get("file") as File).name).toBe("resume.pdf");
    expect(body.get("document_type")).toBe("resume");
    expect(body.get("title")).toBe("My resume");
    expect(result.ok).toBe(true);
  });

  it("omits an empty title so the backend uses the file name", async () => {
    const fetchMock = mockFetch(json(BACKEND_DOCUMENT, 201));
    await uploadDocument(CANDIDATE_ID, { file: pdf(), documentType: "other" });
    const body = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(body.has("title")).toBe(false);
  });
});

describe("replaceDocument and deleteDocument", () => {
  it("replaces with PUT and the file only", async () => {
    const fetchMock = mockFetch(json(BACKEND_DOCUMENT));
    await replaceDocument(DOCUMENT_ID, pdf("v2.pdf"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${TEST_ADMIN.apiBaseUrl}/api/v1/admin/documents/${DOCUMENT_ID}`,
    );
    expect(init?.method).toBe("PUT");
    expect([...(init?.body as FormData).keys()]).toEqual(["file"]);
  });

  it("deletes with DELETE and accepts an empty 204 response", async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));
    expect(await deleteDocument(DOCUMENT_ID)).toEqual({
      ok: true,
      data: undefined,
    });
    expect(fetchMock.mock.calls[0][1]?.method).toBe("DELETE");
  });
});

describe("errors", () => {
  it.each([
    [409, "document_already_exists", /already uploaded/],
    [415, "unsupported_file_type", /Only PDF/],
    [413, "file_too_large", /larger than the backend's upload limit/],
    [422, "encrypted_document", /password-protected/],
    [422, "empty_document", /Scanned documents/],
    [422, "document_limit_exceeded", /100 PDF pages/],
    [422, "invalid_document", /corrupt/],
    [502, "embedding_provider_error", /Voyage.*Nothing was stored/],
    [503, "embedding_not_configured", /VOYAGE_API_KEY/],
    [404, "document_not_found", /no longer exists/],
  ])("maps %i %s to a specific message", async (status, code, message) => {
    mockFetch(backendError(status, code));
    const result = await uploadDocument(CANDIDATE_ID, {
      file: pdf(),
      documentType: "other",
    });
    expect(result).toMatchObject({
      ok: false,
      error: "rejected",
      code,
      status,
    });
    if (!result.ok) {
      const text = adminErrorMessage(result);
      expect(text).toMatch(message);
      expect(text).not.toContain("raw backend text");
    }
  });

  it.each([
    [backendError(401, "invalid_admin_key")],
    [backendError(503, "admin_api_disabled")],
  ])(
    "reports backend credential problems as backend_auth",
    async (response) => {
      mockFetch(response);
      const result = await listCandidates();
      expect(result).toMatchObject({ ok: false, error: "backend_auth" });
      if (!result.ok)
        expect(adminErrorMessage(result)).toMatch(/ADMIN_API_KEY/);
    },
  );

  it("explains a 413 from a proxy or the host (no backend code)", async () => {
    mockFetch(new Response("Request Entity Too Large", { status: 413 }));
    const result = await uploadDocument(CANDIDATE_ID, {
      file: pdf(),
      documentType: "other",
    });
    if (result.ok) throw new Error("expected failure");
    expect(adminErrorMessage(result)).toMatch(/too large for the server/);
  });

  it("distinguishes an unreachable backend from a timeout", async () => {
    mockFetch(new TypeError("fetch failed"));
    const unreachable = await listCandidates();
    if (unreachable.ok) throw new Error("expected failure");
    expect(unreachable.error).toBe("unreachable");
    expect(adminErrorMessage(unreachable)).toMatch(
      /Couldn't reach the backend/,
    );

    mockFetch(new DOMException("timed out", "TimeoutError"));
    const timedOut = await listCandidates();
    if (timedOut.ok) throw new Error("expected failure");
    expect(timedOut.error).toBe("timeout");
    expect(adminErrorMessage(timedOut)).toMatch(/refresh the page/);
  });
});
