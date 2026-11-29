"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  DOCUMENT_TYPE_VALUES,
  type FormResult,
  MAX_TITLE_LENGTH,
  validateUploadFile,
} from "@/lib/documents";
import {
  adminErrorMessage,
  deleteDocument,
  replaceDocument,
  uploadDocument,
} from "@/server/adminApi";
import { getAdminConfig } from "@/server/adminConfig";
import { audit } from "@/server/auditLog";
import { verifySession } from "@/server/session";

/**
 * Document management Server Actions (A2). Server Actions are public HTTP
 * endpoints: each one verifies the session and validates every field itself;
 * the Data Access Layer verifies the session again before calling the backend.
 */

const uploadSchema = z.object({
  candidateId: z.uuid(),
  documentType: z.enum(DOCUMENT_TYPE_VALUES),
  title: z
    .string()
    .trim()
    .max(MAX_TITLE_LENGTH)
    .transform((t) => t || undefined),
});

function fileFrom(formData: FormData): File | null {
  const value = formData.get("file");
  return value instanceof File ? value : null;
}

function maxUploadBytes(): number {
  return getAdminConfig()?.maxUploadBytes ?? 0;
}

export async function uploadDocumentAction(
  _previous: FormResult,
  formData: FormData,
): Promise<FormResult> {
  const session = await verifySession();
  const parsed = uploadSchema.safeParse({
    candidateId: formData.get("candidateId"),
    documentType: formData.get("documentType"),
    title: formData.get("title") ?? "",
  });
  if (!parsed.success) {
    return { status: "error", message: "Check the document type and title." };
  }
  const file = fileFrom(formData);
  const invalid = validateUploadFile(file, maxUploadBytes());
  if (invalid || !file) return { status: "error", message: invalid ?? "" };

  const result = await uploadDocument(parsed.data.candidateId, {
    file,
    documentType: parsed.data.documentType,
    title: parsed.data.title,
  });
  if (!result.ok) {
    audit("admin.document.upload_failed", {
      username: session.username,
      candidateId: parsed.data.candidateId,
      code: result.code ?? result.error,
    });
    return { status: "error", message: adminErrorMessage(result) };
  }

  audit("admin.document.uploaded", {
    username: session.username,
    candidateId: parsed.data.candidateId,
    documentId: result.data.id,
    fileName: result.data.file_name,
  });
  refresh();
  return {
    status: "success",
    message: `Uploaded "${result.data.title}": ${result.data.chunk_count} chunk${result.data.chunk_count === 1 ? "" : "s"} ready for the assistant.`,
  };
}

const documentIdSchema = z.uuid();

export async function replaceDocumentAction(
  _previous: FormResult,
  formData: FormData,
): Promise<FormResult> {
  const session = await verifySession();
  const documentId = documentIdSchema.safeParse(formData.get("documentId"));
  if (!documentId.success) {
    return { status: "error", message: "Unknown document." };
  }
  const file = fileFrom(formData);
  const invalid = validateUploadFile(file, maxUploadBytes());
  if (invalid || !file) return { status: "error", message: invalid ?? "" };

  const result = await replaceDocument(documentId.data, file);
  if (!result.ok) {
    audit("admin.document.replace_failed", {
      username: session.username,
      documentId: documentId.data,
      code: result.code ?? result.error,
    });
    return { status: "error", message: adminErrorMessage(result) };
  }

  audit("admin.document.replaced", {
    username: session.username,
    documentId: result.data.id,
    fileName: result.data.file_name,
  });
  refresh();
  return {
    status: "success",
    message: `Replaced the file of "${result.data.title}": ${result.data.chunk_count} chunk${result.data.chunk_count === 1 ? "" : "s"}.`,
  };
}

export async function deleteDocumentAction(
  _previous: FormResult,
  formData: FormData,
): Promise<FormResult> {
  const session = await verifySession();
  const documentId = documentIdSchema.safeParse(formData.get("documentId"));
  if (!documentId.success) {
    return { status: "error", message: "Unknown document." };
  }

  const result = await deleteDocument(documentId.data);
  if (!result.ok) {
    audit("admin.document.delete_failed", {
      username: session.username,
      documentId: documentId.data,
      code: result.code ?? result.error,
    });
    return { status: "error", message: adminErrorMessage(result) };
  }

  audit("admin.document.deleted", {
    username: session.username,
    documentId: documentId.data,
  });
  refresh();
  return { status: "success", message: "Document deleted." };
}
