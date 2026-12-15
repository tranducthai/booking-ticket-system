import type { PromotionBadge, PublicPromotion } from "../api/types";

/**
 * Display-side copy of event-service's promotions/promotion-pricing.ts. The server decides what a
 * buyer is charged at hold time; this only renders the badge and the struck-through prices.
 */

/** "-20%", "-50K", "-1,5M" — the event card badge. */
export function badgeLabel(b: PromotionBadge): string {
  if (b.discountType === "PERCENT") return `-${b.value}%`;
  return `-${compactVnd(b.value)}`;
}

/** 50000 → "50K", 1500000 → "1,5M", 12345 → "12.345đ". */
export function compactVnd(v: number): string {
  if (v >= 1_000_000 && v % 100_000 === 0) return `${(v / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}M`;
  if (v >= 1_000 && v % 1_000 === 0) return `${v / 1_000}K`;
  return `${v.toLocaleString("vi-VN")}đ`;
}

function appliesTo(p: PublicPromotion, target: { ticketTypeId?: string | null; seatZoneId?: string | null }) {
  if (!p.ticketTypeId && !p.seatZoneId) return true;
  if (p.ticketTypeId) return p.ticketTypeId === target.ticketTypeId;
  return !!target.seatZoneId && p.seatZoneId === target.seatZoneId;
}

/** Whole đồng off one ticket of `price`: PERCENT rounds down, FIXED is capped at the price. */
export function discountOfAmount(discountType: "PERCENT" | "FIXED", value: number, price: number) {
  if (price <= 0) return 0;
  const off = discountType === "PERCENT" ? Math.floor((price * value) / 100) : Math.floor(value);
  return Math.max(0, Math.min(price, off));
}

function discountOf(p: PublicPromotion, price: number) {
  return discountOfAmount(p.discountType, p.value, price);
}

/** The best promotion for one ticket: what it costs after it, and the badge to show. null = no promotion applies. */
export function promoPrice(
  promotions: PublicPromotion[] | undefined,
  target: { ticketTypeId?: string | null; seatZoneId?: string | null },
  price: number,
): { price: number; badge: PromotionBadge; name: string } | null {
  let best: { off: number; p: PublicPromotion } | null = null;
  for (const p of promotions ?? []) {
    if (!appliesTo(p, target)) continue;
    const off = discountOf(p, price);
    if (off > 0 && (!best || off > best.off)) best = { off, p };
  }
  if (!best) return null;
  return { price: price - best.off, badge: { discountType: best.p.discountType, value: best.p.value }, name: best.p.name };
}

/** What one ticket costs after the best promotion (its list price when none applies). */
export function unitPrice(promotions: PublicPromotion[] | undefined, target: { ticketTypeId?: string | null; seatZoneId?: string | null }, price: number): number {
  return promoPrice(promotions, target, price)?.price ?? price;
}
