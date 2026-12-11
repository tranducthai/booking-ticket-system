import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { membershipsApi } from "../api/artists";
import { apiErrorMessage } from "../api/client";
import type { Membership } from "../api/types";
import { AccountLayout } from "../components/account/AccountLayout";
import { CancelConfirmDialog } from "../components/ui/CancelConfirmDialog";
import { EMPTY_FILTER, inDateRange, ListFilters } from "../components/ui/ListFilters";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDate } from "../lib/format";
import { tr } from "../i18n";

type Tab = "active" | "expired" | "canceled";

const TABS: Array<{ value: Tab; label: string; empty: string }> = [
  { value: "active", label: "Đang hoạt động", empty: "Bạn chưa có thẻ nào đang hoạt động" },
  { value: "expired", label: "Đã hết hạn", empty: "Bạn chưa có thẻ nào hết hạn" },
  { value: "canceled", label: "Đã hủy", empty: "Bạn chưa hủy thẻ nào" },
];

/** "Thẻ thành viên của tôi" — the artist fan-club cards the user bought (Ticketbox's "Thẻ thành viên"). */
export function MembershipsPage() {
  const [tab, setTab] = useState<Tab>("active");
  const { data, isLoading } = useQuery({ queryKey: ["memberships", "mine", tab], queryFn: () => membershipsApi.mine(tab) });
  const current = TABS.find((t) => t.value === tab)!;
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const filterActive = !!(filter.subject || filter.from || filter.to);
  // Memberships belong to an artist, not an event: filter by artist, and by the card's validity period overlapping the range.
  const artistOptions = [...new Map((data ?? []).map((m) => [m.artist.id, m.artist.name])).entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const filtered = (data ?? []).filter((m) => (!filter.subject || m.artist.id === filter.subject) && inDateRange(filter, m.startsAt, m.expiresAt));

  return (
    <AccountLayout title={tr("Thẻ thành viên")} crumbs={[{ label: tr("Giao dịch của tôi"), to: "/my-tickets" }, { label: tr("Thẻ thành viên") }]}>
      <div className="flex justify-center gap-8">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`border-b-2 pb-1.5 text-base font-bold transition-colors ${
              tab === t.value ? "border-brand-500 text-ink-900" : "border-transparent text-ink-400 hover:text-ink-700"
            }`}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <ListFilters
          value={filter}
          onChange={setFilter}
          subjectLabel={tr("Nghệ sĩ")}
          subjectAll={tr("Tất cả nghệ sĩ")}
          subjects={artistOptions}
          dateLabel={tr("Ngày bắt đầu")}
          toLabel={tr("Ngày hết hạn")}
        />
      </div>

      <div className="mt-6">
        {isLoading ? (
          <PageSpinner />
        ) : filtered.length === 0 && filterActive ? (
          <p className="py-6 text-center text-sm text-ink-500">{tr("Không có thẻ nào khớp bộ lọc")}</p>
        ) : filtered.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm text-ink-500">{tr(current.empty)}</p>
            {tab === "active" && (
              <Link to="/artists" className="btn-primary mt-5 inline-flex">
                {tr("Khám phá nghệ sĩ")}
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filtered.map((m) => (
              <MembershipCard key={m.id} membership={m} tab={tab} />
            ))}
          </div>
        )}
      </div>

    </AccountLayout>
  );
}

function MembershipCard({ membership: m, tab }: { membership: Membership; tab: Tab }) {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => membershipsApi.cancel(m.id),
    onSuccess: () => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ["memberships"] });
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể hủy thẻ."))),
  });
  const upcoming = new Date(m.startsAt).getTime() > Date.now();
  const dim = tab !== "active";

  const benefits = (m.plan.benefits ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
  const perks = [m.discountPercent > 0 && tr("Giảm {{discountPercent}}% giá vé", { discountPercent: m.discountPercent }), m.presaleHours > 0 && tr("Mua vé sớm {{presaleHours}} giờ", { presaleHours: m.presaleHours })].filter(
    (p): p is string => !!p,
  );

  return (
    <div className="card flex flex-col overflow-hidden">
      <div
        className={`relative overflow-hidden p-5 text-white ${
          m.artist.coverUrl ? "bg-ink-900" : dim ? "bg-gradient-to-br from-ink-500 to-ink-700" : "bg-gradient-to-br from-brand-500 via-brand-600 to-ink-900"
        }`}
      >
        {m.artist.coverUrl ? (
          <>
            {/* The artist's cover as the card face; a dark scrim keeps the white text readable on any photo. */}
            <img src={m.artist.coverUrl} alt="" aria-hidden className={`absolute inset-0 h-full w-full object-cover ${dim ? "grayscale" : ""}`} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/25" />
          </>
        ) : (
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        )}
        <div className="relative flex items-center gap-3">
          {m.artist.avatarUrl ? (
            <img src={m.artist.avatarUrl} alt={m.artist.name} className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white/70" />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 text-xl font-bold">{m.artist.name.charAt(0)}</span>
          )}
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-white/70">{tr("Thẻ thành viên")}</p>
            <Link to={`/artists/${m.artist.id}`} className="block truncate text-lg font-extrabold hover:underline">
              {m.artist.name}
            </Link>
            <p className="truncate text-xs text-white/70">{m.plan.name}</p>
          </div>
        </div>
        <p className="relative mt-6 text-xs font-semibold">
          {m.canceledAt
            ? tr("Đã hủy ngày {{v0}}", { v0: formatDate(m.canceledAt) })
            : upcoming
              ? tr("Hiệu lực từ {{v0}}", { v0: formatDate(m.startsAt) })
              : `${tab === "expired" ? tr("Đã hết hạn") : tr("Hết hạn")} ${formatDate(m.expiresAt)}`}
        </p>
      </div>

      <div className="flex-1 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">{tr("Quyền lợi")}</p>
        {perks.length + benefits.length > 0 ? (
          <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
            {[...perks, ...benefits].map((b, i) => (
              <li key={i} className="flex gap-2">
                <svg viewBox="0 0 20 20" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden>
                  <path d="m5 10.5 3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-500">{tr("Không có quyền lợi kèm theo.")}</p>
        )}
      </div>

      {(tab === "active" || tab === "expired") && (
        <div className="flex justify-end border-t border-ink-100 px-5 py-3">
          {tab === "active" ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setConfirming(true);
              }}
              className="rounded-lg border border-ink-200 px-4 py-1.5 text-sm font-semibold text-ink-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              {tr("Hủy thẻ")}
            </button>
          ) : (
            <Link to={`/artists/${m.artist.id}?tab=memberships`} className="btn-primary px-4 py-1.5 text-sm">
              {tr("Gia hạn")}
            </Link>
          )}
        </div>
      )}

      {confirming && (
        <CancelConfirmDialog
          title={tr("Hủy thẻ {{name}}?", { name: m.artist.name })}
          subtitle={m.plan.name}
          notes={[
            <>
              {tr("Thẻ bị hủy ngay và")}{" "}<strong className="text-red-600">{tr("không được hoàn tiền")}</strong>{tr(", kể cả thời hạn còn lại.")}
            </>,
            tr("Quyền lợi giảm giá và mua sớm chấm dứt ngay."),
            tr("Không thể hoàn tác sau khi hủy."),
          ]}
          confirmLabel={tr("Xác nhận hủy thẻ")}
          pendingLabel={tr("Đang hủy thẻ…")}
          pending={cancel.isPending}
          error={error}
          onConfirm={() => cancel.mutate()}
          onClose={() => !cancel.isPending && setConfirming(false)}
        />
      )}
    </div>
  );
}
