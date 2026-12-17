#!/usr/bin/env node
/**
 * Mock events for the admin tabs that would otherwise be empty: "Chờ duyệt" (submitted, waiting) and "Bị từ chối"
 * (submitted, then rejected with a reason). Only an organizer may submit, so they belong to the local test
 * organizer account (renamed to a readable sample name). Safe to re-run: an existing title is skipped.
 *
 *   node scripts/seed-review-states.mjs
 *
 * Needs the stack up, plus an ADMIN and an ORGANIZER account (defaults: the local load-test ones).
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "loadtest-admin@loadtest.local";
const ORGANIZER_EMAIL = process.env.ORGANIZER_EMAIL ?? "loadtest-organizer@loadtest.local";
const PASSWORD = process.env.SEED_PASSWORD ?? "LoadTest@123456";
const DAY = 86_400_000;

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 250)}`);
  return text ? JSON.parse(text) : undefined;
}

const PENDING = [
  { title: "Đêm Nhạc Trịnh: Hạ Trắng", cat: "am-nhac", venue: "Nhà hát Thành phố", days: 40, price: 400000 },
  { title: "Hội Chợ Sách Cuối Năm 2026", cat: "tham-quan-trai-nghiem", venue: "Công viên Lê Văn Tám", days: 25, price: 50000 },
  { title: "Workshop Cắm Hoa Ngày Tết", cat: "hoi-thao-workshop", venue: "Không gian Sáng tạo", days: 55, price: 350000 },
  { title: "Giải Bóng Rổ 3x3 Mùa Xuân", cat: "the-thao", venue: "Nhà thi đấu Phú Thọ", days: 65, price: 150000 },
];
const REJECTED = [
  { title: "Lễ Hội Pháo Hoa Tự Phát 2027", cat: "tham-quan-trai-nghiem", venue: "Bãi đất trống Quận 2", days: 30, price: 100000, reason: "Chưa có giấy phép tổ chức bắn pháo hoa của cơ quan có thẩm quyền." },
  { title: "Đại Nhạc Hội Chưa Rõ Địa Điểm", cat: "am-nhac", venue: "Đang cập nhật", days: 45, price: 800000, reason: "Địa điểm tổ chức chưa rõ ràng, vui lòng bổ sung địa chỉ cụ thể." },
  { title: "Khoá Học Làm Giàu Cấp Tốc", cat: "hoi-thao-workshop", venue: "Khách sạn Trung Tâm", days: 20, price: 990000, reason: "Nội dung giới thiệu có cam kết lợi nhuận không kiểm chứng được." },
];

const login = async (email) => await api("POST", "/user/auth/login", { body: { email, password: PASSWORD } });
const admin = (await login(ADMIN_EMAIL)).accessToken;
const organizer = await login(ORGANIZER_EMAIL);
await api("PATCH", `/user/users/${organizer.user.id}/partner`, { token: admin, body: { fullName: "Nhà Tổ Chức Mẫu", phone: null, organizerDescription: "Tài khoản dữ liệu mẫu để thử nghiệm." } });
const categories = await api("GET", "/event/categories");

for (const spec of [...PENDING, ...REJECTED]) {
  const found = (await api("GET", `/event/events/admin?q=${encodeURIComponent(spec.title)}&limit=5`, { token: admin })).data ?? [];
  if (found.some((e) => e.title === spec.title)) {
    console.log(`- ${spec.title} (đã có, bỏ qua)`);
    continue;
  }
  const start = new Date(Date.now() + spec.days * DAY);
  start.setHours(19, 0, 0, 0);
  const token = organizer.accessToken;
  const event = await api("POST", "/event/events", {
    token,
    body: {
      categoryId: (categories.find((c) => c.slug === spec.cat) ?? categories[0]).id,
      title: spec.title,
      description: `<p><strong>${spec.title}</strong> tại ${spec.venue}.</p><p><em>Dữ liệu mẫu để thử nghiệm hệ thống.</em></p>`,
      bannerUrl: `https://picsum.photos/seed/review-${spec.days}/1280/720`,
      venueName: spec.venue,
      venueAddress: `${spec.venue}, TP. Hồ Chí Minh`,
      province: "TP. Hồ Chí Minh",
      streetAddress: spec.venue,
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
      ticketMode: "GENERAL",
      organizerName: "Nhà Tổ Chức Mẫu",
      maxTicketsPerAccount: 6,
    },
  });
  await api("POST", `/event/events/${event.id}/ticket-types`, { token, body: { name: "Vé thường", price: spec.price, quantityTotal: 200 } });
  await api("POST", `/event/events/${event.id}/submit`, { token });
  if (spec.reason) {
    await api("PATCH", `/event/events/${event.id}/reject`, { token: admin, body: { reason: spec.reason } });
  }
  console.log(`✓ ${spec.title} — ${spec.reason ? "bị từ chối" : "chờ duyệt"}`);
}
