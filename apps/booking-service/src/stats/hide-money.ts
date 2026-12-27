/**
 * Money zeroed out for an organizer on the order listing and `/orders/stats` (counts only) — enforced here, not just
 * hidden in the web app. The fields stay in the answer, zeroed, so both audiences share one response shape.
 * The statistics page (`/orders/organizer-stats`) shows organizers their revenue and doesn't go through this.
 */
const MONEY_KEYS = new Set([
  "revenue",
  "ticketRevenue",
  "membershipRevenue",
  "grossRevenue",
  "refundedAmount",
  "discountAmount",
  "averageOrderValue",
  "totalRevenue",
  // order rows of the dashboard listing
  "totalAmount",
  "subtotal",
  "memberDiscountAmount",
  "price",
]);

export function hideMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => hideMoney(v)) as T;
  if (value === null || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, MONEY_KEYS.has(key) ? 0 : hideMoney(v)])) as T;
}
