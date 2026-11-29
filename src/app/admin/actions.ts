"use server";

import { createHash, timingSafeEqual } from "node:crypto";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";

import { getAdminConfig } from "@/server/adminConfig";
import { audit } from "@/server/auditLog";
import { loginRateLimiter } from "@/server/loginRateLimit";
import { verifyPassword } from "@/server/password";
import { createSession, deleteSession, getSession } from "@/server/session";

/**
 * Admin Server Actions (docs/ADR/0003). Server Actions are public HTTP
 * endpoints: every one validates its input and checks authorization itself.
 * Next.js also rejects actions whose Origin doesn't match the host (CSRF).
 */

export interface LoginState {
  error: string | null;
}

const INVALID_CREDENTIALS = "Incorrect username or password.";
const RATE_LIMITED =
  "Too many failed attempts. Please wait 15 minutes and try again.";

const credentialsSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(256),
});

/** Compare without leaking, through timing, how much of the value matched. */
function constantTimeEquals(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * The client's IP for rate limiting and audit logs. On Vercel,
 * x-forwarded-for is set by the platform; elsewhere it can be spoofed, which
 * only weakens the best-effort limiter (docs/ADR/0003).
 */
async function clientIp(): Promise<string> {
  const requestHeaders = await headers();
  return (
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  await connection();
  const config = getAdminConfig();
  if (!config) notFound();

  const ip = await clientIp();
  if (loginRateLimiter.isBlocked(ip)) {
    audit("admin.login.rate_limited", { ip });
    return { error: RATE_LIMITED };
  }

  const parsed = credentialsSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  // Always run the (slow) password check, even when the input is malformed or
  // the username is wrong, so response times don't reveal which part failed.
  const passwordOk = await verifyPassword(
    parsed.success ? parsed.data.password : "",
    config.passwordHash,
  );
  const usernameOk =
    parsed.success && constantTimeEquals(parsed.data.username, config.username);

  if (!usernameOk || !passwordOk) {
    loginRateLimiter.recordFailure(ip);
    audit("admin.login.failed", { ip });
    return { error: INVALID_CREDENTIALS };
  }

  loginRateLimiter.reset(ip);
  await createSession(config);
  audit("admin.login.succeeded", { ip, username: config.username });
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await connection();
  const session = await getSession();
  await deleteSession();
  if (session) audit("admin.logout", { username: session.username });
  redirect("/admin/login");
}
