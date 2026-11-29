/**
 * Password hashing for the single admin account (docs/ADR/0003).
 *
 * scrypt is memory-hard: each guess costs ~32 MB of memory and tens of
 * milliseconds, which makes brute-forcing a stolen hash slow and expensive.
 * Stored format (one line, safe for environment variables):
 *
 *     scrypt:<N>:<r>:<p>:<salt, base64url>:<hash, base64url>
 *
 * Colons, not the more common "$": Next.js expands "$NAME" inside .env
 * files (and shells do inside double quotes), which would silently cut a
 * "$"-separated hash short.
 *
 * Deliberately has no `server-only` import, so the CLI script
 * (scripts/hash-password.ts) can use it with plain Node. It can't reach a
 * browser bundle anyway: it depends on `node:crypto`.
 */

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 12;

const PARAMS = { N: 2 ** 15, r: 8, p: 1 } as const;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
// Upper bounds when reading a stored hash, so a malformed value can't make
// verification consume excessive memory or CPU.
const MAX_N = 2 ** 20;
const MAX_R = 16;
const MAX_P = 4;

function deriveKey(
  password: string,
  salt: Buffer,
  params: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LENGTH,
      { ...params, maxmem: 256 * params.N * params.r },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/** Hash a new password. Throws if it is shorter than the minimum length. */
export async function hashPassword(password: string): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    );
  }
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt, PARAMS);
  return [
    "scrypt",
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join(":");
}

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  key: Buffer;
}

/** Parse a stored hash; null if it is malformed or uses unsafe parameters. */
export function parsePasswordHash(stored: string): ParsedHash | null {
  const parts = stored.trim().split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], "base64url");
  const key = Buffer.from(parts[5], "base64url");
  const powerOfTwo = Number.isInteger(N) && N > 1 && (N & (N - 1)) === 0;
  if (
    !powerOfTwo ||
    N > MAX_N ||
    !Number.isInteger(r) ||
    r < 1 ||
    r > MAX_R ||
    !Number.isInteger(p) ||
    p < 1 ||
    p > MAX_P ||
    salt.length < SALT_LENGTH ||
    key.length !== KEY_LENGTH
  ) {
    return null;
  }
  return { N, r, p, salt, key };
}

/**
 * Check a password against a stored hash in constant time. Returns false
 * (never throws) for a wrong password or a malformed hash.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return false;
  const key = await deriveKey(password, parsed.salt, parsed);
  return timingSafeEqual(key, parsed.key);
}
