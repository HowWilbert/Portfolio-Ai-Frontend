import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { UploadDocumentForm } from "@/components/admin/UploadDocumentForm";
import type { FormResult } from "@/lib/documents";

const MB = 1024 * 1024;
const CANDIDATE_ID = "01a22424-5fa5-759d-9354-2b6e074b2d3e";

type Action = (state: FormResult, form: FormData) => Promise<FormResult>;

function pdf(name = "resume.pdf", size = 2048): File {
  const f = new File(["%PDF"], name, { type: "application/pdf" });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

function setup(action: Action) {
  const user = userEvent.setup({ applyAccept: false });
  render(
    <UploadDocumentForm
      candidateId={CANDIDATE_ID}
      maxUploadBytes={4 * MB}
      action={action}
    />,
  );
  return {
    user,
    fileInput: screen.getByLabelText("File") as HTMLInputElement,
    title: screen.getByLabelText(/Title/) as HTMLInputElement,
    type: screen.getByLabelText("Document type") as HTMLSelectElement,
    submit: () =>
      user.click(screen.getByRole("button", { name: "Upload document" })),
  };
}

describe("UploadDocumentForm", () => {
  it("shows the size limit and accepts only PDF/DOCX in the picker", () => {
    const { fileInput } = setup(vi.fn<Action>());
    expect(screen.getByText(/up to 4\.0 MB/)).toBeInTheDocument();
    expect(fileInput.accept).toContain(".pdf");
    expect(fileInput.accept).toContain(".docx");
  });

  it("checks the file in the browser before uploading", async () => {
    const action = vi.fn<Action>();
    const { user, fileInput, submit } = setup(action);

    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Choose a PDF or DOCX/,
    );

    await user.upload(fileInput, pdf("notes.txt"));
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(/Only PDF/);

    await user.upload(fileInput, pdf("big.pdf", 5 * MB));
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /limit here is 4\.0 MB/,
    );

    expect(action).not.toHaveBeenCalled();
  });

  it("sends the file, type, title and candidate, then resets on success", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "success",
      message: 'Uploaded "My resume": 7 chunks ready for the assistant.',
    }));
    const { user, fileInput, title, type, submit } = setup(action);

    await user.upload(fileInput, pdf());
    await user.selectOptions(type, "resume");
    await user.type(title, "My resume");
    await submit();

    expect(await screen.findByRole("status")).toHaveTextContent(/7 chunks/);
    const form = action.mock.calls[0][1];
    expect(form.get("candidateId")).toBe(CANDIDATE_ID);
    expect(form.get("documentType")).toBe("resume");
    expect(form.get("title")).toBe("My resume");
    expect((form.get("file") as File).name).toBe("resume.pdf");
    expect(title.value).toBe("");
    expect(type.value).toBe("other");
  });

  it("keeps the entered values when the upload fails", async () => {
    const action = vi.fn<Action>(async () => ({
      status: "error",
      message: "This exact file is already uploaded for this candidate.",
    }));
    const { user, fileInput, title, submit } = setup(action);

    await user.upload(fileInput, pdf());
    await user.type(title, "My resume");
    await submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /already uploaded/,
    );
    expect(title.value).toBe("My resume");
    expect(fileInput.files?.[0]?.name).toBe("resume.pdf");
  });

  it("shows progress and disables the form while processing", async () => {
    let finish!: (r: FormResult) => void;
    const action = vi.fn<Action>(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const { user, fileInput, submit } = setup(action);

    await user.upload(fileInput, pdf());
    await submit();

    expect(await screen.findByRole("status")).toHaveTextContent(
      /can take up to a minute/,
    );
    expect(screen.getByRole("button", { name: "Uploading..." })).toBeDisabled();
    expect(fileInput).toBeDisabled();
    finish({ status: "success", message: "done" });
    expect(
      await screen.findByRole("button", { name: "Upload document" }),
    ).toBeEnabled();
  });
});
