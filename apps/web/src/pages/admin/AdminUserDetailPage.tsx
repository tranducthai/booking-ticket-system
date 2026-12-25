import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ACTIVITY_SOURCES } from "../../api/activity";
import { adminApi } from "../../api/admin";
import { artistsApi } from "../../api/artists";
import { bookingApi, ORDER_STATUS_LABEL } from "../../api/booking";
import { eventsApi, EVENT_STATUS_LABEL } from "../../api/events";
import { refundsApi, type RefundRequestStatus } from "../../api/refunds";
import type { OrderStatus, Role, User } from "../../api/types";
import { ActivityFeed } from "../../components/activity/ActivityFeed";
import { StatCard } from "../../components/stats/StatCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { Pagination } from "../../components/ui/Pagination";
import { PageSpinner, Spinner } from "../../components/ui/Spinner";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDate, formatDateTime, formatVnd } from "../../lib/format";

const ROLE_LABEL: Record<Role, string> = { CUSTOMER: "Khách hàng", ORGANIZER: "Ban tổ chức", ADMIN: "Quản trị", CHECKER: "Người soát vé" };
const GENDER_LABEL: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
const NUM = new Intl.NumberFormat("vi-VN");

type Tab = "info" | "orders" | "refunds" | "memberships" | "events" | "artists" | "revenue" | "checkins" | "activity";
const TABS: Record<Role, Array<{ value: Tab; label: string }>> = {
  CUSTOMER: [
    { value: "info", label: "Thông tin" },
    { value: "orders", label: "Giao dịch" },
    { value: "refunds", label: "Yêu cầu hủy vé" },
    { value: "memberships", label: "Thẻ hội viên" },
    { value: "activity", label: "Hoạt động" },
  ],
  ORGANIZER: [
    { value: "info", label: "Thông tin" },
    { value: "events", label: "Sự kiện" },
    { value: "artists", label: "Nghệ sĩ" },
    { value: "revenue", label: "Doanh thu" },
    { value: "activity", label: "Hoạt động" },
  ],
  CHECKER: [
    { value: "info", label: "Thông tin" },
    { value: "checkins", label: "Lịch sử soát vé" },
    { value: "activity", label: "Hoạt động" },
  ],
  ADMIN: [
    { value: "info", label: "Thông tin" },
    { value: "activity", label: "Hoạt động" },
  ],
};

