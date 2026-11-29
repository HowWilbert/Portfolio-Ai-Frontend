import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BackendStatus } from "@/components/BackendStatus";
import { jsonResponse, resetTestConfig, testConfig } from "@/test/mockConfig";

vi.mock(
  "@/lib/config",
  async () => (await import("@/test/mockConfig")).configModule,
);

afterEach(resetTestConfig);

describe("BackendStatus", () => {
  it("shows online when the health check succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ status: "healthy", application: "x" })),
    );
    render(<BackendStatus />);
    expect(screen.getByRole("status")).toHaveTextContent("Connecting");
    expect(await screen.findByText("Assistant online")).toBeInTheDocument();
  });

  it("shows offline when the backend is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<BackendStatus />);
    expect(await screen.findByText("Assistant offline")).toBeInTheDocument();
  });

  it("explains a missing configuration without calling the backend", () => {
    testConfig.apiBaseUrl = null;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<BackendStatus />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Backend URL not configured",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
