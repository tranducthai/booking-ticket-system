// k6 run -e TOKENS_FILE=env.json infra/k6/stress.js
//
// Finds the breaking point of the hold path: the arrival rate climbs in steps and never stops for
// failures, so the report shows at which requests/s latency blows up or errors (5xx / timeouts / 429)
// start. Use an event with a huge stock and many buyer accounts (node scripts/make-load-test-data.mjs
// --users=1000 --stock=100000 --out=env.json) so selling out doesn't hide the cost of real holds.
// Env: BASE_URL, TOKENS_FILE (or CUSTOMER_TOKENS/EVENT_ID/TICKET_TYPE_ID), STEP_SECONDS (default 30).
import http from "k6/http";
import exec from "k6/execution";
import { Counter, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";
const FILE = __ENV.TOKENS_FILE ? JSON.parse(open(__ENV.TOKENS_FILE)) : {};
const TOKENS = (__ENV.CUSTOMER_TOKENS || FILE.CUSTOMER_TOKENS || "").split(",").filter(Boolean);
const EVENT_ID = __ENV.EVENT_ID || FILE.EVENT_ID;
const TICKET_TYPE_ID = __ENV.TICKET_TYPE_ID || FILE.TICKET_TYPE_ID;
const STEP = `${__ENV.STEP_SECONDS || 30}s`;

const holdLatency = new Trend("hold_latency_ms", true);
const ok = new Counter("holds_ok");
const soldOut = new Counter("sold_out_409");
const limited = new Counter("account_limit_400");
const throttled = new Counter("throttled_429");
const gated = new Counter("queued_403"); // refused because the waiting room is on (this script has no queue session)
const shed = new Counter("shed_503"); // gateway load-shed, answered immediately
const serverErr = new Counter("server_errors_5xx");
const timeouts = new Counter("timeouts_or_conn_errors");

const rates = [100, 200, 400, 800, 1200, 1600, 2000];
// Per-step breakdown: always-true thresholds just make k6 print each step's sub-metrics in the summary.
const thresholds = {};
rates.forEach((_, i) => {
  thresholds[`hold_latency_ms{stage:${i}}`] = ["max>=0"];
  for (const m of ["holds_ok", "sold_out_409", "account_limit_400", "throttled_429", "queued_403", "shed_503", "server_errors_5xx", "timeouts_or_conn_errors"]) thresholds[`${m}{stage:${i}}`] = ["count>=0"];
});

export const options = {
  thresholds,
  scenarios: {
    stress: {
      executor: "ramping-arrival-rate",
      startRate: 50,
      timeUnit: "1s",
      preAllocatedVUs: 300,
      maxVUs: 4000,
      stages: rates.map((target) => ({ duration: STEP, target })),
    },
  },
};

export default function () {
  const token = TOKENS[exec.scenario.iterationInTest % TOKENS.length];
  const res = http.post(
    `${BASE_URL}/booking/cart/hold`,
    JSON.stringify({ eventId: EVENT_ID, items: [{ ticketTypeId: TICKET_TYPE_ID, quantity: 1 }] }),
    { headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, timeout: "10s" },
  );
  const tags = { stage: String(Math.min(rates.length - 1, Math.floor(exec.instance.currentTestRunDuration / (parseInt(STEP) * 1000)))) };
  holdLatency.add(res.timings.duration, tags);
  if (res.status === 200 || res.status === 201) ok.add(1, tags);
  else if (res.status === 409) soldOut.add(1, tags);
  else if (res.status === 400) limited.add(1, tags);
  else if (res.status === 429) throttled.add(1, tags);
  else if (res.status === 403) gated.add(1, tags);
  else if (res.status === 503) shed.add(1, tags);
  else if (res.status >= 500) serverErr.add(1, tags);
  else if (res.status === 0) timeouts.add(1, tags);
}
