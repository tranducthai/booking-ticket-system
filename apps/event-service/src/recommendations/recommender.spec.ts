import { artistOverlap, cityOf, collabSimilarity, cosine, priceSimilarity, recommend, RecItem, tfidfVectors, tokenize } from "./recommender";

const now = new Date("2026-10-14T00:00:00Z");
const item = (over: Partial<RecItem> & { id: string }): RecItem => ({
  title: "",
  description: null,
  categorySlug: null,
  organizerId: "org-x",
  artistIds: [],
  city: null,
  minPrice: null,
  startTime: new Date("2026-10-20T12:00:00Z"),
  ...over,
});

describe("recommender building blocks", () => {
  it("tokenizes Vietnamese without diacritics and drops stopwords", () => {
    expect(tokenize("Đêm nhạc Trịnh Công Sơn và những người bạn")).toEqual(["dem", "nhac", "trinh", "cong", "son", "ban"]);
  });

  it("drops pure numbers, so a shared year isn't a shared topic", () => {
    expect(tokenize("VnExpress Marathon 2026 – 42km")).toEqual(["vnexpress", "marathon", "42km"]);
  });

  it("normalizes the city from an address", () => {
    expect(cityOf("1 Tràng Tiền, Hoàn Kiếm, Hà Nội")).toBe("ha noi");
    expect(cityOf("4 Phạm Ngọc Thạch, Quận 1, TP.HCM")).toBe("ho chi minh");
    expect(cityOf("Quận 1, Thành phố Hồ Chí Minh")).toBe("ho chi minh");
    expect(cityOf("8 Huỳnh Thúc Kháng, Thành phố Hà Nội")).toBe("ha noi");
    expect(cityOf("Phường 1, Tỉnh Lâm Đồng")).toBe("lam dong");
  });

  it("cosine of identical vectors is 1, of disjoint ones 0", () => {
    const v = tfidfVectors([item({ id: "a", title: "rock concert" }), item({ id: "b", title: "piano recital" })]);
    expect(cosine(v.get("a")!, v.get("a")!)).toBeCloseTo(1);
    expect(cosine(v.get("a")!, v.get("b")!)).toBe(0);
  });

  it("collaborative similarity is the cosine of the two fan sets, damped while few users overlap", () => {
    const fans = new Map([
      ["a", new Set(["u1", "u2", "u3", "u4"])],
      ["b", new Set(["u1", "u2"])],
      ["c", new Set(["u1", "u2", "u3"])],
    ]);
    expect(collabSimilarity(fans, "a", "b")).toBeCloseTo((2 / Math.sqrt(8)) * (2 / 3));
    expect(collabSimilarity(fans, "a", "c")).toBeCloseTo(3 / Math.sqrt(12));
    expect(collabSimilarity(fans, "a", "nobody")).toBe(0);
  });

  it("artist overlap is measured against the smaller lineup", () => {
    expect(artistOverlap(["x"], ["x", "y", "z"])).toBe(1);
    expect(artistOverlap(["x", "y"], ["y", "z"])).toBe(0.5);
    expect(artistOverlap([], ["x"])).toBe(0);
  });

  it("price similarity is log-scaled", () => {
    expect(priceSimilarity(300_000, 300_000)).toBe(1);
    expect(priceSimilarity(200_000, 300_000)).toBeGreaterThan(0.8);
    expect(priceSimilarity(200_000, 2_000_000)).toBe(0);
  });

  it("two free events match on price; free vs paid and unpriced don't", () => {
    expect(priceSimilarity(0, 0)).toBe(1);
    expect(priceSimilarity(0, 200_000)).toBe(0);
    expect(priceSimilarity(null, 200_000)).toBe(0);
  });
});

