# API CONTRACTS
## Hệ thống bán vé sự kiện trực tuyến (tương tự Ticketbox)

---

Danh sách endpoint theo từng service, khớp với các path prefix của API Gateway (`/user`, `/event`, `/booking`, `/payment`, `/ticket` — gateway là edge router, xem [05-project-structure-and-tech-stack.md](05-project-structure-and-tech-stack.md)) và các bảng sở hữu theo [07-database-schema.md](07-database-schema.md). Đây là bản nháp làm việc — DTO chính xác sẽ được tinh chỉnh khi bắt đầu triển khai, nhưng hình dạng/quyền sở hữu bên dưới không nên thay đổi.

## Quy ước

- **Auth**: `Authorization: Bearer <JWT>` do User Service cấp. Gateway xác thực chữ ký **và kiểm tra phiên của token (claim `sid`) còn hoạt động** trong Redis, rồi chuyển tiếp `{ userId, role }` đã decode cho các service qua header nội bộ (`X-User-Id`, `X-User-Role`) — service tin tưởng Gateway và không tự xác thực lại JWT. Mỗi tài khoản chỉ có một phiên hoạt động: đăng nhập mới sẽ đăng xuất thiết bị trước đó. Token bị từ chối nhận `401 { ..., code }` với `code` = `TOKEN_INVALID` \| `SESSION_REVOKED` \| `SESSION_REPLACED` (đã đăng nhập nơi khác); `503` nếu không kết nối được kho phiên (chặn thay vì cho qua).
- **Pagination**: `?page=1&limit=20`, response bọc dưới dạng `{ data: [...], page, limit, total }`.
- **Lỗi**: `{ statusCode, message, error }` (dạng mặc định của `HttpException` trong Nest).
- **Endpoint chỉ dùng nội bộ (internal-only)** không lộ ra qua API Gateway — chỉ được gọi service-to-service trên overlay network nội bộ.

---

