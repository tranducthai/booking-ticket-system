# Sao lưu cơ sở dữ liệu hằng ngày

Bản triển khai production (một máy chủ, `infra/docker-compose.prod.yml`) có container `db-backup`: mỗi ngày nó `pg_dump` cả 6 database (`user_db`, `event_db`, `booking_db`, `payment_db`, `ticket_db`, `notification_db`). Script: [`infra/backup/backup.sh`](../infra/backup/backup.sh).

## Cách hoạt động

| | |
|---|---|
| Giờ chạy | Mỗi ngày lúc `BACKUP_HOUR_UTC` (mặc định 20 UTC = **03:00 giờ Việt Nam**). Lần đầu container khởi động thì chạy ngay, không đợi đến đêm. |
| Định dạng | `pg_dump --format=custom` (đã nén), một file cho mỗi DB, kèm `SHA256SUMS` |
| Nơi lưu | Volume Docker `db_backups`, thư mục `/backups/<YYYY-MM-DD>/` |
| Giữ lại | Mặc định chỉ **1 bản** gần nhất (`BACKUP_KEEP_DAYS=1`). Bản mới được ghi vào thư mục tạm, chỉ khi cả 6 DB dump xong mới thay bản cũ, nên lúc nào cũng còn 1 bản tốt. Muốn giữ nhiều ngày hơn thì tăng biến này. |
| Khi lỗi | Nếu một DB dump lỗi thì cả bản của ngày đó bị huỷ, không giữ bản thiếu. Sau 30 phút sẽ thử lại. |
| Theo dõi | Healthcheck chuyển sang `unhealthy` khi bản tốt gần nhất đã cũ hơn 26 giờ. `docker compose ... ps db-backup` sẽ hiện trạng thái này. |

Redis và RabbitMQ **không** được sao lưu. Dữ liệu ở đó chỉ là tạm thời: phiên đăng nhập, cache, giữ ghế, hàng đợi đang xử lý. Mọi dữ liệu cần giữ đều nằm trong Postgres.

> Bản deploy Render (`render.yaml`) dùng Neon Postgres. Neon có point-in-time restore riêng, nên container này không áp dụng cho bản đó.

## Bản sao ngoài máy chủ (khuyên dùng)

Volume `db_backups` nằm trên **cùng ổ đĩa** với database. Nếu máy chủ hỏng ổ hoặc bị mất thì các bản sao lưu này mất theo. Để giữ một bản ở nơi khác, đặt thêm vào `infra/.env`:

```env
BACKUP_SUPABASE_URL=https://<project>.supabase.co
BACKUP_SUPABASE_SERVICE_ROLE_KEY=...      # Supabase → Project Settings → API → service_role
BACKUP_ENCRYPTION_KEY=...                 # openssl rand -base64 48
# tuỳ chọn:
BACKUP_SUPABASE_BUCKET=db-backups
BACKUP_OFFSITE_KEEP_DAYS=1                # số bản giữ trên bucket
```

1. Trong Supabase → Storage, tạo bucket **private** tên `db-backups`. Tuyệt đối không dùng bucket `media` vì bucket đó công khai.
2. Ba biến đầu phải có đủ thì bản sao ngoài mới được bật. Mỗi ngày, cả thư mục của ngày đó được đóng `tar`, mã hoá AES-256 (`openssl enc -aes-256-cbc -pbkdf2`) ngay trên máy chủ rồi mới upload lên với tên `eventpass-db-<YYYY-MM-DD>.tar.enc`. Supabase không bao giờ thấy dữ liệu chưa mã hoá.
3. **Cất `BACKUP_ENCRYPTION_KEY` ở một nơi ngoài máy chủ** (ví dụ trình quản lý mật khẩu). Mất key thì không mở được bản sao ngoài.
4. Bản sao ngoài lưu dữ liệu người dùng đã mã hoá bằng `PII_ENCRYPTION_KEY`. Muốn dùng được sau khi khôi phục thì cũng phải còn `PII_ENCRYPTION_KEY`, nên cất cả key này.

Nếu upload lỗi, bản trên máy vẫn còn và việc upload sẽ được thử lại sau 30 phút.

## Kiểm tra

Chạy trên máy chủ, trong thư mục repo:

```bash
C="docker compose -f infra/docker-compose.yml -f infra/docker-compose.apps.yml -f infra/docker-compose.prod.yml"
$C logs --tail 20 db-backup              # "backup 2026-12-12 done: 3.1M"
bash scripts/restore-db.sh               # liệt kê các bản trên máy
$C exec db-backup /bin/sh /backup.sh now # sao lưu ngay (vd. trước khi chạy migration lớn)
```

## Khôi phục

> Khôi phục sẽ **ghi đè** dữ liệu hiện tại của database được chọn. Mọi thay đổi sau thời điểm sao lưu sẽ mất.

```bash
bash scripts/restore-db.sh 2026-12-12 booking_db --yes   # một DB
bash scripts/restore-db.sh 2026-12-12 all --yes          # cả 6 DB
```

Script làm lần lượt các bước sau:

1. Kiểm tra checksum.
2. Dừng service sở hữu DB đó, ví dụ `booking-service`.
3. Chạy `pg_restore --clean --if-exists --single-transaction`. Nếu lỗi thì rollback, dữ liệu giữ nguyên như trước.
4. Bật lại service.

Vì mỗi service có database riêng, khôi phục **một** DB về ngày cũ có thể làm nó lệch với các DB khác. Ví dụ: vé đã phát ở `ticket_db` nhưng đơn hàng trong `booking_db` lại về trạng thái chưa thanh toán. Khi khôi phục sau một sự cố lớn, nên khôi phục `all` từ cùng một ngày.

### Khôi phục từ bản sao ngoài (máy chủ mới)

1. Dựng máy chủ như bình thường và chạy `up` để có volume `db_backups`.
2. Tải file `eventpass-db-<ngày>.tar.enc` từ bucket về thư mục repo.
3. Giải mã vào volume:

```bash
export BACKUP_ENCRYPTION_KEY='...'
$C run --rm -T -e BACKUP_ENCRYPTION_KEY -v "$PWD:/in:ro" --entrypoint sh db-backup -c \
  'apk add --no-cache --quiet openssl && openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_ENCRYPTION_KEY -in /in/eventpass-db-<ngày>.tar.enc | tar -C /backups -xf -'
bash scripts/restore-db.sh <ngày> all --yes
```
