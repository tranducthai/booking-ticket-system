import { eventStatusLabel, type AdminEventRow } from "../api/events";
import type { Artist, ArtistStatus, MyArtist, Role, TicketMode, User } from "../api/types";
import { csvDate, downloadCsv, type CsvValue } from "./csv";

/**
 * The back-office CSV exports (organizer: events, artists; admin: events, artists, users): which columns each
 * list gets. Labels stay Vietnamese like the consoles themselves.
 */

const TICKET_MODE_LABEL: Record<TicketMode, string> = { GENERAL: "Vé thường", SEATMAP: "Sơ đồ ghế", FREE_ENTRY: "Vào cửa tự do" };
const ARTIST_STATUS_LABEL: Record<ArtistStatus, string> = { APPROVED: "Đang hoạt động", PENDING: "Đang chờ duyệt", REJECTED: "Bị từ chối" };
const ROLE_LABEL: Record<Role, string> = { CUSTOMER: "Khách hàng", ORGANIZER: "Ban tổ chức", ADMIN: "Quản trị", CHECKER: "Người soát vé" };

/** `organizerName` given (admin) adds the "Ban tổ chức" column. */
export function exportEventsCsv(events: AdminEventRow[], organizerName?: (organizerId: string) => string) {
  const header = [
    "Mã sự kiện",
    "Tên sự kiện",
    "Danh mục",
    ...(organizerName ? ["Ban tổ chức"] : []),
    "Trạng thái",
    "Bắt đầu",
    "Kết thúc",
    "Hình thức",
    "Địa điểm",
    "Địa chỉ",
    "Tỉnh/thành",
    "Loại vé",
    "Vé đã bán",
    "Tổng số vé",
    "Mở bán",
    "Đóng bán",
    "Yêu cầu hủy lúc",
    "Lý do từ chối / hủy",
    "Ngày tạo",
  ];
  const rows = events.map((e): CsvValue[] => [
    e.id,
    e.title,
    e.category?.name,
    ...(organizerName ? [organizerName(e.organizerId)] : []),
    eventStatusLabel(e),
    csvDate(e.startTime),
    csvDate(e.endTime),
    e.isOnline ? "Online" : "Trực tiếp",
    e.venueName,
    e.venueAddress,
    e.province,
    TICKET_MODE_LABEL[e.ticketMode] ?? e.ticketMode,
    e.ticketMode === "FREE_ENTRY" ? "" : e.ticketsSold,
    e.ticketMode === "FREE_ENTRY" ? "" : e.ticketsTotal,
    csvDate(e.salesStartTime),
    csvDate(e.salesEndTime),
    csvDate(e.cancelRequestedAt),
    e.status === "REJECTED" ? e.rejectedReason : e.status === "CANCELED" ? e.cancelReason : e.cancelRequestReason,
    csvDate(e.createdAt),
  ]);
  downloadCsv("su-kien", header, rows);
}

const socials = (links: Artist["socialLinks"]) =>
  Object.entries(links ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");

/** An organizer's own list (MyArtist) also carries its event and membership-card counts. */
export function exportArtistsCsv(artists: Array<Artist | MyArtist>) {
  const mine = artists.some((a) => "assignedEventCount" in a);
  const header = [
    "Mã nghệ sĩ",
    "Tên nghệ sĩ",
    "Trạng thái",
    "Đã xác minh",
    ...(mine ? ["Sự kiện đang được gán", "Thẻ thành viên đang hoạt động"] : []),
    "Mạng xã hội",
    "Lý do từ chối",
    "Ngày tạo",
  ];
  const rows = artists.map((a): CsvValue[] => {
    const m = a as Partial<MyArtist>;
    return [
      a.id,
      a.name,
      a.status ? ARTIST_STATUS_LABEL[a.status] : "",
      a.isVerified ? "Có" : "Không",
      ...(mine ? [m.assignedEventCount ?? 0, m.activeCards ?? ""] : []),
      socials(a.socialLinks),
      a.status === "REJECTED" ? a.rejectedReason : "",
      csvDate(a.createdAt),
    ];
  });
  downloadCsv("nghe-si", header, rows);
}

export function exportUsersCsv(users: User[]) {
  const header = ["Mã người dùng", "Họ tên", "Email", "Số điện thoại", "Vai trò", "Email đã xác minh", "Trạng thái", "Ngày tham gia"];
  const rows = users.map((u): CsvValue[] => [
    u.id,
    u.fullName,
    u.email,
    u.phone,
    ROLE_LABEL[u.role] ?? u.role,
    u.emailVerifiedAt ? "Có" : "Không",
    u.isLocked ? "Đã khóa" : "Hoạt động",
    csvDate(u.createdAt),
  ]);
  downloadCsv("nguoi-dung", header, rows);
}
