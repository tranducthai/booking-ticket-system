import { richTextToPlain } from "../common/rich-text-sanitizer";
/**
 * "Có thể bạn cũng thích" — a small hybrid recommender, pure functions only
 * (no DB, no I/O) so the ranking is unit-testable. RecommendationsService
 * feeds it the candidate events and the co-interest matrix.
 *
 * Structured signals carry the ranking; text and context only order events
 * that are already related (the way Meetup's topic-match and Ticketmaster's
 * artist-follow recommendations work):
 *
 *   score = 0.30 · artist    share of the smaller lineup that both events have (by artist id)
 *         + 0.25 · category  same category
 *         + 0.15 · text      TF-IDF cosine over title + description (no numbers/years)
 *         + 0.15 · collab    item-item cosine over who favorited what, damped while few users overlap
 *         + 0.08 · city
 *         + 0.04 · price     1 - |log10 price ratio|; two free events match
 *         + 0.03 · soonness  sooner upcoming shows first
 *
 * Category and artist used to be extra terms inside the TF-IDF bag; a long
 * description drowned them (≈1% of the vector), so city + price decided the
 * list. Then a Maximal Marginal Relevance pass picks the final list so it
 * doesn't fill up with one organizer or several nights of the same show.
 */

export interface RecItem {
  id: string;
  title: string;
  description: string | null;
  categorySlug: string | null;
  organizerId: string;
  artistIds: string[];
  city: string | null;
  /** Lowest visible price; 0 = free; null = nothing priced yet. */
  minPrice: number | null;
  startTime: Date;
}

export const WEIGHTS = { artist: 0.3, category: 0.25, text: 0.15, collab: 0.15, city: 0.08, price: 0.04, soon: 0.03 } as const;

/** MMR trade-off: 1 = pure relevance, 0 = pure diversity. */
export const MMR_LAMBDA = 0.85;

/** Co-fans needed before the collaborative signal counts in full (fewer = damped, so 1 shared user isn't "people who liked this"). */
const COLLAB_FULL_AT = 3;

const STOPWORDS = new Set(
  (
    "va cua cho voi cac nhung mot la co khong duoc trong tai tu den the nay do khi se da dang ve ra vao len theo " +
    "nguoi nam ngay thang gio chung toi se cung rat hon nhat moi tat ca hay hoac neu thi ma nen boi " +
    "the and of to in a an for with on at by from is are be this that live show"
  ).split(" "),
);

/** Lowercase, strip Vietnamese diacritics (đ -> d), drop markdown/punctuation, split, remove stopwords, 1-char tokens and pure numbers (years, dates, prices). */
export function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
}

/** "1 Tràng Tiền, Hoàn Kiếm, Hà Nội" -> "ha noi" (last address segment, normalized); also folds TP.HCM spellings and the "Thành phố"/"Tỉnh" prefix. */
export function cityOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const last = address.split(",").pop()!.trim();
  const norm = tokenize(last).join(" ");
  if (/^(tp )?(hcm|ho chi minh|sai gon|saigon)/.test(norm) || norm.includes("ho chi minh")) return "ho chi minh";
  return norm.replace(/^(thanh pho|tinh|tp) /, "") || null;
}

type Vector = Map<string, number>;

/** Title words count double: a title is short and says what the show is; a description is long and full of logistics. */
function termCounts(item: RecItem): Vector {
  const v: Vector = new Map();
  const add = (term: string, w: number) => v.set(term, (v.get(term) ?? 0) + w);
  for (const t of tokenize(item.title)) add(t, 2);
  for (const t of tokenize(richTextToPlain(item.description))) add(t, 1);
  return v;
}

/** TF-IDF vectors (title + description) for every item; IDF is computed over this same corpus (the candidate pool + the anchor). */
export function tfidfVectors(items: RecItem[]): Map<string, Vector> {
  const counts = new Map(items.map((it) => [it.id, termCounts(it)]));
  const df = new Map<string, number>();
  for (const v of counts.values()) for (const term of v.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  const n = items.length;
  const out = new Map<string, Vector>();
  for (const [id, v] of counts) {
    const w: Vector = new Map();
    for (const [term, tf] of v) w.set(term, (1 + Math.log(tf)) * Math.log(1 + n / (df.get(term) ?? 1)));
    out.set(id, w);
  }
  return out;
}

export function cosine(a: Vector, b: Vector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, x] of a) {
    na += x * x;
    const y = b.get(k);
    if (y !== undefined) dot += x * y;
  }
  for (const y of b.values()) nb += y * y;
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** Shared artists over the smaller lineup: one shared headliner between a solo show and a festival still counts fully. */
export function artistOverlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(a);
  const shared = new Set(b.filter((id) => set.has(id))).size;
  return shared / Math.min(new Set(a).size, new Set(b).size);
}

