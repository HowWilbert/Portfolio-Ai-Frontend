// @vitest-environment node
import { SignJWT, UnsecuredJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSession, verifySession } from "@/server/session";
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
const OTHER_SECRET = new TextEncoder().encode(
  "another-secret-0123456789-abcdefghijkl",
);

describe("session tokens", () => {
  it("round-trips a valid token", async () => {
    const token = await signSessionToken("owner", SECRET);
    expect(await verifySessionToken(token, SECRET, "owner")).toEqual({
      username: "owner",
    });
  });

  it("contains only the username and timestamps", async () => {
    const token = await signSessionToken("owner", SECRET);
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    expect(Object.keys(payload).sort()).toEqual(
      ["aud", "exp", "iat", "iss", "sub"].sort(),
    );
    expect(payload.exp - payload.iat).toBe(8 * 60 * 60);
  });

  it("expires after 8 hours", async () => {
    const issued = new Date("2026-11-29T08:00:00Z");
    const token = await signSessionToken("owner", SECRET, issued);
    const almost = new Date("2026-11-29T15:59:00Z");
    const after = new Date("2026-11-29T16:00:01Z");
    expect(
      await verifySessionToken(token, SECRET, "owner", almost),
    ).not.toBeNull();
    expect(await verifySessionToken(token, SECRET, "owner", after)).toBeNull();
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signSessionToken("owner", OTHER_SECRET);
    expect(await verifySessionToken(token, SECRET, "owner")).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signSessionToken("owner", SECRET);
    const [header, , signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ sub: "attacker", iat: 1, exp: 9999999999 }),
    ).toString("base64url");
    expect(
      await verifySessionToken(
        `${header}.${forged}.${signature}`,
        SECRET,
        "owner",
      ),
    ).toBeNull();
  });

  it("rejects an unsigned token (alg: none)", async () => {
    const token = new UnsecuredJWT({})
      .setSubject("owner")
      .setIssuer("portfolio-ai-frontend")
      .setAudience("portfolio-ai-admin")
      .setIssuedAt()
      .setExpirationTime("1h")
      .encode();
    expect(await verifySessionToken(token, SECRET, "owner")).toBeNull();
  });

  it("rejects a token for a different username", async () => {
    const token = await signSessionToken("previous-owner", SECRET);
    expect(await verifySessionToken(token, SECRET, "owner")).toBeNull();
  });

  it("rejects a token with the wrong issuer or audience", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("owner")
      .setIssuer("someone-else")
      .setAudience("portfolio-ai-admin")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(SECRET);
    expect(await verifySessionToken(token, SECRET, "owner")).toBeNull();
  });

  it("rejects garbage", async () => {
    expect(await verifySessionToken("not.a.token", SECRET, "owner")).toBeNull();
    expect(await verifySessionToken("", SECRET, "owner")).toBeNull();
  });
});

describe("verifySession (Data Access Layer guard)", () => {
  let fake: ReturnType<typeof createFakeRequest>;

  beforeEach(async () => {
    fake = createFakeRequest();
    request.current = fake;
    await stubAdminEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the session for a valid cookie", async () => {
    fakeCookieStore(fake).set(
      SESSION_COOKIE_NAME,
      await signSessionToken(TEST_ADMIN.username, SECRET),
    );
    await expect(verifySession()).resolves.toEqual({
      username: TEST_ADMIN.username,
    });
    await expect(getSession()).resolves.toEqual({
      username: TEST_ADMIN.username,
    });
  });

  it("redirects to the login page without a cookie", async () => {
    await expect(verifySession()).rejects.toEqual(
      new RedirectError("/admin/login"),
    );
  });

  it("redirects to the login page with an invalid cookie", async () => {
    fakeCookieStore(fake).set(
      SESSION_COOKIE_NAME,
      await signSessionToken(TEST_ADMIN.username, OTHER_SECRET),
    );
    await expect(verifySession()).rejects.toBeInstanceOf(RedirectError);
  });

  it("responds 404 when the dashboard isn't configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("SESSION_SECRET", "");
    fakeCookieStore(fake).set(
      SESSION_COOKIE_NAME,
      await signSessionToken(TEST_ADMIN.username, SECRET),
    );
    await expect(verifySession()).rejects.toBeInstanceOf(NotFoundError);
    await expect(getSession()).resolves.toBeNull();
  });
});
