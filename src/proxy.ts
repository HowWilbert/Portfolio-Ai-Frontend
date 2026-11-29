import { type NextRequest, NextResponse } from "next/server";

import { parseAdminConfig } from "@/server/adminConfigCore";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/server/sessionCookie";
import { verifySessionToken } from "@/server/sessionToken";

/**
 * Admin access gate that runs BEFORE rendering (docs/ADR/0003), so it can
 * send real HTTP status codes. Pages stream, so once rendering starts a
 * notFound() or redirect() can no longer change the status.
 *
 *   - admin not configured        -> 404 (the dashboard doesn't exist)
 *   - no or invalid session       -> 307 to /admin/login (invalid cookie cleared)
 *   - signed in, visiting login   -> 307 to /admin
 *
 * Checking the token here is cheap (a signature check, no database). It is
 * NOT the only check: every admin page, Server Action and backend call also
 * verifies the session through the Data Access Layer (src/server/session.ts).
 */
export async function proxy(request: NextRequest) {
  const { config } = parseAdminConfig(process.env);
  if (!config) {
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token
    ? await verifySessionToken(token, config.sessionSecret, config.username)
    : null;
  const onLoginPage = request.nextUrl.pathname === "/admin/login";

  if (onLoginPage) {
    return session
      ? NextResponse.redirect(new URL("/admin", request.url))
      : NextResponse.next();
  }
  if (!session) {
    const response = NextResponse.redirect(
      new URL("/admin/login", request.url),
    );
    if (token) {
      response.cookies.set(SESSION_COOKIE_NAME, "", sessionCookieOptions(0));
    }
    return response;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
