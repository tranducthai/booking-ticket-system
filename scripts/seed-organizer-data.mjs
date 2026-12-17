#!/usr/bin/env node
/**
 * Mock sales data for ONE organizer (default organizer@test.com): its own events (GA + seat map) with payout /
 * VAT-invoice details, many buyers and many transactions (paid, failed). Everything goes through the gateway like a real client, paid with the mock methods (vnpay / momo).
 * Finally the created transactions are spread over the past --days days (a direct UPDATE of only the rows this run
 * created, in the local docker databases) so the statistics charts have a history; skip with --no-backdate.
 *
 *   node scripts/seed-organizer-data.mjs [--organizer=organizer@test.com] [--buyers=60] [--orders=220] [--days=75]
 *
 * Needs the stack up, PAYMENT_MOCK_METHODS containing vnpay,momo (or PAYMENT_GATEWAY_MODE=mock) and an ADMIN account
 * (ADMIN_EMAIL / ADMIN_PASSWORD, defaults to the local load-test admin). Bank / tax numbers are made up.
 */
import { execFileSync } from "node:child_process";

const arg = (name, def) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? def;
const ORGANIZER_EMAIL = arg("organizer", "organizer@test.com");
const BUYERS = Number(arg("buyers", 60));
const ORDERS = Number(arg("orders", 220));
const DAYS = Number(arg("days", 75));
const BACKDATE = !process.argv.includes("--no-backdate");
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "loadtest-admin@loadtest.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "LoadTest@123456";
const BUYER_PASSWORD = "Demo@123456789";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The gateway allows RATE_LIMIT_GENERAL_PER_MIN (300) requests a minute per IP: stay just under it.
const PACE_MS = Number(process.env.PACE_MS ?? 220);
let nextSlot = 0;

