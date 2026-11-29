import "server-only";

/**
 * Structured audit log for admin actions (docs/ADR/0003), written to the
 * server log (Vercel's function logs in production). Never pass passwords,
 * keys, tokens or document contents.
 */
export type AuditEvent =
  | "admin.login.succeeded"
  | "admin.login.failed"
  | "admin.login.rate_limited"
  | "admin.logout";

export function audit(
  event: AuditEvent,
  fields: Record<string, string | number | undefined> = {},
): void {
  console.info(
    JSON.stringify({
      type: "audit",
      event,
      at: new Date().toISOString(),
      ...fields,
    }),
  );
}