## 1. User Service (`/user`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| POST | `/auth/register/start` | none | Đăng ký bước 1, toàn bộ form: `{ email, password, fullName, phone?, nationalId?, dateOfBirth?, accountType? }` (người mua vé bắt buộc CCCD + ngày sinh, ban tổ chức bắt buộc số điện thoại) → kiểm tra, lưu tạm (mật khẩu đã băm bcrypt) vào `SignupRequest` và gửi email chứa liên kết xác nhận dùng một lần (24 giờ). Chưa có tài khoản nào được tạo. 409 nếu email hoặc số điện thoại đã có tài khoản. Gửi lại trong vòng một phút: yêu cầu đang chờ nhận thông tin mới, không gửi thêm email |
| POST | `/auth/register/verify` | none | Đăng ký bước 2, từ liên kết trong email (`/register/verify?token=` trên site người mua hoặc site ban tổ chức): `{ token }` → tạo tài khoản từ form đã lưu với email đã xác minh, rồi xoá thông tin lưu tạm. **Không** đăng nhập: trả về `{ email, accountType, alreadyConfirmed }` và trang chuyển người dùng sang đăng nhập. Mở lại liên kết sau khi thành công trả về `alreadyConfirmed: true`; 400 nếu hết hạn, đã bị thay bằng liên kết mới hoặc thuộc cách đăng ký cũ (chỉ nhập email) |
| POST | `/auth/register` | none | Đăng ký một bước, đăng nhập ngay, không xác nhận email — **bị tắt** (403) trừ khi `ALLOW_DIRECT_REGISTER=true`; giữ lại cho các script seed/load-test chạy local |
| GET | `/auth/google?return_to=<origin web>` | none | Redirect sang màn hình cấp quyền của provider (điều hướng trình duyệt, không phải XHR). Khi có `SUPABASE_URL`/`SUPABASE_ANON_KEY` thì đi qua Supabase Auth và quay về `<return_to>/oauth/callback?s=<state>#access_token=…` (`return_to` chỉ nhận FRONTEND_URL/ORGANIZATION_URL) |
| GET | `/auth/google/callback` | none | Provider redirect về — kiểm tra cookie `state`, find-or-create User (chỉ liên kết vào tài khoản có sẵn khi provider đã xác minh email), rồi redirect vào `/oauth/callback?code=<mã dùng một lần>` của apps/web; lỗi thì về `/login?loi=<mã lỗi>` |
| POST | `/auth/oauth/exchange` | none | `{ code }` (dùng một lần, 60 giây) → access + refresh token, như đăng nhập |
| POST | `/auth/oauth/supabase` | none | `{ accessToken, state }` — nhánh Supabase: kiểm tra cookie `state`, xác thực token qua `/auth/v1/user` của Supabase, find-or-create User theo `sub` của Google → access + refresh token; lỗi trả 401 với mã `oauth_*` làm message |
| POST | `/auth/login` | none | Đăng nhập, trả về access + refresh token; thu hồi phiên khác của user |
| POST | `/auth/refresh` | refresh token | Xoay vòng: trả cặp access + refresh token mới; refresh token cũ hết dùng được. Dùng lại token đã bị thay sẽ thu hồi cả phiên |
| POST | `/auth/logout` | refresh token | `{ refreshToken }` → `200 { ok: true }`; thu hồi phiên, access token của phiên đó bị từ chối ngay |
| POST | `/auth/forgot-password` | none | `{ email }` → luôn `200 { ok: true }` (không lộ email nào có tài khoản). Gửi email liên kết dùng một lần, hiệu lực 30 phút; tối đa 1 email/tài khoản/phút |
| POST | `/auth/reset-password` | none | `{ token, newPassword }` (token = 64 ký tự hex trong link, mật khẩu ≥ 8) → `200 { ok: true }`; huỷ mọi token đặt lại còn lại và đăng xuất mọi phiên. `400` nếu token sai/đã dùng/hết hạn |
| GET | `/users/me` | customer+ | Hồ sơ của user hiện tại |
| PATCH | `/users/me` | customer+ | Cập nhật hồ sơ của mình |
| POST | `/users/me/deletion` | customer | "Xóa tài khoản": `200 { deletionScheduledFor }` (hiện tại + 30 ngày). Thu hồi mọi phiên ngay; gửi email báo ngày xóa. Tài khoản không phải `CUSTOMER` nhận `403` (do bộ phận hỗ trợ xử lý). Không làm gì trong 30 ngày → cron mỗi giờ xóa thông tin cá nhân (giữ dòng, ẩn danh hóa) và phát `UserDeleted` |
| POST | `/auth/account-restore` | none | `{ email }` → luôn `200 { ok: true }`. Nếu tài khoản đang chờ xóa, gửi email liên kết khôi phục dùng một lần (`/restore-account?token=`, hiệu lực 24 giờ, không quá ngày xóa); tối đa 1 email/tài khoản/phút |
| POST | `/auth/account-restore/confirm` | none | `{ token }` → `200 { ok: true, email }`: hủy yêu cầu xóa (không tự đăng nhập). `400` nếu liên kết sai/đã dùng/hết hạn hoặc dữ liệu đã bị xóa |
| POST | `/organizers/apply` | customer | Nộp đơn xin làm Organizer (set cờ chờ xác minh) |
| GET | `/users` | admin | Liệt kê/tìm kiếm/lọc user |
| GET | `/users/:id` | admin | Một tài khoản cho trang chi tiết người dùng của admin (có số CCCD) |
| PATCH | `/users/:id/lock` | admin | Khóa hoặc mở khóa tài khoản |
| PATCH | `/users/:id/verify-organizer` | admin | Duyệt đơn xin làm organizer |
| POST | `/partner-invites` | admin | Mời đối tác qua email (`{ email, fullName, phone? }`). Lưu token dùng một lần (chỉ lưu SHA-256, 7 ngày) và gửi email chứa liên kết; **tài khoản chưa tồn tại**. Mời lại cùng email thì liên kết cũ vô hiệu; `409` nếu email đã đăng ký |
| GET | `/partner-invites/preview` | none | `?token=` → `{ email, fullName }` cho trang đặt mật khẩu; `400` nếu token sai/đã dùng/hết hạn |
| GET | `/organizers/:id` | none | Hồ sơ công khai của ban tổ chức cho trang ban tổ chức (site người mua): `{ id, fullName, avatarUrl, organizerDescription, isOrganizerVerified, createdAt }`; `404` nếu tài khoản không phải organizer hoặc đã bị khoá/xoá |
| POST | `/partner-invites/accept` | none | `{ token, password }` → tạo tài khoản ORGANIZER (đã xác minh, email đã xác nhận) trong một transaction và huỷ token; sau đó đối tác đăng nhập như bình thường |
| PATCH | `/users/:id/partner` | admin | Sửa `fullName`, `phone` (`null` để xoá), `avatarUrl`, `organizerDescription` của đối tác. Không sửa được email (tên đăng nhập); `404` nếu đối tượng không phải ORGANIZER |

