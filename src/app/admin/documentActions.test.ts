// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteDocumentAction,
  replaceDocumentAction,
  uploadDocumentAction,
} from "@/app/admin/documentActions";
import { IDLE_RESULT } from "@/lib/documents";
import { RedirectError, stubAdminEnv, TEST_ADMIN } from "@/test/adminEnv";

const mocks = vi.hoisted(() => ({
  verifySession: vi.fn(),
  uploadDocument: vi.fn(),
  replaceDocument: vi.fn(),
  deleteDocument: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/server/session", () => ({ verifySession: mocks.verifySession }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/server/adminApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/adminApi")>()),
  uploadDocument: mocks.uploadDocument,
  replaceDocument: mocks.replaceDocument,
  deleteDocument: mocks.deleteDocument,
}));

const CANDIDATE_ID = "01a22424-5fa5-759d-9354-2b6e074b2d3e";
const DOCUMENT_ID = "01a2261e-65d8-77f2-bd46-172cc9b41105";
const STORED = {
  id: DOCUMENT_ID,
  title: "Resume",
  file_name: "resume.pdf",
  chunk_count: 7,
};

function file(name = "resume.pdf", size = 2048): File {
  const f = new File(["x"], name, { type: "application/pdf" });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

function uploadForm(overrides: Record<string, string | File | null> = {}) {
  const fields: Record<string, string | File | null> = {
    candidateId: CANDIDATE_ID,
    documentType: "resume",
    title: "",
    file: file(),
    ...overrides,
  };
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null) form.set(key, value);
  }
  return form;
}

function idForm(documentId: string, extra?: File): FormData {
  const form = new FormData();
  form.set("documentId", documentId);
  if (extra) form.set("file", extra);
  return form;
}

beforeEach(async () => {
  await stubAdminEnv();
  for (const fn of Object.values(mocks)) fn.mockReset();
  mocks.verifySession.mockResolvedValue({ username: TEST_ADMIN.username });
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("uploadDocumentAction", () => {
  it("uploads, refreshes the page and reports the chunk count", async () => {
    mocks.uploadDocument.mockResolvedValue({ ok: true, data: STORED });
    const result = await uploadDocumentAction(
      IDLE_RESULT,
      uploadForm({ title: "  My resume  " }),
    );

    expect(result).toEqual({
      status: "success",
      message: 'Uploaded "Resume": 7 chunks ready for the assistant.',
    });
    expect(mocks.uploadDocument).toHaveBeenCalledWith(CANDIDATE_ID, {
      file: expect.any(File),
      documentType: "resume",
      title: "My resume",
    });
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("logs the upload for auditing without document contents", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.uploadDocument.mockResolvedValue({ ok: true, data: STORED });
    await uploadDocumentAction(IDLE_RESULT, uploadForm());
    const line = JSON.parse(String(info.mock.calls.at(-1)?.[0]));
    expect(line).toMatchObject({
      event: "admin.document.uploaded",
      username: TEST_ADMIN.username,
      documentId: DOCUMENT_ID,
      fileName: "resume.pdf",
    });
  });

  it.each([
    ["a non-UUID candidate", { candidateId: "../../x" }],
    ["an unknown document type", { documentType: "passport" }],
    ["a title over 300 characters", { title: "t".repeat(301) }],
  ])("rejects %s without calling the backend", async (_, overrides) => {
    const result = await uploadDocumentAction(
      IDLE_RESULT,
      uploadForm(overrides),
    );
    expect(result.status).toBe("error");
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it.each([
    ["no file", { file: null }, /Choose a PDF or DOCX/],
    ["a wrong file type", { file: file("notes.txt") }, /Only PDF/],
    [
      "a file over the limit",
      { file: file("big.pdf", 5 * 1024 * 1024) },
      /limit here is 4\.0 MB/,
    ],
  ])("re-checks the file on the server: %s", async (_, overrides, message) => {
    const result = await uploadDocumentAction(
      IDLE_RESULT,
      uploadForm(overrides),
    );
    expect(result).toMatchObject({ status: "error" });
    if (result.status === "error") expect(result.message).toMatch(message);
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it("respects a custom ADMIN_MAX_UPLOAD_MB", async () => {
    vi.stubEnv("ADMIN_MAX_UPLOAD_MB", "1");
    const result = await uploadDocumentAction(
      IDLE_RESULT,
      uploadForm({ file: file("cv.pdf", 2 * 1024 * 1024) }),
    );
    expect(result.status).toBe("error");
  });

  it("returns a friendly message when the backend refuses", async () => {
    mocks.uploadDocument.mockResolvedValue({
      ok: false,
      error: "rejected",
      status: 409,
      code: "document_already_exists",
    });
    const result = await uploadDocumentAction(IDLE_RESULT, uploadForm());
    expect(result).toEqual({
      status: "error",
      message: "This exact file is already uploaded for this candidate.",
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("does nothing without a valid session", async () => {
    mocks.verifySession.mockRejectedValue(new RedirectError("/admin/login"));
    await expect(
      uploadDocumentAction(IDLE_RESULT, uploadForm()),
    ).rejects.toBeInstanceOf(RedirectError);
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });
});

describe("replaceDocumentAction", () => {
  it("replaces the file and refreshes", async () => {
    mocks.replaceDocument.mockResolvedValue({ ok: true, data: STORED });
    const result = await replaceDocumentAction(
      IDLE_RESULT,
      idForm(DOCUMENT_ID, file("v2.pdf")),
    );
    expect(result.status).toBe("success");
    expect(mocks.replaceDocument).toHaveBeenCalledWith(
      DOCUMENT_ID,
      expect.any(File),
    );
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("validates the id and the file first", async () => {
    expect(
      (await replaceDocumentAction(IDLE_RESULT, idForm("nope", file()))).status,
    ).toBe("error");
    expect(
      (await replaceDocumentAction(IDLE_RESULT, idForm(DOCUMENT_ID))).status,
    ).toBe("error");
    expect(mocks.replaceDocument).not.toHaveBeenCalled();
  });
});

describe("deleteDocumentAction", () => {
  it("deletes and refreshes", async () => {
    mocks.deleteDocument.mockResolvedValue({ ok: true, data: undefined });
    const result = await deleteDocumentAction(IDLE_RESULT, idForm(DOCUMENT_ID));
    expect(result).toEqual({ status: "success", message: "Document deleted." });
    expect(mocks.deleteDocument).toHaveBeenCalledWith(DOCUMENT_ID);
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("rejects an invalid id without calling the backend", async () => {
    const result = await deleteDocumentAction(IDLE_RESULT, idForm("1 OR 1=1"));
    expect(result.status).toBe("error");
    expect(mocks.deleteDocument).not.toHaveBeenCalled();
  });

  it("explains a document that was already deleted", async () => {
    mocks.deleteDocument.mockResolvedValue({
      ok: false,
      error: "rejected",
      status: 404,
      code: "document_not_found",
    });
    const result = await deleteDocumentAction(IDLE_RESULT, idForm(DOCUMENT_ID));
    expect(result).toMatchObject({ status: "error" });
    if (result.status === "error")
      expect(result.message).toMatch(/no longer exists/);
  });
});
