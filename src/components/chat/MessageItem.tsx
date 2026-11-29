import { SourceList } from "@/components/chat/SourceList";
import { StatusBadge } from "@/components/chat/StatusBadge";
import type { ChatMessage, ErrorChatMessage } from "@/hooks/useChat";

interface MessageItemProps {
  message: ChatMessage;
  /** Shown on error messages when retrying is possible right now. */
  onRetry?: (message: ErrorChatMessage) => void;
}

/**
 * One message in the conversation. Text is rendered through React's escaping
 * (never as HTML), and line breaks from the backend are preserved.
 */
export function MessageItem({ message, onRetry }: MessageItemProps) {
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
          <div className="w-full max-w-[85%] rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
            <StatusBadge status={message.answer.status} />
            <p className="mt-2 whitespace-pre-line">{message.answer.answer}</p>
            <SourceList sources={message.answer.sources} />
          </div>
        </li>
      );
    case "error":
      return (
        <li className="flex justify-start">
          <p className="sr-only">Error:</p>
          <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-amber-300 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <p>{message.text}</p>
            {onRetry && (
              <button
                type="button"
                onClick={() => onRetry(message)}
                className="mt-2 rounded-lg border border-amber-400 px-3 py-1 text-sm font-medium transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-amber-700 dark:hover:bg-amber-900"
              >
                Try again
              </button>
            )}
          </div>
        </li>
      );
  }
}
