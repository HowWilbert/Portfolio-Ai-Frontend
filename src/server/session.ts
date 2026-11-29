import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { type AdminConfig, getAdminConfig } from "@/server/adminConfig";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/server/sessionCookie";
import {
  type AdminSession,
  signSessionToken,
  verifySessionToken,
} from "@/server/sessionToken";

export type { AdminSession } from "@/server/sessionToken";

/**
 * Admin session cookie handling and the Data Access Layer guard
 * (docs/ADR/0003). Token signing lives in sessionToken.ts.
 */

/** Set the session cookie after a successful login. */
export async function createSession(config: AdminConfig): Promise<void> {
  const token = await signSessionToken(config.username, config.sessionSecret);
  (await cookies()).set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
}

/** Expire the session cookie (same attributes, so browsers accept it). */
export async function deleteSession(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE_NAME, "", sessionCookieOptions(0));
}

/**
 * The current admin session, or null. Cached per request, so several
 * components can ask without verifying the token repeatedly.
 */
export const getSession = cache(async (): Promise<AdminSession | null> => {
  // Request time only: configuration and cookies must never be evaluated
  // during the build.
  await connection();
  const config = getAdminConfig();
  if (!config) return null;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token, config.sessionSecret, config.username);
});

/**
 * Data Access Layer guard: call before ANY admin page render or admin
 * operation. Responds 404 when the dashboard isn't configured, and redirects
 * to the login page when there is no valid session. Never returns otherwise.
 */
export async function verifySession(): Promise<AdminSession> {
  await connection();
  if (!getAdminConfig()) notFound();
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return session;
}
