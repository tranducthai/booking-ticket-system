import type { WaitingRoomStatus } from "../../api/types";
import { tr } from "../../i18n";

/**
 * The waiting-room screens of the event page (docs/spec/12-resilience-and-failure-design.md §2.10):
 * the "Vào phòng chờ" entry that replaces the ticket section, the line itself, "your turn", the countdown bar
 * while choosing tickets, and "sold out".
 */

const pad = (n: number) => String(n).padStart(2, "0");

function splitDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}

/**
 * Takes the place of the ticket list once the room is open. After the sale has started a signed-in buyer joins by
 * themselves (and goes straight in when nobody is waiting), so a signed-out visitor is only asked to sign in.
 */
export function WaitingRoomEntry({ onJoin, joining, error, signInToBuy = false }: { onJoin: () => void; joining: boolean; error: string | null; signInToBuy?: boolean }) {
  return (
    <div className="mt-5 rounded-xl border border-ink-100 p-5">
      {!signInToBuy && <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">{tr("Phòng chờ đang mở")}</span>}
      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <button type="button" onClick={onJoin} disabled={joining} className={`btn-primary w-full py-3 text-base ${signInToBuy && !error ? "" : "mt-4"}`}>
        {joining ? tr("Đang xử lý...") : signInToBuy ? tr("Đăng nhập để mua vé") : tr("Vào phòng chờ")}
      </button>
    </div>
  );
}

export function WaitingRoomQueue({
  eventTitle,
  status,
  startPosition,
  now,
  onLeave,
  leaving,
}: {
  eventTitle: string;
  status: WaitingRoomStatus;
  startPosition: number | null;
  now: number;
  onLeave: () => void;
  leaving: boolean;
}) {
  const salesStart = status.salesStartAt ? new Date(status.salesStartAt).getTime() : null;
  const beforeSale = salesStart !== null && now < salesStart;
  const position = status.position ?? 0;
  const progress = startPosition && startPosition > 1 ? Math.min(100, Math.round(((startPosition - position) / (startPosition - 1)) * 100)) : 0;
  const etaMinutes = status.etaSeconds ? Math.max(1, Math.round(status.etaSeconds / 60)) : null;
  const countdown = salesStart ? splitDuration(salesStart - now) : null;

  return (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-5 py-12">
      <p className="text-center text-sm font-semibold text-ink-500">{eventTitle}</p>
      <div className="card w-full max-w-lg p-8 text-center sm:p-10">
        <h1 className="text-2xl">{beforeSale ? tr("Bạn đã ở trong phòng chờ") : tr("Bạn đang trong hàng chờ")}</h1>
        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-ink-500">{tr("Vị trí của bạn")}</p>
        <p className="mt-1 font-mono text-5xl font-extrabold text-brand-600 sm:text-6xl">#{position.toLocaleString("vi-VN")}</p>
        {status.queueLength !== undefined && (
          <p className="mt-2 text-sm text-ink-500">{tr("trong {{count}} người đang chờ", { count: status.queueLength.toLocaleString("vi-VN") })}</p>
        )}

        {beforeSale && countdown ? (
          <div className="mt-6 border-t border-ink-100 pt-6">
            <p className="font-bold text-ink-800">{tr("Mở bán sau")}</p>
            <div className="mt-3 flex justify-center gap-3">
              {[
                { value: countdown.hours, label: tr("giờ") },
                { value: countdown.minutes, label: tr("phút") },
                { value: countdown.seconds, label: tr("giây") },
              ].map((part, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <span className={`w-20 rounded-xl bg-night-900 py-2.5 font-mono text-3xl font-extrabold ${i === 2 ? "text-gold-400" : "text-white"}`}>{pad(part.value)}</span>
                  <span className="text-xs text-ink-500">{part.label}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
            {etaMinutes !== null && <p className="mt-3 font-bold text-ink-800">{tr("Chờ khoảng {{minutes}} phút", { minutes: etaMinutes })}</p>}
          </>
        )}
      </div>
      <button type="button" onClick={onLeave} disabled={leaving} className="btn-secondary min-w-60 py-3">
        {tr("Rời hàng chờ")}
      </button>
    </div>
  );
}

export function WaitingRoomYourTurn({ turnEndsAt, now, onContinue }: { turnEndsAt: string; now: number; onContinue: () => void }) {
  const minutes = Math.max(1, Math.ceil((new Date(turnEndsAt).getTime() - now) / 60_000));
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 bg-night-900 px-6 py-16 text-center text-white">
      <div className="flex h-28 w-28 items-center justify-center rounded-full bg-night-700 ring-[12px] ring-gold-400/10">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-14 w-14 text-gold-400" aria-hidden>
          <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </div>
      <h1 className="mt-6 text-3xl text-white sm:text-4xl">{tr("Đến lượt bạn rồi!")}</h1>
      <p className="text-ink-200">{tr("Bạn có {{minutes}} phút để giữ vé.", { minutes })}</p>
      <button type="button" onClick={onContinue} className="btn mt-4 min-w-64 bg-gold-400 py-3 text-base font-extrabold text-night-900 hover:bg-gold-500">
        {tr("Chọn vé ngay")}
      </button>
    </div>
  );
}

/** Stays on top of the page while the admitted buyer chooses tickets. */
export function WaitingRoomTurnBar({ turnEndsAt, now }: { turnEndsAt: string; now: number }) {
  const left = splitDuration(new Date(turnEndsAt).getTime() - now);
  return (
    <div className="sticky top-16 z-20 bg-gold-400 text-night-900">
      <div className="container-page flex items-center justify-center gap-3 py-2.5">
        <span className="text-sm font-semibold">{tr("Lượt của bạn còn")}</span>
        <span className="font-mono text-lg font-extrabold">
          {pad(left.hours * 60 + left.minutes)}:{pad(left.seconds)}
        </span>
      </div>
    </div>
  );
}

export function WaitingRoomSoldOut({ onBrowse }: { onBrowse: () => void }) {
  return (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-4 py-16 text-center">
      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-ink-100">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-11 w-11 text-ink-600" aria-hidden>
          <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
          <path d="m9.5 9.5 5 5" />
          <path d="m14.5 9.5-5 5" />
        </svg>
      </div>
      <h1 className="mt-4 text-2xl sm:text-3xl">{tr("Sự kiện đã bán hết vé")}</h1>
      <p className="text-ink-600">{tr("Hàng chờ đã đóng.")}</p>
      <button type="button" onClick={onBrowse} className="btn-primary mt-4 min-w-60 py-3">
        {tr("Xem sự kiện khác")}
      </button>
    </div>
  );
}
