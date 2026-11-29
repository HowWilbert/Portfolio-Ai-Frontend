import "server-only";

import { z } from "zod";

import { DOCUMENT_TYPE_VALUES, type DocumentType } from "@/lib/documents";
import { getAdminConfig } from "@/server/adminConfig";
import { verifySession } from "@/server/session";

/**
 * Data Access Layer for the backend's admin API (docs/ADR/0003).
 *
 * The ONLY module that holds ADMIN_API_KEY and calls admin endpoints. Every
 * exported function verifies the admin session first, so a missing check
 * elsewhere (a page, an action, proxy.ts) can't expose data.
 */

const READ_TIMEOUT_MS = 30_000;
/** Ingestion = extraction + embedding (with retries on the free tier). */
const INGEST_TIMEOUT_MS = 180_000;

export type AdminApiErrorKind =
  | "backend_auth" // 401 / admin API disabled: wrong ADMIN_API_KEY or backend not configured
  | "rejected" // the backend refused the request (see `code`)
  | "unreachable" // network error
  | "timeout"
  | "unexpected"; // other status, or a response that breaks the contract

export interface AdminApiFailure {
  ok: false;
  error: AdminApiErrorKind;
  status: number | null;
  /** The backend's error code, e.g. "document_already_exists". */
  code: string | null;
}

export type AdminApiResult<T> = { ok: true; data: T } | AdminApiFailure;

function failure(
  error: AdminApiErrorKind,
  status: number | null = null,
  code: string | null = null,
): AdminApiFailure {
  return { ok: false, error, status, code };
}

/** Owner-facing wording per backend error code (never raw backend text). */
const CODE_MESSAGES: Record<string, string> = {
  candidate_not_found: "This candidate no longer exists in the backend.",
  document_not_found:
    "This document no longer exists. It may have been deleted already.",
  document_already_exists:
    "This exact file is already uploaded for this candidate.",
  conflict: "This exact file is already uploaded for this candidate.",
  file_too_large: "The file is larger than the backend's upload limit.",
  unsupported_file_type:
    "Only PDF (.pdf) and Word (.docx) files are supported, and the contents must match the extension.",
  encrypted_document:
    "The document is password-protected. Remove the password and upload it again.",
  empty_document:
    "No text could be extracted. Scanned documents (images of text) aren't supported; upload a file with selectable text.",
  document_limit_exceeded:
    "The document exceeds a processing limit (at most 100 PDF pages, or 50 MB of uncompressed Word content).",
  invalid_document: "The file is corrupt or couldn't be read.",
  embedding_provider_error:
    "The embedding service (Voyage) failed or is rate-limited. Nothing was stored. Wait a minute and try again.",
  embedding_not_configured:
    "Embeddings aren't configured on the backend (check VOYAGE_API_KEY).",
  embedding_configuration_error:
    "The backend's embedding configuration is invalid. Check the backend logs.",
  validation_error: "The backend rejected the request as invalid.",
};

const KIND_MESSAGES: Record<AdminApiErrorKind, string> = {
  backend_auth:
    "The backend rejected the dashboard's credentials. Check that ADMIN_API_KEY matches the backend's ADMIN_API_KEY and that the backend's admin API is enabled.",
  rejected: "The backend refused the request.",
  unreachable:
    "Couldn't reach the backend. Check that it is running and that API_BASE_URL (or NEXT_PUBLIC_API_BASE_URL) is correct.",
  timeout:
    "The backend took too long to respond. The change may still complete: refresh the page in a minute to check.",
  unexpected:
    "The backend returned an unexpected response. Check the server logs.",
};

/** A message for the admin explaining a failed admin API call. */
export function adminErrorMessage(result: AdminApiFailure): string {
  if (result.code && CODE_MESSAGES[result.code]) {
    return CODE_MESSAGES[result.code];
  }
  // 413 without a backend code: rejected by a proxy or the hosting platform.
  if (result.status === 413) {
    return "The file is too large for the server to accept.";
  }
  return KIND_MESSAGES[result.error];
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    const parsed = z
      .object({ error: z.object({ code: z.string() }) })
      .safeParse(body);
    return parsed.success ? parsed.data.error.code : null;
  } catch {
    return null;
  }
}

