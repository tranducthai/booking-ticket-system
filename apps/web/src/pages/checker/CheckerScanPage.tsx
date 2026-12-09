import { useMutation, useQueries, useQuery } from "@tanstack/react-query";
import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { eventsApi } from "../../api/events";
import { ticketsApi, type HolderLookup } from "../../api/tickets";
import { formatDateTime } from "../../lib/format";

const EVENT_KEY = "ticketbox.checker.event";
const SAME_CODE_PAUSE_MS = 4000; // the camera keeps seeing the same QR for a few seconds after a scan


/**
 * Gate screen: pick the event, point the camera at the visitor's ticket QR. A scan shows the holder's account details
 * and check-in history — a read-only lookup, nothing is marked used.
 */
export default function CheckerScanPage() {
  const [eventId, setEventId] = useState(() => {
    try {
      return localStorage.getItem(EVENT_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [holder, setHolder] = useState<HolderLookup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const { data: events = [] } = useQuery({
    queryKey: ["checker", "events"],
    // Anything that has not ended yet is a candidate for the gate — including a multi-day event that started earlier.
    queryFn: () => eventsApi.search({ limit: 50, endDateFrom: new Date().toISOString() }).then((r) => r.data),
  });

  const lookup = useMutation({
    mutationFn: (code: string) => ticketsApi.lookupHolder(eventId, code),
    onMutate: () => {
      setHolder(null);
      setError(null);
    },
    onSuccess: setHolder,
    onError: (err) => setError(apiErrorMessage(err, "Không đọc được mã.")),
    onSettled: () => {
      busyRef.current = false;
    },
  });

  const submit = useCallback(
    (code: string) => {
      if (!eventId || busyRef.current) return;
      const now = Date.now();
      if (code === lastRef.current.code && now - lastRef.current.at < SAME_CODE_PAUSE_MS) return;
      lastRef.current = { code, at: now };
      busyRef.current = true;
      lookup.mutate(code);
    },
    [eventId, lookup],
  );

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
        <p className="mt-1 text-sm text-ink-500">Chọn sự kiện, bật camera và đưa mã QR trên vé của khách vào khung hình.</p>
      </div>

      <div className="card p-4">
        <label className="label">Sự kiện đang soát vé</label>
        <select
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value);
            setHolder(null);
            setError(null);
            try {
              localStorage.setItem(EVENT_KEY, e.target.value);
            } catch {
              /* private mode: the choice just isn't remembered */
            }
          }}
          className="input"
        >
          <option value="">— Chọn sự kiện —</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} · {formatDateTime(e.startTime)}
            </option>
          ))}
        </select>
      </div>

      <div className="card overflow-hidden">
        <div className="relative aspect-square w-full bg-ink-900">
          <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cameraOn ? "" : "hidden"}`} />
          {cameraOn && (
            <div className="pointer-events-none absolute inset-8 rounded-2xl border-4 border-white/70" aria-hidden />
          )}
          {!cameraOn && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/70">
              {eventId ? "Camera đang tắt" : "Chọn sự kiện trước khi bật camera"}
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
            disabled={!eventId}
            className="btn-primary w-full py-3 text-base"
          >
            {cameraOn ? "Tắt camera" : "Bật camera quét QR"}
          </button>
        </div>
      </div>

      {lookup.isPending && <p className="text-center text-sm text-ink-500">Đang tải thông tin...</p>}
      {error && <p className="card p-4 text-center text-sm text-ink-600">{error}</p>}
      {holder && <HolderCard holder={holder} />}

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
          <button type="submit" disabled={!eventId || !manual.trim() || lookup.isPending} className="btn-secondary">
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
