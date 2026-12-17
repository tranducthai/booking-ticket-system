import { rankFeaturedArtists } from "./featured-artists";

const a = (id: string, followers: number, nextShowAt: string | null) => ({ id, name: id, followers, nextShowAt: nextShowAt ? new Date(nextShowAt) : null });

describe("rankFeaturedArtists", () => {
  it("artists with an upcoming show first (soonest first), then the most followed", () => {
    const out = rankFeaturedArtists(
      [a("famous-no-show", 900, null), a("show-in-march", 1, "2027-03-01"), a("show-tomorrow", 5, "2026-12-18"), a("small-no-show", 2, null)],
      10,
    );
    expect(out.map((x) => x.id)).toEqual(["show-tomorrow", "show-in-march", "famous-no-show", "small-no-show"]);
  });

  it("keeps to the limit", () => {
    expect(rankFeaturedArtists([a("x", 1, null), a("y", 2, null), a("z", 3, null)], 2).map((x) => x.id)).toEqual(["z", "y"]);
  });
});
