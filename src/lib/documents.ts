/**
 * Document constants and validation shared by the admin UI (browser) and the
 * admin Server Actions (server). No secrets here.
 *
 * Mirrors the backend: DocumentType enum (models/enums.py), PDF/DOCX only,
 * titles up to 300 characters.
 */

export const DOCUMENT_TYPES = [
  { value: "resume", label: "Resume" },
  { value: "project_report", label: "Project report" },
  { value: "certificate", label: "Certificate" },
  { value: "transcript", label: "Transcript" },
  { value: "other", label: "Other" },
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number]["value"];

export const DOCUMENT_TYPE_VALUES = DOCUMENT_TYPES.map((t) => t.value) as [
  DocumentType,
  ...DocumentType[],
];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> =
  Object.fromEntries(DOCUMENT_TYPES.map((t) => [t.value, t.label])) as Record<
    DocumentType,
    string
  >;

export const MAX_TITLE_LENGTH = 300;

/** For <input type="file" accept>: extensions plus MIME types. */
export const ACCEPT_ATTRIBUTE = [
  ".pdf",
  ".docx",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",");

export function hasAcceptedExtension(fileName: string): boolean {
  return /\.(pdf|docx)$/i.test(fileName.trim());
}

/** "850 KB", "3.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * Check a file before uploading. Returns a message for the admin, or null
 * when the file is acceptable. Used in the browser (instant feedback, no
 * wasted upload) and again on the server (never trust the browser).
 */
export function validateUploadFile(
  file: { name: string; size: number } | null | undefined,
  maxBytes: number,
): string | null {
  if (!file || !file.name || file.size === 0)
    return "Choose a PDF or DOCX file.";
  if (!hasAcceptedExtension(file.name)) {
    return "Only PDF (.pdf) and Word (.docx) files are supported.";
  }
  if (file.size > maxBytes) {
    return `The file is ${formatBytes(file.size)}; the limit here is ${formatBytes(maxBytes)}. For larger files, use the backend's Swagger UI or run the dashboard locally with a higher ADMIN_MAX_UPLOAD_MB.`;
  }
  return null;
}

/**
 * FormData for a form with a file input, with the chosen file read from the
 * input's FileList and set explicitly (null when none is chosen). Equivalent
 * to new FormData(form) in browsers; also reliable in test environments.
 */
export function formDataWithFile(form: HTMLFormElement): {
  data: FormData;
  file: File | null;
} {
  const data = new FormData(form);
  const input = form.elements.namedItem("file");
  const file =
    input instanceof HTMLInputElement ? (input.files?.[0] ?? null) : null;
  if (file) data.set("file", file, file.name);
  else data.delete("file");
  return { data, file };
}

/** Result of an admin form submission, returned by Server Actions. */
export type FormResult =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export const IDLE_RESULT: FormResult = { status: "idle" };
