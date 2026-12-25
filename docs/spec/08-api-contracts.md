# API CONTRACTS
## Online Event Ticketing System (similar to Ticketbox)

---

Endpoint list per service, matching the API Gateway path prefixes (`/user`, `/event`, `/booking`, `/payment`, `/ticket` — the gateway is the edge router, see [05-project-structure-and-tech-stack.md](05-project-structure-and-tech-stack.md)) and the tables owned per [07-database-schema.md](07-database-schema.md). This is a working draft — exact DTOs get refined once implementation starts, but the shape/ownership below shouldn't change.

## Conventions

- **Auth**: `Authorization: Bearer <JWT>` issued by User Service. Gateway verifies the signature **and that the token's session (`sid` claim) is still active** in Redis, then forwards the decoded `{ userId, role }` to services via an internal header (`X-User-Id`, `X-User-Role`) — services trust the Gateway and don't re-verify JWTs themselves. One active session per account: a new login signs the previous device out. A rejected token gets `401 { ..., code }` with `code` = `TOKEN_INVALID` \| `SESSION_REVOKED` \| `SESSION_REPLACED` (signed in elsewhere); `503` if the session store is unreachable (fails closed).
- **Pagination**: `?page=1&limit=20`, response wraps as `{ data: [...], page, limit, total }`.
- **Errors**: `{ statusCode, message, error }` (Nest's default `HttpException` shape).
- **Internal-only** endpoints are not exposed through the API Gateway — only called service-to-service on the internal overlay network.

---

## 1. User Service (`/user`)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register/start` | none | Sign-up step 1, the whole form: `{ email, password, fullName, phone?, nationalId?, dateOfBirth?, accountType? }` (CCCD + date of birth required for a buyer, phone for an organizer) → checks it, keeps it (password bcrypt-hashed) on a `SignupRequest` and emails a single-use confirmation link (24 h). No account exists yet. 409 if the email or phone already has an account. Sent again within a minute: the pending request takes the new details, no second email |
| POST | `/auth/register/verify` | none | Sign-up step 2, from the emailed link (`/register/verify?token=` on the buyers' or organizers' site): `{ token }` → creates the account from the kept form with the email marked verified, then wipes the kept profile. Does **not** sign in: returns `{ email, accountType, alreadyConfirmed }` and the page sends the user to log in. Opening the link again after success returns `alreadyConfirmed: true`; 400 if expired, replaced or from the old email-first flow |
| POST | `/auth/register` | none | One-step sign-up that signs straight in, without email confirmation — **disabled** (403) unless `ALLOW_DIRECT_REGISTER=true`; kept for the local seed/load-test scripts |
| GET | `/auth/google?return_to=<web origin>` | none | Redirect to the provider's consent screen (browser navigation, not XHR). With `SUPABASE_URL`/`SUPABASE_ANON_KEY` set, goes through Supabase Auth instead and comes back to `<return_to>/oauth/callback?s=<state>#access_token=…` (`return_to` limited to FRONTEND_URL/ORGANIZATION_URL) |
| GET | `/auth/google/callback` | none | Provider's redirect back — checks the `state` cookie, find-or-create the User (an existing account is only linked when the provider verified the email), then redirects into apps/web's `/oauth/callback?code=<one-time code>`; failures go to `/login?loi=<code>` |
| POST | `/auth/oauth/exchange` | none | `{ code }` (single-use, 60 s) → access + refresh token, like login |
| POST | `/auth/oauth/supabase` | none | `{ accessToken, state }` — Supabase leg: checks the `state` cookie, verifies the token against Supabase `/auth/v1/user`, find-or-create the User by Google `sub` → access + refresh token; failures are 401 with an `oauth_*` code as message |
| POST | `/auth/login` | none | Log in, returns access + refresh token; revokes the user's other session |
| POST | `/auth/refresh` | refresh token | Rotate: returns a new access + refresh token pair; the old refresh token stops working. Re-presenting a rotated-out one revokes the session |
| POST | `/auth/logout` | refresh token | `{ refreshToken }` → `200 { ok: true }`; revokes the session, so its access token is rejected immediately |
| POST | `/auth/forgot-password` | none | `{ email }` → always `200 { ok: true }` (no account enumeration). Emails a single-use link valid 30 min; max one email/account/minute |
| POST | `/auth/reset-password` | none | `{ token, newPassword }` (token = 64 hex from the link, password ≥ 8) → `200 { ok: true }`; burns every outstanding reset token and signs out all sessions. `400` if invalid/used/expired |
| GET | `/users/me` | customer+ | Current user's profile |
| PATCH | `/users/me` | customer+ | Update own profile |
| POST | `/users/me/deletion` | customer | "Delete account": `200 { deletionScheduledFor }` (now + 30 days). Revokes every session at once; emails the date. Non-`CUSTOMER` accounts get `403` (support handles them). Nothing done within 30 days → the hourly sweep erases the personal data (row kept, anonymized) and publishes `UserDeleted` |
| POST | `/auth/account-restore` | none | `{ email }` → always `200 { ok: true }`. For an account waiting for deletion, emails a single-use restore link (`/restore-account?token=`, valid 24 h, never past the deletion date); max one email/account/minute |
| POST | `/auth/account-restore/confirm` | none | `{ token }` → `200 { ok: true, email }`: cancels the deletion (does not sign in). `400` if invalid/used/expired or the data was already erased |
| POST | `/organizers/apply` | customer | Apply to become an Organizer (sets a pending verification flag) |
| GET | `/users` | admin | List/search/filter users |
| GET | `/users/:id` | admin | One account for the admin console's user page (CCCD included) |
| PATCH | `/users/:id/lock` | admin | Lock or unlock an account |
| PATCH | `/users/:id/verify-organizer` | admin | Approve an organizer application |
| POST | `/partner-invites` | admin | Invite a partner organizer by email (`{ email, fullName, phone? }`). Stores a single-use token (SHA-256 only, 7 days) and emails the link; **no account exists yet**. Re-inviting the same email replaces the earlier link; `409` if the email is already registered |
| GET | `/partner-invites/preview` | none | `?token=` → `{ email, fullName }` for the set-password page; `400` if invalid/used/expired |
| GET | `/organizers/:id` | none | Public organizer profile for the buyers' organizer page: `{ id, fullName, avatarUrl, organizerDescription, isOrganizerVerified, createdAt }`; `404` unless the account is an organizer that isn't locked or deleted |
| POST | `/partner-invites/accept` | none | `{ token, password }` → creates the ORGANIZER account (verified, email confirmed) in one transaction and burns the token; the partner then logs in normally |
| PATCH | `/users/:id/partner` | admin | Edit a partner organizer's `fullName`, `phone` (`null` clears), `avatarUrl`, `organizerDescription`. The email (login) is not editable; `404` unless the target is an ORGANIZER |

---

## 2. Event Service (`/event`)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/events` | none | Search/filter published events (category, location, date range, price range, keyword). `keyword` is full-text over title (weighted highest), lineup artists and organizer name, venue/address/category, then description — accent-insensitive (`unaccent`), last word as a prefix, typo-tolerant from 4 characters (`pg_trgm` word similarity ≥ 0.5); columns kept by DB triggers. `sort=relevance` (with a keyword): best matches first, one page, no cursor — used by search-as-you-type; default stays soonest-first with cursor pagination |
| GET | `/events/:id` | none | Event details (incl. `showtimes` and their `ticketTypes`) |
| GET | `/events/:id/recommendations` | none | "You may also like" — hybrid recommender: shared artist (by id) and same category carry the score, then title/description TF-IDF, item-item co-favorites (damped while few users overlap), city/price/date; final list picked by Maximal Marginal Relevance so one organizer or one show's nights don't fill it. Each item has `reason: { code: "artist", artist } \| { code: "collab" } \| { code: "category", category } \| { code: "city" } \| null` (the web app words it per language). Redis-cached 10 min |
| GET | `/media/config` | none | `{ uploadEnabled, maxBytes }` — whether Supabase Storage is configured (web hides the upload button otherwise) |
| POST | `/media/images` | user | `multipart/form-data` `file` + `kind` (`banner`/`logo`/`zone-map`/`avatar`/`artist`/`content`) → `{ url }`. Content-sniffed JPG/PNG/WEBP/GIF, ≤5MB, stored in the public Supabase bucket `media` at `<kind>/<userId>/<uuid>.<ext>`. The returned CDN URL is then saved into `bannerUrl`/`avatarUrl`/... like a pasted link |
| GET | `/events/admin` | admin | Every event, any status, filterable (`status`, `q`, `organizerId`), with tickets sold/total |
| POST | `/events/:id/showtimes` | organizer (owner) / admin | Add one or many performances (`items[]`, optional `copyTicketTypesFrom`); GENERAL events only |
| DELETE | `/showtimes/:id` | organizer (owner) / admin | Remove an unsold performance |
| POST | `/events` | organizer | Create an event (`status = DRAFT`) |
| PATCH | `/events/:id` | organizer (owner) / admin | Edit event info (admins may also `POST /events` with `organizerId` to create on a partner's behalf). An organizer edits only while the event is `DRAFT` or `REJECTED`: from submission (`PENDING_APPROVAL`, then `PUBLISHED`) this route and every event sub-resource (ticket types, showtimes, seat map, lineup, private info) are **admin-only** (403 for the organizer; they move a published date with postpone). `ticketMode` can be switched by whoever may edit, as long as no ticket is held or sold; switching deletes the old mode's ticket types, showtimes and seat map |
| POST | `/events/:id/submit` | organizer (owner) | Submit for Admin approval (`status = PENDING_APPROVAL`) |
| PATCH | `/events/:id/approve` | admin | Approve (`status = PUBLISHED`) |
| PATCH | `/events/:id/reject` | admin | Reject with a reason (`status = REJECTED`) |
| GET | `/categories` | none | List categories |
| — | public event reads | none | `GET /events`, `/events/sale-tabs`, `/events/favorites/mine`, recommendations and `/organizers/:id/events` add `promotion: { discountType, value } \| null` per event (the card badge: biggest %, else biggest fixed amount); `GET /events/:id` also adds `promotions[]` (each in force, for the tiers' struck-through prices). Attached after the Redis cache, so a promotion starting/ending shows on the next request |
| GET | `/organizers/:id/events` | none | The organizer's listed (`PUBLISHED` + public) events for the buyers' organizer page: `{ upcomingEvents, pastEvents }` (20 soonest / 12 most recent, like an artist's schedule) |
| POST | `/categories` | admin | Create a category |
| POST | `/events/:id/ticket-types` | organizer (owner) | Add a ticket tier (General Admission events) |
| PATCH | `/ticket-types/:id` | organizer (owner) | Edit a ticket tier |
| POST | `/events/:id/seat-map` | organizer (owner) / admin | Create/replace the seat map (zones + seat grid). Canvas mode may carry `canvas.rowLabels` (by grid row) for halls whose lettering isn't A, B, C… (e.g. skips F and J); frozen once any seat is held/booked |
| GET | `/events/:id/seat-map/layout` | none | Immutable structure (zones, rows, seat IDs, coords, zone price). CDN + Redis cached — see [04-deployment-design.md](04-deployment-design.md) §2a |
| GET | `/events/:id/seat-map/state` | none | Volatile per-seat status snapshot (Available/Held/Booked/Blocked). Served from the Redis snapshot rebuilt ~1/s; poll every 2–3 s |
| PATCH | `/seats/:id/block` | organizer (owner) | Mark a seat Blocked (broken/reserved) |
| GET | `/promotions` | admin | `?eventId=` — list promotions (automatic discounts) with their event, tier/zone |
| POST | `/promotions` | admin | `{ eventId, ticketTypeId? \| seatZoneId?, name, discountType: PERCENT\|FIXED, value, startsAt?, endsAt? }` — whole event when no tier/zone. PERCENT is 1–100; FIXED is đ off each ticket. Takes effect only while the event is `PUBLISHED` and public |
| PATCH | `/promotions/:id` | admin | Edit any field but the event; `{ isActive }` switches it off/on |
| DELETE | `/promotions/:id` | admin | Delete a promotion (orders already placed keep their discount) |
| POST | `/events/:id/favorite` \| DELETE `/events/:id/favorite` | customer | Save/unsave an event (wishlist) |
| GET | `/events/favorites/mine` | customer | My saved events, paginated |
| GET | `/events/favorites/ids` | customer | `?eventIds=a,b,c` — bulk membership check for a search-results grid |
| POST | `/artists` | organizer / admin | Create an artist. An organizer's is `PENDING` until an admin approves; an **admin must send `organizerId`** (the partner it belongs to) and the artist is approved + verified at once |
| POST | `/artists/:id/follow` \| DELETE `/artists/:id/follow` | customer | Follow / unfollow an artist. **Customers only** (`403` for organizer/admin); `GET /artists/:id/viewer` returns `canFollow` |
| GET | `/internal/events/needing-reminder` | internal (Notification Service) | Published events starting in `?hoursBefore=±bandHours/2` with no reminder sent yet |
| POST | `/internal/events/:id/mark-reminder-sent` | internal | One-shot flag so the reminder cron doesn't resend |
| WS | `/events/:id/seat-map/subscribe` | none | Socket.IO namespace (optional — polling `/seat-map/state` is the default). Emits **one batched `seat:batch` frame per room per second**, not per-seat — see [04-deployment-design.md](04-deployment-design.md) §2a |
| POST | `/internal/seats/:id/hold` | internal (Booking Service) | Redis `SETNX` lock, TTL ~10 min, sets `status=HELD` |
| POST | `/internal/seats/:id/release` | internal | Releases a hold, `status=AVAILABLE` |
| POST | `/internal/seats/:id/confirm` | internal | Payment succeeded, `status=BOOKED` |
| POST | `/internal/ticket-types/:id/reserve` | internal | Decrement `quantityTotal` remaining / increment `quantitySold` for General Admission |
| POST | `/internal/ticket-types/:id/release` | internal | Reverse a reservation (hold expired/canceled) |

---

## 3. Booking Service (`/booking`)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/cart/hold` | customer | `{ eventId, items: [{ ticketTypeId? \| seatId?, quantity }] }` → calls Event Service to hold seats/quantity for 10 min (`expiresAt`, the checkout countdown), creates `Order` (`PENDING_PAYMENT`). `400 { code: "NATIONAL_ID_REQUIRED" }` if the buyer has no CCCD on file |
| GET | `/orders/:id` | customer (owner) | Order detail |
| GET | `/orders` | customer | My orders, paginated |
| POST | `/orders/:id/cancel` | customer (owner) | Customer-initiated cancel before payment (releases the hold) |
| POST | `/orders/tickets/:ticketId/cancel` | customer (ticket holder) | UC-04: cancel one issued ticket — **no refund**. The ticket is voided (ticket-service `POST /internal/tickets/:id/owner-cancel`), the order item gets `canceledAt`, `OrderCanceled` (partial) releases the seat / restocks GA. The order keeps its status and money; the ticket stops counting against `maxTicketsPerAccount`. Refused for a used ticket. Idempotent |
| GET | `/orders` (admin/organizer view) | admin/organizer | Filter by event/status for dashboards; admin may also filter by `userId` (one account's orders) |
| GET | `/orders/stats` | organizer/admin | `?eventId=` for one of the caller's own events (or any event as admin), omitted for admin-only system-wide stats. `?days=` window (default 30) — revenue, order/ticket counts, daily trend, top events (system-wide only) |

There is no refund endpoint anywhere: tickets are never refunded. A payment that lands on an order that's already dead (expired, canceled, hold lost at confirm) is logged for an admin to settle by hand.

---

## 4. Payment Service (`/payment`)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/payments` | customer | `{ orderId, method }` (`method` ∈ vnpay/momo/paypal/sepay) → creates a payment intent, returns the gateway redirect URL (for `sepay` — real-money bank transfer via VietQR — a URL back into apps/web's checkout page, which shows the QR) |
| POST | `/payments/webhook/:provider` | gateway signature (SePay: `Authorization: Apikey …`) | Server-to-server async callback (IPN) from the gateway confirming success/failure; SePay calls it for every movement on the linked bank account, unmatched ones are acknowledged and ignored |
| GET | `/payments/return/:provider` | gateway redirect | Browser redirect back from the gateway's own checkout page; redirects on into apps/web with the outcome |
| GET | `/payments/:id` | customer (owner) | Payment status; a PENDING `sepay` payment also carries `bankTransfer` (QR image URL, account, amount, transfer content) |

---

## 5. Ticket Service (`/ticket`)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/tickets/mine` | customer | My tickets |
| GET | `/tickets/:id` | customer (owner) | Ticket detail incl. QR |
| POST | `/tickets/check-in/preview` | checker / organizer (own events) / admin | `{ code }` — gate lookup with no event picked: the event is read from the signed QR and must be on now (from 12 h before its start until its end, else 400 naming the event). Returns the holder (account, CCCD, past check-ins), the ticket's `status`/`checkedInAt` and `event { id, title, startTime, endTime, venueName }`; nothing changes |
| POST | `/tickets/check-in` | checker / organizer (own events) / admin | `{ code }` — same checks, then marks the ticket `USED` (409 if already used) and returns it with `nationalId` and `event` |
| POST | `/events/:eventId/check-in` (+ `/preview`) | checker / organizer (own events) / admin | Older event-scoped form: refuses a ticket of another event; no time window |
| GET | `/events/:id/attendees` | organizer (owner) | Export the attendee list |
| GET | `/internal/tickets/by-event/:eventId` | internal (Notification Service) | Distinct userIds holding a live (non-canceled) ticket — feeds the event-reminder cron |

---

## 6. Notification Service

No customer-facing REST API — mainly a broker consumer (see
[09-event-contracts.md](09-event-contracts.md)) plus one background poll:
`EventReminderService` periodically asks Event Service which published
events start soon (`/internal/events/needing-reminder`), pulls attendees
from Ticket Service, and emails each one once. Exposes only `/health` and
`/metrics` — no inbound HTTP routes of its own.

---

*Related documents: 01-business-analysis.md, 02-use-cases.md, 03-system-design.md, 04-deployment-design.md, 05-project-structure-and-tech-stack.md, 06-infrastructure-diagram.md, 07-database-schema.md, 09-event-contracts.md, 10-sequence-diagrams.md, 11-implementation-roadmap.md, 12-resilience-and-failure-design.md*
