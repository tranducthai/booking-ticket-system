import { selectFeatured, FeaturedCandidate } from "./featured";

const now = new Date("2026-12-17T10:00:00Z");
const day = (d: number) => new Date(now.getTime() + d * 86_400_000);
const ev = (id: string, categorySlug: string, opensInDays: number, over: Partial<FeaturedCandidate> = {}): FeaturedCandidate => ({
  id,
  categorySlug,
  opensAt: day(opensInDays),
  salesEndTime: null,
  endTime: day(60),
  hasTicketsLeft: true,
  ...over,
});

describe("selectFeatured", () => {
  it("per category: the most recently opened sale, then the soonest upcoming one — new picks first", () => {
    const out = selectFeatured(
      [
        ev("music-old", "am-nhac", -20),
        ev("music-new", "am-nhac", -1),
        ev("music-soon", "am-nhac", 2),
        ev("music-later", "am-nhac", 9),
        ev("sport-new", "the-thao", -3),
        ev("talk-soon", "hoi-thao-workshop", 1),
        ev("tour", "tham-quan-trai-nghiem", -1), // not a featured category
      ],
      now,
    );
    expect(out.map((o) => `${o.kind}:${o.event.id}`)).toEqual(["new:music-new", "new:sport-new", "upcoming:music-soon", "upcoming:talk-soon"]);
  });

  it("keeps at most 5: the newest sales first, then the soonest openings", () => {
    const out = selectFeatured(
      [
        ev("music-new", "am-nhac", -1),
        ev("sport-new", "the-thao", -1),
        ev("stage-new", "san-khau-nghe-thuat", -1),
        ev("talk-new", "hoi-thao-workshop", -1),
        ev("music-soon", "am-nhac", 1),
        ev("sport-soon", "the-thao", 2),
      ],
      now,
    );
    expect(out.map((o) => o.event.id)).toEqual(["music-new", "sport-new", "stage-new", "talk-new", "music-soon"]);
  });

  it("skips sold-out, sales-closed and ended events", () => {
    const out = selectFeatured(
      [
        ev("sold-out", "am-nhac", -1, { hasTicketsLeft: false }),
        ev("closed", "am-nhac", -2, { salesEndTime: day(-0.5) }),
        ev("over", "am-nhac", -3, { endTime: day(-1) }),
        ev("still-on", "am-nhac", -10),
      ],
      now,
    );
    expect(out.map((o) => o.event.id)).toEqual(["still-on"]);
  });
});
