import { selectFeatured, FeaturedCandidate } from "./featured";

const now = new Date("2026-12-17T10:00:00Z");
const day = (d: number) => new Date(now.getTime() + d * 86_400_000);
const ev = (id: string, ticketsLeft: number, over: Partial<FeaturedCandidate> = {}): FeaturedCandidate => ({
  id,
  startTime: day(30),
  endTime: day(30.1),
  opensAt: day(-5),
  salesEndTime: null,
  ticketsLeft,
  ...over,
});

describe("selectFeatured", () => {
  it("keeps the 5 events with the most tickets available, most first", () => {
    const out = selectFeatured([ev("a", 10), ev("b", 500), ev("c", 40), ev("d", 120), ev("e", 3), ev("f", 900)], now);
    expect(out.map((e) => e.id)).toEqual(["f", "b", "d", "c", "a"]);
  });

  it("breaks a tie with the event that starts sooner", () => {
    const out = selectFeatured([ev("later", 50, { startTime: day(40) }), ev("sooner", 50, { startTime: day(10) })], now);
    expect(out.map((e) => e.id)).toEqual(["sooner", "later"]);
  });

  it("skips events not on sale yet, sales closed, ended or sold out", () => {
    const out = selectFeatured(
      [
        ev("not-yet", 1000, { opensAt: day(2) }),
        ev("closed", 900, { salesEndTime: day(-0.5) }),
        ev("over", 800, { endTime: day(-1) }),
        ev("sold-out", 0),
        ev("on-sale", 5),
      ],
      now,
    );
    expect(out.map((e) => e.id)).toEqual(["on-sale"]);
  });
});
