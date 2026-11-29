/**
 * Test helpers for the admin area: a valid environment and Next.js request
 * API fakes (cookies, headers, redirect, notFound).
 */
import { vi } from "vitest";

import { hashPassword } from "@/server/password";

export const TEST_ADMIN = {
  username: "owner",
  password: "correct horse battery staple",
  sessionSecret: "test-session-secret-0123456789-abcdefghij",
  apiKey: "test-admin-api-key",
  apiBaseUrl: "http://backend.test",
};

let cachedHash: string | null = null;

/** scrypt is deliberately slow: hash the test password once per file. */
export async function testPasswordHash(): Promise<string> {
  cachedHash ??= await hashPassword(TEST_ADMIN.password);
  return cachedHash;
}

/** Set a complete, valid admin environment. */
export async function stubAdminEnv(
  overrides: Record<string, string> = {},
): Promise<void> {
  const values: Record<string, string> = {
    ADMIN_USERNAME: TEST_ADMIN.username,
    ADMIN_PASSWORD_HASH: await testPasswordHash(),
    SESSION_SECRET: TEST_ADMIN.sessionSecret,
    ADMIN_API_KEY: TEST_ADMIN.apiKey,
    API_BASE_URL: TEST_ADMIN.apiBaseUrl,
    ADMIN_MAX_UPLOAD_MB: "",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
}

/** Errors thrown by the fakes of Next.js's redirect() and notFound(). */
export class RedirectError extends Error {
  constructor(readonly url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}
export class NotFoundError extends Error {
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export interface FakeRequest {
  cookies: Map<string, { value: string; options?: Record<string, unknown> }>;
  headers: Headers;
}

/** State shared by the mocked next/headers module (see vi.mock in tests). */
export function createFakeRequest(): FakeRequest {
  return { cookies: new Map(), headers: new Headers() };
}

export function fakeCookieStore(request: FakeRequest) {
  return {
    get: (name: string) => {
      const cookie = request.cookies.get(name);
      return cookie ? { name, value: cookie.value } : undefined;
    },
    has: (name: string) => request.cookies.has(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      request.cookies.set(name, { value, options });
    },
    /** The last Set-Cookie options for a name, even after expiry. */
    lastOptions: (name: string) => request.cookies.get(name)?.options,
    delete: (name: string) => {
      request.cookies.delete(name);
    },
  };
}
