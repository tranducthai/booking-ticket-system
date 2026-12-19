import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchOrganizers } from "../../api/admin";
import { apiErrorMessage } from "../../api/client";
import { bookingApi } from "../../api/booking";
import { eventStatusLabel, eventsApi, organizerCanEdit } from "../../api/events";
import type { EventItem } from "../../api/types";
import { Badge } from "../../components/ui/Badge";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime, formatVnd } from "../../lib/format";
import { SeatMapDesigner } from "../../components/organizer/SeatMapDesigner";
import { ShowtimeManager } from "../../components/organizer/ShowtimeManager";
import { TicketTypeManager } from "../../components/organizer/TicketTypeManager";
import { ArtistLineupManager } from "../../components/organizer/ArtistLineupManager";
import { EventDetailsEditor } from "../../components/organizer/EventDetailsEditor";
import { EventLifecycleManager } from "../../components/organizer/EventLifecycleManager";
import { RevenueTrendChart } from "../../components/stats/RevenueTrendChart";
import { EventOverview } from "../../components/organizer/EventOverview";
import { EventTicketsPanel } from "../../components/organizer/EventTicketsPanel";
import { StatCard } from "../../components/stats/StatCard";
import { EventPromotionsPanel } from "../../components/admin/EventPromotionsPanel";
import { categorySupportsLineup } from "../../lib/categories";
import { check, rules } from "../../lib/validation";

/**
 * One event's management page. The admin console reuses it (`asAdmin`) for
 * any partner's event: same editors (details, ticket types / seat map,
 * lineup), plus who owns it, "publish now" instead of
 * "submit for approval", and admin cancel — minus the organizer-only pages.
 */
