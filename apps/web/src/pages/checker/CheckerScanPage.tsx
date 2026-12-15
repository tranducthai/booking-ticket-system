import { useMutation, useQueries } from "@tanstack/react-query";
import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { eventsApi } from "../../api/events";
import { ticketsApi, type HolderLookup, type ScanLookup } from "../../api/tickets";
import { formatDateTime } from "../../lib/format";

const SAME_CODE_PAUSE_MS = 4000; // the camera keeps seeing the same QR for a few seconds after a scan

type Scan = { code: string; lookup: ScanLookup; admittedAt: string | null };

/**
 * Gate screen: point the camera at the visitor's ticket QR — no event to pick, the event comes from the
 * signed QR and ticket-service only accepts an event that is on now. A scan shows the event and the holder
 * (CCCD to compare with their ID card, past check-ins); "Xác nhận check-in" then marks the ticket used.
 */
export default function CheckerScanPage() {
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const lookup = useMutation({
    mutationFn: (code: string) => ticketsApi.scanLookup(code).then((l) => ({ code, lookup: l, admittedAt: null })),
    onMutate: () => {
      setScan(null);
      setError(null);
    },
    onSuccess: setScan,
    onError: (err) => setError(apiErrorMessage(err, "Không đọc được mã.")),
    onSettled: () => {
      busyRef.current = false;
    },
  });

  const admit = useMutation({
    mutationFn: (code: string) => ticketsApi.scanCheckIn(code),
    onSuccess: (ticket) => setScan((s) => (s ? { ...s, admittedAt: ticket.checkedInAt ?? new Date().toISOString() } : s)),
    onError: (err) => setError(apiErrorMessage(err, "Không check-in được vé này.")),
  });

  const submit = useCallback(
    (code: string) => {
      if (busyRef.current) return;
      const now = Date.now();
      if (code === lastRef.current.code && now - lastRef.current.at < SAME_CODE_PAUSE_MS) return;
      lastRef.current = { code, at: now };
      busyRef.current = true;
      admit.reset();
      lookup.mutate(code);
    },
    [lookup, admit],
  );

  // On a phone the result sits under the camera: bring it into view after every scan / check-in / refusal.
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scan || error) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scan, error]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  // Camera loop: draw a frame to a canvas ~8 times a second and let jsQR look for a code in it.
  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    let timer: number | undefined;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        const tick = () => {
          if (cancelled) return;
          if (video.readyState >= 2 && ctx && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
            if (found?.data) submit(found.data);
          }
          timer = window.setTimeout(tick, 125);
        };
        tick();
      } catch (err) {
        setCameraError(
          (err as Error).name === "NotAllowedError"
            ? "Chưa cho phép dùng camera — hãy cấp quyền camera cho trang này rồi bật lại."
            : "Không mở được camera. Bạn vẫn có thể dán nội dung mã ở bên dưới.",
        );
        setCameraOn(false);
      }
    })();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [cameraOn, submit]);

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl">Soát vé</h1>
        <p className="mt-1 text-sm text-ink-500">Bật camera và đưa mã QR trên vé của khách vào khung hình.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="relative aspect-square w-full bg-ink-900">
          <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cameraOn ? "" : "hidden"}`} />
          {cameraOn && (
            <div className="pointer-events-none absolute inset-8 rounded-2xl border-4 border-white/70" aria-hidden />
          )}
          {!cameraOn && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/70">
              Camera đang tắt
            </div>
          )}
        </div>
        <div className="p-4">
          {cameraError && <p className="mb-3 text-sm text-red-600">{cameraError}</p>}
          <button
            onClick={() => {
              setCameraError(null);
              if (cameraOn) stopCamera();
              else setCameraOn(true);
            }}
            className="btn-primary w-full py-3 text-base"
          >
            {cameraOn ? "Tắt camera" : "Bật camera quét QR"}
          </button>
        </div>
      </div>

      <div ref={resultRef} className="scroll-mt-20" aria-hidden />
      {lookup.isPending && <p className="text-center text-sm text-ink-500">Đang tải thông tin...</p>}
      {error && <p className="card p-4 text-center text-sm text-ink-600">{error}</p>}
      {scan && (
        <ScanResult
          scan={scan}
          admitting={admit.isPending}
          onAdmit={() => admit.mutate(scan.code)}
          onNext={() => {
            setScan(null);
            setError(null);
            lastRef.current = { code: "", at: 0 };
          }}
        />
      )}

      <details className="card p-4">
        <summary className="cursor-pointer text-sm font-semibold text-ink-700">Không quét được? Nhập mã thủ công</summary>
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) {
              submit(manual.trim());
              setManual("");
            }
          }}
        >
          <textarea
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="TBX2.… (nội dung mã QR) — máy quét USB cũng nhập vào đây"
            className="input min-h-[80px] font-mono text-xs"
          />
          <button type="submit" disabled={!manual.trim() || lookup.isPending} className="btn-secondary">
            Kiểm tra mã
          </button>
        </form>
      </details>
    </div>
  );
}

/** The scanned ticket holder's account details and past check-ins. */
function HolderCard({ holder }: { holder: HolderLookup }) {
  const { account, history } = holder;
  const eventIds = [...new Set(history.map((h) => h.eventId))];
  const eventQueries = useQueries({
    queries: eventIds.map((id) => ({ queryKey: ["event", id], queryFn: () => eventsApi.getById(id), staleTime: 5 * 60_000, retry: false })),
  });
  const titleOf = new Map<string, string>();
  eventQueries.forEach((q) => q.data && titleOf.set(q.data.id, q.data.title));

  const rows: Array<[string, string | null | undefined]> = [
    ["Số CCCD", holder.nationalId],
    ["Email", account?.email],
    ["Số điện thoại", account?.phone],
    ["Ngày sinh", account?.dateOfBirth?.slice(0, 10).split("-").reverse().join("/")],
  ];

  return (
    <>
      <div className="card p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Thông tin tài khoản</p>
        <div className="mt-3 flex items-center gap-3">
          {account?.avatarUrl && <img src={account.avatarUrl} alt="" className="h-14 w-14 rounded-full object-cover" />}
          <p className="text-lg font-extrabold text-ink-900">{account?.fullName ?? "—"}</p>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-ink-500">{label}</dt>
              <dd className="text-right font-semibold text-ink-900">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="card p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Lịch sử check-in</p>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">Chưa có lượt check-in nào.</p>
        ) : (
          <ul className="mt-2 divide-y divide-ink-100 text-sm">
            {history.map((h) => (
              <li key={h.ticketId} className="py-2.5">
                <p className="font-semibold text-ink-800">{titleOf.get(h.eventId) ?? "Sự kiện"}</p>
                <p className="text-xs text-ink-500">
                  {formatDateTime(h.checkedInAt)} · Vé <span className="font-mono">#{h.ticketId.slice(0, 8)}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * What the gate decides on: the ticket's event, whether it can still be used, and the holder.
 * After "Xác nhận check-in" it turns into the success screen, with the CCCD still there to compare.
 */
function ScanResult({ scan, admitting, onAdmit, onNext }: { scan: Scan; admitting: boolean; onAdmit: () => void; onNext: () => void }) {
  const { lookup, admittedAt } = scan;
  const ev = lookup.event;
  const eventLine = (
    <>
      <p className="font-bold text-ink-900">{ev.title}</p>
      <p className="text-sm text-ink-500">
        {formatDateTime(ev.startTime)}
        {ev.venueName ? ` · ${ev.venueName}` : ""}
      </p>
    </>
  );

  if (admittedAt) {
    return (
      <>
        <div className="card overflow-hidden" role="status" aria-live="polite">
          <div className="flex flex-col items-center bg-emerald-500 px-5 py-7 text-center text-white">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20">
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <p className="mt-3 text-2xl font-extrabold">Check-in thành công</p>
            <p className="mt-1 text-sm text-white/90">Lúc {formatDateTime(admittedAt)} · Vé #{lookup.ticketId.slice(0, 8)}</p>
          </div>
          <div className="space-y-3 p-5">
            {eventLine}
            <div className="rounded-xl bg-ink-50 px-4 py-3">
              <p className="text-xs text-ink-500">Chủ vé</p>
              <p className="text-lg font-extrabold text-ink-900">{lookup.account?.fullName ?? "—"}</p>
              <p className="mt-1 text-sm text-ink-600">
                CCCD <span className="font-mono font-bold tracking-wider text-ink-900">{lookup.nationalId}</span>
              </p>
            </div>
            <button type="button" onClick={onNext} className="btn-primary w-full py-3 text-base">
              Quét vé tiếp theo
            </button>
          </div>
        </div>
      </>
    );
  }

  const usable = lookup.status === "ISSUED";
  return (
    <>
      <div className="card space-y-4 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Vé của sự kiện</p>
          <div className="mt-1">{eventLine}</div>
        </div>
        {usable ? (
          <>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Đối chiếu số CCCD bên dưới với giấy tờ của khách trước khi xác nhận.</p>
            <button type="button" onClick={onAdmit} disabled={admitting} className="btn-primary w-full bg-emerald-600 py-3 text-base hover:bg-emerald-700">
              {admitting ? "Đang check-in…" : "Xác nhận check-in"}
            </button>
          </>
        ) : (
          <p className="rounded-lg bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700">
            {lookup.status === "USED"
              ? `Vé đã được check-in${lookup.checkedInAt ? ` lúc ${formatDateTime(lookup.checkedInAt)}` : ""} — không cho vào lần nữa.`
              : "Vé đã bị hủy — không dùng được."}
          </p>
        )}
      </div>
      <HolderCard holder={lookup} />
    </>
  );
}
