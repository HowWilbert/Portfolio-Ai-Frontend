import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DocumentRowActions } from "@/components/admin/DocumentRowActions";
import type { FormResult } from "@/lib/documents";

type Action = (state: FormResult, form: FormData) => Promise<FormResult>;

const DOCUMENT = {
  id: "01a2261e-65d8-77f2-bd46-172cc9b41105",
  title: "Resume",
  chunkCount: 7,
};

function setup(actions: { replace?: Action; remove?: Action } = {}) {
  const replace = actions.replace ?? vi.fn<Action>();
  const remove = actions.remove ?? vi.fn<Action>();
  const user = userEvent.setup({ applyAccept: false });
  render(
    <DocumentRowActions
      document={DOCUMENT}
      maxUploadBytes={4 * 1024 * 1024}
      replaceAction={replace}
      deleteAction={remove}
    />,
  );
  return { user, replace, remove };
}

describe("DocumentRowActions: delete", () => {
  it("asks for confirmation and focuses Cancel first", async () => {
    const { user, remove } = setup();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByText(/and its 7 chunks\?/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes the right document after confirmation", async () => {
    const remove = vi.fn<Action>(async () => ({
      status: "success",
      message: "Document deleted.",
    }));
    const { user } = setup({ remove });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete document" }));

    expect(remove).toHaveBeenCalledOnce();
    expect(remove.mock.calls[0][1].get("documentId")).toBe(DOCUMENT.id);
  });

  it("shows why a delete failed", async () => {
    const remove = vi.fn<Action>(async () => ({
      status: "error",
      message: "This document no longer exists.",
    }));
    const { user } = setup({ remove });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete document" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /no longer exists/,
    );
  });
});

describe("DocumentRowActions: replace", () => {
  it("uploads a new version for this document", async () => {
    const replace = vi.fn<Action>(async () => ({
      status: "success",
      message: 'Replaced the file of "Resume": 8 chunks.',
    }));
    const { user } = setup({ replace });

    await user.click(screen.getByRole("button", { name: "Replace" }));
    const input = screen.getByLabelText("New file for Resume");
    expect(input).toHaveFocus();
    await user.upload(
      input,
      new File(["%PDF"], "resume-v2.pdf", { type: "application/pdf" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Upload new version" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(/8 chunks/);
    const form = replace.mock.calls[0][1];
    expect(form.get("documentId")).toBe(DOCUMENT.id);
    expect((form.get("file") as File).name).toBe("resume-v2.pdf");
  });

  it("checks the new file in the browser first", async () => {
    const { user, replace } = setup();
    await user.click(screen.getByRole("button", { name: "Replace" }));
    await user.click(
      screen.getByRole("button", { name: "Upload new version" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/Choose a PDF or DOCX/);
    expect(replace).not.toHaveBeenCalled();
  });
});
