import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { artistsApi } from "../../api/artists";
import { apiErrorMessage } from "../../api/client";
import type { EventItem } from "../../api/types";
import { SocialLinks } from "../../components/artists/SocialLinks";
import { StatCard } from "../../components/stats/StatCard";
import { Badge } from "../../components/ui/Badge";
import { PageSpinner } from "../../components/ui/Spinner";
import { CUSTOMER_URL } from "../../lib/area";
import { formatDateTime, formatVnd } from "../../lib/format";

const NUM = new Intl.NumberFormat("vi-VN");

/** One of the organizer's artists: profile, the membership card on offer, how many bought it, and the shows. Read-only. */
export function OrganizerArtistDetailPage() {
  const { id = "" } = useParams();
  const { data: artist, isLoading, error } = useQuery({ queryKey: ["artist", id], queryFn: () => artistsApi.getById(id) });
  const { data: stats, error: statsError } = useQuery({ queryKey: ["artist", id, "membership-stats"], queryFn: () => artistsApi.membershipStats(id), retry: false });

  if (isLoading) return <PageSpinner />;
  if (!artist) return <p className="text-sm text-red-600">{apiErrorMessage(error, "Không tải được nghệ sĩ.")}</p>;

  const plan = artist.membershipPlan;
  const approved = !artist.status || artist.status === "APPROVED";
  const num = (n: number | undefined) => (n === undefined ? "—" : NUM.format(n));

  return (
    <div className="space-y-6">
      <Link to="/organization/artists" className="text-sm font-semibold text-ink-500 hover:text-ink-700">
        ← Nghệ sĩ
      </Link>

      <div className="card overflow-hidden">
        {artist.coverUrl && <img src={artist.coverUrl} alt="" className="aspect-[16/5] w-full object-cover" />}
        <div className="space-y-4 p-6">
          <div className="flex flex-wrap items-center gap-4">
            {artist.avatarUrl ? (
              <img src={artist.avatarUrl} alt={artist.name} className="h-20 w-20 rounded-full object-cover" />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ink-800 text-2xl font-bold text-white">{artist.name[0]?.toUpperCase()}</span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl">{artist.name}</h1>
              <p className="mt-1 text-sm text-ink-500">{artist.upcomingEvents.length} sự kiện sắp diễn ra · {artist.pastEvents.length} đã diễn ra</p>
            </div>
            {approved && (
              <a href={`${CUSTOMER_URL}/artists/${artist.id}`} target="_blank" rel="noreferrer" className="btn-secondary">
                Xem trang công khai ↗
              </a>
            )}
          </div>
          <p className="whitespace-pre-line text-sm text-ink-600">{artist.bio || "Chưa có giới thiệu."}</p>
          <SocialLinks links={artist.socialLinks} />
        </div>
      </div>

      <div className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">Thẻ thành viên</h2>
          {plan && <Badge tone={plan.isActive ? "success" : "neutral"}>{plan.isActive ? "Đang mở đăng ký" : "Tạm ngừng đăng ký"}</Badge>}
        </div>

        {!plan ? (
          <p className="mt-3 text-sm text-ink-400">Nghệ sĩ này chưa có thẻ thành viên.</p>
        ) : (
          <>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
              <Info label="Tên thẻ">{plan.name}</Info>
              <Info label="Giá">{Number(plan.price) === 0 ? "Miễn phí" : formatVnd(plan.price)}</Info>
              <Info label="Thời hạn">{plan.durationDays} ngày</Info>
              <Info label="Giảm giá vé">{plan.discountPercent > 0 ? `${plan.discountPercent}%` : "Không"}</Info>
              <Info label="Mua vé sớm">{plan.presaleHours > 0 ? `Trước ${plan.presaleHours} giờ` : "Không"}</Info>
            </dl>
            {plan.benefits && (
              <div className="mt-4 text-sm">
                <p className="text-ink-500">Quyền lợi khác</p>
                <p className="mt-0.5 whitespace-pre-line font-semibold text-ink-900">{plan.benefits}</p>
              </div>
            )}
          </>
        )}

        {statsError ? (
          <p className="mt-4 text-sm text-red-600">{apiErrorMessage(statsError, "Không tải được số liệu thẻ.")}</p>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Số người đã mua" value={num(stats?.buyers)} sub={stats ? `${NUM.format(stats.sold)} lượt mua thẻ` : undefined} />
            <StatCard label="Thẻ đang hoạt động" value={num(stats?.active)} />
            <StatCard label="Thẻ đã hết hạn" value={num(stats?.expired)} />
            <StatCard label="Thẻ đã huỷ" value={num(stats?.canceled)} />
          </div>
        )}
      </div>

      <Shows title="Sự kiện sắp diễn ra" events={artist.upcomingEvents} empty="Chưa có lịch diễn mới." />
      <Shows title="Sự kiện đã diễn ra" events={artist.pastEvents} empty="Chưa có sự kiện đã diễn ra." />
    </div>
  );
}

function Shows({ title, events, empty }: { title: string; events: EventItem[]; empty: string }) {
  return (
    <div className="card p-6">
      <h2 className="text-lg">{title}</h2>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-ink-400">{empty}</p>
      ) : (
        <div className="mt-3 divide-y divide-ink-100">
          {events.map((e) => (
            <a key={e.id} href={`${CUSTOMER_URL}/events/${e.id}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 py-3 hover:text-brand-600">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink-900">{e.title}</span>
                <span className="text-xs text-ink-500">
                  {formatDateTime(e.startTime)} · {e.venueName}
                </span>
              </span>
              <span aria-hidden className="text-ink-400">↗</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-ink-500">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink-900">{children}</dd>
    </div>
  );
}
