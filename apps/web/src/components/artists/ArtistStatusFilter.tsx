import type { ArtistStatus } from "../../api/types";
import { tr } from "../../i18n";

export type ArtistStatusFilterValue = "ALL" | ArtistStatus;

const OPTIONS: Array<{ value: ArtistStatusFilterValue; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "APPROVED", label: "Đang hoạt động" },
  { value: "PENDING", label: "Đang chờ duyệt" },
  { value: "REJECTED", label: "Bị từ chối" },
];

/** Tất cả / Đang hoạt động / Đang chờ duyệt / Bị từ chối — shared by the admin and organizer artist lists. */
export function ArtistStatusFilter({ value, onChange }: { value: ArtistStatusFilterValue; onChange: (v: ArtistStatusFilterValue) => void }) {
  return (
    <div className="segmented">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`segment ${value === o.value ? "segment-active" : ""}`}
        >
          {tr(o.label)}
        </button>
      ))}
    </div>
  );
}