/** /admin/users/:id — one account: profile, then what matters for its role (orders, events, check-ins…) and its activity log. */
export function AdminUserDetailPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("info");
  const { data: user, isLoading, isError } = useQuery({ queryKey: ["admin", "user", id], queryFn: () => adminApi.user(id) });
  const lock = useMutation({
    mutationFn: (isLocked: boolean) => adminApi.lockUser(id, isLocked),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });

  if (isLoading) return <PageSpinner />;
  if (isError || !user) return <EmptyState title="Không tìm thấy tài khoản" />;

  return (
    <div className="space-y-5">
      <Link to="/admin/users" className="text-sm font-semibold text-ink-500 hover:text-ink-800">
        ← Người dùng
      </Link>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={user.fullName} url={user.avatarUrl} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-ink-900">{user.fullName}</h1>
              <StatusBadge tone="brand">{ROLE_LABEL[user.role]}</StatusBadge>
              <StatusBadge tone={user.isLocked ? "danger" : "success"}>{user.isLocked ? "Đã khóa" : "Hoạt động"}</StatusBadge>
            </div>
            <p className="mt-1 text-sm text-ink-500">
              {user.email}
              {user.phone ? ` · ${user.phone}` : ""}
            </p>
            <p className="mt-0.5 text-xs text-ink-400">Tham gia {formatDateTime(user.createdAt)}</p>
          </div>
        </div>
        {user.role !== "ADMIN" && (
          <button
            onClick={() => {
              if (user.isLocked || confirm(`Khóa tài khoản ${user.email}? Người dùng sẽ không đăng nhập được.`)) lock.mutate(!user.isLocked);
            }}
            disabled={lock.isPending}
            className="btn-secondary"
          >
            {user.isLocked ? "Mở khóa" : "Khóa tài khoản"}
          </button>
        )}
      </div>

      <div className="segmented">
        {TABS[user.role].map((t) => (
          <button key={t.value} onClick={() => setTab(t.value)} className={`segment ${tab === t.value ? "segment-active" : ""}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "info" && <Info user={user} />}
      {tab === "orders" && <Orders userId={user.id} />}
      {tab === "refunds" && <Refunds userId={user.id} />}
      {tab === "memberships" && <Memberships userId={user.id} />}
      {tab === "events" && <OrganizerEvents organizerId={user.id} />}
      {tab === "artists" && <OrganizerArtists organizerId={user.id} />}
      {tab === "revenue" && <OrganizerRevenue organizerId={user.id} />}
      {tab === "checkins" && <CheckIns checkerId={user.id} />}
      {tab === "activity" && <ActivityFeed scope={{ kind: "admin", filters: { actorId: user.id } }} sources={ACTIVITY_SOURCES} showTechnical />}
    </div>
  );
}

export function Avatar({ name, url, size = "md" }: { name: string; url: string | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-16 w-16 text-xl" : "h-10 w-10 text-sm";
  return url ? (
    <img src={url} alt={name} className={`${box} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${box} flex shrink-0 items-center justify-center rounded-full bg-ink-800 font-bold text-white`}>{name[0]?.toUpperCase()}</span>
  );
}

function Info({ user }: { user: User }) {
  const rows: Array<[string, React.ReactNode]> = [
    ["Họ tên", user.fullName],
    ["Email", <>{user.email} {user.emailVerifiedAt ? <span className="text-xs text-emerald-600">· đã xác minh</span> : <span className="text-xs text-ink-400">· chưa xác minh</span>}</>],
    ["Số điện thoại", user.phone || "—"],
  ];
  if (user.role === "CUSTOMER") {
    rows.push(["Số CCCD", user.nationalId || "Chưa cập nhật"], ["Ngày sinh", user.dateOfBirth ? formatDate(user.dateOfBirth.slice(0, 10)) : "—"], ["Giới tính", user.gender ? GENDER_LABEL[user.gender] : "—"]);
  }
  if (user.role === "ORGANIZER") {
    rows.push(["Xác minh ban tổ chức", user.isOrganizerVerified ? "Đã xác minh" : "Chưa xác minh"], ["Giới thiệu", user.organizerDescription || "—"]);
  }
  rows.push(["Vai trò", ROLE_LABEL[user.role]], ["Ngày tạo tài khoản", formatDateTime(user.createdAt)]);
  return (
    <dl className="card divide-y divide-ink-100">
      {rows.map(([label, value]) => (
        <div key={label} className="grid gap-1 px-6 py-3.5 sm:grid-cols-[220px_1fr]">
          <dt className="text-sm text-ink-500">{label}</dt>
          <dd className="whitespace-pre-line text-sm font-medium text-ink-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Titles of the events behind orders / tickets (each fetched once, cached across tabs). */
function useEventTitles(ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  const results = useQueries({ queries: unique.map((eventId) => ({ queryKey: ["event", eventId], queryFn: () => eventsApi.getById(eventId), staleTime: 5 * 60_000 })) });
  const titles = new Map<string, string>();
  unique.forEach((eventId, i) => {
    const e = results[i]?.data;
    if (e) titles.set(eventId, e.title);
  });
  return titles;
}

const ORDER_TONE: Record<OrderStatus, "success" | "warning" | "danger" | "neutral"> = {
  PENDING_PAYMENT: "warning",
  PAID: "success",
  TICKET_ISSUED: "success",
  CANCELED: "danger",
  EXPIRED: "neutral",
};

function Orders({ userId }: { userId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "user-orders", userId, page], queryFn: () => adminApi.userOrders(userId, page), placeholderData: (prev) => prev });
  const titles = useEventTitles(data?.data.map((o) => o.eventId) ?? []);
  if (isLoading) return <Spinner />;
  if (!data || data.data.length === 0) return <EmptyState title="Chưa có giao dịch nào" />;
  return (
    <>
      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã giao dịch</th>
              <th>Nội dung</th>
              <th className="text-right">Số vé</th>
              <th className="text-right">Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thời gian</th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((o) => {
              const tickets = o.items.reduce((n, i) => n + i.quantity, 0);
              const canceled = o.items.filter((i) => i.canceledAt || i.refundedAt).reduce((n, i) => n + i.quantity, 0);
              return (
                <tr key={o.id}>
                  <td className="font-mono text-xs text-ink-500">#{o.id.slice(0, 8).toUpperCase()}</td>
                  <td>
                    {o.eventId ? (
                      <Link to={`/admin/events/${o.eventId}`} className="font-semibold text-ink-800 hover:text-brand-600">
                        {titles.get(o.eventId) ?? "Sự kiện"}
                      </Link>
                    ) : (
                      <span className="font-semibold text-ink-800">{o.itemLabel ?? "Thẻ hội viên"}</span>
                    )}
                  </td>
                  <td className="text-right">
                    {o.kind === "MEMBERSHIP" ? "—" : NUM.format(tickets)}
                    {canceled > 0 && <span className="block whitespace-nowrap text-xs text-red-600">{NUM.format(canceled)} đã hủy</span>}
                  </td>
                  <td className="whitespace-nowrap text-right font-semibold">{formatVnd(o.totalAmount)}</td>
                  <td>
                    <StatusBadge tone={ORDER_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</StatusBadge>
                  </td>
                  <td className="whitespace-nowrap text-ink-500">{formatDateTime(o.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.ceil(data.total / data.limit)} onChange={setPage} />
    </>
  );
}

const REFUND_LABEL: Record<RefundRequestStatus, string> = { PENDING: "Chờ duyệt", APPROVED: "Đã hủy vé", REJECTED: "Từ chối", WITHDRAWN: "Đã rút" };
const REFUND_TONE: Record<RefundRequestStatus, "warning" | "success" | "danger" | "neutral"> = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", WITHDRAWN: "neutral" };

function Refunds({ userId }: { userId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "user-refunds", userId], queryFn: () => refundsApi.adminList({ userId, limit: 100 }) });
  if (isLoading) return <Spinner />;
  if (!data || data.data.length === 0) return <EmptyState title="Chưa có yêu cầu hủy vé nào" />;
  return (
    <div className="table-card">
      <table className="data-table">
        <thead>
          <tr>
            <th>Mã yêu cầu</th>
            <th>Vé</th>
            <th className="text-right">Số tiền</th>
            <th>Trạng thái</th>
            <th>Gửi lúc</th>
          </tr>
        </thead>
        <tbody>
          {data.data.map((r) => (
            <tr key={r.id}>
              <td className="font-mono text-xs text-ink-500">{r.code}</td>
              <td>
                <p className="font-semibold text-ink-800">{r.eventTitle ?? "Sự kiện"}</p>
                <p className="text-xs text-ink-400">{r.ticketLabel}</p>
              </td>
              <td className="whitespace-nowrap text-right font-semibold">{formatVnd(r.amount)}</td>
              <td>
                <StatusBadge tone={REFUND_TONE[r.status]}>{REFUND_LABEL[r.status]}</StatusBadge>
                {r.status === "REJECTED" && r.rejectReason && <p className="mt-1 text-xs text-ink-400">{r.rejectReason}</p>}
              </td>
              <td className="whitespace-nowrap text-ink-500">{formatDateTime(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CARD_FILTERS = [
  { value: "active", label: "Đang hoạt động" },
  { value: "expired", label: "Đã hết hạn" },
  { value: "canceled", label: "Đã hủy" },
] as const;

function Memberships({ userId }: { userId: string }) {
  const [status, setStatus] = useState<(typeof CARD_FILTERS)[number]["value"]>("active");
  const { data, isLoading } = useQuery({ queryKey: ["admin", "user-memberships", userId, status], queryFn: () => adminApi.userMemberships(userId, status) });
  return (
    <div className="space-y-3">
      <div className="flex gap-1">
        {CARD_FILTERS.map((f) => (
          <button key={f.value} onClick={() => setStatus(f.value)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === f.value ? "bg-brand-50 text-brand-600" : "text-ink-500 hover:text-ink-800"}`}>
            {f.label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <Spinner />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Không có thẻ hội viên nào" />
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nghệ sĩ</th>
                <th>Số thẻ</th>
                <th className="text-right">Giá</th>
                <th>Hiệu lực</th>
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link to={`/admin/artists/${m.artist.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                      {m.artist.name}
                    </Link>
                    <p className="text-xs text-ink-400">{m.plan.name}</p>
                  </td>
                  <td className="font-mono text-xs text-ink-500">{m.cardNumber}</td>
                  <td className="whitespace-nowrap text-right font-semibold">{Number(m.pricePaid) === 0 ? "Miễn phí" : formatVnd(m.pricePaid)}</td>
                  <td className="whitespace-nowrap text-ink-500">
                    {formatDate(m.startsAt)} – {formatDate(m.expiresAt)}
                    {m.canceledAt && <span className="block text-xs text-red-600">Hủy {formatDate(m.canceledAt)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OrganizerEvents({ organizerId }: { organizerId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "events", "of-organizer", organizerId, page],
    queryFn: () => eventsApi.adminList({ organizerId, page, limit: 20 }),
    placeholderData: (prev) => prev,
  });
  if (isLoading) return <Spinner />;
  if (!data || data.data.length === 0) return <EmptyState title="Ban tổ chức chưa có sự kiện nào" />;
  return (
    <>
      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Sự kiện</th>
              <th>Thời gian</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link to={`/admin/events/${e.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                    {e.title}
                  </Link>
                  <p className="text-xs text-ink-400">{e.venueName}</p>
                </td>
                <td className="whitespace-nowrap text-ink-500">{formatDateTime(e.startTime)}</td>
                <td>
                  <StatusBadge tone={e.status === "PUBLISHED" ? "success" : e.status === "CANCELED" || e.status === "REJECTED" ? "danger" : e.status === "PENDING_APPROVAL" ? "warning" : "neutral"}>
                    {EVENT_STATUS_LABEL[e.status]}
                  </StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.ceil(data.total / data.limit)} onChange={setPage} />
    </>
  );
}

function OrganizerArtists({ organizerId }: { organizerId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "artists", "of-organizer", organizerId], queryFn: () => artistsApi.mine(organizerId) });
  if (isLoading) return <Spinner />;
  if (!data || data.length === 0) return <EmptyState title="Ban tổ chức chưa có nghệ sĩ nào" />;
  return (
    <div className="table-card">
      <table className="data-table">
        <thead>
          <tr>
            <th>Nghệ sĩ</th>
            <th className="text-right">Sự kiện của BTC</th>
            <th className="text-right">Thẻ hội viên đang chạy</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {data.map((a) => (
            <tr key={a.id}>
              <td>
                <Link to={`/admin/artists/${a.id}`} className="flex items-center gap-3 font-semibold text-ink-800 hover:text-brand-600">
                  <Avatar name={a.name} url={a.avatarUrl} />
                  {a.name}
                </Link>
              </td>
              <td className="text-right">{NUM.format(a.eventCount)}</td>
              <td className="text-right">{a.activeCards == null ? "—" : NUM.format(a.activeCards)}</td>
              <td>
                {a.status === "PENDING" ? (
                  <StatusBadge tone="warning">Chờ duyệt</StatusBadge>
                ) : a.status === "REJECTED" ? (
                  <StatusBadge tone="danger">Bị từ chối</StatusBadge>
                ) : a.isPaused ? (
                  <StatusBadge tone="neutral">Tạm dừng</StatusBadge>
                ) : (
                  <StatusBadge tone="success">Hoạt động</StatusBadge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** All-time totals of the organizer's sales (the statistics page has the period breakdown). */
function OrganizerRevenue({ organizerId }: { organizerId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["orders", "organizer-stats", organizerId, "all"], queryFn: () => bookingApi.organizerStats({ organizerId, bucket: "month" }) });
  if (isLoading || !data) return <Spinner />;
  const t = data.totals;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Doanh thu" value={formatVnd(t.revenue)} />
        <StatCard label="Giao dịch đã thanh toán" value={NUM.format(t.orders)} />
        <StatCard label="Vé đã bán" value={NUM.format(t.ticketsSold)} />
        <StatCard label="Vé đã hủy" value={NUM.format(t.ticketsCanceled + t.ticketsRefunded)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Từ bán vé" value={formatVnd(t.ticketRevenue)} />
        <StatCard label="Từ thẻ hội viên" value={formatVnd(t.membershipRevenue)} />
        <StatCard label="Đã hoàn tiền" value={formatVnd(t.refundedAmount)} />
        <StatCard label="Người mua" value={NUM.format(t.buyers)} />
      </div>
      <p className="text-xs text-ink-400">Toàn bộ thời gian. Xem theo năm, tháng, ngày ở trang Thống kê.</p>
    </div>
  );
}

function CheckIns({ checkerId }: { checkerId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "checked-in-by", checkerId, page], queryFn: () => adminApi.checkedInBy(checkerId, page), placeholderData: (prev) => prev });
  const titles = useEventTitles(data?.data.map((t) => t.eventId) ?? []);
  if (isLoading) return <Spinner />;
  if (!data || data.data.length === 0) return <EmptyState title="Chưa soát vé nào" description="Các lượt bị từ chối nằm ở tab Hoạt động." />;
  return (
    <>
      <p className="text-sm text-ink-500">
        Đã soát <strong className="text-ink-900">{NUM.format(data.total)}</strong> vé. Các lượt bị từ chối nằm ở tab Hoạt động.
      </p>
      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Vé</th>
              <th>Sự kiện</th>
              <th>Soát lúc</th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((t) => (
              <tr key={t.id}>
                <td className="font-mono text-xs text-ink-500">#{t.id.slice(0, 8).toUpperCase()}</td>
                <td>
                  <Link to={`/admin/events/${t.eventId}`} className="font-semibold text-ink-800 hover:text-brand-600">
                    {titles.get(t.eventId) ?? "Sự kiện"}
                  </Link>
                </td>
                <td className="whitespace-nowrap text-ink-500">{t.checkedInAt ? formatDateTime(t.checkedInAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.ceil(data.total / data.limit)} onChange={setPage} />
    </>
  );
}