---

## 2. Event Service (`/event`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| GET | `/events` | none | Tìm kiếm/lọc sự kiện đã publish (danh mục, địa điểm, khoảng thời gian, khoảng giá, từ khóa). `keyword` tìm toàn văn trên tiêu đề (trọng số cao nhất), nghệ sĩ trong lineup và tên nhà tổ chức, địa điểm/địa chỉ/danh mục, rồi đến mô tả — không phân biệt dấu (`unaccent`), từ cuối khớp theo tiền tố, chịu lỗi gõ từ 4 ký tự (`pg_trgm` word similarity ≥ 0,5); các cột do trigger DB cập nhật. `sort=relevance` (khi có từ khóa): khớp nhất lên đầu, một trang, không cursor — dùng cho gợi ý khi đang gõ; mặc định vẫn theo ngày gần nhất với phân trang cursor |
| GET | `/events/:id` | none | Chi tiết sự kiện (kèm `showtimes` và `ticketTypes` của từng suất) |
| GET | `/events/:id/recommendations` | none | "Có thể bạn cũng thích" — hệ gợi ý lai: cùng nghệ sĩ (theo id) và cùng danh mục quyết định điểm chính, sau đó là TF-IDF tiêu đề/mô tả, đồng yêu thích item-item (giảm trọng số khi còn ít người trùng), thành phố/giá/ngày; danh sách cuối chọn bằng Maximal Marginal Relevance để một nhà tổ chức hay nhiều đêm của cùng một show không chiếm hết. Mỗi mục có `reason: { code: "artist", artist } \| { code: "collab" } \| { code: "category", category } \| { code: "city" } \| null` (web tự dịch theo ngôn ngữ). Cache Redis 10 phút |
| GET | `/media/config` | none | `{ uploadEnabled, maxBytes }` — Supabase Storage đã được cấu hình chưa (nếu chưa, web ẩn nút tải ảnh) |
| POST | `/media/images` | user | `multipart/form-data` `file` + `kind` (`banner`/`logo`/`zone-map`/`avatar`/`artist`/`content`) → `{ url }`. Kiểm tra nội dung JPG/PNG/WEBP/GIF, ≤5MB, lưu vào bucket công khai `media` của Supabase tại `<kind>/<userId>/<uuid>.<ext>`. URL CDN trả về được lưu vào `bannerUrl`/`avatarUrl`/... như một link dán tay |
| GET | `/events/admin` | admin | Mọi sự kiện, mọi trạng thái, lọc được (`status`, `q`, `organizerId`), kèm số vé đã bán/tổng |
| POST | `/events/:id/showtimes` | organizer (owner) / admin | Thêm một hoặc nhiều suất diễn (`items[]`, tuỳ chọn `copyTicketTypesFrom`); chỉ cho sự kiện GENERAL |
| DELETE | `/showtimes/:id` | organizer (owner) / admin | Xoá suất diễn chưa bán vé |
| POST | `/events` | organizer | Tạo sự kiện (`status = DRAFT`) |
| PATCH | `/events/:id` | organizer (owner) / admin | Sửa thông tin sự kiện (admin cũng có thể `POST /events` kèm `organizerId` để tạo thay đối tác). Ban tổ chức chỉ sửa được khi sự kiện là `DRAFT` hoặc `REJECTED`: từ lúc gửi duyệt (`PENDING_APPROVAL`, rồi `PUBLISHED`) route này và mọi tài nguyên con của sự kiện (hạng vé, lịch diễn, sơ đồ ghế, line-up, thông tin riêng) **chỉ admin** được sửa (ban tổ chức nhận 403; họ dời ngày sự kiện đã duyệt bằng dời lịch). `ticketMode` đổi được bởi người có quyền sửa, miễn là chưa có vé nào được giữ hoặc bán; đổi sẽ xoá hạng vé, lịch diễn và sơ đồ ghế của hình thức cũ |
| POST | `/events/:id/submit` | organizer (owner) | Gửi cho Admin duyệt (`status = PENDING_APPROVAL`) |
| PATCH | `/events/:id/approve` | admin | Duyệt (`status = PUBLISHED`) |
| PATCH | `/events/:id/reject` | admin | Từ chối kèm lý do (`status = REJECTED`) |
| — | các API đọc sự kiện công khai | none | `GET /events`, `/events/sale-tabs`, `/events/favorites/mine`, gợi ý sự kiện và `/organizers/:id/events` thêm `promotion: { discountType, value } \| null` cho mỗi sự kiện (badge trên thẻ: % lớn nhất, nếu không có thì số tiền lớn nhất); `GET /events/:id` thêm `promotions[]` (các khuyến mãi đang hiệu lực, để gạch giá từng hạng vé). Gắn sau Redis cache nên khuyến mãi bắt đầu/kết thúc hiện ngay ở request sau |
| GET | `/categories` | none | Liệt kê danh mục |
| GET | `/organizers/:id/events` | none | Các sự kiện đang hiển thị (`PUBLISHED` + công khai) của ban tổ chức cho trang ban tổ chức: `{ upcomingEvents, pastEvents }` (20 sắp tới / 12 gần nhất, như lịch diễn của nghệ sĩ) |
| POST | `/categories` | admin | Tạo danh mục |
| POST | `/events/:id/ticket-types` | organizer (owner) | Thêm hạng vé (sự kiện General Admission) |
| PATCH | `/ticket-types/:id` | organizer (owner) | Sửa hạng vé |
| POST | `/events/:id/seat-map` | organizer (owner) / admin | Tạo/thay sơ đồ ghế (zone + lưới ghế). Chế độ canvas có thể kèm `canvas.rowLabels` (theo hàng lưới) cho khán phòng không đánh chữ A, B, C… (ví dụ bỏ F và J); bị khoá khi đã có ghế được giữ/bán |
| GET | `/events/:id/seat-map/layout` | none | Cấu trúc bất biến (zone, hàng, seat ID, tọa độ, giá zone). Cache ở CDN + Redis — xem [04-deployment-design.md](04-deployment-design.md) §2a |
| GET | `/events/:id/seat-map/state` | none | Snapshot trạng thái từng ghế, hay biến động (Available/Held/Booked/Blocked). Phục vụ từ snapshot Redis dựng lại ~1 lần/giây; poll mỗi 2–3 giây |
| PATCH | `/seats/:id/block` | organizer (owner) | Đánh dấu một ghế Blocked (ghế hỏng/giữ riêng) |
| GET | `/promotions` | admin | `?eventId=` — danh sách khuyến mãi (giảm giá tự động) kèm sự kiện, hạng vé/khu vực |
| POST | `/promotions` | admin | `{ eventId, ticketTypeId? \| seatZoneId?, name, discountType: PERCENT\|FIXED, value, startsAt?, endsAt? }` — không chọn hạng vé/khu vực là cả sự kiện. PERCENT từ 1–100; FIXED là số đồng giảm trên mỗi vé. Chỉ có hiệu lực khi sự kiện `PUBLISHED` và công khai |
| PATCH | `/promotions/:id` | admin | Sửa mọi trường trừ sự kiện; `{ isActive }` để tắt/bật |
| DELETE | `/promotions/:id` | admin | Xóa khuyến mãi (đơn đã đặt giữ nguyên mức giảm) |
| POST | `/events/:id/favorite` \| DELETE `/events/:id/favorite` | customer | Lưu/bỏ lưu sự kiện (yêu thích) |
| GET | `/events/favorites/mine` | customer | Sự kiện đã lưu của tôi, có phân trang |
| GET | `/events/favorites/ids` | customer | `?eventIds=a,b,c` — kiểm tra hàng loạt cho lưới kết quả tìm kiếm |
| POST | `/artists` | organizer / admin | Tạo nghệ sĩ. Của organizer ở trạng thái `PENDING` tới khi admin duyệt; **admin phải gửi `organizerId`** (đối tác sở hữu) và nghệ sĩ được duyệt + xác minh ngay |
| POST | `/artists/:id/follow` \| DELETE `/artists/:id/follow` | customer | Theo dõi / bỏ theo dõi nghệ sĩ. **Chỉ khách hàng** (organizer/admin nhận `403`); `GET /artists/:id/viewer` trả `canFollow` |
| GET | `/internal/events/needing-reminder` | internal (Notification Service) | Sự kiện đã publish sắp diễn ra trong `?hoursBefore=±bandHours/2`, chưa gửi nhắc lịch |
| POST | `/internal/events/:id/mark-reminder-sent` | internal | Đánh dấu đã gửi để cron không gửi lại |
| WS | `/events/:id/seat-map/subscribe` | none | Namespace Socket.IO (tùy chọn — mặc định vẫn là poll `/seat-map/state`). Emit **một frame `seat:batch` gộp mỗi room mỗi giây**, không phải mỗi-ghế-một-lần — xem [04-deployment-design.md](04-deployment-design.md) §2a |
| POST | `/internal/seats/:id/hold` | internal (Booking Service) | Khóa Redis `SETNX`, TTL ~10 phút, set `status=HELD` |
| POST | `/internal/seats/:id/release` | internal | Giải phóng một hold, `status=AVAILABLE` |
| POST | `/internal/seats/:id/confirm` | internal | Thanh toán thành công, `status=BOOKED` |
| POST | `/internal/ticket-types/:id/reserve` | internal | Giảm `quantityTotal` còn lại / tăng `quantitySold` cho General Admission |
| POST | `/internal/ticket-types/:id/release` | internal | Đảo ngược một lần đặt trước (hold hết hạn/bị hủy) |

