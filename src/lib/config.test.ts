import { describe, expect, it } from "vitest";

import { parseApiBaseUrl } from "@/lib/config";

describe("parseApiBaseUrl", () => {
  it("accepts http and https URLs and removes trailing slashes", () => {
    expect(parseApiBaseUrl("http://127.0.0.1:8000")).toBe(
      "http://127.0.0.1:8000",
    );
    expect(parseApiBaseUrl(" https://api.example.com/ ")).toBe(
      "https://api.example.com",
    );
    expect(parseApiBaseUrl("https://example.com/backend//")).toBe(
      "https://example.com/backend",
    );
  });

  it.each([
    undefined,
    "",
    "   ",
    "not a url",
    "ftp://example.com",
    "javascript:alert(1)",
  ])("rejects %j", (value) => {
    expect(parseApiBaseUrl(value)).toBeNull();
  });
});
