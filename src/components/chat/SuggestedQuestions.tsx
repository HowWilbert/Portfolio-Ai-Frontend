interface SuggestedQuestionsProps {
  questions: readonly string[];
  onSelect: (question: string) => void;
}

/** Starter questions shown before the conversation begins. */
export function SuggestedQuestions({
  questions,
  onSelect,
}: SuggestedQuestionsProps) {
  return (
    <section aria-labelledby="suggested-questions-heading" className="py-6">
      <h2
        id="suggested-questions-heading"
        className="mb-3 text-sm font-medium text-zinc-600 dark:text-zinc-400"
      >
        Try asking
      </h2>
      <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {questions.map((question) => (
          <li key={question}>
            <button
              type="button"
              onClick={() => onSelect(question)}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-left text-sm transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 sm:w-auto dark:border-zinc-700 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
            >
              {question}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