---

## 3. Booking Service (`/booking`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| POST | `/cart/hold` | customer | `{ eventId, items: [{ ticketTypeId? \| seatId?, quantity }] }` → gọi Event Service giữ ghế/số lượng 10 phút (`expiresAt`, đồng hồ đếm ngược ở trang thanh toán), tạo `Order` (`PENDING_PAYMENT`). `400 { code: "NATIONAL_ID_REQUIRED" }` nếu người mua chưa có CCCD |
| GET | `/orders/:id` | customer (owner) | Chi tiết đơn hàng |
| GET | `/orders` | customer | Đơn hàng của tôi, có phân trang |
| POST | `/orders/:id/cancel` | customer (owner) | Khách hàng tự hủy trước khi thanh toán (giải phóng hold) |
| POST | `/orders/tickets/:ticketId/cancel` | customer (chủ vé) | UC-04: hủy một vé đã phát hành — **không hoàn tiền**. Vé bị vô hiệu (ticket-service `POST /internal/tickets/:id/owner-cancel`), order item được đặt `canceledAt`, `OrderCanceled` (partial) nhả ghế / trả lại suất vé phổ thông. Giao dịch giữ nguyên trạng thái và số tiền; vé không còn tính vào `maxTicketsPerAccount`. Từ chối nếu vé đã dùng. Idempotent |
| GET | `/orders` (admin/organizer view) | admin/organizer | Lọc theo sự kiện/trạng thái cho dashboard; admin lọc được theo `userId` (đơn của một tài khoản) |
| GET | `/orders/stats` | organizer/admin | `?eventId=` cho một sự kiện của chính mình (hoặc bất kỳ sự kiện nào nếu là admin), bỏ trống để xem thống kê toàn hệ thống (admin-only). `?days=` khoảng thời gian (mặc định 30) — doanh thu, số đơn/vé, xu hướng theo ngày, top sự kiện (chỉ khi xem toàn hệ thống) |

