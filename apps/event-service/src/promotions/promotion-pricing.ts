/**
 * Pure pricing rules for admin promotions (prisma/schema.prisma `model Promotion`), shared by the
 * hold path (holds.service.ts — what the buyer is charged) and the public read path (badges and
 * struck-through prices). Kept free of Prisma/Nest so it is unit-tested on its own.
 */

export type PromotionRule = {
  id: string;
  name: string;
  ticketTypeId: string | null;
  seatZoneId: string | null;
  discountType: "PERCENT" | "FIXED";
  value: number;
};

/** What a ticket is: a tier (GENERAL, or a standing zone's tier — then seatZoneId is its zone too) or a seat in a zone. */
export type PricedTarget = { ticketTypeId?: string | null; seatZoneId?: string | null };

/** A promotion on the whole event, or on exactly this tier / zone. */
export function appliesTo(rule: PromotionRule, target: PricedTarget): boolean {
  if (!rule.ticketTypeId && !rule.seatZoneId) return true;
  if (rule.ticketTypeId) return rule.ticketTypeId === target.ticketTypeId;
  return !!target.seatZoneId && rule.seatZoneId === target.seatZoneId;
}

/** Whole đồng off one ticket of `price`: PERCENT rounds down, FIXED is capped at the price. */
export function discountOf(rule: Pick<PromotionRule, "discountType" | "value">, price: number): number {
  if (price <= 0) return 0;
  const off = rule.discountType === "PERCENT" ? Math.floor((price * rule.value) / 100) : Math.floor(rule.value);
  return Math.max(0, Math.min(price, off));
}

/** The best (largest) discount among the promotions that apply to this ticket — promotions don't stack. */
export function bestDiscount(rules: PromotionRule[], target: PricedTarget, price: number): { discount: number; rule: PromotionRule | null } {
  let best: { discount: number; rule: PromotionRule | null } = { discount: 0, rule: null };
  for (const rule of rules) {
    if (!appliesTo(rule, target)) continue;
    const discount = discountOf(rule, price);
    if (discount > best.discount) best = { discount, rule };
  }
  return best;
}

/**
 * The badge an event card shows: the biggest percentage if any promotion is a percentage,
 * otherwise the biggest fixed amount. null when nothing applies.
 */
export function badgeOf(rules: PromotionRule[]): { discountType: "PERCENT" | "FIXED"; value: number } | null {
  if (rules.length === 0) return null;
  const percents = rules.filter((r) => r.discountType === "PERCENT");
  const pool = percents.length > 0 ? percents : rules;
  const value = Math.max(...pool.map((r) => r.value));
  return { discountType: pool[0].discountType, value };
}
