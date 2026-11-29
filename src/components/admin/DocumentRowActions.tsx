"use client";

import {
  type FormEvent,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  BUTTON_DANGER,
  BUTTON_SECONDARY,
  FormMessage,
} from "@/components/admin/FormMessage";
import {
  ACCEPT_ATTRIBUTE,
  type FormResult,
  formDataWithFile,
  IDLE_RESULT,
  validateUploadFile,
} from "@/lib/documents";

type Action = (state: FormResult, formData: FormData) => Promise<FormResult>;

interface DocumentRowActionsProps {
  document: { id: string; title: string; chunkCount: number };
  maxUploadBytes: number;
  replaceAction: Action;
  deleteAction: Action;
}

type Mode = "idle" | "replace" | "confirm-delete";

/**
 * Replace and Delete for one document, inline in its row. Delete always asks
 * for confirmation first; Cancel gets focus so Enter can't delete by accident.
 */
export function DocumentRowActions({
  document,
  maxUploadBytes,
  replaceAction,
  deleteAction,
}: DocumentRowActionsProps) {
  const [mode, setMode] = useState<Mode>("idle");
  const [clientError, setClientError] = useState<string | null>(null);
  const [replaceResult, replaceFormAction, replacing] = useActionState(
    replaceAction,
    IDLE_RESULT,
  );
  const [deleteResult, deleteFormAction, deleting] = useActionState(
    deleteAction,
    IDLE_RESULT,
  );
  const cancelRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = replacing || deleting;

  useEffect(() => {
    if (mode === "confirm-delete") cancelRef.current?.focus();
    if (mode === "replace") fileRef.current?.focus();
  }, [mode]);

  function choose(next: Mode) {
    setClientError(null);
    setMode(next);
  }

  function handleReplace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { data, file } = formDataWithFile(event.currentTarget);
    const error = validateUploadFile(file, maxUploadBytes);
    setClientError(error);
    if (!error) {
      startTransition(() => replaceFormAction(data));
      setMode("idle");
    }
  }

  function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => deleteFormAction(data));
    setMode("idle");
  }

  // The latest outcome of either action, shown under the row.
  const outcome =
    clientError !== null
      ? ({ status: "error", message: clientError } as const)
      : deleteResult.status === "error"
        ? deleteResult
        : replaceResult.status !== "idle"
          ? replaceResult
          : null;

  return (
    <div className="flex flex-col items-stretch gap-2 sm:max-w-sm sm:items-end">
      {mode === "idle" && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => choose("replace")}
            disabled={busy}
            className={BUTTON_SECONDARY}
          >
            {replacing ? "Replacing..." : "Replace"}
          </button>
          <button
            type="button"
            onClick={() => choose("confirm-delete")}
            disabled={busy}
            className={BUTTON_SECONDARY}
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      )}

      {mode === "replace" && (
        <form
          onSubmit={handleReplace}
          noValidate
          className="flex flex-col gap-2 sm:items-end"
        >
          <input type="hidden" name="documentId" value={document.id} />
          <label htmlFor={`replace-${document.id}`} className="sr-only">
            New file for {document.title}
          </label>
          <input
            ref={fileRef}
            id={`replace-${document.id}`}
            name="file"
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            className="max-w-full text-sm file:mr-2 file:rounded-lg file:border file:border-zinc-300 file:bg-transparent file:px-2 file:py-1 file:text-sm dark:file:border-zinc-700"
          />
          <p className="text-xs text-zinc-500">
            Keeps the title and type; the old text and chunks are replaced.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => choose("idle")}
              className={BUTTON_SECONDARY}
            >
              Cancel
            </button>
            <button type="submit" className={BUTTON_SECONDARY}>
              Upload new version
            </button>
          </div>
        </form>
      )}

      {mode === "confirm-delete" && (
        <form
          onSubmit={handleDelete}
          className="flex flex-col gap-2 sm:items-end"
        >
          <input type="hidden" name="documentId" value={document.id} />
          <p className="text-sm sm:text-right">
            Delete <span className="font-medium">{document.title}</span> and its{" "}
            {document.chunkCount} chunk
            {document.chunkCount === 1 ? "" : "s"}? The assistant will no longer
            use it. This can&apos;t be undone.
          </p>
          <div className="flex gap-2">
            <button
              ref={cancelRef}
              type="button"
              onClick={() => choose("idle")}
              className={BUTTON_SECONDARY}
            >
              Cancel
            </button>
            <button type="submit" className={BUTTON_DANGER}>
              Delete document
            </button>
          </div>
        </form>
      )}

      {busy && (
        <FormMessage tone="progress">
          {replacing
            ? "Processing the new version... this can take up to a minute."
            : "Deleting..."}
        </FormMessage>
      )}
      {!busy && outcome && (
        <FormMessage tone={outcome.status}>{outcome.message}</FormMessage>
      )}
    </div>
  );
}
