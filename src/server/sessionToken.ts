/**
 * Session token signing and verification (docs/ADR/0003): HS256 JWTs that
 * contain only the username and timestamps (no API key, no personal data).
 *
 * Pure functions with no Next.js request APIs, so both the session module
 * (cookies) and proxy.ts can use them.
 */

import { jwtVerify, SignJWT } from "jose";

import { SESSION_MAX_AGE_SECONDS } from "@/server/sessionCookie";

const ISSUER = "portfolio-ai-frontend";
const AUDIENCE = "portfolio-ai-admin";

export interface AdminSession {
  username: string;
}

/** Create a signed session token. */
export async function signSessionToken(
  username: string,
  secret: Uint8Array,
  now: Date = new Date(),
): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(username)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_MAX_AGE_SECONDS)
    .sign(secret);
}

/**
 * Verify a session token. Returns null for anything invalid: bad signature,
 * other algorithm, expired, wrong issuer/audience, or a different username
 * (so changing ADMIN_USERNAME also ends existing sessions).
 */
export async function verifySessionToken(
  token: string,
  secret: Uint8Array,
  expectedUsername: string,
  now: Date = new Date(),
): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      currentDate: now,
      requiredClaims: ["sub", "iat", "exp"],
    });
    return payload.sub === expectedUsername ? { username: payload.sub } : null;
  } catch {
    return null;
  }
}
