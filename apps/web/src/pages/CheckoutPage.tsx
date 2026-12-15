import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { check } from "../lib/validation";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { bookingApi, ORDER_STATUS_LABEL } from "../api/booking";
import { eventsApi } from "../api/events";
import { paymentApi } from "../api/payment";
import { Badge } from "../components/ui/Badge";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDateTimeRange, formatVnd } from "../lib/format";
import { tr } from "../i18n";
import { authApi } from "../api/auth";
import { BuyerInfoDialog } from "../components/checkout/BuyerInfoDialog";
import { PaymentMethodPicker, type PaymentMethod } from "../components/checkout/PaymentMethodPicker";

/** The buyer confirmed their details for this order (survives a reload of the checkout page, not a new order). */
const buyerConfirmedKey = (orderId: string) => `eventpass.checkout.buyer.${orderId}`;
function readConfirmed(orderId: string): boolean {
  try {
    return sessionStorage.getItem(buyerConfirmedKey(orderId)) === "1";
  } catch {
    return false;
  }
}

/** "0912 345 678" → "••••••5678"; CCCD "001099012345" → "••••••••2345". */
const masked = (value: string | null | undefined) => (value ? `${"•".repeat(Math.max(0, value.length - 4))}${value.slice(-4)}` : "—");

