import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DocumentList,
  type DocumentListItem,
  formatUpdated,
} from "@/components/admin/DocumentList";

const DOC: DocumentListItem = {
  id: "01a2261e-65d8-77f2-bd46-172cc9b41105",
  title: "Network Intrusion Detection report",
  file_name: "nids_report.pdf",
  file_type: "pdf",
  document_type: "project_report",
  size_bytes: 182 * 1024,
  page_count: 3,
  chunk_count: 9,
  updated_at: "2026-11-29T07:19:00Z",
};

function renderList(documents: DocumentListItem[]) {
  render(
    <DocumentList
      documents={documents}
      maxUploadBytes={4 * 1024 * 1024}
      replaceAction={vi.fn()}
      deleteAction={vi.fn()}
    />,
  );
}

describe("DocumentList", () => {
  it("explains what to do when there are no documents", () => {
    renderList([]);
    expect(screen.getByText(/No documents yet/)).toBeInTheDocument();
  });

  it("shows each document's key facts and actions", () => {
    renderList([
      DOC,
      {
        ...DOC,
        id: "01a2261e-65d8-77f2-bd46-172cc9b41106",
        title: "CV",
        file_type: "docx",
        page_count: null,
        chunk_count: 1,
      },
    ]);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);

    const first = within(items[0]);
    expect(first.getByText(DOC.title)).toBeInTheDocument();
    expect(
      first.getByText("Project report · PDF · 3 pages · 182 KB · 9 chunks"),
    ).toBeInTheDocument();
    expect(
      first.getByText(/nids_report\.pdf · Updated 29 Nov 2026, 07:19 UTC/),
    ).toBeInTheDocument();
    expect(first.getByRole("button", { name: "Replace" })).toBeInTheDocument();
    expect(first.getByRole("button", { name: "Delete" })).toBeInTheDocument();

    // DOCX has no page count; singular "chunk".
    expect(
      within(items[1]).getByText(/Project report · DOCX · 182 KB · 1 chunk$/),
    ).toBeInTheDocument();
  });

  it("formats dates in UTC and survives bad input", () => {
    expect(formatUpdated("2026-01-02T23:30:00+05:30")).toBe(
      "2 Jan 2026, 18:00 UTC",
    );
    expect(formatUpdated("not a date")).toBe("not a date");
  });
});
