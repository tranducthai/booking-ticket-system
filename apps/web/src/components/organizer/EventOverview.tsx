import type { EventItem } from "../../api/types";
import { CUSTOMER_URL } from "../../lib/area";
import { formatDateTime, formatDateTimeRange } from "../../lib/format";
import { ImageGallery } from "../ui/ImageGallery";
import { RichContent } from "../ui/RichContent";
import { RichText } from "../ui/RichText";
import { TicketSalesBreakdown } from "./TicketSalesBreakdown";

/** The event's page as a buyer reads it (read-only), with a link to the real public page. */
export function EventOverview({ event }: { event: EventItem }) {
  // Buyers can open the page only while it is public (a canceled one that was public stays readable).
  const hasPublicPage = !!event.isPublic && (event.status === "PUBLISHED" || event.status === "CANCELED");
  const image = event.bannerUrl || event.posterUrl;
  const address = event.isOnline ? `Sự kiện trực tuyến · ${event.venueName}` : `${event.venueName} · ${event.venueAddress}`;

  return (
    <div className="card overflow-hidden">
      {image && <img src={image} alt={event.title} className="aspect-[16/6] w-full object-cover" />}
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-ink-800">Thông tin sự kiện</h3>
          {hasPublicPage ? (
            <a href={`${CUSTOMER_URL}/events/${event.id}`} target="_blank" rel="noreferrer" className="btn-secondary">
              Xem trang công khai ↗
            </a>
          ) : (
            <p className="text-sm text-ink-400">Chưa có trang công khai — sự kiện chưa hiện trên web.</p>
          )}
        </div>

        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <Info label="Thời gian">{formatDateTimeRange(event.startTime, event.endTime)}</Info>
          <Info label="Địa điểm">{address}</Info>
          {event.category && <Info label="Danh mục">{event.category.name}</Info>}
          {event.salesStartTime && <Info label="Mở bán">{formatDateTime(event.salesStartTime)}</Info>}
          {event.salesEndTime && <Info label="Ngừng bán">{formatDateTime(event.salesEndTime)}</Info>}
          {event.minAge != null && <Info label="Độ tuổi">Từ {event.minAge} tuổi</Info>}
          {event.lineup && event.lineup.length > 0 && <Info label="Nghệ sĩ">{event.lineup.map((l) => l.artist.name).join(", ")}</Info>}
        </dl>

        <section>
          <h4 className="text-sm font-bold text-ink-700">Giới thiệu</h4>
          {event.description ? <RichContent value={event.description} className="mt-2" /> : <p className="mt-2 text-sm text-ink-400">Chưa có nội dung giới thiệu.</p>}
        </section>

        <TicketSalesBreakdown event={event} />

        {event.galleryUrls.length > 0 && <ImageGallery urls={event.galleryUrls} alt={event.title} />}

        {event.zoneMapUrl && (
          <section>
            <h4 className="text-sm font-bold text-ink-700">Sơ đồ khu vực</h4>
            <img src={event.zoneMapUrl} alt="Sơ đồ khu vực" className="mt-2 max-h-[420px] w-full rounded-xl object-contain" />
          </section>
        )}

        {(event.organizerName || event.organizerDescription) && (
          <section>
            <h4 className="text-sm font-bold text-ink-700">Ban tổ chức</h4>
            {event.organizerName && <p className="mt-2 text-sm font-semibold text-ink-900">{event.organizerName}</p>}
            {event.organizerDescription && <RichContent value={event.organizerDescription} className="mt-1" />}
          </section>
        )}

        {event.terms && (
          <section>
            <h4 className="text-sm font-bold text-ink-700">Điều khoản</h4>
            <RichText text={event.terms} className="mt-2" />
          </section>
        )}
      </div>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-ink-500">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink-900">{children}</dd>
    </div>
  );
}
