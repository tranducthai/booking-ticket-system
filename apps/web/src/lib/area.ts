import type { Role } from "../api/types";

/**
 * The web app is built once but served as four independent sites, one per kind of account — each on its own
 * origin (so each keeps its own login: an admin and a buyer can be signed in side by side):
 *   customer     http://localhost:3000   (default)   — buyers
 *   organization http://localhost:3100               — organizers  (vite --mode organization)
 *   admin        http://localhost:3200               — admins      (vite --mode admin)
 *   checker      http://localhost:3300               — gate staff  (vite --mode checker)
 * VITE_APP_AREA (set by the .env.<mode> files) picks which one this instance is.
 */
export type Area = "customer" | "organization" | "admin" | "checker";

export const AREA: Area = (["organization", "admin", "checker"] as const).find((a) => a === import.meta.env.VITE_APP_AREA) ?? "customer";

/** The only role that may be signed in on each site. */
export const AREA_ROLE: Record<Area, Role> = { customer: "CUSTOMER", organization: "ORGANIZER", admin: "ADMIN", checker: "CHECKER" };

/** Where a signed-in account lands on its own site. */
export const AREA_HOME: Record<Area, string> = { customer: "/", organization: "/organization", admin: "/admin", checker: "/checker" };

/** The buyers' site — back-office pages link to an event's public page there. */
export const CUSTOMER_URL: string = import.meta.env.VITE_CUSTOMER_URL || "http://localhost:3000";

/** Where organizers sign up / in (linked from the buyers' site). */
export const ORGANIZATION_URL: string = import.meta.env.VITE_ORGANIZATION_URL || "http://localhost:3100";
