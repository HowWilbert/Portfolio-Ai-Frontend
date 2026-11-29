import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { STATUS_DISPLAY, StatusBadge } from "@/components/chat/StatusBadge";
import type { ChatStatus } from "@/lib/api";

const STATUSES: ChatStatus[] = [
  "answered",
  "partially_answered",
  "not_found",
  "unverified",
];

describe("StatusBadge", () => {
  it.each(STATUSES)(
    "labels %s for sighted and screen-reader users",
    (status) => {
      render(<StatusBadge status={status} />);
      const { label, description } = STATUS_DISPLAY[status];
      const badge = screen.getByText(label);
      expect(badge).toHaveTextContent(`Answer status: ${label}`);
      expect(badge).toHaveAttribute("title", description);
    },
  );

  it("uses a distinct label for every status", () => {
    const labels = STATUSES.map((s) => STATUS_DISPLAY[s].label);
    expect(new Set(labels).size).toBe(STATUSES.length);
  });
});
