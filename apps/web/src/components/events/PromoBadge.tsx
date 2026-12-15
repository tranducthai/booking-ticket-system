import clsx from "clsx";
import type { PromotionBadge, PublicPromotion } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { badgeLabel, promoPrice } from "../../lib/promotions";
import { tr } from "../../i18n";

/** The sale tag — "-20%" / "-50K" — on event cards, tiers and seat-map zones. */
export function PromoBadge({ badge, className }: { badge: PromotionBadge; className?: string }) {
  return (
    <span
      className={clsx("inline-flex items-center rounded-md bg-[#E8462A] px-1.5 py-0.5 text-[11px] font-extrabold leading-none tabular-nums text-white", className)}
      aria-label={tr("Giảm {{v0}}", { v0: badgeLabel(badge).slice(1) })}
    >
      {badgeLabel(badge)}
    </span>
  );
}

/**
 * A ticket price with the promotion in force: the old price struck through, the new one, and the tag.
 * Without a promotion it is just the price. `className` styles the price the buyer pays.
 */
export function PromoPrice({
  price,
  target,
  promotions,
  className,
  compact = false,
}: {
  price: number | string;
  target: { ticketTypeId?: string | null; seatZoneId?: string | null };
  promotions?: PublicPromotion[];
  className?: string;
  /** One line (seat-map legend); default stacks the old price above the new one. */
  compact?: boolean;
}) {
  const list = Number(price);
  const promo = promoPrice(promotions, target, list);
  if (!promo) return <span className={className}>{list === 0 ? tr("Miễn phí") : formatVnd(list)}</span>;
  return (
    <span className={clsx("inline-flex items-center gap-1.5", compact ? "flex-row" : "flex-col items-end gap-0.5")}>
      <span className="inline-flex items-center gap-1.5">
        <PromoBadge badge={promo.badge} />
        <s className="text-xs font-medium text-ink-400">{formatVnd(list)}</s>
      </span>
      <span className={className}>{promo.price === 0 ? tr("Miễn phí") : formatVnd(promo.price)}</span>
    </span>
  );
}
