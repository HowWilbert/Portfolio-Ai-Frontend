import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ChatInput } from "@/components/chat/ChatInput";
import { MAX_QUESTION_LENGTH } from "@/lib/api";

function setup(props: { busy?: boolean; accept?: boolean } = {}) {
  const onSend = vi.fn((text: string) => {
    void text;
    return props.accept ?? true;
  });
  render(<ChatInput onSend={onSend} busy={props.busy ?? false} />);
  return {
    onSend,
    input: screen.getByRole("textbox", { name: "Your question" }),
    button: screen.getByRole("button", { name: "Send" }),
    user: userEvent.setup(),
  };
}

describe("ChatInput", () => {
  it("sends with the button and clears the input", async () => {
    const { onSend, input, button, user } = setup();
    await user.type(input, "What is the CPI?");
    await user.click(button);
    expect(onSend).toHaveBeenCalledWith("What is the CPI?");
    expect(input).toHaveValue("");
  });

  it("sends with Enter; Shift+Enter adds a new line", async () => {
    const { onSend, input, user } = setup();
    await user.type(input, "Line one{Shift>}{Enter}{/Shift}line two");
    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue("Line one\nline two");
    await user.keyboard("{Enter}");
    expect(onSend).toHaveBeenCalledWith("Line one\nline two");
  });

  it("can't send an empty or whitespace-only question", async () => {
    const { onSend, input, button, user } = setup();
    expect(button).toBeDisabled();
    await user.type(input, "   ");
    expect(button).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("allows typing but not sending while an answer is pending", async () => {
    const { onSend, input, button, user } = setup({ busy: true });
    await user.type(input, "Next question{Enter}");
    expect(input).toHaveValue("Next question");
    expect(button).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("keeps the text if the question was not accepted", async () => {
    const { input, button, user } = setup({ accept: false });
    await user.type(input, "Hello");
    await user.click(button);
    expect(input).toHaveValue("Hello");
  });

  it("limits the length and shows a counter near the limit", async () => {
    const { input, user } = setup();
    expect(input).toHaveAttribute("maxLength", String(MAX_QUESTION_LENGTH));
    expect(screen.queryByText(/\/ 1000/)).not.toBeInTheDocument();
    await user.click(input);
    await user.paste("x".repeat(850));
    expect(screen.getByText("850 / 1000")).toBeInTheDocument();
  });
});
