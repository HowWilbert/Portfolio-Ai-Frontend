// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { getAdminConfig } from "@/server/adminConfig";
import { stubAdminEnv, TEST_ADMIN } from "@/test/adminEnv";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getAdminConfig", () => {
  it("returns the validated configuration", async () => {
    await stubAdminEnv();
    const config = getAdminConfig();
    expect(config).not.toBeNull();
    expect(config?.username).toBe(TEST_ADMIN.username);
    expect(config?.apiKey).toBe(TEST_ADMIN.apiKey);
    expect(config?.apiBaseUrl).toBe(TEST_ADMIN.apiBaseUrl);
    expect(config?.maxUploadBytes).toBe(4 * 1024 * 1024);
    expect(config?.sessionSecret.length).toBeGreaterThanOrEqual(32);
  });

  it("falls back to NEXT_PUBLIC_API_BASE_URL", async () => {
    await stubAdminEnv({
      API_BASE_URL: "",
      NEXT_PUBLIC_API_BASE_URL: "http://127.0.0.1:8000/",
    });
    expect(getAdminConfig()?.apiBaseUrl).toBe("http://127.0.0.1:8000");
  });

  it("accepts a custom upload limit", async () => {
    await stubAdminEnv({ ADMIN_MAX_UPLOAD_MB: "2.5" });
    expect(getAdminConfig()?.maxUploadBytes).toBe(2.5 * 1024 * 1024);
  });

  it.each([
    ["ADMIN_USERNAME", ""],
    ["ADMIN_PASSWORD_HASH", ""],
    ["ADMIN_PASSWORD_HASH", "plain-text-password"],
    ["SESSION_SECRET", ""],
    ["SESSION_SECRET", "too-short-secret"],
    ["ADMIN_API_KEY", ""],
    ["ADMIN_MAX_UPLOAD_MB", "0"],
    ["ADMIN_MAX_UPLOAD_MB", "11"],
    ["ADMIN_MAX_UPLOAD_MB", "lots"],
  ])("fails closed when %s is %j", async (name, value) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await stubAdminEnv({ [name]: value });
    expect(getAdminConfig()).toBeNull();
  });

  it("fails closed without any backend URL", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await stubAdminEnv({ API_BASE_URL: "", NEXT_PUBLIC_API_BASE_URL: "" });
    expect(getAdminConfig()).toBeNull();
  });

  it("is disabled quietly when nothing is configured", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const name of [
      "ADMIN_USERNAME",
      "ADMIN_PASSWORD_HASH",
      "SESSION_SECRET",
      "ADMIN_API_KEY",
    ]) {
      vi.stubEnv(name, "");
    }
    expect(getAdminConfig()).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });
});
