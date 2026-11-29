import { ADMIN_API_ERROR_MESSAGES, listCandidates } from "@/server/adminApi";
import { verifySession } from "@/server/session";

export const instant = false;

/**
 * Admin overview. A1: confirms the server-side connection to the backend's
 * admin API. Document management is added in A2
 * (docs/plans/admin-dashboard.md).
 */
export default async function AdminHomePage() {
  await verifySession();
  const candidates = await listCandidates();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <section
        aria-labelledby="backend-heading"
        className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <h2 id="backend-heading" className="mb-2 font-medium">
          Backend connection
        </h2>
        {candidates.ok ? (
          <div className="flex flex-col gap-2 text-sm">
            <p className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-emerald-500"
              />
              Connected to the admin API
            </p>
            <p className="text-zinc-600 dark:text-zinc-400">
              {candidates.data.length === 1
                ? "1 candidate:"
                : `${candidates.data.length} candidates${candidates.data.length ? ":" : "."}`}
            </p>
            <ul className="list-inside list-disc">
              {candidates.data.map((candidate) => (
                <li key={candidate.id}>{candidate.full_name}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p role="alert" className="flex items-start gap-2 text-sm">
            <span
              aria-hidden="true"
              className="mt-1.5 size-2 shrink-0 rounded-full bg-red-500"
            />
            {ADMIN_API_ERROR_MESSAGES[candidates.error]}
          </p>
        )}
      </section>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Document upload and management will appear here.
      </p>
    </div>
  );
}