export function OrganizerEventDetailPage({ asAdmin = false }: { asAdmin?: boolean } = {}) {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const { data: event, isLoading } = useQuery({ queryKey: ["event", id], queryFn: () => eventsApi.getById(id) });
  const [error, setError] = useState<string | null>(null);
  const { data: organizers } = useQuery({ queryKey: ["admin", "organizers"], queryFn: fetchOrganizers, enabled: asAdmin });
  const owner = organizers?.find((o) => o.id === event?.organizerId);

  // Admin review of a pending event — same calls as the approval list (pages/admin/AdminEventsApprovalPage.tsx).
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const reviewed = (updated: EventItem) => {
    qc.setQueryData(["event", id], updated);
    void qc.invalidateQueries({ queryKey: ["admin"] });
    setRejecting(false);
    setReason("");
    setError(null);
  };
  const publicMutation = useMutation({
    mutationFn: (isPublic: boolean) => eventsApi.setPublic(id, isPublic),
    onSuccess: (updated) => {
      qc.setQueryData(["event", id], (old: unknown) => ({ ...(old as object), isPublic: updated.isPublic }));
      void qc.invalidateQueries({ queryKey: ["events"] });
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (err) => setError(apiErrorMessage(err, "Không thể đổi trạng thái công khai.")),
  });
  const approveMutation = useMutation({
    mutationFn: () => eventsApi.approve(id),
    onSuccess: reviewed,
    onError: (err) => setError(apiErrorMessage(err, "Không thể duyệt sự kiện.")),
  });
  // Never went through review (the admin's own event, or one they take over): approve and make public at once.
  const publishNowMutation = useMutation({
    mutationFn: () => eventsApi.publishNow(id),
    onSuccess: reviewed,
    onError: (err) => setError(apiErrorMessage(err, "Không thể công khai sự kiện.")),
  });
  const rejectMutation = useMutation({
    mutationFn: () => {
      check(rules.length(reason, "Lý do từ chối", 5, 2000));
      return eventsApi.reject(id, reason.trim());
    },
    onSuccess: reviewed,
    onError: (err) => setError(apiErrorMessage(err, "Không thể từ chối sự kiện.")),
  });

  const submitMutation = useMutation({
    mutationFn: () => eventsApi.submit(id),
    onSuccess: (updated) => qc.setQueryData(["event", id], updated),
    onError: (err) => setError(apiErrorMessage(err, "Không thể gửi duyệt.")),
  });

  const { data: stats } = useQuery({
    queryKey: ["orders", "stats", id],
    queryFn: () => bookingApi.stats({ eventId: id, days: 30 }),
    enabled: !!event && asAdmin,
  });

  if (isLoading || !event) return <PageSpinner />;
  // From submission on, an event is read-only for its organizer: every change (and publishing) is the admin's.
  const readOnly = !asAdmin && !organizerCanEdit(event);

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-ink-900">{event.title}</h2>
            <p className="mt-1 text-sm text-ink-500">
              {formatDateTime(event.startTime)} · {event.venueName}
            </p>
            {!readOnly && (
              <Link
                to={`${asAdmin ? "/admin" : "/organization"}/events/${event.id}/setup`}
                className="mt-2 inline-block text-sm font-semibold text-brand-600 hover:underline"
              >
                Thiết lập theo từng bước (thông tin, vé, cài đặt, thanh toán) →
              </Link>
            )}
            {asAdmin && (
              <p className="mt-1 text-sm text-ink-500">
                Ban tổ chức:{" "}
                <Link to={"/admin/events?partner=" + event.organizerId} className="font-semibold text-ink-800 hover:text-brand-600">
                  {owner?.fullName ?? event.organizerId}
                </Link>
                {owner && <span className="text-ink-400"> · {owner.email}</span>}
              </p>
            )}
          </div>
          <Badge
            tone={
              event.status === "PUBLISHED"
                ? "success"
                : event.status === "PENDING_APPROVAL"
                  ? "warning"
                  : event.status === "REJECTED"
                    ? "danger"
                    : "neutral"
            }
          >
            {eventStatusLabel(event)}
          </Badge>
        </div>

        {event.status === "REJECTED" && event.rejectedReason && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">Lý do từ chối: {event.rejectedReason}</p>
        )}
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        {asAdmin && ["DRAFT", "REJECTED", "PENDING_APPROVAL"].includes(event.status) &&
          (rejecting && event.status === "PENDING_APPROVAL" ? (
            <div className="mt-4 space-y-2">
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do từ chối..." className="input" />
              <div className="flex gap-2">
                <button onClick={() => rejectMutation.mutate()} disabled={!reason || rejectMutation.isPending} className="btn-danger">
                  Xác nhận từ chối
                </button>
                <button onClick={() => setRejecting(false)} className="btn-ghost">
                  Hủy
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex gap-2">
              {event.status === "PENDING_APPROVAL" ? (
                <button onClick={() => approveMutation.mutate()} disabled={approveMutation.isPending} className="btn-primary">
                  {approveMutation.isPending ? "Đang duyệt..." : "Duyệt"}
                </button>
              ) : (
                <button onClick={() => publishNowMutation.mutate()} disabled={publishNowMutation.isPending} className="btn-primary">
                  {publishNowMutation.isPending ? "Đang công khai..." : "Công khai"}
                </button>
              )}
              {event.status === "PENDING_APPROVAL" && (
                <button onClick={() => setRejecting(true)} className="btn-secondary">
                  Từ chối
                </button>
              )}
            </div>
          ))}

        {event.status === "PUBLISHED" && asAdmin && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink-50 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-ink-800">{event.isPublic ? "Đang công khai trên web" : "Nháp — chưa đăng bán"}</p>
              <p className="text-xs text-ink-500">
                {event.isPublic ? "Người mua thấy và mua được vé của sự kiện này." : "Sự kiện đã được duyệt nhưng chưa hiện trên web — công khai để người mua thấy và mua vé."}
              </p>
            </div>
            <button
              onClick={() => publicMutation.mutate(!event.isPublic)}
              disabled={publicMutation.isPending}
              className={event.isPublic ? "btn-secondary" : "btn-primary"}
            >
              {publicMutation.isPending ? "Đang lưu..." : event.isPublic ? "Ngừng công khai" : "Công khai"}
            </button>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {!asAdmin && (event.status === "DRAFT" || event.status === "REJECTED") && (
            <button onClick={() => submitMutation.mutate()} disabled={submitMutation.isPending} className="btn-primary">
              {submitMutation.isPending ? "Đang gửi..." : "Gửi duyệt sự kiện"}
            </button>
          )}
        </div>

      </div>

      {asAdmin && event.status !== "CANCELED" && <EventPromotionsPanel event={event} />}

      {/* Sales figures only mean something once the event has been on sale. */}
      {asAdmin && stats && (event.status === "PUBLISHED" || event.status === "CANCELED") && (
        <div className="card p-6">
          <h3 className="text-base font-bold text-ink-800">Doanh thu (30 ngày)</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <StatCard label="Doanh thu" value={formatVnd(stats.totalRevenue)} />
            <StatCard label="Giao dịch đã thanh toán" value={String(stats.totalOrders)} />
            <StatCard label="Vé đã bán" value={String(stats.totalTicketsSold)} />
          </div>
          <div className="mt-4">
            <RevenueTrendChart data={stats.dailyRevenue} />
          </div>
        </div>
      )}

      <EventOverview event={event} />

      <EventTicketsPanel event={event} showMoney={asAdmin} />

      {/* Admins don't cancel / reschedule from here — they only see a canceled event and answer an organizer's cancel request. */}
      {(event.status === "CANCELED" || event.cancelRequestedAt) && <EventLifecycleManager event={event} asAdmin={asAdmin} />}

      {/* Admins edit through the 4-step setup only (link above); organizers keep the inline editors too. */}
      {!readOnly && !asAdmin && (
        <>
      <EventDetailsEditor key={event.id} event={event} />

      {event.ticketMode === "GENERAL" ? (
        <>
          <ShowtimeManager event={event} />
          <TicketTypeManager event={event} />
        </>
      ) : event.ticketMode === "SEATMAP" ? (
        <SeatMapDesigner eventId={event.id} />
      ) : (
        <div className="card p-6 text-sm text-ink-600">Sự kiện vào cửa tự do — không có vé hay sơ đồ ghế để thiết lập.</div>
      )}


      {categorySupportsLineup(event.category?.slug) && (
        <ArtistLineupManager eventId={event.id} lineup={event.lineup ?? []} />
      )}
        </>
      )}
    </div>
  );
}
