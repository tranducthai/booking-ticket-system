#!/usr/bin/env node
/**
 * Gives ONE existing buyer account some mock tickets and membership cards,
 * through the gateway like a real client (log in → hold → mock payment).
 * Needs the stack up with payment-service in PAYMENT_GATEWAY_MODE=mock.
 *
 *   PowerShell:  $env:SEED_EMAIL="you@example.com"; $env:SEED_PASSWORD="..."; node scripts/seed-account-mock.mjs
 *   bash:        SEED_EMAIL=you@example.com SEED_PASSWORD=... node scripts/seed-account-mock.mjs
 *
 * Optional: SEED_BASE_URL (default http://localhost:4000), SEED_TICKET_EVENTS (how many events to buy on, default 5).
 * Logging in starts a new session, so the account is signed out of any open browser tab.
 * Anything that can't be bought (sale not open, sold out, per-account limit, card still active) is skipped.
 */

const BASE_URL = process.env.SEED_BASE_URL ?? "http://localhost:4000";
const EMAIL = process.env.SEED_EMAIL;
const PASSWORD = process.env.SEED_PASSWORD;
const TICKET_EVENTS = Number(process.env.SEED_TICKET_EVENTS ?? 5);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, { token, body, headers } = {}, retriesLeft = 3) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  if (res.status === 429 && retriesLeft > 0) {
    const retryAfter = Number(res.headers.get("retry-after") ?? "5");
    await sleep((retryAfter + 1) * 1000);
    return api(method, path, { token, body, headers }, retriesLeft - 1);
  }
  if (res.status >= 300 && res.status < 400) return { status: res.status };
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : undefined;
}

const reason = (err) => {
  const m = String(err.message).match(/"message":\s*"([^"]+)"/);
  return m ? m[1] : String(err.message).slice(0, 160);
};

async function waitForStatus(token, orderId, targets) {
  for (let i = 0; i < 20; i++) {
    const order = await api("GET", `/booking/orders/${orderId}`, { token });
    if (targets.includes(order.status)) return order;
    await sleep(700);
  }
  return api("GET", `/booking/orders/${orderId}`, { token });
}

async function payMock(token, order) {
  if (Number(order.totalAmount) === 0) {
    if (order.status === "PENDING_PAYMENT") await api("POST", `/booking/orders/${order.id}/confirm-free`, { token });
  } else {
    const payment = await api("POST", "/payment/payments", { token, body: { orderId: order.id, method: "vnpay" } });
    await api("POST", `/payment/payments/${payment.paymentId}/mock-complete`, { token, body: { outcome: "success" } });
  }
  return waitForStatus(token, order.id, ["PAID", "TICKET_ISSUED"]);
}

async function queueSessionFor(event) {
  if (!event.highDemand) return {};
  const sessionId = crypto.randomUUID();
  let status = await api("POST", `/event/events/${event.id}/waiting-room/join`, { body: { sessionId } });
  for (let i = 0; i < 30 && !status.admitted; i++) {
    await sleep(1000);
    status = await api("GET", `/event/events/${event.id}/waiting-room/status?sessionId=${sessionId}`);
  }
  if (!status.admitted) throw new Error("waiting room never admitted us");
  return { "x-queue-session": sessionId };
}

/** One GA ticket, or one free seat when the event uses a seat map. */
async function holdOne(token, event) {
  const headers = await queueSessionFor(event);
  const ticketTypes = (event.ticketTypes ?? []).filter((t) => !t.isHidden);
  if (ticketTypes.length > 0) {
    let lastErr;
    for (const t of ticketTypes) {
      try {
        return await api("POST", "/booking/cart/hold", { token, headers, body: { eventId: event.id, items: [{ ticketTypeId: t.id, quantity: 1 }] } });
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  }
  const layout = await api("GET", `/event/events/${event.id}/seat-map/layout`, { token });
  const state = await api("GET", `/event/events/${event.id}/seat-map/state`, { token });
  const seat = (layout.zones ?? []).flatMap((z) => z.seats ?? []).find((s) => !state[s.id] || state[s.id] === "AVAILABLE");
  if (!seat) throw new Error("no free seat");
  return api("POST", "/booking/cart/hold", { token, headers, body: { eventId: event.id, items: [{ seatId: seat.id }] } });
}

async function main() {
  if (!EMAIL || !PASSWORD) {
    console.error("Set SEED_EMAIL and SEED_PASSWORD (the account's own login).");
    process.exit(1);
  }
  const { accessToken: token, user } = await api("POST", "/user/auth/login", { body: { email: EMAIL, password: PASSWORD } });
  console.log(`Logged in as ${user.email} (${user.role})`);

  // ---- Membership cards: every artist with an active plan ----
  console.log("\nMembership cards:");
  const artists = (await api("GET", "/event/artists?limit=100", { token })).data ?? [];
  let cards = 0;
  for (const a of artists) {
    let plan;
    try {
      plan = (await api("GET", `/event/artists/${a.id}`, { token })).membershipPlan;
    } catch {
      continue;
    }
    if (!plan || plan.isActive === false) continue;
    try {
      const order = await api("POST", "/booking/memberships/checkout", { token, body: { planId: plan.id } });
      const done = order.status === "PAID" ? order : await payMock(token, order);
      console.log(`  ✓ ${plan.name} — ${a.name} (${Number(plan.price) === 0 ? "miễn phí" : `${plan.price}đ`}) -> ${done.status}`);
      cards++;
    } catch (err) {
      console.log(`  - skip ${plan.name} — ${a.name}: ${reason(err)}`);
    }
  }
  if (artists.length === 0 || cards === 0) console.log("  (no card bought)");

  // ---- Tickets: one on each of the next upcoming published events ----
  console.log("\nTickets:");
  const list = await api("GET", `/event/events?limit=50&startDateFrom=${encodeURIComponent(new Date().toISOString())}`, { token });
  const events = list.data ?? list.items ?? list;
  let bought = 0;
  for (const summary of events) {
    if (bought >= TICKET_EVENTS) break;
    try {
      const event = await api("GET", `/event/events/${summary.id}`, { token });
      const order = await holdOne(token, event);
      const done = await payMock(token, order);
      console.log(`  ✓ "${event.title}" -> ${done.status} (đơn #${order.id.slice(0, 8)})`);
      bought++;
    } catch (err) {
      console.log(`  - skip "${summary.title}": ${reason(err)}`);
    }
  }
  console.log(`\n✓ Done: ${cards} membership card(s), tickets on ${bought} event(s). Log in again on the web to see them.`);
}

main().catch((err) => {
  console.error("\nFailed:", err.message);
  process.exit(1);
});
