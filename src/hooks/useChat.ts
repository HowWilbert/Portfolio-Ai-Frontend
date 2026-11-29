"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { askQuestion, type ChatAnswer } from "@/lib/api";
import { errorMessage } from "@/lib/errorMessages";

export type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; answer: ChatAnswer }
  | { id: string; role: "error"; text: string };

export interface UseChat {
  messages: ChatMessage[];
  /** True while a question is waiting for its answer. */
  pending: boolean;
  /**
   * Send a question. Returns false (and does nothing) if it is empty or
   * another question is still pending, so the caller knows whether to clear
   * its input.
   */
  send: (text: string) => boolean;
}

/**
 * Chat state for one page visit: the message list and the single in-flight
 * request. Nothing is stored: reloading the page starts a new conversation.
 *
 * One question at a time: the backend's rate limits are low (a few questions
 * per minute), and answers would otherwise arrive out of order.
 */
export function useChat(): UseChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState(false);
  // The in-flight request. A ref (not state) so that two quick submissions
  // within one render can't both start a request.
  const inFlight = useRef<AbortController | null>(null);
  const nextId = useRef(0);

  // Cancel the in-flight request when the component unmounts.
  useEffect(
    () => () => {
      const controller = inFlight.current;
      inFlight.current = null;
      controller?.abort();
    },
    [],
  );

  const send = useCallback((text: string): boolean => {
    const question = text.trim();
    if (!question || inFlight.current) return false;

    const controller = new AbortController();
    inFlight.current = controller;
    const newId = () => String(++nextId.current);

    setMessages((current) => [
      ...current,
      { id: newId(), role: "user", text: question },
    ]);
    setPending(true);

    askQuestion(question, { signal: controller.signal })
      .then(
        (answer): ChatMessage => ({ id: newId(), role: "assistant", answer }),
        (error: unknown): ChatMessage => ({
          id: newId(),
          role: "error",
          text: errorMessage(error),
        }),
      )
      .then((reply) => {
        // Unmounted (or superseded) in the meantime: drop the result.
        if (inFlight.current !== controller) return;
        inFlight.current = null;
        setMessages((current) => [...current, reply]);
        setPending(false);
      });

    return true;
  }, []);

  return { messages, pending, send };
}