async function adminRequest<T>(
  path: string,
  options: {
    schema: z.ZodType<T> | null; // null: expect an empty body (204)
    init?: RequestInit;
    timeoutMs?: number;
  },
): Promise<AdminApiResult<T>> {
  await verifySession();
  const config = getAdminConfig();
  if (!config) return failure("unexpected");

  let response: Response;
  try {
    response = await fetch(`${config.apiBaseUrl}${path}`, {
      ...options.init,
      headers: { ...options.init?.headers, "X-Admin-API-Key": config.apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? READ_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return failure(timedOut ? "timeout" : "unreachable");
  }

  if (!response.ok) {
    const code = await errorCode(response);
    if (
      response.status === 401 ||
      response.status === 403 ||
      code === "admin_api_disabled"
    ) {
      return failure("backend_auth", response.status, code);
    }
    return failure(code ? "rejected" : "unexpected", response.status, code);
  }

  if (options.schema === null) return { ok: true, data: undefined as T };
  try {
    const parsed = options.schema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : failure("unexpected", response.status);
  } catch {
    return failure("unexpected", response.status);
  }
}

/** Ids go into URL paths: accept only UUIDs, so nothing can alter the path. */
const idSchema = z.uuid();
function safeId(id: string): string | null {
  return idSchema.safeParse(id).success ? encodeURIComponent(id) : null;
}

// ---------- Candidates ----------

const candidateSummarySchema = z.object({
  id: z.uuid(),
  full_name: z.string(),
});
export type CandidateSummary = z.infer<typeof candidateSummarySchema>;

/** GET /api/v1/admin/candidates */
export function listCandidates(): Promise<AdminApiResult<CandidateSummary[]>> {
  return adminRequest("/api/v1/admin/candidates", {
    schema: z.array(candidateSummarySchema),
  });
}

// ---------- Documents ----------

/**
 * The document fields the dashboard shows. Other backend fields (sha256,
 * embedding model and dimensions) are dropped here and never reach the
 * browser.
 */
const documentSummarySchema = z.object({
  id: z.uuid(),
  candidate_id: z.uuid(),
  title: z.string(),
  file_name: z.string(),
  file_type: z.enum(["pdf", "docx"]),
  document_type: z.enum(DOCUMENT_TYPE_VALUES),
  size_bytes: z.number().int().nonnegative(),
  page_count: z.number().int().nullable(),
  chunk_count: z.number().int().nonnegative(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type DocumentSummary = z.infer<typeof documentSummarySchema>;

/** GET /api/v1/admin/candidates/{id}/documents */
export async function listDocuments(
  candidateId: string,
): Promise<AdminApiResult<DocumentSummary[]>> {
  const id = safeId(candidateId);
  if (!id) return failure("rejected", null, "candidate_not_found");
  return adminRequest(`/api/v1/admin/candidates/${id}/documents`, {
    schema: z.array(documentSummarySchema),
  });
}

/** POST /api/v1/admin/candidates/{id}/documents (extract, chunk, embed, store) */
export async function uploadDocument(
  candidateId: string,
  input: { file: File; documentType: DocumentType; title?: string },
): Promise<AdminApiResult<DocumentSummary>> {
  const id = safeId(candidateId);
  if (!id) return failure("rejected", null, "candidate_not_found");
  const form = new FormData();
  form.append("file", input.file, input.file.name);
  form.append("document_type", input.documentType);
  if (input.title) form.append("title", input.title);
  return adminRequest(`/api/v1/admin/candidates/${id}/documents`, {
    schema: documentSummarySchema,
    init: { method: "POST", body: form },
    timeoutMs: INGEST_TIMEOUT_MS,
  });
}

/** PUT /api/v1/admin/documents/{id}: new file, same id, title and type. */
export async function replaceDocument(
  documentId: string,
  file: File,
): Promise<AdminApiResult<DocumentSummary>> {
  const id = safeId(documentId);
  if (!id) return failure("rejected", null, "document_not_found");
  const form = new FormData();
  form.append("file", file, file.name);
  return adminRequest(`/api/v1/admin/documents/${id}`, {
    schema: documentSummarySchema,
    init: { method: "PUT", body: form },
    timeoutMs: INGEST_TIMEOUT_MS,
  });
}

/** DELETE /api/v1/admin/documents/{id} (the document and all its chunks) */
export async function deleteDocument(
  documentId: string,
): Promise<AdminApiResult<void>> {
  const id = safeId(documentId);
  if (!id) return failure("rejected", null, "document_not_found");
  return adminRequest(`/api/v1/admin/documents/${id}`, {
    schema: null,
    init: { method: "DELETE" },
  });
}
