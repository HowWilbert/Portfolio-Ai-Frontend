import "server-only";

/**
 * Best-effort brute-force protection for the admin login (docs/ADR/0003):
 * at most MAX_FAILURES failed attempts per client IP per WINDOW.
 *
 * In memory, so it is per server instance and resets on restart: on
 * serverless hosting it slows attackers down but isn't a hard guarantee. The
 * real defence is a strong password plus scrypt's cost per guess.
 */

export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;
/** Bound memory if many IPs fail (e.g. a distributed attack). */
const MAX_TRACKED_CLIENTS = 10_000;

export class LoginRateLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = MAX_FAILURES,
    private readonly windowMs = WINDOW_MS,
  ) {}

  private recent(client: string, now: number): number[] {
    const times = (this.failures.get(client) ?? []).filter(
      (time) => now - time < this.windowMs,
    );
    if (times.length > 0) this.failures.set(client, times);
    else this.failures.delete(client);
    return times;
  }

  /** True if this client must wait before trying again. */
  isBlocked(client: string, now: number = Date.now()): boolean {
    return this.recent(client, now).length >= this.maxFailures;
  }

  recordFailure(client: string, now: number = Date.now()): void {
    if (
      !this.failures.has(client) &&
      this.failures.size >= MAX_TRACKED_CLIENTS
    ) {
      // Drop the oldest tracked client (Map keeps insertion order).
      const oldest = this.failures.keys().next().value;
      if (oldest !== undefined) this.failures.delete(oldest);
    }
    this.failures.set(client, [...this.recent(client, now), now]);
  }

  /** Forget a client's failures after a successful login. */
  reset(client: string): void {
    this.failures.delete(client);
  }
}

/** One limiter per server instance. */
export const loginRateLimiter = new LoginRateLimiter();
