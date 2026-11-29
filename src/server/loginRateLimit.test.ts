// @vitest-environment node
import { describe, expect, it } from "vitest";

import { LoginRateLimiter } from "@/server/loginRateLimit";

describe("LoginRateLimiter", () => {
  it("blocks after the maximum number of failures in the window", () => {
    const limiter = new LoginRateLimiter(3, 1000);
    for (let i = 0; i < 3; i++) {
      expect(limiter.isBlocked("1.2.3.4", 100)).toBe(false);
      limiter.recordFailure("1.2.3.4", 100);
    }
    expect(limiter.isBlocked("1.2.3.4", 100)).toBe(true);
    // Other clients are unaffected.
    expect(limiter.isBlocked("5.6.7.8", 100)).toBe(false);
  });

  it("unblocks once old failures leave the window", () => {
    const limiter = new LoginRateLimiter(2, 1000);
    limiter.recordFailure("ip", 0);
    limiter.recordFailure("ip", 500);
    expect(limiter.isBlocked("ip", 900)).toBe(true);
    expect(limiter.isBlocked("ip", 1001)).toBe(false); // first one expired
    expect(limiter.isBlocked("ip", 1501)).toBe(false);
  });

  it("forgets a client's failures after a successful login", () => {
    const limiter = new LoginRateLimiter(1, 1000);
    limiter.recordFailure("ip", 0);
    expect(limiter.isBlocked("ip", 1)).toBe(true);
    limiter.reset("ip");
    expect(limiter.isBlocked("ip", 1)).toBe(false);
  });
});
