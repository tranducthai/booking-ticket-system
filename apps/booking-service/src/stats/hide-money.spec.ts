import { hideMoney } from "./hide-money";

describe("hideMoney (an organizer never receives revenue)", () => {
  it("zeroes every money field, however deep, and keeps the counts", () => {
    const stats = {
      totals: { revenue: 100, grossRevenue: 120, refundedAmount: 20, orders: 3, ticketsSold: 5 },
      series: [{ bucket: "2026-11-01", revenue: 100, orders: 3 }],
      byEvent: [{ eventId: "e1", revenue: 100, tickets: 5 }],
    };
    expect(hideMoney(stats)).toEqual({
      totals: { revenue: 0, grossRevenue: 0, refundedAmount: 0, orders: 3, ticketsSold: 5 },
      series: [{ bucket: "2026-11-01", revenue: 0, orders: 3 }],
      byEvent: [{ eventId: "e1", revenue: 0, tickets: 5 }],
    });
  });
});
