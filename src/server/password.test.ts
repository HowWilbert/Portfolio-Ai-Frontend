// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  hashPassword,
  MIN_PASSWORD_LENGTH,
  parsePasswordHash,
  verifyPassword,
} from "@/server/password";

const PASSWORD = "correct horse battery staple";

describe("password hashing", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^scrypt:32768:8:1:[\w-]+:[\w-]+$/);
    expect(hash).not.toContain("$"); // Next.js would expand it in .env files
    expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    expect(await verifyPassword(`${PASSWORD} `, hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("never contains the password and salts every hash", async () => {
    const a = await hashPassword(PASSWORD);
    const b = await hashPassword(PASSWORD);
    expect(a).not.toContain(PASSWORD);
    expect(a).not.toBe(b);
  });

  it("treats Unicode-equivalent passwords as equal (NFKC)", async () => {
    const hash = await hashPassword("ｐａｓｓｗｏｒｄ-fullwidth-12");
    expect(await verifyPassword("password-fullwidth-12", hash)).toBe(true);
  });

  it(`requires at least ${MIN_PASSWORD_LENGTH} characters`, async () => {
    await expect(hashPassword("short")).rejects.toThrow(/at least 12/);
  });

  it.each([
    "",
    "not-a-hash",
    "bcrypt:10:abc:def:ghi:jkl",
    "scrypt$32768$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(43), // old separator
    "scrypt:1000:8:1:c2FsdHNhbHRzYWx0c2FsdA:aGFzaA", // N not a power of two
    `scrypt:${2 ** 21}:8:1:c2FsdHNhbHRzYWx0c2FsdA:${"A".repeat(43)}`, // N too large
    "scrypt:32768:8:1:c2hvcnQ:" + "A".repeat(43), // salt too short
  ])("rejects a malformed or unsafe stored hash: %j", async (stored) => {
    expect(parsePasswordHash(stored)).toBeNull();
    expect(await verifyPassword(PASSWORD, stored)).toBe(false);
  });
});

describe("password hash in a .env file", () => {
  it("survives Next.js's .env loading unchanged", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { loadEnvConfig } = await import("@next/env");

    const hash = await hashPassword(PASSWORD);
    const dir = mkdtempSync(join(tmpdir(), "env-hash-"));
    writeFileSync(join(dir, ".env"), `TEST_ADMIN_PASSWORD_HASH=${hash}\n`);
    const { combinedEnv } = loadEnvConfig(
      dir,
      false,
      { info() {}, error() {} },
      true,
    );

    expect(combinedEnv.TEST_ADMIN_PASSWORD_HASH).toBe(hash);
    expect(
      await verifyPassword(PASSWORD, combinedEnv.TEST_ADMIN_PASSWORD_HASH!),
    ).toBe(true);
  });
});
