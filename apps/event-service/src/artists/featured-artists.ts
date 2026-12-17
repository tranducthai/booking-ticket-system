/**
 * Home page "Nghệ sĩ nổi bật": artists a buyer can go and see. First the verified artists with an upcoming show that
 * still has tickets, soonest show first; then the other verified artists, most followed first (ties: name).
 */
export interface FeaturedArtistInput {
  id: string;
  name: string;
  followers: number;
  /** Start of the artist's soonest public upcoming show that still has tickets; null = none. */
  nextShowAt: Date | null;
}

export function rankFeaturedArtists<T extends FeaturedArtistInput>(artists: T[], limit: number): T[] {
  const withShow = artists.filter((a) => a.nextShowAt).sort((a, b) => a.nextShowAt!.getTime() - b.nextShowAt!.getTime());
  const rest = artists.filter((a) => !a.nextShowAt).sort((a, b) => b.followers - a.followers || a.name.localeCompare(b.name, "vi"));
  return [...withShow, ...rest].slice(0, limit);
}
