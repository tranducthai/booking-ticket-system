#!/usr/bin/env node
/**
 * Puts an event into the waiting-room ("cần hàng đợi") state the same way a real crowd would: it sends a burst of
 * page requests in one second, past WAITING_ROOM_AUTO_THRESHOLD_PER_SEC (default 120), so event-service switches the
 * queue on by itself (it stays on for WAITING_ROOM_AUTO_HOLD_SECONDS, default 300, and renews while traffic continues).
 *
 *   node scripts/trigger-waiting-room.mjs "Load test 2026-11-02T22:48"     # by title (or part of it)
 *   node scripts/trigger-waiting-room.mjs <eventId>                         # by id
 *   options: --burst=400 (requests in the burst)  --ahead=500 (fake people put in the queue, so a real visitor
 *            lands at position ~501)  BASE_URL=http://localhost:4000
 *
 * The queue drains WAITING_ROOM_RELEASE_BATCH people every 5 s (event-service/.env). For the 500 to stay ahead of you
 * for a few minutes, set it low for the demo (e.g. WAITING_ROOM_RELEASE_BATCH=10 -> 500 people take ~4 minutes).
 *
 * Needs the stack running and the gateway's RATE_LIMIT_GENERAL_PER_MIN high enough to let the burst through.
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const burst = Number(process.argv.find((a) => a.startsWith("--burst="))?.split("=")[1] ?? 400);
const ahead = Number(process.argv.find((a) => a.startsWith("--ahead="))?.split("=")[1] ?? 500);
const target = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!target) {
  console.error('Usage: node scripts/trigger-waiting-room.mjs "<event title or id>" [--burst=400]');
  process.exit(1);
}

async function resolveEventId() {
  if (/^[0-9a-f-]{36}$/i.test(target)) return target;
  const res = await fetch(`${BASE_URL}/event/events?keyword=${encodeURIComponent(target)}&limit=20`);
  const body = await res.json();
  const hit = (body.data ?? []).find((e) => e.title === target) ?? (body.data ?? []).find((e) => e.title.includes(target));
  if (!hit) throw new Error(`No public published event matches "${target}" (is it approved and public?)`);
  return hit.id;
}

const eventId = await resolveEventId();
const page = () => fetch(`${BASE_URL}/event/events/${eventId}`).then((r) => r.status).catch(() => 0);

console.log(`Event ${eventId}: before -> HTTP ${await page()} (423 = already queued)`);
const started = Date.now();
const statuses = await Promise.all(Array.from({ length: burst }, page));
console.log(`Burst of ${burst} requests took ${Date.now() - started} ms`);
await new Promise((r) => setTimeout(r, 500));
const after = await page();
console.log(`Event ${eventId}: after  -> HTTP ${after}`);
if (after === 423) {
  console.log("✓ The event now needs the waiting room.");
  const run = `fake-${Date.now()}`;
  for (let i = 0; i < ahead; i += 50) {
    await Promise.all(
      Array.from({ length: Math.min(50, ahead - i) }, (_, k) =>
        fetch(`${BASE_URL}/event/events/${eventId}/waiting-room/join`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: `${run}-${i + k}` }),
        }),
      ),
    );
  }
  const probe = await fetch(`${BASE_URL}/event/events/${eventId}/waiting-room/status?sessionId=${run}-probe`).then((r) => r.json());
  console.log(`✓ ${ahead} people are queued ahead of you (queue length ${probe.queueLength}) — open the event page to see your position.`);
} else {
  console.log("✗ Not queued — the burst may have spread over more than one second; try a bigger --burst.");
  process.exitCode = 1;
}
