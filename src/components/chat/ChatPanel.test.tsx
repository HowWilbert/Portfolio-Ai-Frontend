import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChatPanel } from "@/components/chat/ChatPanel";
import { ApiError, askQuestion, type ChatAnswer } from "@/lib/api";
import { SUGGESTED_QUESTIONS } from "@/lib/suggestions";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  askQuestion: vi.fn(),
}));

const askMock = vi.mocked(askQuestion);

const ANSWER: ChatAnswer = {
  answer: "The candidate is studying Computer Science.",
  status: "answered",
  sources: [],
};

/** A promise the test resolves or rejects when it chooses. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup() {
  const view = render(<ChatPanel candidateName="Jordan Sample" />);
  return {
    ...view,
    user: userEvent.setup(),
    input: screen.getByRole("textbox", { name: "Your question" }),
  };
}

beforeEach(() => {
  askMock.mockReset();
});

describe("ChatPanel", () => {
  it("shows suggested questions before the conversation starts", () => {
    setup();
    for (const question of SUGGESTED_QUESTIONS) {
      expect(screen.getByRole("button", { name: question })).toBeVisible();
    }
    expect(screen.queryByRole("log")).not.toBeInTheDocument();
  });

  it("asks a suggested question when clicked", async () => {
    askMock.mockResolvedValue(ANSWER);
    const { user } = setup();
    await user.click(
      screen.getByRole("button", { name: SUGGESTED_QUESTIONS[0] }),
    );

    expect(askMock).toHaveBeenCalledWith(SUGGESTED_QUESTIONS[0], {
      signal: expect.any(AbortSignal),
    });
    const log = await screen.findByRole("log");
    expect(await within(log).findByText(ANSWER.answer)).toBeInTheDocument();
    expect(within(log).getByText(SUGGESTED_QUESTIONS[0])).toBeInTheDocument();
    // Suggestions disappear once the conversation has started.
    expect(
      screen.queryByRole("button", { name: SUGGESTED_QUESTIONS[0] }),
    ).not.toBeInTheDocument();
  });

  it("shows the question, a loading indicator, then the answer", async () => {
    const reply = deferred<ChatAnswer>();
    askMock.mockReturnValue(reply.promise);
    const { user, input } = setup();

    await user.type(input, "  What is the candidate studying?  {Enter}");

    const log = screen.getByRole("log");
    expect(
      within(log).getByText("What is the candidate studying?"),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Searching Jordan Sample's profile...",
    );
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    reply.resolve(ANSWER);
    expect(await within(log).findByText(ANSWER.answer)).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("sends only one question at a time", async () => {
    const reply = deferred<ChatAnswer>();
    askMock.mockReturnValue(reply.promise);
    const { user, input } = setup();

    await user.type(input, "First{Enter}");
    await user.type(input, "Second{Enter}");
    expect(askMock).toHaveBeenCalledTimes(1);
    // The unsent question stays in the input for later.
    expect(input).toHaveValue("Second");

    reply.resolve(ANSWER);
    await screen.findByText(ANSWER.answer);
    await user.keyboard("{Enter}");
    expect(askMock).toHaveBeenCalledTimes(2);
    expect(askMock).toHaveBeenLastCalledWith("Second", expect.anything());
  });

  it("keeps the conversation in order across several questions", async () => {
    askMock
      .mockResolvedValueOnce({ ...ANSWER, answer: "Answer one" })
      .mockResolvedValueOnce({ ...ANSWER, answer: "Answer two" });
    const { user, input } = setup();

    await user.type(input, "Question one{Enter}");
    await screen.findByText("Answer one");
    await user.type(input, "Question two{Enter}");
    await screen.findByText("Answer two");

    const items = within(screen.getByRole("log")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "You asked:Question one",
      "Assistant:Answer one",
      "You asked:Question two",
      "Assistant:Answer two",
    ]);
  });

  it("shows a friendly message when the question fails", async () => {
    askMock.mockRejectedValue(new ApiError("rate_limited", { status: 429 }));
    const { user, input } = setup();

    await user.type(input, "Hello{Enter}");

    expect(
      await screen.findByText(/asked several questions in a short time/),
    ).toBeInTheDocument();
    // The user can ask again afterwards.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await user.type(input, "Again");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("cancels the pending request when the chat is closed", async () => {
    askMock.mockReturnValue(new Promise(() => {}));
    const { user, input, unmount } = setup();

    await user.type(input, "Hello{Enter}");
    const signal = askMock.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("renders answers as text, never as HTML", async () => {
    askMock.mockResolvedValue({
      ...ANSWER,
      answer: '<img src=x onerror="alert(1)"> plain',
    });
    const { user, input, container } = setup();

    await user.type(input, "Hi{Enter}");

    expect(
      await screen.findByText('<img src=x onerror="alert(1)"> plain'),
    ).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
