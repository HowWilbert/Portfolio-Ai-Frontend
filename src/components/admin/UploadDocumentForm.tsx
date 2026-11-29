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
  BUTTON_PRIMARY,
  FormMessage,
  INPUT,
} from "@/components/admin/FormMessage";
import {
  ACCEPT_ATTRIBUTE,
  DOCUMENT_TYPES,
  type FormResult,
  formDataWithFile,
  formatBytes,
  IDLE_RESULT,
  MAX_TITLE_LENGTH,
  validateUploadFile,
} from "@/lib/documents";

type Action = (state: FormResult, formData: FormData) => Promise<FormResult>;

interface UploadDocumentFormProps {
  candidateId: string;
  maxUploadBytes: number;
  action: Action;
}

/**
 * Upload a PDF or DOCX for the selected candidate. The file is checked in the
 * browser first (type and size), then again on the server.
 *
 * Submitted through startTransition instead of <form action>: React resets a
 * form after its action finishes, even on failure, which would discard the
 * chosen file. Here the form is reset only after a successful upload.
 */
export function UploadDocumentForm({
  candidateId,
  maxUploadBytes,
  action,
}: UploadDocumentFormProps) {
  const [result, formAction, pending] = useActionState(action, IDLE_RESULT);
  const [clientError, setClientError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result.status === "success") formRef.current?.reset();
  }, [result]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { data, file } = formDataWithFile(event.currentTarget);
    const error = validateUploadFile(file, maxUploadBytes);
    setClientError(error);
    if (!error) startTransition(() => formAction(data));
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="candidateId" value={candidateId} />
      <div className="flex flex-col gap-1">
        <label htmlFor="upload-file" className="text-sm font-medium">
          File
        </label>
        <input
          id="upload-file"
          name="file"
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          disabled={pending}
          aria-describedby="upload-file-hint"
          className="text-sm file:mr-3 file:rounded-lg file:border file:border-zinc-300 file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium dark:file:border-zinc-700"
        />
        <p id="upload-file-hint" className="text-xs text-zinc-500">
          PDF or DOCX with selectable text, up to {formatBytes(maxUploadBytes)}.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="upload-type" className="text-sm font-medium">
            Document type
          </label>
          <select
            id="upload-type"
            name="documentType"
            defaultValue="other"
            disabled={pending}
            className={INPUT}
          >
            {DOCUMENT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="upload-title" className="text-sm font-medium">
            Title <span className="font-normal text-zinc-500">(optional)</span>
          </label>
          <input
            id="upload-title"
            name="title"
            type="text"
            maxLength={MAX_TITLE_LENGTH}
            placeholder="Defaults to the file name"
            disabled={pending}
            className={INPUT}
          />
        </div>
      </div>
      {pending ? (
        <FormMessage tone="progress">
          Uploading and processing... Extracting text and creating embeddings
          can take up to a minute.
        </FormMessage>
      ) : clientError ? (
        <FormMessage tone="error">{clientError}</FormMessage>
      ) : result.status !== "idle" ? (
        <FormMessage tone={result.status}>{result.message}</FormMessage>
      ) : null}
      <div>
        <button type="submit" disabled={pending} className={BUTTON_PRIMARY}>
          {pending ? "Uploading..." : "Upload document"}
        </button>
      </div>
    </form>
  );
}
