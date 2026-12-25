import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { promotionsApi } from "../../api/promotions";
import { PromoBadge } from "../../components/events/PromoBadge";
import { Badge } from "../../components/ui/Badge";
import { formatDateTime } from "../../lib/format";
import { promotionStatus } from "../../lib/promotions";

/**
 * Overview of every promotion across events, read-only. Promotions are created, edited, switched off
 * and deleted on each event's admin page (EventPromotionsPanel) — the event title links there.
 */
export function AdminPromotionsPage() {
  const { data: promotions, isLoading } = useQuery({ queryKey: ["admin-promotions"], queryFn: () => promotionsApi.list() });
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

      {isLoading ? (
        <p className="text-sm text-ink-500">Đang tải…</p>
      ) : !promotions?.length ? (
        <p className="card p-6 text-sm text-ink-500">Chưa có khuyến mãi nào. Mở một sự kiện và bấm "Tạo khuyến mãi".</p>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Giảm</th>
                <th>Tên khuyến mãi</th>
                <th>Sự kiện</th>
                <th>Áp dụng cho</th>
                <th>Thời gian</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((p) => {
                const status = promotionStatus(p, now);
                const scope = p.ticketType ? `Hạng vé ${p.ticketType.name}` : p.seatZone ? `Khu vực ${p.seatZone.name}` : "Cả sự kiện";
                return (
                  <tr key={p.id}>
                    <td>
                      <PromoBadge badge={{ discountType: p.discountType, value: Number(p.value) }} className="min-w-[3.25rem] justify-center px-2 py-1 text-xs" />
                    </td>
                    <td className="font-semibold text-ink-900">{p.name}</td>
                    <td>
                      <Link to={`/admin/events/${p.eventId}#khuyen-mai`} className="font-medium text-ink-700 hover:text-brand-600">
                        {p.event.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-ink-600">{scope}</td>
                    <td className="whitespace-nowrap text-ink-500">
                      {p.startsAt || p.endsAt ? (
                        <>
                          <span className="block">Từ {p.startsAt ? formatDateTime(p.startsAt) : "ngay khi tạo"}</span>
                          <span className="block">Đến {p.endsAt ? formatDateTime(p.endsAt) : "không giới hạn"}</span>
                        </>
                      ) : (
                        "Không giới hạn"
                      )}
                    </td>
                    <td>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