/** Paced, and waits out the gateway's per-IP rate limit instead of failing. */
async function api(method, path, { token, body } = {}, attempt = 1) {
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Math.max(Date.now(), nextSlot) + PACE_MS;
  if (wait) await sleep(wait);
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) return {};
  const text = await res.text();
  const rateLimited = res.status === 429 || (res.status === 503 && text.includes("Too many requests"));
  if (rateLimited && attempt <= 6) {
    const seconds = Number(res.headers.get("retry-after") ?? "10") + 1;
    console.log(`  … rate limit, chờ ${seconds}s`);
    await sleep(seconds * 1000);
    return api(method, path, { token, body }, attempt + 1);
  }
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 250)}`), { status: res.status });
  return text ? JSON.parse(text) : undefined;
}

// Deterministic pseudo-random, so a re-run produces the same mix.
let seed = 20261127;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (a) => a[Math.floor(random() * a.length)];

const LAST = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const MIDDLE = ["Thị", "Văn", "Minh", "Ngọc", "Thanh", "Quốc", "Gia", "Hoài", "Anh", "Đức", "Thùy", "Bảo"];
const FIRST = ["An", "Bình", "Châu", "Dũng", "Giang", "Hà", "Hải", "Hiếu", "Hương", "Khang", "Khánh", "Lan", "Linh", "Long", "Mai", "Nam", "Ngân", "Nhung", "Phong", "Phúc", "Quân", "Quỳnh", "Sơn", "Tâm", "Thảo", "Thịnh", "Trang", "Trung", "Tú", "Uyên", "Việt", "Vy", "Yến"];


const EVENTS = [
  { title: "VNStage Live: Đêm Nhạc Mùa Đông", cat: "am-nhac", venue: "Nhà hát Thành phố", days: 25, tiers: [["GA", 450000, 800], ["VIP", 1200000, 150], ["SVIP", 2200000, 60]] },
  { title: "VNStage Countdown Party 2027", cat: "am-nhac", venue: "Công viên Biển Đông", days: 35, tiers: [["Early Bird", 350000, 500], ["Standard", 550000, 1200], ["VIP Lounge", 1500000, 120]] },
  { title: "VNStage Acoustic: Chuyện Của Phố", cat: "am-nhac", venue: "Gem Center", days: 48, seatPrice: 500000 },
  { title: "VNStage Nhạc Kịch: Giấc Mơ Sài Gòn", cat: "san-khau-nghe-thuat", venue: "Nhà hát Thành phố", days: 60, seatPrice: 350000 },
  { title: "VNStage Comedy Night", cat: "san-khau-nghe-thuat", venue: "Cung Văn hoá Hữu nghị", days: 18, tiers: [["Vé thường", 250000, 400], ["Ghế đầu", 450000, 80]] },
  { title: "VNStage Workshop: Sản Xuất Âm Nhạc", cat: "hoi-thao-workshop", venue: "Gem Center", days: 40, tiers: [["Học viên", 300000, 120], ["Premium", 800000, 40]] },
  { title: "VNStage Summer Fest 2027", cat: "am-nhac", venue: "Sân vận động Phú Thọ", days: 150, tiers: [["Phổ thông", 650000, 3000], ["Fanzone", 1400000, 600], ["VIP", 2800000, 200]] },
  { title: "VNStage Family Day", cat: "tham-quan-trai-nghiem", venue: "Dinh Độc Lập", days: 75, tiers: [["Trẻ em", 100000, 600], ["Người lớn", 180000, 600], ["Gia đình 4 người", 450000, 200]] },
];

function seatMap(basePrice) {
  const colors = ["#ef4444", "#f59e0b", "#10b981"];
  return {
    canvas: { rows: 14, cols: 20, stageLabel: "SÂN KHẤU" },
    zones: [[0, 3, 2], [4, 7, 1.4], [8, 11, 1]].map(([r0, r1, m], i) => {
      const cells = [];
      for (let r = r0; r <= r1; r++) for (let c = 0; c < 20; c++) cells.push({ r: r + 2, c });
      return { name: ["Hạng A", "Hạng B", "Hạng C"][i], price: Math.round((basePrice * m) / 1000) * 1000, color: colors[i], cells };
    }),
  };
}

async function main() {
  const login = (email, password) => api("POST", "/user/auth/login", { body: { email, password } });
  const admin = (await login(ADMIN_EMAIL, ADMIN_PASSWORD)).accessToken;
  const found = (await api("GET", `/user/users?role=ORGANIZER&limit=100`, { token: admin })).data ?? [];
  const organizer = found.find((u) => u.email === ORGANIZER_EMAIL);
  if (!organizer) throw new Error(`Không tìm thấy organizer ${ORGANIZER_EMAIL}`);
  const categories = await api("GET", "/event/categories");

  // ---- events -------------------------------------------------------------
  const events = [];
  for (const [i, spec] of EVENTS.entries()) {
    const existing = ((await api("GET", `/event/events?keyword=${encodeURIComponent(spec.title)}&limit=5`)).data ?? []).find((e) => e.title === spec.title);
    let event = existing;
    if (!event) {
      const start = new Date(Date.now() + spec.days * 86_400_000);
      start.setHours(19, 30, 0, 0);
      event = await api("POST", "/event/events", {
        token: admin,
        body: {
          categoryId: (categories.find((c) => c.slug === spec.cat) ?? categories[0]).id,
          organizerId: organizer.id,
          title: spec.title,
          description: `<p><strong>${spec.title}</strong> do ${organizer.fullName} tổ chức tại ${spec.venue}.</p><p><em>Dữ liệu mẫu để thử nghiệm hệ thống.</em></p>`,
          bannerUrl: `https://picsum.photos/seed/vnstage${i}/1280/720`,
          venueName: spec.venue,
          venueAddress: `${spec.venue}, TP. Hồ Chí Minh`,
          province: "TP. Hồ Chí Minh",
          streetAddress: spec.venue,
          startTime: start.toISOString(),
          endTime: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
          ticketMode: spec.seatPrice ? "SEATMAP" : "GENERAL",
          organizerName: organizer.fullName,
          maxTicketsPerAccount: 10,
        },
      });
      if (spec.seatPrice) {
        await api("POST", `/event/events/${event.id}/seat-map`, { token: admin, body: seatMap(spec.seatPrice) });
      } else {
        for (const [name, price, quantityTotal] of spec.tiers) {
          await api("POST", `/event/events/${event.id}/ticket-types`, { token: admin, body: { name, price, quantityTotal } });
        }
      }
      await api("PATCH", `/event/events/${event.id}/approve`, { token: admin });
      await api("PATCH", `/event/events/${event.id}/public`, { token: admin, body: { isPublic: true } });
    }
    await api("PUT", `/event/events/${event.id}/private-info`, {
      token: admin,
      body: {
        payoutAccountHolder: "CONG TY VNSTAGE (DU LIEU MAU)",
        payoutAccountNumber: "000011112222",
        payoutBankName: "Ngân hàng Mẫu",
        payoutBankBranch: "Chi nhánh Quận 1",
        invoiceBusinessType: "COMPANY",
        invoiceName: "Công ty TNHH VNStage Live (dữ liệu mẫu)",
        invoiceAddress: "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
        invoiceTaxCode: "0000000000",
      },
    });
    const ticketTypes = spec.seatPrice ? [] : (await api("GET", `/event/events/${event.id}`)).ticketTypes;
    events.push({ id: event.id, title: spec.title, seated: !!spec.seatPrice, ticketTypes, weight: spec.days < 50 ? 3 : 2 });
    console.log(`✓ sự kiện: ${spec.title}${existing ? " (đã có)" : ""}`);
  }
  const weighted = events.flatMap((e) => Array(e.weight).fill(e));

  // ---- buyers -------------------------------------------------------------
  const buyers = [];
  for (let i = 1; i <= BUYERS; i++) {
    const email = `mock.buyer${i}@demo.local`;
    const fullName = `${LAST[(i * 7) % LAST.length]} ${MIDDLE[(i * 5) % MIDDLE.length]} ${FIRST[(i * 11) % FIRST.length]}`;
    let auth;
    try {
      // Register first: a failed login counts toward the gateway's lockout.
      auth = await api("POST", "/user/auth/register", {
        body: { email, password: BUYER_PASSWORD, fullName, nationalId: `0790077${String(i).padStart(5, "0")}`, dateOfBirth: `${1980 + (i % 24)}-0${1 + (i % 9)}-1${i % 10}` },
      });
    } catch {
      auth = await login(email, BUYER_PASSWORD);
    }
    buyers.push({ email, token: auth.accessToken, loggedAt: Date.now() });
    if (i % 10 === 0) console.log(`  … ${i}/${BUYERS} người mua`);
  }
  console.log(`✓ ${buyers.length} người mua`);

  /** Access tokens live 15 minutes and this run can take longer. */
  const tokenOf = async (buyer) => {
    if (Date.now() - buyer.loggedAt > 10 * 60_000) {
      buyer.token = (await login(buyer.email, BUYER_PASSWORD)).accessToken;
      buyer.loggedAt = Date.now();
    }
    return buyer.token;
  };

  // ---- transactions -------------------------------------------------------
  const paid = [];
  const created = [];
  let failedPayments = 0;
  let skipped = 0;
  for (let n = 0; n < ORDERS; n++) {
    const buyer = pick(buyers);
    const event = pick(weighted);
    const quantity = pick([1, 1, 2, 2, 2, 3, 4]);
    const willFail = random() < 0.08;
    try {
      const token = await tokenOf(buyer);
      let items;
      if (event.seated) {
        const [layout, state] = [await api("GET", `/event/events/${event.id}/seat-map/layout`, { token }), await api("GET", `/event/events/${event.id}/seat-map/state`, { token })];
        const zone = pick(layout.zones);
        const free = zone.seats.filter((s) => !state[s.id] || state[s.id] === "AVAILABLE").slice(0, quantity);
        if (free.length === 0) continue;
        items = free.map((s) => ({ seatId: s.id }));
      } else {
        items = [{ ticketTypeId: pick(event.ticketTypes).id, quantity }];
      }
      const order = await api("POST", "/booking/cart/hold", { token, body: { eventId: event.id, items } });
      const payment = await api("POST", "/payment/payments", { token, body: { orderId: order.id, method: pick(["vnpay", "momo"]) } });
      await api("POST", `/payment/payments/${payment.paymentId}/mock-complete`, { token, body: { outcome: willFail ? "fail" : "success" } });
      created.push(order.id);
      if (willFail) failedPayments++;
      else paid.push({ orderId: order.id, buyer });
    } catch (err) {
      skipped++;
      if (skipped <= 5) console.log(`\n  ! bỏ qua một giao dịch: ${err.message}`);
    }
    if ((n + 1) % 20 === 0) console.log(`  … ${n + 1}/${ORDERS} giao dịch (${paid.length} thành công)`);
  }
  console.log(`✓ giao dịch: ${paid.length} thành công, ${failedPayments} thanh toán thất bại, ${skipped} bị bỏ qua`);

  await sleep(5000); // let the ticket-issuing saga finish
  if (BACKDATE && created.length) backdate(created);
}

