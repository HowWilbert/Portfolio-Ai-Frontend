import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SourceList } from "@/components/chat/SourceList";
import type { ChatSource } from "@/lib/api";

const SOURCES: ChatSource[] = [
  {
    type: "profile",
    title: "Project (Personal project): Network Intrusion Detection API",
    location: null,
    quote: "Built a REST API with FastAPI",
  },
  {
    type: "document",
    title: "NIDS project report",
    location: "Implementation",
    quote: "The API was never deployed to a cloud provider.\nIt runs locally.",
  },
];

describe("SourceList", () => {
  it("renders nothing when there are no sources", () => {
    const { container } = render(<SourceList sources={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is collapsed by default and expands on click", async () => {
    const user = userEvent.setup();
    const { container } = render(<SourceList sources={SOURCES} />);
    const details = container.querySelector("details");
    expect(details).not.toHaveAttribute("open");

    await user.click(screen.getByText("Show 2 sources"));
    expect(details).toHaveAttribute("open");
  });

  it("shows type, title, location and the exact quote of each source", () => {
    render(<SourceList sources={SOURCES} />);
    expect(screen.getByText("Profile")).toBeInTheDocument();
    expect(screen.getByText("Document")).toBeInTheDocument();
    expect(screen.getByText(SOURCES[0].title)).toBeInTheDocument();
    expect(screen.getByText("· Implementation")).toBeInTheDocument();
    const quote = screen.getByText(/never deployed to a cloud provider/);
    expect(quote.tagName).toBe("BLOCKQUOTE");
    expect(quote.textContent).toBe(SOURCES[1].quote);
  });

  it("uses the singular for one source", () => {
    render(<SourceList sources={[SOURCES[0]]} />);
    expect(screen.getByText("Show 1 source")).toBeInTheDocument();
  });
});
