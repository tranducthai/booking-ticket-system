#!/usr/bin/env node
/**
 * Mock artists for ONE organizer (default organizer@test.com): made-up performers with a profile, a membership-card
 * plan, and a place in the lineup of some of that organizer's events. Created by an admin on the organizer's behalf
 * (so they start approved). Safe to re-run: an artist whose name already exists is reused, a lineup place that
 * already exists is left alone.
 *
 *   node scripts/seed-organizer-artists.mjs [--organizer=organizer@test.com]
 *
 * Needs the stack up and an ADMIN account (ADMIN_EMAIL / ADMIN_PASSWORD, defaults to the local load-test admin).
 */
const ORGANIZER_EMAIL = process.argv.find((a) => a.startsWith("--organizer="))?.split("=")[1] ?? "organizer@test.com";
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "loadtest-admin@loadtest.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "LoadTest@123456";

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

const ARTISTS = [
  { name: "Minh Quang Acoustic", seed: "minhquang", price: 99000, events: ["VNStage Acoustic: Chuyện Của Phố", "VNStage Live: Đêm Nhạc Mùa Đông"], bio: "Ca sĩ kiêm nhạc sĩ theo phong cách acoustic mộc mạc, hát về phố và những chuyến đi." },
  { name: "Linh Chi", seed: "linhchi", price: 149000, events: ["VNStage Live: Đêm Nhạc Mùa Đông", "VNStage Countdown Party 2027"], bio: "Giọng ca pop ballad trẻ với chất giọng ấm, được yêu thích qua các đêm nhạc phòng trà." },
  { name: "DJ Nova", seed: "djnova", price: 199000, events: ["VNStage Countdown Party 2027", "VNStage Summer Fest 2027"], bio: "DJ và nhà sản xuất âm nhạc điện tử, chuyên các sân khấu lễ hội ngoài trời." },
  { name: "Ban Nhạc Gió Mùa", seed: "giomua", price: 0, events: ["VNStage Summer Fest 2027"], bio: "Ban nhạc indie rock năm thành viên, nổi bật với những bản phối giàu năng lượng." },
  { name: "Nhóm Kịch Phố Đêm", seed: "phodem", price: 79000, events: ["VNStage Nhạc Kịch: Giấc Mơ Sài Gòn", "VNStage Comedy Night"], bio: "Nhóm diễn viên trẻ làm nhạc kịch và hài kịch về đời sống đô thị." },
];

const admin = (await api("POST", "/user/auth/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).accessToken;
const organizer = ((await api("GET", "/user/users?role=ORGANIZER&limit=100", { token: admin })).data ?? []).find((u) => u.email === ORGANIZER_EMAIL);
if (!organizer) throw new Error(`Không tìm thấy organizer ${ORGANIZER_EMAIL}`);

const existing = await api("GET", "/event/artists?limit=100");
const known = Array.isArray(existing) ? existing : (existing.data ?? []);
const events = (await api("GET", `/event/events/admin?organizerId=${organizer.id}&limit=100`, { token: admin })).data ?? [];
// Several events can share a title: use the one that has sold the most.
const eventByTitle = new Map();
for (const e of events) if (!eventByTitle.has(e.title) || (e.ticketsSold ?? 0) > (eventByTitle.get(e.title).ticketsSold ?? 0)) eventByTitle.set(e.title, e);

for (const spec of ARTISTS) {
  let artist = known.find((a) => a.name === spec.name);
  const reused = !!artist;
  if (!artist) {
    artist = await api("POST", "/event/artists", {
      token: admin,
      body: {
        name: spec.name,
        organizerId: organizer.id,
        avatarUrl: `https://picsum.photos/seed/${spec.seed}-avatar/400/400`,
        coverUrl: `https://picsum.photos/seed/${spec.seed}-cover/1280/480`,
        bio: `${spec.bio}\n\nNghệ sĩ hư cấu — dữ liệu mẫu để thử nghiệm hệ thống.`,
      },
    });
  }
  await api("PUT", `/event/artists/${artist.id}/membership-plan`, {
    token: admin,
    body: { name: `Fan Club ${spec.name}`, price: spec.price, durationDays: 365, discountPercent: spec.price ? 10 : 5, presaleHours: spec.price ? 48 : 24, benefits: "Ưu tiên khu fanzone\nQuà tặng dành cho thành viên", isActive: true },
  });
  let added = 0;
  for (const title of spec.events) {
    const event = eventByTitle.get(title);
    if (!event) continue;
    const detail = await api("GET", `/event/events/${event.id}`, { token: admin });
    if (detail.lineup?.some((l) => l.artistId === artist.id)) continue;
    await api("POST", `/event/events/${event.id}/artists`, { token: admin, body: { artistId: artist.id } });
    added++;
  }
  console.log(`✓ ${spec.name}${reused ? " (đã có)" : ""} — thẻ ${spec.price ? `${spec.price.toLocaleString("vi-VN")}đ` : "miễn phí"}, thêm vào ${added} sự kiện`);
}
