"use client";

import { useEffect, useRef } from "react";

import { MessageItem } from "@/components/chat/MessageItem";
import type { ChatMessage, ErrorChatMessage } from "@/hooks/useChat";

interface MessageListProps {
  messages: ChatMessage[];
  pending: boolean;
  candidateName: string;
  onRetry: (message: ErrorChatMessage) => void;
}

export function MessageList({
  messages,
  pending,
  candidateName,
  onRetry,
}: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message (or the loading indicator) in view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, pending]);

  const last = messages.at(-1);

  return (
    <div className="flex flex-col gap-4 py-4">
      {/* role="log": screen readers announce new messages as they arrive. */}
      <ol role="log" aria-label="Conversation" className="flex flex-col gap-4">
        {messages.map((message) => (
          <MessageItem
            key={message.id}
            message={message}
            // Only the latest error can be retried, so a retried answer
            // never appears out of place further up the conversation.
            onRetry={
              message === last &&
              message.role === "error" &&
              message.retryable &&
              !pending
                ? onRetry
                : undefined
            }
          />
        ))}
      </ol>
      {pending && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
        >
          <span aria-hidden="true" className="flex gap-1">
            <span className="size-1.5 rounded-full bg-current motion-safe:animate-bounce motion-safe:[animation-delay:-0.3s]" />
            <span className="size-1.5 rounded-full bg-current motion-safe:animate-bounce motion-safe:[animation-delay:-0.15s]" />
            <span className="size-1.5 rounded-full bg-current motion-safe:animate-bounce" />
          </span>
          Searching {candidateName}&apos;s profile...
        </p>
      )}
      <div ref={endRef} />
    </div>
  );
}
