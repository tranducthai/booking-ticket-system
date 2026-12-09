#!/usr/bin/env node
/**
 * Prepares everything infra/k6/flash-sale.js needs: N buyer accounts (with CCCD + date of birth),
 * and one public, non-high-demand event with a single General Admission ticket type of limited stock.
 * Prints a line of `key=value` pairs that the k6 runner reads (infra/k6/run-load-test.mjs does this for you).
 *
 *   node scripts/make-load-test-data.mjs [--users=300] [--stock=500] [--out=path/to/env.json]
 *
 * Needs: infra + all services up, loadtest-admin@/loadtest-organizer@loadtest.local (LoadTest@123456; promote once in user_db: UPDATE "User" SET role=...).
 * Raise the gateway's RATE_LIMIT_GENERAL_PER_MIN for the run — one machine sending hundreds of requests per
 * minute trips the per-IP limit, which is not what this test measures.
 */
import { writeFileSync } from "node:fs";

const arg = (name, def) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? def;
const USERS = Number(arg("users", 300));
const STOCK = Number(arg("stock", 500));
const OUT = arg("out", "");
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const PASSWORD = "LoadTest@123456";

async function api(method, path, opts = {}, attempt = 1) {
  try {
    return await call(method, path, opts);
  } catch (err) {
    // A dropped connection ("fetch failed") while the stack is busy — retry; HTTP errors are final.
    if (err.message !== "fetch failed" || attempt >= 4) throw err;
    await new Promise((r) => setTimeout(r, 500 * attempt));
    return api(method, path, opts, attempt + 1);
  }
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return json;
}

const nationalId = (i) => `079${String(900000000 + i).padStart(9, "0")}`;

async function buyer(i) {
  const email = `loadtest${i}@loadtest.local`;
  try {
    // Register first: a failed login counts toward the gateway's per-IP lockout.
    const r = await api("POST", "/user/auth/register", {
      body: { email, password: PASSWORD, fullName: `Tester ${String(i).split("").map((d) => "ABCDEFGHIJ"[d]).join("")}`, nationalId: nationalId(i), dateOfBirth: "1995-06-15" },
    });
    return r.accessToken;
  } catch {
    return (await api("POST", "/user/auth/login", { body: { email, password: PASSWORD } })).accessToken;
  }
}

async function main() {
  const admin = (await api("POST", "/user/auth/login", { body: { email: "loadtest-admin@loadtest.local", password: PASSWORD } })).accessToken;
  const organizer = (await api("POST", "/user/auth/login", { body: { email: "loadtest-organizer@loadtest.local", password: PASSWORD } })).accessToken;
  const categories = await api("GET", "/event/categories");
  const day = 86_400_000;
  const event = await api("POST", "/event/events", {
    token: organizer,
    body: {
      categoryId: categories[0].id,
      title: `Load test ${new Date().toISOString().slice(0, 16)}`,
      description: "Sự kiện dùng cho kiểm thử tải — có thể xoá.",
      venueName: "Load Test Arena",
      venueAddress: "1 Test Street, Quận 1, TP. Hồ Chí Minh",
      province: "TP. Hồ Chí Minh",
      streetAddress: "1 Test Street",
      startTime: new Date(Date.now() + 30 * day).toISOString(),
      endTime: new Date(Date.now() + 30 * day + 4 * 3_600_000).toISOString(),
      ticketMode: "GENERAL",
      organizerName: "Load Test",
      maxTicketsPerAccount: 100,
    },
  });
  const ticketType = await api("POST", `/event/events/${event.id}/ticket-types`, {
    token: organizer,
    body: { name: "GA", price: 100000, quantityTotal: STOCK },
  });
  await api("POST", `/event/events/${event.id}/submit`, { token: organizer });
  await api("PATCH", `/event/events/${event.id}/approve`, { token: admin });
  await api("PATCH", `/event/events/${event.id}/public`, { token: organizer, body: { isPublic: true } });
  console.log(`event ${event.id} / ticket type ${ticketType.id} (stock ${STOCK}) is public`);

  const tokens = [];
  const CONCURRENCY = 10;
  for (let i = 0; i < USERS; i += CONCURRENCY) {
    const batch = await Promise.all(Array.from({ length: Math.min(CONCURRENCY, USERS - i) }, (_, k) => buyer(i + k + 1)));
    tokens.push(...batch);
    process.stdout.write(`\r${tokens.length}/${USERS} buyers ready`);
  }
  console.log();
  const env = { EVENT_ID: event.id, TICKET_TYPE_ID: ticketType.id, STOCK, CUSTOMER_TOKENS: tokens.join(",") };
  if (OUT) writeFileSync(OUT, JSON.stringify(env));
  else console.log(JSON.stringify(env));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
