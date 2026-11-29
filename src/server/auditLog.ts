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
  | "admin.logout"
  | "admin.document.uploaded"
  | "admin.document.upload_failed"
  | "admin.document.replaced"
  | "admin.document.replace_failed"
  | "admin.document.deleted"
  | "admin.document.delete_failed";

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
