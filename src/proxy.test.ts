// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { config, proxy } from "@/proxy";
import { SESSION_COOKIE_NAME } from "@/server/sessionCookie";
import { signSessionToken } from "@/server/sessionToken";
import { stubAdminEnv, TEST_ADMIN } from "@/test/adminEnv";

const SECRET = new TextEncoder().encode(TEST_ADMIN.sessionSecret);

function requestFor(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie: `${SESSION_COOKIE_NAME}=${cookie}` } : {},
  });
}

async function validToken(): Promise<string> {
  return signSessionToken(TEST_ADMIN.username, SECRET);
}

beforeEach(async () => {
  await stubAdminEnv();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy (admin access gate)", () => {
  it("only runs for the admin area", () => {
    expect(config.matcher).toEqual(["/admin/:path*"]);
  });

  it("responds 404 everywhere when the dashboard isn't configured", async () => {
    vi.stubEnv("ADMIN_API_KEY", "");
    for (const path of ["/admin", "/admin/login"]) {
      const response = await proxy(requestFor(path, await validToken()));
      expect(response.status).toBe(404);
    }
  });

  it("redirects signed-out visitors to the login page", async () => {
    const response = await proxy(requestFor("/admin"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/admin/login",
    );
  });

  it("redirects and clears an invalid session cookie", async () => {
    const response = await proxy(requestFor("/admin", "forged-token"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/admin/login",
    );
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(setCookie).toMatch(/Max-Age=0/i);
    expect(setCookie).toMatch(/Path=\//i);
    expect(setCookie).toMatch(/HttpOnly/i);
  });

  it("lets a valid session through", async () => {
    const response = await proxy(requestFor("/admin", await validToken()));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("shows the login page to signed-out visitors", async () => {
    const response = await proxy(requestFor("/admin/login"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("sends signed-in admins from the login page to the dashboard", async () => {
    const response = await proxy(
      requestFor("/admin/login", await validToken()),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/admin",
    );
  });
});
