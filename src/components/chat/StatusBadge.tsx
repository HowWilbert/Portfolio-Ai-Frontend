import type { ChatStatus } from "@/lib/api";

/**
 * How much the recruiter can rely on an answer. The backend decides the
 * status (after verifying citations); the UI must show it, never hide it.
 */
export const STATUS_DISPLAY: Record<
  ChatStatus,
  { label: string; description: string; className: string }
> = {
  answered: {
    label: "Verified answer",
    description: "Every claim is supported by the cited sources.",
    className:
      "bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-400/30",
  },
  partially_answered: {
    label: "Partial answer",
    description:
      "The sources answer only part of this question; the rest isn't in the candidate's profile.",
    className:
      "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-400/30",
  },
  not_found: {
    label: "Not in profile",
    description:
      "The candidate's profile and documents don't contain this information.",
    className:
      "bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-400/30",
  },
  unverified: {
    label: "Couldn't verify",
    description:
      "No verifiable support was found, so no answer is given. Try rephrasing the question.",
    className:
      "bg-red-50 text-red-800 ring-red-600/20 dark:bg-red-950 dark:text-red-200 dark:ring-red-400/30",
  },
};

export function StatusBadge({ status }: { status: ChatStatus }) {
  const display = STATUS_DISPLAY[status];
  return (
    <span
      title={display.description}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${display.className}`}
    >
      <span className="sr-only">Answer status: </span>
      {display.label}
    </span>
  );
}
