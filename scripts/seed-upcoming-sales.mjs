#!/usr/bin/env node
/**
 * Mock events for the home page's "Sắp mở bán" tab: approved and public, with ticket sales opening some days from
 * now, a tall poster and a few ticket tiers. Created by an admin on behalf of an organizer (default
 * organizer@test.com). Safe to re-run: an event whose title already exists is skipped.
 *
 *   node scripts/seed-upcoming-sales.mjs [--organizer=organizer@test.com]
 *
 * Needs the stack up and an ADMIN account (ADMIN_EMAIL / ADMIN_PASSWORD, defaults to the local load-test admin).
 */
const ORGANIZER_EMAIL = process.argv.find((a) => a.startsWith("--organizer="))?.split("=")[1] ?? "organizer@test.com";
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "loadtest-admin@loadtest.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "LoadTest@123456";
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

/** salesIn / showIn: days from today until sales open / until the show. */
const EVENTS = [
  { title: "Say Hello 2027: Đại Nhạc Hội Chào Năm Mới", cat: "am-nhac", venue: "Công viên Sáng Tạo", salesIn: 2, showIn: 30, seed: "sayhello", tiers: [["GA", 600000, 3000], ["VIP", 1500000, 500]] },
  { title: "Fancon DJ Nova: The First Light", cat: "am-nhac", venue: "Trung tâm Hội chợ SECC", salesIn: 4, showIn: 45, seed: "firstlight", tiers: [["Phổ thông", 800000, 2000], ["Fanzone", 1800000, 400]] },
  { title: "Gala Giải Thưởng Âm Nhạc Trẻ 2027", cat: "am-nhac", venue: "Cung Văn hoá Hữu nghị", salesIn: 7, showIn: 55, seed: "gala", tiers: [["Hạng B", 700000, 900], ["Hạng A", 1200000, 500], ["SVIP", 3000000, 80]] },
  { title: "Nhạc Kịch: Đêm Phố Không Ngủ", cat: "san-khau-nghe-thuat", venue: "Nhà hát Thành phố", salesIn: 9, showIn: 40, seed: "demphodem", tiers: [["Hạng C", 300000, 200], ["Hạng A", 700000, 150]] },
  { title: "Giải Chạy Đêm Thành Phố 2027", cat: "the-thao", venue: "Dinh Độc Lập", salesIn: 12, showIn: 70, seed: "nightrun", tiers: [["5km", 250000, 1500], ["10km", 400000, 1000], ["21km", 600000, 500]] },
];

const admin = (await api("POST", "/user/auth/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).accessToken;
const organizer = ((await api("GET", "/user/users?role=ORGANIZER&limit=100", { token: admin })).data ?? []).find((u) => u.email === ORGANIZER_EMAIL);
if (!organizer) throw new Error(`Không tìm thấy organizer ${ORGANIZER_EMAIL}`);
const categories = await api("GET", "/event/categories");

/** `days` from today at `hour`:00. */
const at = (days, hour) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};

for (const spec of EVENTS) {
  const found = (await api("GET", `/event/events?keyword=${encodeURIComponent(spec.title)}&limit=5`)).data ?? [];
  if (found.some((e) => e.title === spec.title)) {
    console.log(`- ${spec.title} (đã có, bỏ qua)`);
    continue;
  }
  const salesStart = at(spec.salesIn, 12);
  const start = at(spec.showIn, 19);
  const event = await api("POST", "/event/events", {
    token: admin,
    body: {
      categoryId: (categories.find((c) => c.slug === spec.cat) ?? categories[0]).id,
      organizerId: organizer.id,
      title: spec.title,
      description: `<p><strong>${spec.title}</strong> tại ${spec.venue}. Vé mở bán lúc 12:00 ngày ${salesStart.toLocaleDateString("vi-VN")}.</p><p><em>Dữ liệu mẫu để thử nghiệm hệ thống.</em></p>`,
      bannerUrl: `https://picsum.photos/seed/${spec.seed}-banner/1280/720`,
      posterUrl: `https://picsum.photos/seed/${spec.seed}-poster/600/800`,
      venueName: spec.venue,
      venueAddress: `${spec.venue}, TP. Hồ Chí Minh`,
      province: "TP. Hồ Chí Minh",
      streetAddress: spec.venue,
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
      salesStartTime: salesStart.toISOString(),
      ticketMode: "GENERAL",
      organizerName: organizer.fullName,
      maxTicketsPerAccount: 6,
    },
  });
  for (const [name, price, quantityTotal] of spec.tiers) {
    await api("POST", `/event/events/${event.id}/ticket-types`, { token: admin, body: { name, price, quantityTotal } });
  }
  await api("PATCH", `/event/events/${event.id}/approve`, { token: admin });
  await api("PATCH", `/event/events/${event.id}/public`, { token: admin, body: { isPublic: true } });
  console.log(`✓ ${spec.title} — mở bán ${salesStart.toLocaleString("vi-VN")}`);
}
