/** What minPrice() reads: an event's tiers and seat-map zones (include `ticketTypes: { select: { price, isHidden } }` and `seatMap: { select: { zones: { select: { price } } } }`). */
export const MIN_PRICE_INCLUDE = {
  ticketTypes: { select: { price: true, isHidden: true } },
  seatMap: { select: { zones: { select: { price: true } } } },
} as const;

type Priced = {
  ticketTypes: Array<{ price: unknown; isHidden: boolean }>;
  seatMap: { zones: Array<{ price: unknown }> } | null;
};

/** Lowest price a buyer can pay: visible ticket tiers, or seat-map zones. null = nothing priced (free / not set up yet). */
export function minPrice(e: Priced): number | null {
  const prices = [...e.ticketTypes.filter((t) => !t.isHidden).map((t) => Number(t.price)), ...(e.seatMap?.zones.map((z) => Number(z.price)) ?? [])].filter((p) => p > 0);
  return prices.length ? Math.min(...prices) : null;
}
