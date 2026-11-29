import {
  deleteDocumentAction,
  replaceDocumentAction,
  uploadDocumentAction,
} from "@/app/admin/documentActions";
import { CandidateTabs } from "@/components/admin/CandidateTabs";
import { DocumentList } from "@/components/admin/DocumentList";
import { FormMessage } from "@/components/admin/FormMessage";
import { UploadDocumentForm } from "@/components/admin/UploadDocumentForm";
import {
  adminErrorMessage,
  listCandidates,
  listDocuments,
} from "@/server/adminApi";
import { getAdminConfig } from "@/server/adminConfig";
import { verifySession } from "@/server/session";

export const instant = false;

/**
 * Document management (A2): pick a candidate, upload, replace and delete the
 * documents the assistant answers from.
 */
export default async function AdminDocumentsPage({
  searchParams,
}: PageProps<"/admin">) {
  await verifySession();
  const maxUploadBytes = getAdminConfig()?.maxUploadBytes ?? 0;

  const candidates = await listCandidates();
  if (!candidates.ok) {
    return (
      <PageShell>
        <FormMessage tone="error">{adminErrorMessage(candidates)}</FormMessage>
      </PageShell>
    );
  }
  if (candidates.data.length === 0) {
    return (
      <PageShell>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          The backend has no candidate profiles yet. Create one with the
          backend&apos;s seed script first.
        </p>
      </PageShell>
    );
  }

  const requested = (await searchParams).candidate;
  const selected =
    candidates.data.find((c) => c.id === requested) ?? candidates.data[0];
  const documents = await listDocuments(selected.id);

  return (
    <PageShell>
      <CandidateTabs candidates={candidates.data} selectedId={selected.id} />

      <section
        aria-labelledby="upload-heading"
        className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <h2 id="upload-heading" className="mb-4 font-medium">
          Upload a document for {selected.full_name}
        </h2>
        {/* key: reset the form when switching candidates */}
        <UploadDocumentForm
          key={selected.id}
          candidateId={selected.id}
          maxUploadBytes={maxUploadBytes}
          action={uploadDocumentAction}
        />
      </section>

      <section
        aria-labelledby="documents-heading"
        className="flex flex-col gap-3"
      >
        <h2 id="documents-heading" className="font-medium">
          Documents
          {documents.ok && (
            <span className="ml-2 text-sm font-normal text-zinc-500">
              {documents.data.length}
            </span>
          )}
        </h2>
        {documents.ok ? (
          <DocumentList
            documents={documents.data}
            maxUploadBytes={maxUploadBytes}
            replaceAction={replaceDocumentAction}
            deleteAction={deleteDocumentAction}
          />
        ) : (
          <FormMessage tone="error">{adminErrorMessage(documents)}</FormMessage>
        )}
      </section>
    </PageShell>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          The assistant answers recruiters only from the candidate&apos;s
          profile and these documents.
        </p>
      </div>
      {children}
    </div>
  );
}
