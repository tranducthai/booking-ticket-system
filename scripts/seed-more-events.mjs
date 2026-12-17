#!/usr/bin/env node
/**
 * Adds a batch of varied sample events (concerts, sport, theatre, workshops, family) on top of whatever exists:
 * GA events with several ticket tiers and seat-map events with zones, spread over the next months, each created
 * by an admin on behalf of an existing organizer, approved and made public. Same rules as every other client —
 * everything goes through the gateway. Safe to re-run: an event whose title already exists is skipped.
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/seed-more-events.mjs [--count=40]
 *
 * Needs the stack up and an ADMIN account (defaults to the local load-test admin). Marked as sample data in the description.
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "loadtest-admin@loadtest.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "LoadTest@123456";
const COUNT = Number(process.argv.find((a) => a.startsWith("--count="))?.split("=")[1] ?? 40);

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : undefined;
}

// [province, ward, [venue, street]...]
const PLACES = [
  ["TP. Hồ Chí Minh", "Phường Bến Nghé", ["Nhà hát Thành phố", "7 Công Trường Lam Sơn"], ["Sân vận động Phú Thọ", "1 Lữ Gia"], ["Nhà thi đấu Phú Thọ", "1 Lữ Gia"], ["Gem Center", "8 Nguyễn Bỉnh Khiêm"], ["Dinh Độc Lập", "135 Nam Kỳ Khởi Nghĩa"]],
  ["Thành phố Hà Nội", "Phường Hoàn Kiếm", ["Nhà hát Lớn Hà Nội", "1 Tràng Tiền"], ["Cung Văn hoá Hữu nghị", "91 Trần Hưng Đạo"], ["Sân vận động Mỹ Đình", "Đường Lê Đức Thọ"], ["Trung tâm Hội nghị Quốc gia", "Phạm Hùng"], ["Nhà hát Tuổi Trẻ", "11 Lý Thường Kiệt"]],
  ["Thành phố Đà Nẵng", "Phường Hải Châu", ["Cung thể thao Tiên Sơn", "Phan Đăng Lưu"], ["Công viên Biển Đông", "Võ Nguyên Giáp"], ["Trung tâm Hội chợ Triển lãm", "Hùng Vương"]],
  ["Tỉnh Lâm Đồng", "Phường 1", ["Quảng trường Lâm Viên", "Trần Quốc Toản"], ["Dalat Palace", "12 Trần Phú"]],
  ["Thành phố Cần Thơ", "Phường Ninh Kiều", ["Nhà hát Tây Đô", "Hòa Bình"], ["Sân vận động Cần Thơ", "Nguyễn Văn Cừ"]],
];
const CATS = {
  "am-nhac": { tiers: [["Standing", 600000, 1500], ["VIP", 1500000, 400], ["Fan Zone", 2500000, 150]], kinds: ["Live Concert", "Acoustic Night", "Rock Festival", "EDM Night", "Jazz Evening", "Indie Showcase", "Hip-hop Fest", "Bolero Đêm Nhạc"], artists: ["Mây Lang Thang", "Hà Anh Tuấn", "Đen Vâu", "Orange", "Min", "Vũ.", "Tăng Duy Tân", "Phương Ly", "Wren Evans", "Soobin", "Chillies", "Ngọt"] },
  "the-thao": { tiers: [["Khán đài B", 150000, 3000], ["Khán đài A", 300000, 1500], ["VIP", 800000, 200]], kinds: ["Giải bóng rổ", "Giải chạy 10K", "Giải Esports", "Giải cầu lông mở rộng", "Giải bóng đá phủi", "Giải MMA", "Giải Pickleball"], artists: ["Saigon Heat", "Hanoi Buffaloes", "Vietnam Open", "Sài Gòn Cup", "Mekong League"] },
  "san-khau-nghe-thuat": { tiers: [["Hạng C", 250000, 300], ["Hạng B", 450000, 200], ["Hạng A", 700000, 120]], kinds: ["Vở kịch", "Nhạc kịch", "Múa đương đại", "Hòa nhạc giao hưởng", "Xiếc nghệ thuật", "Cải lương", "Hài kịch"], artists: ["Nhà hát Kịch IDECAF", "Dàn nhạc Giao hưởng Việt Nam", "Nhà hát Tuổi Trẻ", "Sân khấu Phú Nhuận", "Hà Nội Dance"] },
  "hoi-thao-workshop": { tiers: [["Vé thường", 200000, 400], ["Vé Premium", 600000, 120]], kinds: ["Workshop Làm gốm", "Hội thảo Khởi nghiệp", "Workshop Nhiếp ảnh", "Hội thảo AI cho doanh nghiệp", "Workshop Pha chế", "Talk: Thiết kế sản phẩm", "Workshop Vẽ màu nước"], artists: ["Lemlab", "Startup Việt", "Creative Hub", "Design Week", "Coffee Lab"] },
  "tham-quan-trai-nghiem": { tiers: [["Trẻ em", 120000, 500], ["Người lớn", 180000, 500], ["Combo gia đình", 450000, 200]], kinds: ["Múa rối nước", "Show ảo thuật", "Lễ hội Trung thu", "Công viên khoa học", "Kịch thiếu nhi", "Hội chợ sách thiếu nhi"], artists: ["Rồng Vàng", "Teddy Magic", "Cá Heo Xanh", "Vườn Cổ Tích", "Mầm Non Vui"] },
};
const ZONE_COLORS = ["#ef4444", "#f59e0b", "#10b981"];
const pick = (a, i) => a[i % a.length];
const rnd = (n, seed) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return Math.floor((x - Math.floor(x)) * n);
};

function seatMap(basePrice) {
  const cols = 20;
  const bands = [[0, 3, 2.0], [4, 7, 1.4], [8, 11, 1.0]];
  return {
    canvas: { rows: 14, cols, stageLabel: "SÂN KHẤU" },
    zones: bands.map(([r0, r1, m], i) => {
      const cells = [];
      for (let r = r0; r <= r1; r++) for (let c = 0; c < cols; c++) cells.push({ r: r + 2, c });
      return { name: ["Hạng A", "Hạng B", "Hạng C"][i], price: Math.round((basePrice * m) / 1000) * 1000, color: ZONE_COLORS[i], cells };
    }),
  };
}

const admin = (await api("POST", "/user/auth/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).accessToken;
const cats = await api("GET", "/event/categories");
const organizers = (await api("GET", "/user/users?role=ORGANIZER&limit=100", { token: admin })).data ?? [];
const owners = organizers.filter((o) => !o.email.endsWith("@loadtest.local"));
if (owners.length === 0) throw new Error("No organizer accounts to own the events");
const catSlugs = Object.keys(CATS);
const DAY = 86_400_000;
let made = 0;
let skipped = 0;

for (let i = 0; i < COUNT; i++) {
  const slug = pick(catSlugs, i);
  const cat = CATS[slug];
  const category = cats.find((c) => c.slug === slug);
  if (!category) continue;
  const place = PLACES[(i * 7 + 1) % PLACES.length];
  const [province, ward] = place;
  const [venueName, street] = place[2 + (i % (place.length - 2))];
  const title = `${pick(cat.kinds, i + 3)} ${pick(cat.artists, i * 5 + 1)} ${i > 30 ? 2027 : 2026}`;
  const existing = await api("GET", `/event/events?keyword=${encodeURIComponent(title)}&limit=5`);
  if ((existing.data ?? []).some((e) => e.title === title)) {
    skipped++;
    continue;
  }

  const start = new Date(Date.now() + (10 + rnd(170, i + 1)) * DAY);
  start.setHours(18 + (i % 3), 0, 0, 0);
  const end = new Date(start.getTime() + (2 + (i % 3)) * 3_600_000);
  const owner = pick(owners, i);
  const seated = slug === "san-khau-nghe-thuat" ? i % 2 === 0 : slug === "am-nhac" && i % 5 === 0;
  const event = await api("POST", "/event/events", {
    token: admin,
    body: {
      categoryId: category.id,
      organizerId: owner.id,
      title,
      description: `<p><strong>${title}</strong> — chương trình ${cat.kinds[0].toLowerCase()} tại ${venueName}.</p><p>Một đêm đáng nhớ với nhiều tiết mục đặc sắc, âm thanh ánh sáng hiện đại, phù hợp đi cùng bạn bè và gia đình.</p><p><em>Dữ liệu mẫu để thử nghiệm hệ thống.</em></p>`,
      bannerUrl: `https://picsum.photos/seed/evt${i}/1280/720`,
      galleryUrls: [`https://picsum.photos/seed/evt${i}a/800/600`, `https://picsum.photos/seed/evt${i}b/800/600`],
      venueName,
      venueAddress: `${street}, ${ward}, ${province}`,
      province,
      ward,
      streetAddress: street,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      ticketMode: seated ? "SEATMAP" : "GENERAL",
      organizerName: owner.fullName,
      maxTicketsPerAccount: 6,
    },
  });
  if (seated) {
    await api("POST", `/event/events/${event.id}/seat-map`, { token: admin, body: seatMap(cat.tiers[0][1]) });
  } else {
    const scale = 0.8 + rnd(60, i) / 100;
    for (const [name, price, qty] of cat.tiers) {
      await api("POST", `/event/events/${event.id}/ticket-types`, {
        token: admin,
        body: { name, price: Math.round((price * scale) / 10000) * 10000 || price, quantityTotal: Math.round(qty * (0.5 + rnd(100, i + qty) / 100)) },
      });
    }
  }
  await api("PATCH", `/event/events/${event.id}/approve`, { token: admin });
  await api("PATCH", `/event/events/${event.id}/public`, { token: admin, body: { isPublic: true } });
  made++;
  console.log(`✓ ${title} — ${seated ? "sơ đồ ghế" : "vé tự do"} · ${venueName}, ${province} · ${start.toISOString().slice(0, 10)}`);
}
console.log(`\nDone: ${made} events created, ${skipped} skipped (already exist).`);
