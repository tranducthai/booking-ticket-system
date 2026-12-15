import { badgeOf, bestDiscount, discountOf, type PromotionRule } from "./promotion-pricing";

const rule = (over: Partial<PromotionRule>): PromotionRule => ({
  id: "p",
  name: "KM",
  ticketTypeId: null,
  seatZoneId: null,
  discountType: "PERCENT",
  value: 10,
  ...over,
});

describe("promotion pricing", () => {
  it("rounds a percentage down and caps a fixed amount at the price", () => {
    expect(discountOf({ discountType: "PERCENT", value: 15 }, 333_333)).toBe(49_999);
    expect(discountOf({ discountType: "FIXED", value: 50_000 }, 30_000)).toBe(30_000);
    expect(discountOf({ discountType: "FIXED", value: 50_000 }, 0)).toBe(0);
  });

  it("applies an event-wide promotion to every ticket, a tier/zone one only to its own", () => {
    const rules = [rule({ id: "all", value: 10 }), rule({ id: "vip", ticketTypeId: "vip", value: 30 }), rule({ id: "zoneA", seatZoneId: "A", value: 20 })];
    expect(bestDiscount(rules, { ticketTypeId: "std" }, 100_000)).toMatchObject({ discount: 10_000, rule: { id: "all" } });
    expect(bestDiscount(rules, { ticketTypeId: "vip" }, 100_000)).toMatchObject({ discount: 30_000, rule: { id: "vip" } });
    expect(bestDiscount(rules, { seatZoneId: "A" }, 100_000)).toMatchObject({ discount: 20_000, rule: { id: "zoneA" } });
    // A standing zone sells through its tier: the zone's promotion reaches it too.
    expect(bestDiscount(rules, { ticketTypeId: "standing", seatZoneId: "A" }, 100_000)).toMatchObject({ discount: 20_000 });
    expect(bestDiscount(rules, { seatZoneId: "B" }, 100_000)).toMatchObject({ discount: 10_000, rule: { id: "all" } });
  });

  it("gives the largest discount rather than stacking them", () => {
    const rules = [rule({ id: "pct", value: 10 }), rule({ id: "fixed", discountType: "FIXED", value: 50_000 })];
    expect(bestDiscount(rules, {}, 200_000)).toMatchObject({ discount: 50_000, rule: { id: "fixed" } });
    expect(bestDiscount(rules, {}, 1_000_000)).toMatchObject({ discount: 100_000, rule: { id: "pct" } });
    expect(bestDiscount([], {}, 1_000_000)).toEqual({ discount: 0, rule: null });
  });

  it("badges the biggest percentage, else the biggest fixed amount", () => {
    expect(badgeOf([])).toBeNull();
    expect(badgeOf([rule({ value: 10 }), rule({ value: 25, ticketTypeId: "vip" }), rule({ discountType: "FIXED", value: 90_000 })])).toEqual({ discountType: "PERCENT", value: 25 });
    expect(badgeOf([rule({ discountType: "FIXED", value: 50_000 }), rule({ discountType: "FIXED", value: 20_000 })])).toEqual({ discountType: "FIXED", value: 50_000 });
  });
});