Không có endpoint hoàn tiền nào: vé không bao giờ được hoàn tiền. Khoản thanh toán đến cho một đơn đã chết (hết hạn, đã hủy, mất giữ ghế khi xác nhận) được ghi log để admin xử lý thủ công.

---

## 4. Payment Service (`/payment`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| POST | `/payments` | customer | `{ orderId, method }` (`method` ∈ vnpay/momo/paypal/sepay) → tạo payment intent, trả về redirect URL của cổng thanh toán (với `sepay` — chuyển khoản tiền thật qua VietQR — là URL quay về trang thanh toán của apps/web, nơi hiển thị mã QR) |
| POST | `/payments/webhook/:provider` | gateway signature (SePay: `Authorization: Apikey …`) | Callback server-to-server (IPN) từ cổng thanh toán xác nhận thành công/thất bại; SePay gọi cho mọi biến động trên tài khoản ngân hàng đã liên kết, giao dịch không khớp được xác nhận và bỏ qua |
| GET | `/payments/return/:provider` | gateway redirect | Trình duyệt được cổng thanh toán redirect về sau khi checkout; redirect tiếp vào apps/web kèm kết quả |
| GET | `/payments/:id` | customer (owner) | Trạng thái thanh toán; thanh toán `sepay` đang PENDING kèm thêm `bankTransfer` (URL ảnh QR, tài khoản, số tiền, nội dung chuyển khoản) |

