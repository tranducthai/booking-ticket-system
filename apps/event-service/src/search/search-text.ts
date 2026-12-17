/**
 * Keyword helpers shared by the event and artist search. The database side (migration
 * 20261217150000_event_search) folds stored text with search_fold() = lower(unaccent(text));
 * foldSearch() does the same to what the user typed, so "ha noi", "Hà Nội" and "HÀ NỘI" all match.
 */
export function foldSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Words of a query after folding: letters and digits only, at most 8 (a search box, not a document). */
export function searchWords(text: string): string[] {
  return foldSearch(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 8);
}

/**
 * A to_tsquery('simple', …) string for search-as-you-type: every word must appear, the last one may be
 * unfinished ("hoa nh" → "hoa & nh:*"). Only [a-z0-9] reach it, so no tsquery syntax can be injected.
 * Null when the query has no word at all.
 */
export function prefixTsQuery(text: string): string | null {
  const words = searchWords(text);
  if (words.length === 0) return null;
  return words.map((w, i) => (i === words.length - 1 ? `${w}:*` : w)).join(" & ");
}

/**
 * Minimum pg_trgm word_similarity for a typo match. pg_trgm's default (0.6) misses one wrong letter in a
 * short word ("sondwave" → "SoundWave" is 0.58); 0.5 still keeps unrelated names out ("thanh lam" vs
 * "workshop lam nen thom" is 0.43).
 */
export const TYPO_SIMILARITY = 0.5;

/** Trigram (typo-tolerant) matching only helps from about 4 characters; below that it matches almost anything. */
export function useTrigram(text: string): boolean {
  return searchWords(text).join("").length >= 4;
}
