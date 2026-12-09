// k6 run -e TOKENS_FILE=env.json infra/k6/queue-compare.js
//
// A/B test of the waiting room: N buyers (default 1000) arrive within ARRIVAL_SECONDS (default 5) and each does what the
// web app does — open the event page, if it answers 423 join the queue and poll until admitted, then hold one ticket.
// Run it twice against the same stack, once with the automatic queue off (WAITING_ROOM_AUTO_THRESHOLD_PER_SEC=0 in
// event-service) and once on, and compare: failures (5xx / timeouts / gateway 503), latency, and how long buyers waited.
// Needs: node scripts/make-load-test-data.mjs --users=1000 --stock=500 --out=env.json (a fresh event per run).
import http from "k6/http";
import { sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";
const FILE = __ENV.TOKENS_FILE ? JSON.parse(open(__ENV.TOKENS_FILE)) : {};
const TOKENS = (__ENV.CUSTOMER_TOKENS || FILE.CUSTOMER_TOKENS || "").split(",").filter(Boolean);
const EVENT_ID = __ENV.EVENT_ID || FILE.EVENT_ID;
const TICKET_TYPE_ID = __ENV.TICKET_TYPE_ID || FILE.TICKET_TYPE_ID;
const BUYERS = Number(__ENV.BUYERS || 1000);
const ARRIVAL = Number(__ENV.ARRIVAL_SECONDS || 5);
const MAX_WAIT = Number(__ENV.MAX_WAIT_SECONDS || 120);

const bought = new Counter("buyers_got_ticket");
const soldOut = new Counter("buyers_sold_out");
const failed = new Counter("buyers_failed"); // 5xx, timeout, gateway 503, or anything unexpected
const queuedBuyers = new Counter("buyers_queued");
const gaveUp = new Counter("buyers_never_admitted");
const pageLatency = new Trend("page_latency_ms", true);
const holdLatency = new Trend("hold_latency_ms", true);
const waited = new Trend("queue_wait_s");
const total = new Trend("arrival_to_answer_s");

export const options = {
  scenarios: { buyers: { executor: "per-vu-iterations", vus: BUYERS, iterations: 1, maxDuration: `${MAX_WAIT + 90}s` } },
};

export default function () {
  const t0 = Date.now();
  sleep(Math.random() * ARRIVAL);
  const token = TOKENS[(__VU - 1) % TOKENS.length];
  const sid = `cmp-${Date.now()}-${__VU}`;
  const headers = { Authorization: `Bearer ${token}`, "content-type": "application/json", "x-queue-session": sid };
  const params = { headers, timeout: "15s" };

  let page = http.get(`${BASE_URL}/event/events/${EVENT_ID}`, params);
  pageLatency.add(page.timings.duration);
  if (page.status === 423) {
    queuedBuyers.add(1);
    const tq = Date.now();
    http.post(`${BASE_URL}/event/events/${EVENT_ID}/waiting-room/join`, JSON.stringify({ sessionId: sid }), params);
    let admitted = false;
    while ((Date.now() - tq) / 1000 < MAX_WAIT) {
      sleep(3);
      const st = http.get(`${BASE_URL}/event/events/${EVENT_ID}/waiting-room/status?sessionId=${sid}`, params);
      if (st.status === 200 && JSON.parse(st.body).admitted) {
        admitted = true;
        break;
      }
    }
    waited.add((Date.now() - tq) / 1000);
    if (!admitted) {
      gaveUp.add(1);
      return;
    }
  } else if (page.status !== 200) {
    failed.add(1);
    return;
  }

  const res = http.post(
    `${BASE_URL}/booking/cart/hold`,
    JSON.stringify({ eventId: EVENT_ID, items: [{ ticketTypeId: TICKET_TYPE_ID, quantity: 1 }] }),
    params,
  );
  holdLatency.add(res.timings.duration);
  total.add((Date.now() - t0) / 1000);
  if (res.status === 200 || res.status === 201) bought.add(1);
  else if (res.status === 409) soldOut.add(1);
  else failed.add(1);
}
