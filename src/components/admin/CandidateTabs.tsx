import Link from "next/link";

interface CandidateTabsProps {
  candidates: { id: string; full_name: string }[];
  selectedId: string;
}

/**
 * Candidate switcher. Plain links (?candidate=<id>), so it works without
 * JavaScript and the selection is part of the URL. Hidden when there is
 * only one candidate.
 */
export function CandidateTabs({ candidates, selectedId }: CandidateTabsProps) {
  if (candidates.length < 2) return null;
  return (
    <nav aria-label="Candidates">
      <ul className="flex flex-wrap gap-2">
        {candidates.map((candidate) => {
          const selected = candidate.id === selectedId;
          return (
            <li key={candidate.id}>
              <Link
                href={`/admin?candidate=${candidate.id}`}
                aria-current={selected ? "page" : undefined}
                className={`inline-block rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                  selected
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                }`}
              >
                {candidate.full_name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
