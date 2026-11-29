import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { LoginState } from "@/app/admin/actions";
import { LoginForm } from "@/components/admin/LoginForm";

describe("LoginForm", () => {
  it("has labelled fields with password-manager friendly autocomplete", () => {
    render(<LoginForm action={vi.fn()} />);
    expect(screen.getByLabelText("Username")).toHaveAttribute(
      "autocomplete",
      "username",
    );
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
  });

  it("submits the credentials and shows the returned error", async () => {
    const action = vi.fn<
      (state: LoginState, form: FormData) => Promise<LoginState>
    >(async () => ({ error: "Incorrect username or password." }));
    const user = userEvent.setup();
    render(<LoginForm action={action} />);

    await user.type(screen.getByLabelText("Username"), "owner");
    await user.type(screen.getByLabelText("Password"), "a password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect username or password.",
    );
    const form = action.mock.calls[0][1];
    expect(form.get("username")).toBe("owner");
    expect(form.get("password")).toBe("a password");
  });

  it("disables the button while signing in", async () => {
    let finish!: (state: LoginState) => void;
    const action = vi.fn(
      () => new Promise<LoginState>((resolve) => (finish = resolve)),
    );
    const user = userEvent.setup();
    render(<LoginForm action={action} />);

    await user.type(screen.getByLabelText("Username"), "owner");
    await user.type(screen.getByLabelText("Password"), "a password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const button = await screen.findByRole("button", { name: "Signing in..." });
    expect(button).toBeDisabled();
    finish({ error: null });
    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeEnabled();
  });
});
