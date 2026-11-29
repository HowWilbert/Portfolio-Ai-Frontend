import type { ChatMessage } from "@/hooks/useChat";

/**
 * One message in the conversation. Text is rendered through React's escaping
 * (never as HTML), and line breaks from the backend are preserved.
 */
export function MessageItem({ message }: { message: ChatMessage }) {
  switch (message.role) {
    case "user":
      return (
        <li className="flex justify-end">
          <p className="sr-only">You asked:</p>
          <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-900 px-4 py-2 whitespace-pre-line text-white dark:bg-zinc-100 dark:text-zinc-900">
            {message.text}
          </p>
        </li>
      );
    case "assistant":
      return (
        <li className="flex justify-start">
          <p className="sr-only">Assistant:</p>
          <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="whitespace-pre-line">{message.answer.answer}</p>
          </div>
        </li>
      );
    case "error":
      return (
        <li className="flex justify-start">
          <p className="sr-only">Error:</p>
          <p className="max-w-[85%] rounded-2xl rounded-bl-sm border border-amber-300 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            {message.text}
          </p>
        </li>
      );
  }
}
