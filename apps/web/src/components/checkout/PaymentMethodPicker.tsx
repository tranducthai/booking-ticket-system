import type { ReactNode } from "react";
import { tr } from "../../i18n";
import { JCB, MASTERCARD, PAYPAL, VISA, type PaymentMark } from "./paymentMarks";

// Ids match GATEWAY_METHODS in payment-service (src/gateway/payment-gateway.interface.ts).
// "sepay": bank transfer via VietQR, confirmed by SePay's webhook. "paypal": redirect to
// PayPal (charged in USD at payment-service's fixed PAYPAL_VND_TO_USD_RATE), confirmed when
// PayPal sends the shopper back (GET /payments/return/paypal captures the order).
export type PaymentMethod = "sepay" | "paypal";

interface MethodOption {
  id: PaymentMethod;
  label: string;
  hint: string;
  icon: ReactNode;
  /** Card / wallet marks accepted through this method, shown under it. */
  accepts?: PaymentMark[];
}

const METHODS: MethodOption[] = [
  { id: "sepay", label: "Chuyển khoản ngân hàng (VietQR)", hint: "Quét mã VietQR bằng ứng dụng ngân hàng", icon: <QrIcon /> },
  {
    id: "paypal",
    label: "PayPal",
    hint: "Thẻ quốc tế hoặc ví PayPal (thanh toán bằng USD)",
    icon: <MarkGlyph mark={PAYPAL} />,
    accepts: [VISA, MASTERCARD, JCB],
  },
];

/** Radio list of payment methods: radio dot, icon tile, name, one-line hint, accepted card marks. */
export function PaymentMethodPicker({ value, onChange }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  return (
    <div className="mt-4" role="radiogroup" aria-label={tr("Phương thức thanh toán")}>
      <p className="text-sm font-bold text-ink-900">{tr("Phương thức thanh toán")}</p>
      <div className="mt-2 divide-y divide-ink-100 rounded-xl border border-ink-100">
        {METHODS.map((m) => {
          const active = value === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(m.id)}
              className={`flex w-full items-start gap-3 px-3 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                active ? "bg-brand-50" : "hover:bg-ink-50"
              }`}
            >
              <span
                aria-hidden
                className={`mt-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-brand-500" : "border-ink-300"}`}
              >
                {active && <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />}
              </span>
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-ink-100">
                {m.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-bold ${active ? "text-brand-700" : "text-ink-900"}`}>{tr(m.label)}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{tr(m.hint)}</span>
                {m.accepts && (
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {m.accepts.map((mark) => (
                      <span key={mark.title} title={mark.title} className="flex h-7 w-12 items-center justify-center rounded bg-white ring-1 ring-ink-100">
                        <MarkGlyph mark={mark} size={26} />
                        <span className="sr-only">{mark.title}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MarkGlyph({ mark, size = 20 }: { mark: PaymentMark; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={mark.hex} aria-hidden>
      <path d={mark.path} />
    </svg>
  );
}

/** Neutral QR glyph for bank transfer by VietQR (not the VietQR logo). */
function QrIcon() {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="#0E7490" strokeWidth={1.8} aria-hidden>
      <rect x="3.5" y="3.5" width="6" height="6" rx="1" />
      <rect x="14.5" y="3.5" width="6" height="6" rx="1" />
      <rect x="3.5" y="14.5" width="6" height="6" rx="1" />
      <path d="M14.5 14.5h2.5v2.5M20.5 14.5v0M14.5 20.5h2.5M20.5 18v2.5h-1.5" strokeLinecap="round" />
    </svg>
  );
}
