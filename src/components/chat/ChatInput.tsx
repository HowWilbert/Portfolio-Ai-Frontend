"use client";

import { type FormEvent, type KeyboardEvent, useId, useState } from "react";

import { MAX_QUESTION_LENGTH } from "@/lib/api";

/** Show the character counter once the question gets close to the limit. */
const COUNTER_THRESHOLD = Math.floor(MAX_QUESTION_LENGTH * 0.8);

interface ChatInputProps {
  /** Returns true if the question was accepted (the input is then cleared). */
  onSend: (text: string) => boolean;
  /** True while an answer is pending: typing is allowed, sending is not. */
  busy: boolean;
}

export function ChatInput({ onSend, busy }: ChatInputProps) {
  const [value, setValue] = useState("");
  const inputId = useId();
  const counterId = useId();
  const canSend = !busy && value.trim().length > 0;

  function submit() {
    if (canSend && onSend(value)) setValue("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter adds a new line. Ignore Enter while an input
    // method editor (e.g. for Japanese or Chinese) is composing text.
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  const showCounter = value.length >= COUNTER_THRESHOLD;

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 shadow-sm focus-within:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-zinc-400"
    >
      <label htmlFor={inputId} className="sr-only">
        Your question
      </label>
      <textarea
        id={inputId}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={1}
        maxLength={MAX_QUESTION_LENGTH}
        placeholder="Type your question..."
        aria-describedby={showCounter ? counterId : undefined}
        className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base outline-none placeholder:text-zinc-500"
      />
      {showCounter && (
        <span
          id={counterId}
          className="self-center text-xs text-zinc-500 tabular-nums"
        >
          {value.length} / {MAX_QUESTION_LENGTH}
        </span>
      )}
      <button
        type="submit"
        disabled={!canSend}
        className="h-10 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100"
      >
        Send
      </button>
    </form>
  );
}
