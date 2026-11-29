/**
 * Mutable stand-in for "@/lib/config" in tests:
 *
 *   vi.mock("@/lib/config", async () => (await import("@/test/mockConfig")).configModule);
 *
 * then change `testConfig` per test. Reset with `resetTestConfig()`.
 */

export const TEST_API_BASE_URL = "http://api.test";

export const testConfig: {
  apiBaseUrl: string | null;
  candidateName: string | null;
} = { apiBaseUrl: TEST_API_BASE_URL, candidateName: "Jordan Sample" };

export function resetTestConfig(): void {
  testConfig.apiBaseUrl = TEST_API_BASE_URL;
  testConfig.candidateName = "Jordan Sample";
}

export const configModule = { config: testConfig };

/** A fetch Response with a JSON body. */
export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
}
