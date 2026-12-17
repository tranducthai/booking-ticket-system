import { foldSearch, prefixTsQuery, searchWords, useTrigram } from "./search-text";

describe("search text helpers", () => {
  it("folds Vietnamese accents, đ and case", () => {
    expect(foldSearch("  Hà Nội   ĐÊM nhạc ")).toBe("ha noi dem nhac");
    expect(foldSearch("Hà Anh Tuấn")).toBe(foldSearch("ha anh tuan"));
  });

  it("keeps only letters and digits, at most 8 words", () => {
    expect(searchWords("Rock & Roll 2026!!")).toEqual(["rock", "roll", "2026"]);
    expect(searchWords("a b c d e f g h i j")).toHaveLength(8);
  });

  it("builds a prefix query on the last word, with no room for tsquery syntax", () => {
    expect(prefixTsQuery("Hòa nh")).toBe("hoa & nh:*");
    expect(prefixTsQuery("x' | !y:* & (z)")).toBe("x & y & z:*");
    expect(prefixTsQuery("  !!  ")).toBeNull();
  });

  it("turns typo tolerance on from 4 characters", () => {
    expect(useTrigram("ha")).toBe(false);
    expect(useTrigram("marathom")).toBe(true);
  });
});
