import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { bookingApi, ORDER_STATUS_LABEL } from "../api/booking";
import { eventsApi } from "../api/events";
import { OrderTickets } from "../components/tickets/OrderTickets";
import { Badge } from "../components/ui/Badge";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDateTime, formatVnd } from "../lib/format";
import { orderItemLabel } from "../lib/orderTickets";
import { useOrderSeatLayout } from "../hooks/useOrderSeatLayout";
import { tr } from "../i18n";

export function OrderDetailPage() {
  const { id = "" } = useParams();
  const { data: order, isLoading } = useQuery({ queryKey: ["order", id], queryFn: () => bookingApi.getOrder(id) });
  const { data: event } = useQuery({
    queryKey: ["event", order?.eventId],
    queryFn: () => eventsApi.getById(order!.eventId!),
    enabled: !!order?.eventId,
  });

  const layout = useOrderSeatLayout(order);

  if (isLoading || !order) return <PageSpinner />;
  const hasTickets = order.kind !== "MEMBERSHIP" && (order.status === "TICKET_ISSUED" || order.status === "PAID" || order.status === "CANCELED");

  return (
    <div className="container-page max-w-3xl py-10">
      <Link to="/my-tickets" className="text-sm font-semibold text-ink-500 hover:text-ink-700">
        {tr("← Vé của tôi")}
      </Link>
      <div className="mt-3 flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl">
          {event ? (
            <Link to={`/events/${event.id}`} className="hover:text-brand-600 hover:underline">
              {event.title}
            </Link>
          ) : (
            (order.itemLabel ?? tr("Chi tiết giao dịch"))
          )}
        </h1>
        <Badge tone={order.status === "PAID" || order.status === "TICKET_ISSUED" ? "success" : "neutral"}>
          {tr(ORDER_STATUS_LABEL[order.status])}
        </Badge>
      </div>
      {event && <p className="mt-1 text-sm text-ink-600">{event.venueName}</p>}
      <p className="mt-1 text-sm text-ink-500">{tr("Đặt lúc")}{" "}{formatDateTime(order.createdAt)}</p>

      <div className="card mt-6 p-6">
        {order.kind === "MEMBERSHIP" && (
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-ink-100 pb-4">
            <div>
              <p className="font-bold text-ink-900">{order.itemLabel ?? tr("Thẻ thành viên")}</p>
              <p className="text-sm text-ink-500">{tr("Thẻ thành viên nghệ sĩ")}</p>
            </div>
            <Link to="/memberships" className="text-sm font-semibold text-brand-600 hover:underline">
              {tr("Xem thẻ →")}
            </Link>
          </div>
        )}
        <div className="space-y-2 text-sm">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between">
              <span className={item.refundedAt || item.canceledAt ? "text-ink-400 line-through" : "text-ink-600"}>
                {orderItemLabel(item, event, layout)}
                {item.quantity > 1 && tr(" × {{quantity}}", { quantity: item.quantity })}
                {(item.refundedAt || item.canceledAt) && <span className="ml-2 text-xs no-underline">{tr("(đã hủy)")}</span>}
              </span>
              <span className="font-semibold">{formatVnd(Number(item.price) * item.quantity)}</span>
            </div>
          ))}
        </div>
        {Number(order.discountAmount ?? 0) > 0 && (
          <div className="mt-3 flex justify-between gap-3 text-sm text-[#C2361E]">
            <span>{order.discountCode ? tr("Khuyến mãi: {{v0}}", { v0: order.discountCode }) : tr("Khuyến mãi")}</span>
            <span className="shrink-0 font-semibold">−{formatVnd(order.discountAmount)}</span>
          </div>
        )}
        {Number(order.memberDiscountAmount ?? 0) > 0 && (
          <div className="mt-3 flex justify-between text-sm text-emerald-700">
            <span>{tr("Ưu đãi thẻ thành viên")}</span>
            <span className="font-semibold">−{formatVnd(order.memberDiscountAmount!)}</span>
          </div>
        )}
        <div className="mt-4 flex justify-between border-t border-ink-100 pt-4 text-base font-extrabold">
          <span>{tr("Tổng cộng")}</span>
          <span className="text-brand-600">{formatVnd(order.totalAmount)}</span>
        </div>
      </div>

      {hasTickets && <OrderTickets order={order} event={event} />}

    </div>
  );
}
