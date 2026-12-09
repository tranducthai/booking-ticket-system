import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiErrorMessage } from "../api/client";
import { resaleApi, sellerStatusLabel } from "../api/resale";
import type { ResaleListing } from "../api/types";
import { AccountLayout } from "../components/account/AccountLayout";
import { useResaleContext } from "../components/resale/ResaleListingCard";
import { Badge } from "../components/ui/Badge";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDateTime, formatVnd } from "../lib/format";

const TONE: Record<ResaleListing["status"], "success" | "warning" | "neutral" | "brand"> = {
  ACTIVE: "brand",
  RESERVED: "warning",
  SOLD: "success",
  CANCELED: "neutral",
};

type Tab = "selling" | "sold";

// A withdrawn listing belongs to neither: its ticket is back under "Vé của tôi".
const TABS: Array<{ key: Tab; label: string; has: (l: ResaleListing) => boolean; empty: string }> = [
  { key: "selling", label: "Đang bán", has: (l) => l.status === "ACTIVE" || l.status === "RESERVED", empty: "Bạn không có vé nào đang bán." },
  // Paid out or not — the card's label says which.
  { key: "sold", label: "Đã bán", has: (l) => l.status === "SOLD", empty: "Chưa có vé nào đã bán." },
];

/** "Vé đang bán lại" — the seller's listings, what each will pay out, and withdrawing an unsold one. */
export function MyResalePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ["resale", "mine"], queryFn: resaleApi.mine });
  const ctx = useResaleContext(data ?? []);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("selling");
  const current = TABS.find((t) => t.key === tab)!;
  // An unsold listing of an event that is over is just not shown; sold ones stay as history.
  const isOver = (l: ResaleListing) => {
    const event = ctx.event(l);
    return !!event && new Date(event.endTime).getTime() <= Date.now();
  };
  const listingsOf = (has: (l: ResaleListing) => boolean) => (data ?? []).filter((l) => has(l) && (l.status === "SOLD" || !isOver(l)));
  const visible = listingsOf(current.has);
  const cancel = useMutation({
    mutationFn: (id: string) => resaleApi.cancel(id),
    onSuccess: () => {
      setError(null);
      void qc.invalidateQueries({ queryKey: ["resale"] });
      void qc.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (err) => setError(apiErrorMessage(err, "Không thể huỷ tin bán.")),
  });

  return (
    <AccountLayout title="Vé đang bán lại" crumbs={[{ label: "Giao dịch của tôi", to: "/my-tickets" }, { label: "Vé đang bán lại" }]}>
      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="mb-5 grid grid-cols-2 gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${tab === t.key ? "bg-brand-500 text-white" : "bg-ink-100 text-ink-500 hover:bg-ink-200"}`}
          >
            {t.label} ({listingsOf(t.has).length})
          </button>
        ))}
      </div>
      {isLoading ? (
        <PageSpinner />
      ) : visible.length === 0 ? (
        <div className="py-8 text-center text-sm text-ink-500">
          {current.empty}
          {tab === "selling" && (
            <>
              {" "}
              Để rao bán, mở một giao dịch trong{" "}
              <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">
                Vé của tôi
              </Link>
              .
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((l) => {
            const event = ctx.event(l);
            return (
              // The whole card opens the listing's page; the event link and the withdraw button keep their own action.
              <div
                key={l.id}
                onClick={() => navigate(`/resale/${l.id}`)}
                className="card flex cursor-pointer flex-wrap items-center justify-between gap-4 p-4 transition-shadow hover:shadow-pop"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone={TONE[l.status]}>{sellerStatusLabel(l)}</Badge>
                  </div>
                  <Link to={`/events/${l.eventId}`} onClick={(e) => e.stopPropagation()} className="mt-1 block font-bold text-ink-900 hover:text-brand-600">
                    {event?.title ?? "Sự kiện"}
                  </Link>
                  <p className="text-sm text-ink-500">
                    {ctx.zoneLabel(l)}
                    {event && ` · ${formatDateTime(event.startTime)}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-ink-500">
                    Giá bán <strong className="text-ink-900">{formatVnd(l.price)}</strong>
                  </p>
                  <p className="text-xs text-ink-500">
                    {l.status === "SOLD" ? "Bạn nhận" : "Sẽ nhận"} <strong className="text-emerald-700">{formatVnd(l.payoutAmount ?? 0)}</strong>
                  </p>
                  {l.status === "SOLD" && l.soldAt && (
                    <p className="text-xs text-ink-400">
                      Bán lúc {formatDateTime(l.soldAt)}
                      {l.paidOutAt ? ` · Chuyển tiền lúc ${formatDateTime(l.paidOutAt)}` : " — tiền chuyển trong 3–5 ngày làm việc"}
                    </p>
                  )}
                  {l.status === "ACTIVE" && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Huỷ bán vé này? Vé sẽ dùng lại được bình thường.`)) cancel.mutate(l.id);
                      }}
                      disabled={cancel.isPending}
                      className="mt-2 text-sm font-semibold text-ink-500 hover:text-red-600"
                    >
                      Huỷ bán
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AccountLayout>
  );
}
