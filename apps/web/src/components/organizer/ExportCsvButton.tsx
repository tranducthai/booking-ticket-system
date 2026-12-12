import { useState } from "react";
import { apiErrorMessage } from "../../api/client";

/**
 * "Xuất CSV" for a back-office list. `onExport` fetches what it needs and calls downloadCsv (lib/csv.ts);
 * the button shows progress meanwhile, since an export may load several pages.
 */
export function ExportCsvButton({ onExport, label = "Xuất CSV", className = "btn-secondary" }: { onExport: () => Promise<void> | void; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await onExport();
    } catch (err) {
      alert(apiErrorMessage(err, "Không thể xuất CSV."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={() => void run()} disabled={busy} className={className}>
      {busy ? "Đang xuất..." : label}
    </button>
  );
}
