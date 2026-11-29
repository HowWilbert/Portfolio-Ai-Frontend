"use client"; // Error boundaries must be Client Components.

/**
 * Fallback for unexpected rendering errors on a page. Shows no error details:
 * in production Next.js already replaces server error messages with a digest,
 * and client error messages could contain technical details.
 */
export default function ErrorPage({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-4 px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        The page couldn&apos;t be displayed. Please try again.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100"
      >
        Try again
      </button>
    </main>
  );
}