---

## 5. Ticket Service (`/ticket`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| GET | `/tickets/mine` | customer | Vé của tôi |
| GET | `/tickets/:id` | customer (owner) | Chi tiết vé kèm QR |
| POST | `/tickets/check-in/preview` | checker / organizer (sự kiện của mình) / admin | `{ code }` — tra cứu ở cổng, không cần chọn sự kiện: sự kiện đọc từ mã QR đã ký và phải đang diễn ra (từ 12 giờ trước giờ bắt đầu tới khi kết thúc, nếu không trả 400 kèm tên sự kiện). Trả về chủ vé (tài khoản, CCCD, lịch sử check-in), `status`/`checkedInAt` của vé và `event { id, title, startTime, endTime, venueName }`; không thay đổi gì |
| POST | `/tickets/check-in` | checker / organizer (sự kiện của mình) / admin | `{ code }` — kiểm tra như trên rồi đánh dấu vé `USED` (409 nếu đã dùng), trả về vé kèm `nationalId` và `event` |
| POST | `/events/:eventId/check-in` (+ `/preview`) | checker / organizer (sự kiện của mình) / admin | Dạng cũ theo sự kiện: từ chối vé của sự kiện khác; không giới hạn thời gian |
| GET | `/events/:id/attendees` | organizer (owner) | Xuất danh sách khách tham dự |
| GET | `/internal/tickets/by-event/:eventId` | internal (Notification Service) | Danh sách userId (duy nhất) đang giữ vé còn hiệu lực — phục vụ cron nhắc lịch sự kiện |

---

## 6. Notification Service

Không có REST API cho khách hàng — chủ yếu là consumer của broker (xem
[09-event-contracts.md](09-event-contracts.md)) cộng với một tác vụ polling
nền: `EventReminderService` định kỳ hỏi Event Service sự kiện nào sắp diễn
ra (`/internal/events/needing-reminder`), lấy danh sách khách từ Ticket
Service, và gửi email nhắc lịch một lần cho mỗi người. Chỉ expose `/health`
và `/metrics` — không có route HTTP đầu vào nào khác.

---

*Related documents: 01-business-analysis.md, 02-use-cases.md, 03-system-design.md, 04-deployment-design.md, 05-project-structure-and-tech-stack.md, 06-infrastructure-diagram.md, 07-database-schema.md, 09-event-contracts.md, 10-sequence-diagrams.md, 11-implementation-roadmap.md, 12-resilience-and-failure-design.md*
