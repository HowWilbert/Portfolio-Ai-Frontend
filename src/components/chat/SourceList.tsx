import type { ChatSource } from "@/lib/api";

const TYPE_LABELS: Record<ChatSource["type"], string> = {
  profile: "Profile",
  document: "Document",
};

/**
 * The verified evidence behind an answer, collapsed by default. Uses the
 * native <details> element: keyboard and screen-reader accessible with no
 * JavaScript. Every quote was checked by the backend to appear in its source.
 */
export function SourceList({ sources }: { sources: ChatSource[] }) {
  if (sources.length === 0) return null;
  const label = `${sources.length} source${sources.length === 1 ? "" : "s"}`;

  return (
    <details className="group mt-3 border-t border-zinc-200 pt-2 dark:border-zinc-800">
      <summary className="cursor-pointer rounded text-sm font-medium text-zinc-600 select-none hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100">
        <span className="group-open:hidden">Show {label}</span>
        <span className="hidden group-open:inline">Hide {label}</span>
      </summary>
      <ol className="mt-2 flex flex-col gap-3">
        {sources.map((source, index) => (
          <li
            key={`${source.title}-${index}`}
            className="rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-950"
          >
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {TYPE_LABELS[source.type]}
              </span>
              <span className="font-medium">{source.title}</span>
              {source.location && (
                <span className="text-zinc-500">· {source.location}</span>
              )}
            </p>
            <blockquote className="mt-2 border-l-2 border-zinc-300 pl-3 whitespace-pre-line text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
              {source.quote}
            </blockquote>
          </li>
        ))}
      </ol>
    </details>
  );
}
