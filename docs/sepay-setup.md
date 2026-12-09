# Kết nối SePay (chuyển khoản ngân hàng / VietQR)

SePay theo dõi **tài khoản ngân hàng cá nhân của bạn** và báo về hệ thống mỗi khi có tiền vào. Cá nhân không cần giấy phép kinh doanh. Code: `apps/payment-service/src/gateway/sepay.gateway.ts`.

## 1. Luồng thanh toán

1. Khách chọn **Chuyển khoản** → web hiện **mã VietQR** với đúng số tiền và nội dung chuyển khoản `TBX` + 12 ký tự đầu của mã thanh toán (ví dụ `TBX1A2B3C4D5E6F`).
2. Khách chuyển tiền từ app ngân hàng.
3. SePay thấy tiền vào → gọi `POST <URL công khai>/payment/payments/webhook/sepay` kèm header `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`.
4. payment-service khớp mã trong nội dung với đơn, kiểm tra **đúng số tiền**, rồi chạy saga: `OrderPaid → TicketIssued → email + thông báo`.
5. Nếu webhook không tới (tunnel chết, SePay hết lần thử lại), cron đối soát hỏi API giao dịch của SePay để tìm khoản chuyển (cần `SEPAY_API_TOKEN`, chỉ quét giao dịch trong 3 ngày).

Hoàn tiền: SePay **chỉ đọc** tài khoản, không chuyển tiền đi được. Hoàn tiền SePay luôn là **thủ công** — admin tự chuyển khoản trả lại khách.

## 2. Cấu hình phía SePay

1. Đăng ký tại https://my.sepay.vn và **liên kết tài khoản ngân hàng** (ví dụ MBBank).
2. **Cấu hình công ty → Cấu hình chung → Mã thanh toán**: đặt tiền tố trùng `SEPAY_PAYMENT_PREFIX` (mặc định `TBX`). SePay sẽ điền mã vào trường `code` của webhook; nếu thiếu, hệ thống vẫn tìm mã trong nội dung chuyển khoản.
3. **Webhooks → Thêm webhook**:
   - URL: `<URL công khai>/payment/payments/webhook/sepay`
   - Kiểu chứng thực: **API Key**, nhập đúng giá trị `SEPAY_WEBHOOK_API_KEY`
   - Sự kiện: chỉ **tiền vào**
4. (Tuỳ chọn) **Cấu hình công ty → API Access**: tạo token, dùng cho `SEPAY_API_TOKEN` để cron đối soát.

SePay phải gọi được máy của bạn, nên khi chạy local cần URL công khai (ngrok, cloudflared...) trỏ vào **api-gateway cổng 4000**.

## 3. Cấu hình `apps/payment-service/.env`

```
PAYMENT_GATEWAY_MODE=live            # dùng cổng thật
PAYMENT_MOCK_METHODS=vnpay,momo,paypal   # vẫn giả lập các phương thức khác, chỉ giữ SePay thật

SEPAY_BANK=MBBank                    # tên ngân hàng theo VietQR
SEPAY_ACCOUNT_NUMBER=<số tài khoản>
SEPAY_ACCOUNT_NAME=<tên chủ tài khoản>
SEPAY_WEBHOOK_API_KEY=<chuỗi bí mật tự đặt, dài>
SEPAY_API_TOKEN=<token API, tuỳ chọn>
SEPAY_PAYMENT_PREFIX=TBX             # phải trùng tiền tố đặt trong SePay
FRONTEND_URL=http://localhost:3000   # web người mua
```

Thiếu `SEPAY_BANK`, `SEPAY_ACCOUNT_NUMBER` hoặc `SEPAY_WEBHOOK_API_KEY` thì tạo thanh toán trả 503 — hệ thống từ chối ngay để khách không chuyển tiền mà không đối soát được. Không có API key thì webhook từ chối mọi request (webhook mở sẽ cho ai cũng đánh dấu đơn đã trả).

Sau khi sửa `.env`, **restart payment-service**.

## 4. Kiểm thử

- **Local, không tiền thật:** giữ `PAYMENT_GATEWAY_MODE=mock` (mặc định) — mọi phương thức đi qua cổng giả lập, không cần tài khoản SePay.
- **Thử webhook thủ công:**
  ```
  curl -X POST <URL>/payment/payments/webhook/sepay \
    -H "Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>" -H "content-type: application/json" \
    -d '{"id":123,"transferType":"in","transferAmount":100000,"code":"TBX<12 ký tự>","content":"TBX<12 ký tự>","gateway":"MBBank","referenceCode":"FT1"}'
  ```
  Mã `TBX...` lấy từ màn hình thanh toán của một đơn đang chờ. Gửi đúng số tiền của đơn; sai số tiền thì không chốt đơn.
- Webhook gửi lại cùng giao dịch là vô hại (xử lý idempotent). Giao dịch chuyển đi (`transferType` khác `in`) hoặc không có mã thanh toán bị bỏ qua.
- **Thử thật:** tạo đơn nhỏ (ví dụ 10.000đ), chuyển khoản theo QR, kiểm tra đơn chuyển sang đã thanh toán và vé được phát hành.

## 5. Lỗi thường gặp

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| Tạo thanh toán trả 503 | Thiếu `SEPAY_BANK` / `SEPAY_ACCOUNT_NUMBER` / `SEPAY_WEBHOOK_API_KEY` |
| SePay báo webhook lỗi 401/invalid key | API key trong SePay khác `SEPAY_WEBHOOK_API_KEY` |
| Tiền vào nhưng đơn không chốt | Nội dung chuyển khoản bị sửa/mất mã; tiền tố khác `SEPAY_PAYMENT_PREFIX`; số tiền không khớp |
| Webhook không tới | URL công khai chết hoặc không trỏ vào gateway cổng 4000; kiểm tra log SePay. Có `SEPAY_API_TOKEN` thì cron đối soát sẽ tự bắt |
| Khách xin hoàn tiền | Chuyển khoản trả lại thủ công (SePay không gửi tiền được) |
