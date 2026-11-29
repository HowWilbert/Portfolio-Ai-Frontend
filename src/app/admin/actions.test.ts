// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type LoginState,
  loginAction,
  logoutAction,
} from "@/app/admin/actions";

import { SESSION_COOKIE_NAME } from "@/server/sessionCookie";
import { signSessionToken, verifySessionToken } from "@/server/sessionToken";
import {
  createFakeRequest,
  fakeCookieStore,
  NotFoundError,
  RedirectError,
  stubAdminEnv,
  TEST_ADMIN,
} from "@/test/adminEnv";

const request = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("next/headers", async () => {
  const { fakeCookieStore: store } = await import("@/test/adminEnv");
  return {
    cookies: async () =>
      store(request.current as ReturnType<typeof createFakeRequest>),
    headers: async () =>
      (request.current as ReturnType<typeof createFakeRequest>).headers,
  };
});
vi.mock("next/navigation", async () => {
  const errors = await import("@/test/adminEnv");
  return {
    notFound: () => {
      throw new errors.NotFoundError();
    },
    redirect: (url: string) => {
      throw new errors.RedirectError(url);
    },
  };
});
vi.mock("next/server", () => ({ connection: async () => {} }));

const SECRET = new TextEncoder().encode(TEST_ADMIN.sessionSecret);
const INITIAL: LoginState = { error: null };
let fake: ReturnType<typeof createFakeRequest>;
let ipCounter = 0;

function credentials(username: string, password: string): FormData {
  const form = new FormData();
  form.set("username", username);
  form.set("password", password);
  return form;
}

beforeEach(async () => {
  fake = createFakeRequest();
  // A fresh IP per test: the limiter is a per-process singleton.
  fake.headers.set("x-forwarded-for", `10.0.0.${++ipCounter}, 172.16.0.1`);
  request.current = fake;
  await stubAdminEnv();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("loginAction", () => {
  it("signs in with the right credentials: secure cookie, then redirect", async () => {
    await expect(
      loginAction(
        INITIAL,
        credentials(TEST_ADMIN.username, TEST_ADMIN.password),
      ),
    ).rejects.toEqual(new RedirectError("/admin"));

    const cookie = fake.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie).toBeDefined();
    expect(cookie?.options).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    expect(
      await verifySessionToken(cookie!.value, SECRET, TEST_ADMIN.username),
    ).toEqual({ username: TEST_ADMIN.username });
  });

  it("gives the same generic error for a wrong password or username", async () => {
    const wrongPassword = await loginAction(
      INITIAL,
      credentials(TEST_ADMIN.username, "wrong password here"),
    );
    const wrongUser = await loginAction(
      INITIAL,
      credentials("someone", TEST_ADMIN.password),
    );
    expect(wrongPassword).toEqual({ error: "Incorrect username or password." });
    expect(wrongUser).toEqual(wrongPassword);
    expect(fake.cookies.has(SESSION_COOKIE_NAME)).toBe(false);
  });

  it("rejects malformed input without crashing", async () => {
    const empty = await loginAction(INITIAL, new FormData());
    expect(empty.error).toBe("Incorrect username or password.");
    const huge = await loginAction(
      INITIAL,
      credentials(TEST_ADMIN.username, "x".repeat(10_000)),
    );
    expect(huge.error).toBe("Incorrect username or password.");
  });

  it("blocks an IP after 5 failed attempts, even with the right password", async () => {
    for (let i = 0; i < 5; i++) {
      await loginAction(
        INITIAL,
        credentials(TEST_ADMIN.username, "wrong-guess"),
      );
    }
    const blocked = await loginAction(
      INITIAL,
      credentials(TEST_ADMIN.username, TEST_ADMIN.password),
    );
    expect(blocked.error).toMatch(/Too many failed attempts/);
    expect(fake.cookies.has(SESSION_COOKIE_NAME)).toBe(false);
  });

  it("logs failures for auditing without the password", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await loginAction(
      INITIAL,
      credentials(TEST_ADMIN.username, "secret-guess-123"),
    );
    const logged = info.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain('"event":"admin.login.failed"');
    expect(logged).not.toContain("secret-guess-123");
  });

  it("responds 404 when the dashboard isn't configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("ADMIN_PASSWORD_HASH", "");
    await expect(
      loginAction(
        INITIAL,
        credentials(TEST_ADMIN.username, TEST_ADMIN.password),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("logoutAction", () => {
  it("deletes the session cookie and redirects to the login page", async () => {
    fakeCookieStore(fake).set(
      SESSION_COOKIE_NAME,
      await signSessionToken(TEST_ADMIN.username, SECRET),
    );
    await expect(logoutAction()).rejects.toEqual(
      new RedirectError("/admin/login"),
    );
    // Deleted by overwriting with the SAME attributes and maxAge 0: browsers
    // ignore a __Host- cookie deletion without Secure and Path=/.
    const cookie = fake.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toBe("");
    expect(cookie?.options).toEqual({
      httpOnly: true,
      secure: false, // true in production (NODE_ENV)
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  });
});
