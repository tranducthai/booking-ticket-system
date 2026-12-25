import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { artistsApi } from "../../api/artists";
import type { ArtistDetail, EventItem } from "../../api/types";
import { ActivityFeed } from "../../components/activity/ActivityFeed";
import { StatCard } from "../../components/stats/StatCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner, Spinner } from "../../components/ui/Spinner";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDateTime, formatVnd } from "../../lib/format";
import { Avatar } from "./AdminUserDetailPage";

/** Fields of GET /artists/:id the buyer-facing type leaves out. */
type AdminArtist = ArtistDetail & { createdById?: string | null; isPaused?: boolean };

type Tab = "info" | "events" | "membership" | "activity";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "info", label: "Hồ sơ" },
  { value: "events", label: "Sự kiện" },
  { value: "membership", label: "Thẻ hội viên" },
  { value: "activity", label: "Hoạt động" },
];
const NUM = new Intl.NumberFormat("vi-VN");

/** /admin/artists/:id — one artist: profile, managing organizer, shows, membership card and the change log. */
export function AdminArtistDetailPage() {
  const { id = "" } = useParams();
  const [tab, setTab] = useState<Tab>("info");
  const { data, isLoading, isError } = useQuery({ queryKey: ["artist", id], queryFn: () => artistsApi.getById(id) });
  const artist = data as AdminArtist | undefined;
  const { data: owner } = useQuery({
    queryKey: ["admin", "user", artist?.createdById],
    queryFn: () => adminApi.user(artist!.createdById!),
    enabled: !!artist?.createdById,
  });

  if (isLoading) return <PageSpinner />;
  if (isError || !artist) return <EmptyState title="Không tìm thấy nghệ sĩ" />;

  return (
    <div className="space-y-5">
      <Link to="/admin/artists" className="text-sm font-semibold text-ink-500 hover:text-ink-800">
        ← Nghệ sĩ
      </Link>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={artist.name} url={artist.avatarUrl} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-ink-900">{artist.name}</h1>
              {artist.status === "PENDING" ? (
                <StatusBadge tone="warning">Chờ duyệt</StatusBadge>
              ) : artist.status === "REJECTED" ? (
                <StatusBadge tone="danger">Bị từ chối</StatusBadge>
              ) : artist.isPaused ? (
                <StatusBadge tone="neutral">Tạm dừng</StatusBadge>
              ) : (
                <StatusBadge tone="success">Hoạt động</StatusBadge>
              )}
              {artist.isVerified && <StatusBadge tone="brand">Đã xác minh</StatusBadge>}
            </div>
            <p className="mt-1 text-sm text-ink-500">
              Ban tổ chức quản lý:{" "}
              {owner ? (
                <Link to={`/admin/users/${owner.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                  {owner.fullName}
                </Link>
              ) : artist.createdById ? (
                "…"
              ) : (
                "Không có"
              )}
            </p>
            <p className="mt-0.5 text-xs text-ink-400">Tạo lúc {formatDateTime(artist.createdAt)}</p>
          </div>
        </div>
      </div>

      <div className="segmented">
        {TABS.map((t) => (
          <button key={t.value} onClick={() => setTab(t.value)} className={`segment ${tab === t.value ? "segment-active" : ""}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "info" && <Profile artist={artist} />}
      {tab === "events" && (
        <div className="space-y-5">
          <EventList title="Sắp diễn ra" events={artist.upcomingEvents} empty="Không có sự kiện sắp diễn ra" />
          <EventList title="Đã diễn ra" events={artist.pastEvents} empty="Chưa có sự kiện đã diễn ra" />
        </div>
      )}
      {tab === "membership" && <Membership artist={artist} />}
      {tab === "activity" && <ActivityFeed scope={{ kind: "admin", filters: { targetType: "artist", targetId: artist.id } }} sources={["event"]} showTechnical />}
    </div>
  );
}

function Profile({ artist }: { artist: AdminArtist }) {
  const links = Object.entries(artist.socialLinks ?? {}).filter(([, url]) => !!url);
  const rows: Array<[string, React.ReactNode]> = [
    ["Tên nghệ sĩ", artist.name],
    ["Giới thiệu", artist.bio || "—"],
    [
      "Mạng xã hội",
      links.length === 0 ? (
        "—"
      ) : (
        <span className="flex flex-col gap-1">
          {links.map(([name, url]) => (
            <a key={name} href={url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
              {name}: {url}
            </a>
          ))}
        </span>
      ),
    ],
  ];
  if (artist.status === "REJECTED" && artist.rejectedReason) rows.push(["Lý do từ chối", artist.rejectedReason]);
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

function EventList({ title, events, empty }: { title: string; events: EventItem[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-bold text-ink-700">{title}</h2>
      {events.length === 0 ? (
        <p className="card px-6 py-5 text-sm text-ink-400">{empty}</p>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link to={`/admin/events/${e.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                      {e.title}
                    </Link>
                    <p className="text-xs text-ink-400">{e.venueName}</p>
                  </td>
                  <td className="whitespace-nowrap text-right text-ink-500">{formatDateTime(e.startTime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Membership({ artist }: { artist: AdminArtist }) {
  const { data: stats, isLoading } = useQuery({ queryKey: ["artist", artist.id, "membership-stats"], queryFn: () => artistsApi.membershipStats(artist.id) });
  const plan = artist.membershipPlan;
  if (!plan) return <EmptyState title="Nghệ sĩ chưa có thẻ hội viên" />;
  return (
    <div className="space-y-4">
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-ink-900">{plan.name}</h2>
          <StatusBadge tone={plan.isActive ? "success" : "neutral"}>{plan.isActive ? "Đang mở bán" : "Ngừng bán"}</StatusBadge>
        </div>
        <p className="mt-1 text-sm text-ink-600">
          {Number(plan.price) === 0 ? "Miễn phí" : formatVnd(plan.price)} · {plan.durationDays} ngày
          {plan.discountPercent > 0 ? ` · giảm ${plan.discountPercent}% vé` : ""}
          {plan.presaleHours > 0 ? ` · mua trước ${plan.presaleHours} giờ` : ""}
        </p>
        {plan.benefits && <p className="mt-3 whitespace-pre-line text-sm text-ink-700">{plan.benefits}</p>}
      </div>
      {isLoading || !stats ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Thẻ đã bán" value={NUM.format(stats.sold)} />
          <StatCard label="Đang hoạt động" value={NUM.format(stats.active)} />
          <StatCard label="Đã hết hạn" value={NUM.format(stats.expired)} />
          <StatCard label="Đã hủy" value={NUM.format(stats.canceled)} />
        </div>
      )}
    </div>
  );
}
