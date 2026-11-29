import "server-only";

import { type AdminConfig, parseAdminConfig } from "@/server/adminConfigCore";

export type { AdminConfig } from "@/server/adminConfigCore";

let warned = false;

/**
 * The validated admin configuration, or null when anything is missing or
 * invalid (docs/ADR/0003). Callers treat null as "the dashboard doesn't
 * exist" (404): the admin area fails closed.
 *
 * Read at request time (admin routes are dynamic), so changing a value on
 * the host takes effect without a rebuild. Only variable NAMES are logged,
 * never values.
 */
export function getAdminConfig(): AdminConfig | null {
  const result = parseAdminConfig(process.env);
  if (result.config) return result.config;
  // Nothing set is the normal "dashboard disabled" state: stay quiet.
  if (result.anySet && !warned) {
    warned = true;
    console.warn(
      `Admin dashboard disabled: missing or invalid ${result.problems.join(", ")}.`,
    );
  }
  return null;
}
