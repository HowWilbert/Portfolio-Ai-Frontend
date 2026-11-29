/**
 * Session cookie name, shared by the session module and proxy.ts.
 *
 * In production the `__Host-` prefix makes browsers enforce Secure, Path=/
 * and no Domain attribute, so the cookie can't be set or overridden by a
 * subdomain. Browsers reject `__Host-` cookies over plain http, so local
 * development uses a plain name.
 */
export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production"
    ? "__Host-admin_session"
    : "admin_session";

/** Absolute session lifetime: no sliding renewal (docs/ADR/0003). */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

/**
 * Attributes for every Set-Cookie of the session cookie, including the one
 * that deletes it. Browsers ignore a `__Host-` Set-Cookie without `Secure`
 * and `Path=/`, so a plain delete (which omits `Secure`) would silently
 * leave the session in place: delete by overwriting with maxAge 0 instead.
 */
export function sessionCookieOptions(maxAge: number = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}
