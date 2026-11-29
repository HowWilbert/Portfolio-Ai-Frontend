import { DocumentRowActions } from "@/components/admin/DocumentRowActions";
import {
  DOCUMENT_TYPE_LABELS,
  type DocumentType,
  type FormResult,
  formatBytes,
} from "@/lib/documents";

export interface DocumentListItem {
  id: string;
  title: string;
  file_name: string;
  file_type: "pdf" | "docx";
  document_type: DocumentType;
  size_bytes: number;
  page_count: number | null;
  chunk_count: number;
  updated_at: string;
}

type Action = (state: FormResult, formData: FormData) => Promise<FormResult>;

interface DocumentListProps {
  documents: DocumentListItem[];
  maxUploadBytes: number;
  replaceAction: Action;
  deleteAction: Action;
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** "29 Nov 2026, 07:19 UTC" (UTC, so server and browser agree). */
export function formatUpdated(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${DATE_FORMAT.format(date)} UTC`;
}

/** The selected candidate's stored documents, with Replace and Delete. */
export function DocumentList({
  documents,
  maxUploadBytes,
  replaceAction,
  deleteAction,
}: DocumentListProps) {
  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
        No documents yet. Upload a resume or project report above, and the
        assistant can answer from it right away.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {documents.map((doc) => {
        const details = [
          DOCUMENT_TYPE_LABELS[doc.document_type],
          doc.file_type.toUpperCase(),
          doc.page_count !== null
            ? `${doc.page_count} page${doc.page_count === 1 ? "" : "s"}`
            : null,
          formatBytes(doc.size_bytes),
          `${doc.chunk_count} chunk${doc.chunk_count === 1 ? "" : "s"}`,
        ].filter(Boolean);
        return (
          <li
            key={doc.id}
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-medium break-words">{doc.title}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {details.join(" · ")}
              </p>
              <p className="text-xs break-all text-zinc-500">
                {doc.file_name} · Updated {formatUpdated(doc.updated_at)}
              </p>
            </div>
            <DocumentRowActions
              document={{
                id: doc.id,
                title: doc.title,
                chunkCount: doc.chunk_count,
              }}
              maxUploadBytes={maxUploadBytes}
              replaceAction={replaceAction}
              deleteAction={deleteAction}
            />
          </li>
        );
      })}
    </ul>
  );
}
