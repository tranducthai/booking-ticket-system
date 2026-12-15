import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { promotionsApi } from "../../api/promotions";
import type { EventItem, PublicPromotion } from "../../api/types";
import { formatDateTime, formatVnd } from "../../lib/format";
import { promoPrice } from "../../lib/promotions";
import { eventsApi } from "../../api/events";
import { statusOf } from "../../pages/admin/AdminPromotionsPage";
import { PromoBadge } from "../events/PromoBadge";
import { Badge } from "../ui/Badge";

/** Admin event page: this event's promotions, whether each is taking money off now, and what a ticket costs after it. */
export function EventPromotionsPanel({ event }: { event: EventItem }) {
  const { data: promotions } = useQuery({ queryKey: ["admin-promotions", event.id], queryFn: () => promotionsApi.list(event.id) });
  const now = Date.now();
  const isSeatMap = event.ticketMode === "SEATMAP";
  const { data: layout } = useQuery({ queryKey: ["seat-map-layout", event.id], queryFn: () => eventsApi.seatMap.getLayout(event.id), enabled: isSeatMap });
  // Only promotions taking money off right now count toward what buyers pay.
  const inForce: PublicPromotion[] = (promotions ?? [])
    .filter((p) => statusOf(p, now).tone === "success")
    .map((p) => ({ id: p.id, name: p.name, ticketTypeId: p.ticketTypeId, seatZoneId: p.seatZoneId, discountType: p.discountType, value: Number(p.value), endsAt: p.endsAt }));
  const priced = isSeatMap
    ? (layout?.zones ?? []).map((z) => ({ key: z.id, name: z.name, price: Number(z.price), target: { seatZoneId: z.id, ticketTypeId: z.ticketTypeId } }))
    : (event.ticketTypes ?? []).map((t) => ({ key: t.id, name: t.name, price: Number(t.price), target: { ticketTypeId: t.id, seatZoneId: t.seatZoneId } }));

  return (
    <div className="card p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-ink-800">Khuyến mãi</h3>
          <p className="mt-1 text-sm text-ink-500">Giảm giá tự động cho người mua — chỉ có hiệu lực khi sự kiện đang công khai.</p>
        </div>
        <Link to={`/admin/promotions?event=${event.id}`} className="btn-secondary shrink-0 px-3 py-1.5 text-sm">
          + Tạo khuyến mãi
        </Link>
      </div>

      {!promotions ? null : promotions.length === 0 ? (
        <p className="mt-4 text-sm text-ink-500">Sự kiện chưa có khuyến mãi nào.</p>
      ) : (
        <ul className="mt-4 divide-y divide-ink-100">
          {promotions.map((p) => {
            const status = statusOf(p, now);
            const scope = p.ticketType ? `Hạng vé ${p.ticketType.name}` : p.seatZone ? `Khu vực ${p.seatZone.name}` : "Cả sự kiện";
            return (
              <li key={p.id} className="py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <PromoBadge badge={{ discountType: p.discountType, value: Number(p.value) }} className="min-w-[3.25rem] justify-center px-2 py-1 text-xs" />
                  <span className="font-semibold text-ink-900">{p.name}</span>
                  <span className="text-sm text-ink-500">· {scope}</span>
                  <span className="ml-auto">
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-400">
                  {p.startsAt ? formatDateTime(p.startsAt) : "Ngay"} → {p.endsAt ? formatDateTime(p.endsAt) : "không giới hạn"}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {inForce.length > 0 && priced.length > 0 && (
        <div className="mt-4 border-t border-ink-100 pt-4">
          <h4 className="text-sm font-bold text-ink-800">Giá người mua đang trả</h4>
          <p className="mt-0.5 text-xs text-ink-400">Nhiều khuyến mãi cùng áp cho một vé thì người mua được mức giảm lớn nhất.</p>
          <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {priced.map((t) => {
              const promo = promoPrice(inForce, t.target, t.price);
              return (
                <li key={t.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate text-ink-600">{t.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {promo && <PromoBadge badge={promo.badge} />}
                    {promo && <s className="text-xs text-ink-400">{formatVnd(t.price)}</s>}
                    <span className="font-semibold text-ink-900">{formatVnd(promo ? promo.price : t.price)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