export function CheckoutPage() {
  const { orderId = "" } = useParams();
  const [search] = useSearchParams();
  const returning = search.get("ket-qua"); // set by payment-service's mock redirect (or a real gateway's return URL)
  const transferPaymentId = search.get("chuyen-khoan"); // set by payment-service's SePay gateway — show the QR instead of redirecting out
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => bookingApi.getOrder(orderId),
    refetchInterval: (q) => (returning && q.state.data?.status === "PENDING_PAYMENT" ? 1500 : false),
  });

  const { data: event } = useQuery({
    queryKey: ["event", order?.eventId],
    queryFn: () => eventsApi.getById(order!.eventId!),
    enabled: !!order?.eventId,
  });

  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("sepay");
  const { user } = useAuth();
  const [, forceTick] = useState(0);
  // Ticket orders: "Xác nhận thông tin người nhận vé" first (BuyerInfoDialog), then payment.
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: authApi.me, enabled: !!user });
  const [buyerConfirmed, setBuyerConfirmed] = useState(() => readConfirmed(orderId));
  const [buyerDialog, setBuyerDialog] = useState(false);
  const needsBuyerInfo = !!order && order.kind !== "MEMBERSHIP" && order.status === "PENDING_PAYMENT" && !returning && !transferPaymentId;

  // Opens by itself once per visit; saving the details refreshes `me`, which must not reopen it.
  const autoOpened = useRef(false);
  const meLoaded = !!me;
  useEffect(() => {
    if (needsBuyerInfo && meLoaded && !buyerConfirmed && !autoOpened.current) {
      autoOpened.current = true;
      setBuyerDialog(true);
    }
  }, [needsBuyerInfo, meLoaded, buyerConfirmed]);

  const confirmBuyer = () => {
    setBuyerConfirmed(true);
    setBuyerDialog(false);
    try {
      sessionStorage.setItem(buyerConfirmedKey(orderId), "1");
    } catch {
      /* the dialog just opens again after a reload */
    }
  };

  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const payMutation = useMutation({
    mutationFn: () => paymentApi.create(orderId, method),
    onSuccess: (res) => {
      window.location.href = res.redirectUrl;
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể khởi tạo thanh toán."))),
  });

  const freeMutation = useMutation({
    mutationFn: () => bookingApi.confirmFree(orderId),
    onSuccess: () => navigate(`/orders/${orderId}`),
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể xác nhận đăng ký."))),
  });

  if (isError && !order) {
    // An unpaid order is deleted once its 10 minutes are up, so opening its checkout link later finds nothing.
    return (
      <Result title={tr("Hết thời gian đặt vé")} tone="danger">
        {tr("Giao dịch không còn nữa vì đã quá 10 phút chưa thanh toán. Vé đã được nhả lại — bạn có thể đặt lại.")}
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/events" className="btn-primary">
            {tr("Xem sự kiện")}
          </Link>
        </div>
      </Result>
    );
  }
  if (isLoading || !order) return <PageSpinner />;
  const isMembership = order.kind === "MEMBERSHIP";

  if (returning) {
    if (order.status === "PENDING_PAYMENT") {
      return (
        <Result title={tr("Đang xác nhận thanh toán...")} spinner>
          {tr("Chỉ mất vài giây — trang sẽ tự cập nhật.")}
        </Result>
      );
    }
    if (isMembership && order.status === "PAID") {
      return (
        <Result title={tr("Đăng ký thành viên thành công")} tone="success">
          {order.itemLabel}{" "}{tr("đã được kích hoạt. Ưu đãi mua sớm và giảm giá áp dụng ngay cho các sự kiện tham gia chương trình.")}
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/memberships" className="btn-primary">
              {tr("Xem thẻ thành viên")}
            </Link>
          </div>
        </Result>
      );
    }
    if (order.status === "PAID" || order.status === "TICKET_ISSUED") {
      return (
        <Result title={tr("Thanh toán thành công")} tone="success">
          {tr("Vé điện tử của bạn đang được tạo và sẽ có trong mục")}{" "}
          <Link to="/my-tickets" className="font-semibold text-brand-600 underline">
            {tr("Vé của tôi")}
          </Link>{" "}
          {tr("trong giây lát.")}
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/my-tickets" className="btn-primary">
              {tr("Xem vé của tôi")}
            </Link>
            <Link to={`/orders/${orderId}`} className="btn-secondary">
              {tr("Xem giao dịch")}
            </Link>
          </div>
        </Result>
      );
    }
    return (
      <Result title={tr("Thanh toán không thành công")} tone="danger">
        {tr("Giao dịch của bạn chưa được thanh toán. Vé giữ cho bạn sẽ được nhả lại khi hết 10 phút.")}
        <div className="mt-6 flex justify-center gap-3">
          <Link to={event ? `/events/${event.id}` : isMembership ? "/memberships" : "/events"} className="btn-primary">
            {tr("Thử lại")}
          </Link>
        </div>
      </Result>
    );
  }

  if (transferPaymentId && order.status === "PENDING_PAYMENT") {
    return <BankTransfer paymentId={transferPaymentId} expiresAt={order.expiresAt} onBack={() => navigate(`/checkout/${orderId}`)} />;
  }

  if (order.status !== "PENDING_PAYMENT") {
    return (
      <Result title={tr(ORDER_STATUS_LABEL[order.status])} tone={order.status === "PAID" ? "success" : "neutral"}>
        <Link to={`/orders/${orderId}`} className="btn-primary mt-4">
          {tr("Xem giao dịch")}
        </Link>
      </Result>
    );
  }

  const msLeft = order.expiresAt ? new Date(order.expiresAt).getTime() - Date.now() : null;
  if (msLeft !== null && msLeft <= 0) {
    return (
      <Result title={tr("Hết thời gian đặt vé")} tone="danger">
        {tr("Giao dịch chưa được thanh toán trong 10 phút nên đã hết hạn và vé đã được nhả lại cho người khác. Bạn có thể đặt lại.")}
        <div className="mt-6 flex justify-center gap-3">
          <Link to={event ? `/events/${event.id}` : isMembership ? "/memberships" : "/events"} className="btn-primary">
            {tr("Đặt lại")}
          </Link>
        </div>
      </Result>
    );
  }

  const free = Number(order.totalAmount) === 0;
  const readyToPay = isMembership || buyerConfirmed;
  // One line per ticket type and price: "VIP × 2".
  const lines = new Map<string, { label: string; quantity: number; amount: number }>();
  for (const item of order.items) {
    // The ticket type's name from the event (e.g. "VIP"); a seat shows as "Ghế".
    const label = item.seatId ? tr("Ghế") : (event?.ticketTypes?.find((t) => t.id === item.ticketTypeId)?.name ?? tr("Vé"));
    const key = `${label}:${item.price}`;
    const line = lines.get(key) ?? { label, quantity: 0, amount: 0 };
    line.quantity += item.quantity;
    line.amount += Number(item.price) * item.quantity;
    lines.set(key, line);
  }

  return (
    <div>
      <div className="bg-ink-900 text-white">
        <div className="container-page flex flex-wrap items-center justify-between gap-6 py-8">
          <div className="min-w-0 flex-1 space-y-3">
            <h1 className="text-2xl font-extrabold uppercase leading-tight text-white sm:text-3xl">{event?.title ?? order.itemLabel ?? tr("Giao dịch")}</h1>
            {event && (
              <>
                <p className="border-t border-white/20 pt-3 text-sm font-semibold">{formatDateTimeRange(event.startTime, event.endTime)}</p>
                <p className="text-sm text-white/80">{event.isOnline ? tr("Sự kiện trực tuyến · {{venueName}}", { venueName: event.venueName }) : `${event.venueName} · ${event.venueAddress}`}</p>
              </>
            )}
          </div>
          {msLeft !== null && <CountdownBox msLeft={msLeft} />}
        </div>
      </div>

      <div className="container-page py-8">
        <h2 className="text-xl font-extrabold uppercase text-brand-600">{tr("Thanh toán")}</h2>

        <div className="mt-5 max-w-3xl">
          <div className="space-y-4">
            <section className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold text-brand-600">{tr("Thông tin nhận vé")}</h3>
                {!isMembership && me && (
                  <button type="button" onClick={() => setBuyerDialog(true)} className="text-sm font-semibold text-brand-600 hover:underline">
                    {buyerConfirmed ? tr("Sửa") : tr("Xác nhận thông tin")}
                  </button>
                )}
              </div>
              {isMembership ? (
                <p className="mt-2 text-sm text-ink-700">
                  {tr("Thẻ thành viên được kích hoạt ngay trên tài khoản")}{" "}
                  <span className="font-semibold text-ink-900">{user?.email}</span>
                </p>
              ) : (
                <>
                  {me && (
                    <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-ink-500">{tr("Họ và tên")}</dt>
                        <dd className="font-semibold text-ink-900">{me.fullName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-500">{tr("Số điện thoại")}</dt>
                        <dd className="font-semibold text-ink-900">{me.phone ? me.phone.replace(/^\+84/, "0") : "—"}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-ink-500">{tr("Email nhận vé")}</dt>
                        <dd className="truncate font-semibold text-ink-900">{me.email}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-500">{tr("Số CCCD")}</dt>
                        <dd className="font-semibold tabular-nums text-ink-900">{masked(me.nationalId)}</dd>
                      </div>
                    </dl>
                  )}
                  <p className="mt-3 text-sm text-ink-600">
                    {tr("Sau khi thanh toán, vé điện tử sẽ được hiển thị trong mục")}{" "}<strong>{tr("\"Vé của tôi\"")}</strong>{" "}{tr("và gửi tới email trên.")}
                  </p>
                  {!buyerConfirmed && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{tr("Vui lòng xác nhận thông tin người nhận vé trước khi thanh toán.")}</p>}
                </>
              )}
            </section>

            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-ink-900">{tr("Thông tin đặt vé")}</h3>
                {event && (
                  <Link to={`/events/${event.id}`} className="text-sm font-semibold text-brand-600 hover:underline">
                    {tr("Chọn lại vé")}
                  </Link>
                )}
              </div>
              <div className="mt-3 flex justify-between text-xs font-bold uppercase text-ink-500">
                <span>{tr("Loại vé")}</span>
                <span>{tr("Số lượng")}</span>
              </div>
              <div className="mt-2 space-y-3 text-sm">
                {isMembership && (
                  <div className="flex justify-between gap-3">
                    <span className="text-ink-800">{order.itemLabel ?? tr("Thẻ thành viên")}</span>
                    <span className="font-mono">01</span>
                  </div>
                )}
                {[...lines.values()].map((line) => (
                  <div key={`${line.label}${line.amount}`} className="flex justify-between gap-3">
                    <div>
                      <p className="text-ink-800">{line.label}</p>
                      <p className="text-xs text-ink-500">{formatVnd(line.amount / line.quantity)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono">{String(line.quantity).padStart(2, "0")}</p>
                      <p className="text-xs text-ink-500">{formatVnd(line.amount)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <h3 className="font-bold text-ink-900">{tr("Thông tin giao dịch")}</h3>
              <div className="mt-3 space-y-1 border-b border-dashed border-ink-200 pb-3 text-sm">
                {/* Tạm tính is the price after the promotion; the list price stays visible, struck through. */}
                <div className="flex items-baseline justify-between gap-3 text-ink-600">
                  <span>{tr("Tạm tính")}</span>
                  <span className="text-right">
                    {Number(order.discountAmount ?? 0) > 0 && <s className="mr-2 text-xs text-ink-400">{formatVnd(order.subtotal)}</s>}
                    {formatVnd(Number(order.subtotal) - Number(order.discountAmount ?? 0))}
                  </span>
                </div>
                {Number(order.discountAmount ?? 0) > 0 && (
                  <p className="text-xs text-[#C2361E]">
                    {order.discountCode
                      ? tr("Đã áp dụng khuyến mãi {{v0}}, giảm {{v1}}", { v0: order.discountCode, v1: formatVnd(order.discountAmount) })
                      : tr("Đã áp dụng khuyến mãi, giảm {{v0}}", { v0: formatVnd(order.discountAmount) })}
                  </p>
                )}
                {Number(order.memberDiscountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>{tr("Ưu đãi thẻ thành viên")}</span>
                    <span>-{formatVnd(order.memberDiscountAmount!)}</span>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="font-bold text-ink-900">{tr("Tổng tiền")}</span>
                <span className="text-xl font-extrabold text-brand-600">{formatVnd(order.totalAmount)}</span>
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2 text-xs text-ink-500">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-500" />
                <span>
                  {tr("Bằng việc tiến hành đặt mua, bạn đã đồng ý với")}{" "}
                  <Link to="/terms" target="_blank" className="font-semibold text-brand-600 hover:underline">
                    {tr("Điều khoản người dùng")}
                  </Link>{" "}
                  {tr("và")}{" "}
                  <Link to="/privacy" target="_blank" className="font-semibold text-brand-600 hover:underline">
                    {tr("Chính sách bảo mật")}
                  </Link>{" "}
                  {tr("của nền tảng.")}
                </span>
              </label>

              {!free && <PaymentMethodPicker value={method} onChange={setMethod} />}

              {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

              {free ? (
                <button onClick={() => freeMutation.mutate()} disabled={!agreed || !readyToPay || freeMutation.isPending} className="btn-primary mt-4 w-full py-3 text-base">
                  {freeMutation.isPending ? tr("Đang xác nhận...") : tr("Xác nhận đăng ký (miễn phí)")}
                </button>
              ) : (
                <button onClick={() => payMutation.mutate()} disabled={!agreed || !readyToPay || payMutation.isPending} className="btn-primary mt-4 w-full py-3 text-base">
                  {method === "paypal"
                    ? payMutation.isPending
                      ? tr("Đang chuyển sang PayPal...")
                      : tr("Thanh toán bằng PayPal")
                    : payMutation.isPending
                      ? tr("Đang tạo mã chuyển khoản...")
                      : tr("Thanh toán bằng chuyển khoản")}
                </button>
              )}
            </section>
          </div>
        </div>
      </div>
      {buyerDialog && me && !isMembership && (
        <BuyerInfoDialog me={me} onConfirmed={confirmBuyer} onClose={() => setBuyerDialog(false)} />
      )}
    </div>
  );
}

/** "Hoàn tất đặt vé trong  13 : 37" — the 10-minute window to pay the order. */
function CountdownBox({ msLeft }: { msLeft: number }) {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  const digit = "flex h-16 w-16 items-center justify-center rounded-xl bg-red-500 text-3xl font-extrabold tabular-nums";
  return (
    <div className="rounded-2xl bg-white/10 px-6 py-5 text-center ring-1 ring-white/15">
      <p className="text-sm font-semibold">{tr("Hoàn tất đặt vé trong")}</p>
      <div className="mt-3 flex items-center justify-center gap-2">
        <span className={digit}>{mm}</span>
        <span className="text-2xl font-extrabold">:</span>
        <span className={digit}>{ss}</span>
      </div>
    </div>
  );
}

/** Compact countdown for the bank-transfer page; a transfer that lands after it is handled manually by support (the tickets were released). */
function CountdownLine({ expiresAt }: { expiresAt: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) {
    return <p className="mt-1 text-sm text-amber-700">{tr("Đã hết thời gian giữ vé — vé đã được nhả lại. Nếu bạn vừa chuyển khoản, hãy liên hệ hỗ trợ kèm ảnh chụp giao dịch.")}</p>;
  }
  const total = Math.floor(ms / 1000);
  return (
    <p className="mt-1 text-sm text-brand-600">
      {tr("Hoàn tất đặt vé trong")}{" "}
      <span className="font-mono font-bold">
        {String(Math.floor(total / 60)).padStart(2, "0")}:{String(total % 60).padStart(2, "0")}
      </span>
    </p>
  );
}

/** Shows the VietQR and polls the payment until SePay's webhook marks it paid, then hands off to the normal ?ket-qua= flow. */
function BankTransfer({ paymentId, expiresAt, onBack }: { paymentId: string; expiresAt?: string | null; onBack: () => void }) {
  const [, setSearch] = useSearchParams();
  const { data: payment, isError } = useQuery({
    queryKey: ["payment", paymentId],
    queryFn: () => paymentApi.get(paymentId),
    refetchInterval: (q) => (q.state.data?.status === "PENDING" ? 3000 : false),
  });

  useEffect(() => {
    if (payment && payment.status !== "PENDING") {
      setSearch({ "ket-qua": payment.status === "SUCCEEDED" ? "success" : "fail" }, { replace: true });
    }
  }, [payment, setSearch]);

  if (isError) {
    return (
      <Result title={tr("Không tải được thông tin chuyển khoản")} tone="danger">
        <button onClick={onBack} className="btn-primary mt-4">
          {tr("Quay lại")}
        </button>
      </Result>
    );
  }
  if (!payment) return <PageSpinner />;
  const info = payment.bankTransfer;
  if (!info) return <PageSpinner />;

  // [id, label, value] — the id (not the translated label) decides which rows get a copy button.
  const rows: Array<[string, string, string]> = [
    ["bank", tr("Ngân hàng"), info.bankName],
    ["account", tr("Số tài khoản"), info.accountNumber],
    ["holder", tr("Chủ tài khoản"), info.accountName],
    ["amount", tr("Số tiền"), formatVnd(info.amount)],
    ["content", tr("Nội dung"), info.transferContent],
  ];

  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-2xl">{tr("Chuyển khoản ngân hàng")}</h1>
      {expiresAt && <CountdownLine expiresAt={expiresAt} />}
      <div className="card mt-6 grid gap-6 p-6 sm:grid-cols-2">
        <img src={info.qrImageUrl} alt={tr("Mã VietQR chuyển khoản")} className="mx-auto w-full max-w-xs rounded-xl" />
        <div className="space-y-3 text-sm">
          <p className="text-ink-500">{tr("Quét mã bằng ứng dụng ngân hàng, hoặc chuyển khoản thủ công với thông tin sau:")}</p>
          {rows.map(([id, label, value]) => (
            <div key={id} className="flex items-center justify-between gap-3 border-b border-ink-100 pb-2">
              <span className="text-ink-500">{label}</span>
              <span className="flex items-center gap-2 font-semibold text-ink-900">
                <span className={id === "content" ? "font-mono text-brand-600" : ""}>{value}</span>
                {(id === "account" || id === "content") && (
                  <button onClick={() => navigator.clipboard?.writeText(value)} className="btn-ghost px-2 py-0.5 text-xs">
                    {tr("Sao chép")}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
      <button onClick={onBack} className="btn-ghost mt-6 text-sm">
        {tr("Quay lại")}
      </button>
    </div>
  );
}

function Result({
  title,
  tone = "neutral",
  spinner,
  children,
}: {
  title: string;
  tone?: "success" | "danger" | "neutral";
  spinner?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="container-page flex min-h-[60vh] max-w-xl flex-col items-center justify-center py-16 text-center">
      {spinner && <PageSpinner />}
      <Badge tone={tone === "success" ? "success" : tone === "danger" ? "danger" : "neutral"}>{title}</Badge>
      <h1 className="mt-3 text-2xl">{title}</h1>
      <div className="mt-3 text-sm leading-relaxed text-ink-500">{children}</div>
    </div>
  );
}
