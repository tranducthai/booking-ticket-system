import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { promotionsApi } from "../../api/promotions";
import type { AdminPromotion } from "../../api/types";
import { PromoBadge } from "../../components/events/PromoBadge";
import { Badge } from "../../components/ui/Badge";
import { formatDateTime } from "../../lib/format";
import { promotionStatus } from "../../lib/promotions";

/**
 * Overview of every promotion across events. Promotions are created and edited on each event's
 * admin page (EventPromotionsPanel); here an admin can see them all, switch one off or delete it.
 */
export function AdminPromotionsPage() {
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const { data: promotions, isLoading } = useQuery({ queryKey: ["admin-promotions"], queryFn: () => promotionsApi.list() });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin-promotions"] });
  const toggle = useMutation({ mutationFn: (p: AdminPromotion) => promotionsApi.update(p.id, { isActive: !p.isActive }), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: (id: string) => promotionsApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(null);
      refresh();
    },
  });
  const now = Date.now();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-ink-800">Khuyến mãi</h2>
        <p className="mt-1 text-sm text-ink-500">
          Tất cả khuyến mãi trên các sự kiện. Để tạo hoặc sửa, mở trang sự kiện trong{" "}
          <Link to="/admin/events" className="font-semibold text-brand-600 hover:underline">
            Tất cả sự kiện
          </Link>
          .
        </p>
      </div>

      <section className="card p-6">
        {isLoading ? (
          <p className="text-sm text-ink-500">Đang tải…</p>
        ) : !promotions?.length ? (
          <p className="text-sm text-ink-500">Chưa có khuyến mãi nào. Mở một sự kiện và bấm "Tạo khuyến mãi".</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {promotions.map((p) => {
              const status = promotionStatus(p, now);
              const scope = p.ticketType ? `Hạng vé ${p.ticketType.name}` : p.seatZone ? `Khu vực ${p.seatZone.name}` : "Cả sự kiện";
              const period =
                p.startsAt || p.endsAt
                  ? `${p.startsAt ? formatDateTime(p.startsAt) : "Ngay"} → ${p.endsAt ? formatDateTime(p.endsAt) : "không giới hạn"}`
                  : "Không giới hạn thời gian";
              return (
                <li key={p.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <PromoBadge badge={{ discountType: p.discountType, value: Number(p.value) }} className="min-w-[3.25rem] justify-center self-start px-2 py-1 text-xs sm:self-center" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">{p.name}</p>
                    <p className="mt-0.5 truncate text-sm text-ink-500">
                      <Link to={`/admin/events/${p.eventId}#khuyen-mai`} className="font-medium text-ink-700 hover:text-brand-600">
                        {p.event.title}
                      </Link>{" "}
                      · {scope}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">{period}</p>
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
                        <Link to={`/admin/events/${p.eventId}#khuyen-mai`} className="btn-ghost px-3 py-1.5 text-sm">
                          Sửa
                        </Link>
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
      </section>
    </div>
  );
}
