import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { promotionsApi } from "../../api/promotions";
import type { AdminPromotion, EventItem, PublicPromotion } from "../../api/types";
import { formatDateTime, formatVnd } from "../../lib/format";
import { promoPrice, promotionStatus } from "../../lib/promotions";
import { PromoBadge } from "../events/PromoBadge";
import { Badge } from "../ui/Badge";
import { PromotionForm } from "./PromotionForm";

/**
 * Admin event page: where an event's promotions are created, edited, switched off and deleted,
 * with each one's status and what buyers pay per tier / zone right now (the best promotion wins).
 */
export function EventPromotionsPanel({ event }: { event: EventItem }) {
  const qc = useQueryClient();
  const { data: promotions } = useQuery({ queryKey: ["admin-promotions", event.id], queryFn: () => promotionsApi.list(event.id) });
  // null = form closed, "new" = creating, otherwise the promotion being edited.
  const [formFor, setFormFor] = useState<AdminPromotion | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // "Sửa" on the promotions overview links to …/events/:id#khuyen-mai — bring this card into view.
  const { hash } = useLocation();
  const cardRef = useRef<HTMLDivElement>(null);
  const loaded = !!promotions;
  useEffect(() => {
    if (hash === "#khuyen-mai" && loaded) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, loaded]);
  const now = Date.now();
  const isPublic = event.status === "PUBLISHED" && !!event.isPublic;

  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin-promotions"] });
  const toggle = useMutation({ mutationFn: (p: AdminPromotion) => promotionsApi.update(p.id, { isActive: !p.isActive }), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: (id: string) => promotionsApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(null);
      setNotice("Đã xóa khuyến mãi.");
      refresh();
    },
  });

  const isSeatMap = event.ticketMode === "SEATMAP";
  const { data: layout } = useQuery({ queryKey: ["seat-map-layout", event.id], queryFn: () => eventsApi.seatMap.getLayout(event.id), enabled: isSeatMap });
  // Only promotions taking money off right now count toward what buyers pay.
  const inForce: PublicPromotion[] = (promotions ?? [])
    .filter((p) => promotionStatus(p, now).tone === "success")
    .map((p) => ({ id: p.id, name: p.name, ticketTypeId: p.ticketTypeId, seatZoneId: p.seatZoneId, discountType: p.discountType, value: Number(p.value), endsAt: p.endsAt }));
  const priced = isSeatMap
    ? (layout?.zones ?? []).map((z) => ({ key: z.id, name: z.name, price: Number(z.price), target: { seatZoneId: z.id, ticketTypeId: z.ticketTypeId } }))
    : (event.ticketTypes ?? []).map((t) => ({ key: t.id, name: t.name, price: Number(t.price), target: { ticketTypeId: t.id, seatZoneId: t.seatZoneId } }));

  return (
    <div id="khuyen-mai" ref={cardRef} className="card scroll-mt-24 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-ink-800">Khuyến mãi</h3>
          <p className="mt-1 text-sm text-ink-500">Giảm giá tự động cho người mua, không cần nhập mã — chỉ có hiệu lực khi sự kiện đang công khai.</p>
        </div>
        {formFor === null && (
          <button
            type="button"
            className="btn-secondary shrink-0 px-3 py-1.5 text-sm"
            onClick={() => {
              setNotice(null);
              setFormFor("new");
            }}
          >
            + Tạo khuyến mãi
          </button>
        )}
      </div>

      {!isPublic && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Sự kiện chưa công khai — khuyến mãi được lưu nhưng chỉ giảm giá khi sự kiện được công khai.
        </p>
      )}
      {notice && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}

      {formFor !== null && (
        <div className="mt-4">
          <PromotionForm
            key={formFor === "new" ? "new" : formFor.id}
            event={event}
            editing={formFor === "new" ? null : formFor}
            onDone={(message) => {
              setFormFor(null);
              setNotice(message);
            }}
          />
        </div>
      )}

      {!promotions ? null : promotions.length === 0 ? (
        formFor === null && <p className="mt-4 text-sm text-ink-500">Sự kiện chưa có khuyến mãi nào.</p>
      ) : (
        <ul className="mt-4 divide-y divide-ink-100">
          {promotions.map((p) => {
            const status = promotionStatus(p, now);
            const scope = p.ticketType ? `Hạng vé ${p.ticketType.name}` : p.seatZone ? `Khu vực ${p.seatZone.name}` : "Cả sự kiện";
            return (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <PromoBadge badge={{ discountType: p.discountType, value: Number(p.value) }} className="min-w-[3.25rem] justify-center px-2 py-1 text-xs" />
                    <span className="font-semibold text-ink-900">{p.name}</span>
                    <span className="text-sm text-ink-500">· {scope}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-400">
                    {p.startsAt ? formatDateTime(p.startsAt) : "Ngay"} → {p.endsAt ? formatDateTime(p.endsAt) : "không giới hạn"}
                  </p>
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
                <div className="flex shrink-0 gap-1">
                  {confirmDelete === p.id ? (
                    <>
                      <button type="button" className="btn-danger px-3 py-1.5 text-sm" disabled={remove.isPending} onClick={() => remove.mutate(p.id)}>
                        Xóa
                      </button>
                      <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setConfirmDelete(null)}>
                        Giữ lại
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-ghost px-3 py-1.5 text-sm"
                        onClick={() => {
                          setNotice(null);
                          setFormFor(p);
                        }}
                      >
                        Sửa
                      </button>
                      <button type="button" className="btn-ghost px-3 py-1.5 text-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(p)}>
                        {p.isActive ? "Tắt" : "Bật"}
                      </button>
                      <button type="button" className="btn-ghost px-3 py-1.5 text-sm text-red-600" onClick={() => setConfirmDelete(p.id)}>
                        Xóa
                      </button>
                    </>
                  )}
                </div>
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
