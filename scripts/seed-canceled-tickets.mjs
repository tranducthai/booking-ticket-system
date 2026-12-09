#!/usr/bin/env node
/**
 * Demo data for the "vé đã hủy" statistics: demo customers buy tickets on one organizer's upcoming events (mock
 * payment), then cancel some of them through the real holder-cancel endpoint (no refund). Goes through the gateway
 * like a real client; needs the stack up with payment-service in PAYMENT_GATEWAY_MODE=mock.
 *
 *   node scripts/seed-canceled-tickets.mjs [organizer email]      (default organizer@test.com)
 */

const BASE_URL = process.env.SEED_BASE_URL ?? "http://localhost:4000";
const ORGANIZER = process.argv[2] ?? "organizer@test.com";
const PASSWORDS = ["Password12345", "Demo@123456789", "Demo@12345", "password123"];
const CUSTOMERS = [
  "customer@test.com",
  "minh.nguyen@demo.local",
  "lan.tran@demo.local",
  "hoa.pham@demo.local",
  "duc.le@demo.local",
  "mai.vo@demo.local",
  "tuan.hoang@demo.local",
  "linh.dang@demo.local",
];
const MAX_EVENTS = 6;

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
    console.log(`  … rate-limited, waiting ${retryAfter}s`);
    await sleep((retryAfter + 1) * 1000);
    return api(method, path, { token, body, headers }, retriesLeft - 1);
  }
  if (res.status >= 300 && res.status < 400) return { status: res.status };
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : undefined;
}

const reason = (err) => String(err.message).match(/"message":\s*"([^"]+)"/)?.[1] ?? String(err.message).slice(0, 160);

async function login(email) {
  for (const password of PASSWORDS) {
    try {
      return await api("POST", "/user/auth/login", { body: { email, password } });
    } catch (err) {
      if (String(err.message).includes("429")) throw err;
    }
  }
  return null;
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

/** Hold `quantity` GA tickets (first type that accepts it) or free seats, pay by mock, wait for the tickets. */
async function buy(token, event, quantity) {
  const headers = await queueSessionFor(event);
  let order;
  const types = (event.ticketTypes ?? []).filter((t) => !t.isHidden);
  if (types.length > 0) {
    let lastErr;
    for (const t of types) {
      try {
        order = await api("POST", "/booking/cart/hold", { token, headers, body: { eventId: event.id, items: [{ ticketTypeId: t.id, quantity }] } });
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!order) throw lastErr;
  } else {
    const layout = await api("GET", `/event/events/${event.id}/seat-map/layout`, { token });
    const state = await api("GET", `/event/events/${event.id}/seat-map/state`, { token });
    const seats = (layout.zones ?? []).flatMap((z) => z.seats ?? []).filter((s) => !state[s.id] || state[s.id] === "AVAILABLE").slice(0, quantity);
    if (seats.length === 0) throw new Error("no free seat");
    order = await api("POST", "/booking/cart/hold", { token, headers, body: { eventId: event.id, items: seats.map((s) => ({ seatId: s.id })) } });
  }
  if (Number(order.totalAmount) === 0) {
    await api("POST", `/booking/orders/${order.id}/confirm-free`, { token });
  } else {
    const payment = await api("POST", "/payment/payments", { token, body: { orderId: order.id, method: "vnpay" } });
    await api("POST", `/payment/payments/${payment.paymentId}/mock-complete`, { token, body: { outcome: "success" } });
  }
  // Tickets are issued asynchronously (OrderPaid → TicketIssued).
  for (let i = 0; i < 25; i++) {
    const mine = await api("GET", `/ticket/tickets/mine?eventId=${event.id}&limit=100`, { token });
    const ids = new Set(order.items.map((it) => it.id));
    const tickets = mine.data.filter((t) => ids.has(t.orderItemId) && t.status === "ISSUED");
    if (tickets.length >= order.items.length) return { order, tickets };
    await sleep(700);
  }
  throw new Error(`tickets of order ${order.id} never issued`);
}

async function main() {
  // Event ids can be given directly (SEED_EVENT_IDS, comma-separated) when the organizer's password isn't known.
  let candidates;
  if (process.env.SEED_EVENT_IDS) {
    candidates = process.env.SEED_EVENT_IDS.split(",").map((id) => ({ id: id.trim() })).filter((e) => e.id);
  } else {
    const org = await login(ORGANIZER);
    if (!org) throw new Error(`cannot log in as ${ORGANIZER} with the known demo passwords — pass SEED_EVENT_IDS instead`);
    const mine = await api("GET", "/event/events/mine?limit=100", { token: org.accessToken });
    const now = Date.now();
    candidates = (mine.data ?? mine).filter((e) => e.status === "PUBLISHED" && new Date(e.endTime).getTime() > now).slice(0, MAX_EVENTS);
  }
  console.log(`${ORGANIZER}: ${candidates.length} upcoming published event(s)`);
  if (candidates.length === 0) return;

  const customers = [];
  for (const email of CUSTOMERS) {
    const auth = await login(email);
    if (auth && auth.user.role === "CUSTOMER") customers.push({ email, token: auth.accessToken });
  }
  console.log(`customers: ${customers.map((c) => c.email).join(", ")}\n`);

  let canceled = 0;
  let kept = 0;
  for (const [ei, summary] of candidates.entries()) {
    const event = await api("GET", `/event/events/${summary.id}`);
    console.log(`"${event.title}"`);
    // Two or three buyers per event, rotating; each buys 2 tickets and cancels 1 (sometimes both).
    for (let k = 0; k < 3; k++) {
      const c = customers[(ei * 3 + k) % customers.length];
      try {
        const { tickets } = await buy(c.token, event, 2);
        const toCancel = k === 2 ? tickets : tickets.slice(0, 1);
        for (const t of toCancel) {
          await api("POST", `/booking/orders/tickets/${t.id}/cancel`, { token: c.token });
          canceled++;
        }
        kept += tickets.length - toCancel.length;
        console.log(`  ✓ ${c.email}: bought ${tickets.length}, canceled ${toCancel.length}`);
      } catch (err) {
        console.log(`  - ${c.email}: ${reason(err)}`);
      }
    }
  }
  console.log(`\n✓ Done: ${canceled} ticket(s) canceled, ${kept} kept, on ${ORGANIZER}'s events.`);
}

main().catch((err) => {
  console.error("\nFailed:", err.message);
  process.exit(1);
});