/**
 * Item-item collaborative signal: cosine between the two events' sets of
 * users = |A ∩ B| / sqrt(|A|·|B|), damped by |A ∩ B| / COLLAB_FULL_AT until
 * enough users overlap. 0 when either has no fans.
 */
export function collabSimilarity(fansByEvent: Map<string, Set<string>>, a: string, b: string): number {
  const fa = fansByEvent.get(a);
  const fb = fansByEvent.get(b);
  if (!fa?.size || !fb?.size) return 0;
  let both = 0;
  for (const u of fa) if (fb.has(u)) both++;
  return (both / Math.sqrt(fa.size * fb.size)) * Math.min(1, both / COLLAB_FULL_AT);
}

/** 1 for equal prices, falling to 0 at a 10x difference (log scale — 200k vs 300k is close, 200k vs 2M is not). Two free events match; free vs paid doesn't; unpriced is unknown (0). */
export function priceSimilarity(a: number | null, b: number | null): number {
  if (a === null || b === null) return 0;
  if (a === 0 || b === 0) return a === b ? 1 : 0;
  return Math.max(0, 1 - Math.abs(Math.log10(a / b)));
}

/** 1 for a show today, decaying to ~0 three months out. */
export function soonness(start: Date, now: Date): number {
  const days = (start.getTime() - now.getTime()) / 86_400_000;
  return days < 0 ? 0 : Math.exp(-days / 30);
}

export interface Parts {
  artist: number;
  category: number;
  text: number;
  collab: number;
  city: number;
  price: number;
  soon: number;
}

export interface Scored {
  id: string;
  score: number;
  parts: Parts;
}

export function recommend(
  anchor: RecItem,
  candidates: RecItem[],
  fansByEvent: Map<string, Set<string>>,
  opts: { limit: number; now?: Date; lambda?: number },
): Scored[] {
  const now = opts.now ?? new Date();
  const lambda = opts.lambda ?? MMR_LAMBDA;
  const pool = candidates.filter((c) => c.id !== anchor.id);
  const vectors = tfidfVectors([anchor, ...pool]);
  const av = vectors.get(anchor.id)!;

  const scored: Scored[] = pool.map((c) => {
    const parts: Parts = {
      artist: artistOverlap(anchor.artistIds, c.artistIds),
      category: anchor.categorySlug && anchor.categorySlug === c.categorySlug ? 1 : 0,
      text: cosine(av, vectors.get(c.id)!),
      collab: collabSimilarity(fansByEvent, anchor.id, c.id),
      city: anchor.city && anchor.city === c.city ? 1 : 0,
      price: priceSimilarity(anchor.minPrice, c.minPrice),
      soon: soonness(c.startTime, now),
    };
    const score = (Object.keys(WEIGHTS) as (keyof Parts)[]).reduce((sum, k) => sum + WEIGHTS[k] * parts[k], 0);
    return { id: c.id, score, parts };
  });
  scored.sort((x, y) => y.score - x.score);

  // The same show listed twice (or the anchor's own twin) is never a useful suggestion.
  const titleKey = (t: string) => tokenize(t).join(" ");
  const byId = new Map(pool.map((c) => [c.id, c]));
  const seenTitles = new Set([titleKey(anchor.title)]);
  const unique: Scored[] = [];
  for (const s of scored) {
    const key = titleKey(byId.get(s.id)!.title);
    if (key && seenTitles.has(key)) continue;
    seenTitles.add(key);
    unique.push(s);
  }

  // Maximal Marginal Relevance: each slot takes the event with the best
  // λ·relevance − (1−λ)·(closest similarity to what's already picked),
  // where two candidates are "close" if they share an organizer and/or their texts overlap.
  const closeness = (a: RecItem, b: RecItem) => 0.3 * (a.organizerId === b.organizerId ? 1 : 0) + 0.7 * cosine(vectors.get(a.id)!, vectors.get(b.id)!);
  const picked: Scored[] = [];
  const remaining = unique.slice(0, Math.max(opts.limit * 5, 40)); // only the head of the ranking can make the list
  while (picked.length < opts.limit && remaining.length > 0) {
    let best = 0;
    let bestValue = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const c = byId.get(remaining[i].id)!;
      const redundancy = picked.reduce((m, p) => Math.max(m, closeness(c, byId.get(p.id)!)), 0);
      const value = lambda * remaining[i].score - (1 - lambda) * redundancy;
      if (value > bestValue) {
        bestValue = value;
        best = i;
      }
    }
    picked.push(remaining.splice(best, 1)[0]);
  }
  return picked;
}
