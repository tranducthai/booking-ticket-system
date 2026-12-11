import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { tr } from "../../i18n";

/**
 * The confirm step before canceling something the user paid for (a ticket, a membership card):
 * the name, the no-refund notes, a link to the cancel policy, then "Hủy" / the red confirm button.
 */
export function CancelConfirmDialog({
  title,
  subtitle,
  notes,
  confirmLabel,
  pendingLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  subtitle?: string;
  notes: ReactNode[];
  confirmLabel: string;
  pendingLabel: string;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="cancel-confirm-title" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex flex-col items-center text-center">
          <h2 id="cancel-confirm-title" className="text-lg font-bold text-ink-900">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
        </div>

        <ul className="mt-5 space-y-2 rounded-xl bg-ink-50 p-4 text-sm text-ink-700">
          {notes.map((note, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-400" />
              <span>{note}</span>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-center text-sm text-ink-500">
          {tr("Xem đầy đủ")}{" "}
          <Link to="/cancel-policy" target="_blank" rel="noopener" className="font-semibold text-brand-600 hover:underline">
            {tr("Chính sách hủy vé")}
          </Link>
        </p>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} disabled={pending} className="btn-secondary py-2.5">
            {tr("Hủy")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
