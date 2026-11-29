"use client";

import { useEffect, useRef } from "react";

import { MessageItem } from "@/components/chat/MessageItem";
import type { ChatMessage } from "@/hooks/useChat";

interface MessageListProps {
  messages: ChatMessage[];
  pending: boolean;
  candidateName: string;
}

export function MessageList({
  messages,
  pending,
  candidateName,
}: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message (or the loading indicator) in view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, pending]);

  return (
    <div className="flex flex-col gap-4 py-4">
      {/* role="log": screen readers announce new messages as they arrive. */}
      <ol role="log" aria-label="Conversation" className="flex flex-col gap-4">
        {messages.map((message) => (
          <MessageItem key={message.id} message={message} />
        ))}
      </ol>
      {pending && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
        >
          <span aria-hidden="true" className="flex gap-1">
            <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-current" />
          </span>
          Searching {candidateName}&apos;s profile...
        </p>
      )}
      <div ref={endRef} />
    </div>
  );
}
