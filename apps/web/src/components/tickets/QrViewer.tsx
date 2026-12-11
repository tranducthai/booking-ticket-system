import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { tr } from "../../i18n";

/** A ticket QR as a thumbnail; pressing it opens a big version with a download button (PNG). */
export function QrViewer({ value, size = 150, title, fileName = "ve-qr" }: { value: string; size?: number; title?: string; fileName?: string }) {
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const download = () => {
    const el = canvas.current;
    if (!el) return;
    const a = document.createElement("a");
    a.href = el.toDataURL("image/png");
    a.download = `${fileName}.png`;
    a.click();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={tr("Bấm để phóng to")}
        className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 transition-shadow hover:shadow-pop"
      >
        <QRCodeSVG value={value} size={size} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={tr("Mã QR của vé")}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
            {title && <p className="mb-4 line-clamp-2 font-bold text-ink-900">{title}</p>}
            {/* Drawn at 600px so the saved image stays sharp; shown at 288px. */}
            <QRCodeCanvas ref={canvas} value={value} size={600} marginSize={2} style={{ width: 288, height: 288 }} className="mx-auto rounded-lg" />
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={download} className="btn-primary flex-1 py-3">
                {tr("Tải xuống")}
              </button>
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1 py-3">
                {tr("Đóng")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