describe("recommend", () => {
  const anchor = item({ id: "anchor", title: "Đêm nhạc acoustic mùa thu", categorySlug: "am-nhac", city: "ha noi", minPrice: 250_000, artistIds: ["artist-hat"] });
  const candidates = [
    item({ id: "same-artist", title: "Hà Anh Tuấn live", categorySlug: "am-nhac", city: "ho chi minh", minPrice: 900_000, artistIds: ["artist-hat"] }),
    item({ id: "acoustic-hn", title: "Acoustic night Hà Nội", categorySlug: "am-nhac", city: "ha noi", minPrice: 300_000, organizerId: "org-y" }),
    item({ id: "football", title: "V.League All-Star", categorySlug: "the-thao", city: "ho chi minh", minPrice: 150_000, organizerId: "org-z" }),
  ];

  it("ranks content-similar events above unrelated ones and never returns the anchor", () => {
    const out = recommend(anchor, [anchor, ...candidates], new Map(), { limit: 3, now });
    expect(out.map((s) => s.id)).not.toContain("anchor");
    expect(out[out.length - 1].id).toBe("football");
  });

  it("lets co-favorites lift an otherwise unrelated event", () => {
    const fans = new Map([
      ["anchor", new Set(["u1", "u2", "u3"])],
      ["football", new Set(["u1", "u2", "u3"])],
    ]);
    const without = recommend(anchor, candidates, new Map(), { limit: 3, now }).find((s) => s.id === "football")!;
    const withFans = recommend(anchor, candidates, fans, { limit: 3, now }).find((s) => s.id === "football")!;
    expect(withFans.score).toBeGreaterThan(without.score + 0.1);
  });

  it("puts a shared artist first, even in another city at another price", () => {
    expect(recommend(anchor, candidates, new Map(), { limit: 3, now })[0].id).toBe("same-artist");
  });

  it("a same-category event beats an unrelated one that only shares city and price", () => {
    // The old ranking failed this: a Mahler concert in Hà Nội got a gardening workshop in Hà Nội first.
    const concert = item({ id: "concert", title: "Hòa nhạc giao hưởng Mahler", categorySlug: "am-nhac", city: "ha noi", minPrice: 500_000 });
    const workshop = item({ id: "workshop", title: "Workshop vườn rừng trong chậu", categorySlug: "hoi-thao", city: "ha noi", minPrice: 500_000, organizerId: "org-w" });
    const otherConcert = item({ id: "other-concert", title: "Đêm nhạc Trịnh", categorySlug: "am-nhac", city: "ho chi minh", minPrice: 1_500_000, organizerId: "org-c" });
    expect(recommend(concert, [workshop, otherConcert], new Map(), { limit: 2, now }).map((s) => s.id)).toEqual(["other-concert", "workshop"]);
  });

  it("spreads the list across organizers instead of filling it with one (MMR)", () => {
    const sameOrg = Array.from({ length: 5 }, (_, i) => item({ id: `big${i}`, title: `acoustic mùa thu đêm ${["mot", "hai", "bon", "sau", "tam"][i]}`, categorySlug: "am-nhac", organizerId: "big" }));
    const other = item({ id: "other", title: "nhạc jazz cuối tuần", categorySlug: "am-nhac", organizerId: "small" });
    const out = recommend(anchor, [...sameOrg, other], new Map(), { limit: 3, now });
    expect(out.map((s) => s.id)).toContain("other");
    // Pure relevance (λ = 1) would have taken three of the near-identical "big" shows.
    expect(recommend(anchor, [...sameOrg, other], new Map(), { limit: 3, now, lambda: 1 }).map((s) => s.id)).not.toContain("other");
  });

  it("drops duplicate listings of the same show, including the anchor's twin", () => {
    const twins = [
      item({ id: "twin-of-anchor", title: "Đêm nhạc Acoustic mùa thu", categorySlug: "am-nhac" }),
      item({ id: "dup1", title: "Countdown 2027", categorySlug: "am-nhac", organizerId: "a" }),
      item({ id: "dup2", title: "COUNTDOWN 2027!", categorySlug: "am-nhac", organizerId: "b" }),
    ];
    const ids = recommend(anchor, twins, new Map(), { limit: 5, now }).map((s) => s.id);
    expect(ids).not.toContain("twin-of-anchor");
    expect(ids.filter((id) => id.startsWith("dup"))).toHaveLength(1);
  });
});