/** Spreads ONLY this run's transactions over the past DAYS days (more of them recently). */
function backdate(orderIds) {
  const psql = (container, db, sql) => execFileSync("docker", ["exec", "-i", `booking-ticket-system-${container}-1`, "psql", "-U", "user", "-d", db, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql, stdio: ["pipe", "pipe", "inherit"] }).toString();
  const rows = orderIds.map((id) => ({ id, at: new Date(Date.now() - Math.floor(random() ** 1.4 * DAYS * 86_400_000) - 3_600_000).toISOString().replace("T", " ").replace("Z", "") }));
  const values = rows.map((r) => `('${r.id}', timestamp '${r.at}')`).join(",");
  psql("postgres-booking", "booking_db", `UPDATE "Order" o SET "createdAt" = v.at FROM (VALUES ${values}) AS v(id, at) WHERE o.id = v.id;`);
  psql("postgres-payment", "payment_db", `UPDATE "Payment" p SET "createdAt" = v.at + interval '2 minutes' FROM (VALUES ${values}) AS v(id, at) WHERE p."orderId" = v.id;`);
  const items = execFileSync("docker", ["exec", "-i", "booking-ticket-system-postgres-booking-1", "psql", "-U", "user", "-d", "booking_db", "-At", "-F", ","], { input: `SELECT id, "orderId" FROM "OrderItem" WHERE "orderId" IN (${orderIds.map((i) => `'${i}'`).join(",")});` }).toString().trim().split("\n").filter(Boolean);
  const at = new Map(rows.map((r) => [r.id, r.at]));
  if (items.length) {
    const itemValues = items.map((line) => line.trim().split(",")).map(([itemId, orderId]) => `('${itemId}', timestamp '${at.get(orderId)}')`).join(",");
    psql("postgres-ticket", "ticket_db", `UPDATE "Ticket" t SET "createdAt" = v.at + interval '3 minutes' FROM (VALUES ${itemValues}) AS v(id, at) WHERE t."orderItemId" = v.id;`);
  }
  console.log(`✓ đã rải thời gian ${orderIds.length} giao dịch trong ${DAYS} ngày qua`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
