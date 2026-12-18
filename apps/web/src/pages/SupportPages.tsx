import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { tr } from "../i18n";

// Contact details are placeholders for the demo — replace with the real support channels before launch.
export const SUPPORT_EMAIL = "support@eventpass.vn";
export const SUPPORT_PHONE = "1900 0000";

function PageShell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-2 text-ink-500">{intro}</p>
      <div className="mt-8 space-y-4">{children}</div>
    </div>
  );
}

/** Built per render (not a module constant) so the text follows the language. */
const faqs = (): { q: string; a: ReactNode }[] => [
  {
    q: tr("Tôi giữ chỗ được bao lâu khi đang thanh toán?"),
    a: tr("Sau khi chọn vé hoặc ghế, hệ thống giữ chỗ cho bạn trong 10 phút. Đồng hồ đếm ngược hiển thị ở trang thanh toán; hết giờ mà chưa thanh toán thì giao dịch bị hủy và ghế được nhả cho người khác."),
  },
  {
    q: tr("Thanh toán bằng cách nào?"),
    a: tr("Bạn chuyển khoản ngân hàng theo mã QR và nội dung chuyển khoản hiển thị ở trang thanh toán. Hệ thống tự ghi nhận khi tiền về và phát hành vé cho bạn."),
  },
  {
    q: tr("Tôi đã chuyển khoản nhưng chưa thấy vé?"),
    a: tr("Thường vé xuất hiện sau ít phút. Hãy làm mới trang “Giao dịch của tôi”. Nếu sau 15 phút vẫn chưa có vé, hãy liên hệ hỗ trợ kèm mã giao dịch và ảnh chụp giao dịch."),
  },
  {
    q: tr("Vé của tôi nằm ở đâu và vào cổng bằng cách nào?"),
    a: (
      <>
        {tr("Vào")}{" "}<Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">{tr("Vé của tôi")}</Link>{" "}{tr("để xem mã QR của từng vé. Bạn đưa mã QR cho nhân viên soát vé tại cổng; vé đã được quét sẽ không dùng lại được.")}
      </>
    ),
  },
  {
    q: tr("Tôi có thể hoàn vé không?"),
    a: (
      <>
        {tr("Có — bạn gửi yêu cầu hủy vé tại mục")}{" "}
        <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">{tr("Vé của tôi")}</Link>{" "}{tr("đến 3 ngày trước suất diễn. Sau khi yêu cầu được duyệt, bạn được hoàn đủ tiền vé vào tài khoản ngân hàng đã cung cấp.")}
      </>
    ),
  },
  {
    q: tr("Tôi không đi được, có bán lại vé được không?"),
    a: (
      <>
        {tr("Không. EventPass không hỗ trợ bán lại hay chuyển nhượng vé. Nếu không đi được, bạn có thể hủy vé tại mục")}{" "}
        <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">{tr("Vé của tôi")}</Link>{" "}{tr("(hoàn đủ tiền vé, đến 3 ngày trước suất diễn) để suất vé được trả lại cho người khác mua.")}
      </>
    ),
  },
  {
    q: tr("Tôi quên mật khẩu thì làm sao?"),
    a: (
      <>
        {tr("Dùng chức năng")}{" "}<Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">{tr("Quên mật khẩu")}</Link>{" "}{tr("ở trang đăng nhập; chúng tôi sẽ gửi email hướng dẫn đặt lại mật khẩu.")}
      </>
    ),
  },
  {
    q: tr("Mỗi tài khoản mua được tối đa bao nhiêu vé?"),
    a: tr("Mỗi sự kiện có thể đặt giới hạn số vé trên mỗi tài khoản. Giới hạn (nếu có) hiển thị ở trang chi tiết sự kiện và được kiểm tra khi bạn đặt vé."),
  },
];

export function FaqPage() {
  return (
    <PageShell title={tr("Câu hỏi thường gặp")} intro={tr("Những thắc mắc phổ biến khi mua vé, thanh toán và sử dụng vé trên EventPass.")}>
      {faqs().map((f) => (
        <details key={f.q} className="card group p-5 open:ring-brand-200">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink-800">
            {f.q}
            <span className="text-xl text-brand-500 transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">{f.a}</p>
        </details>
      ))}
      <p className="pt-2 text-sm text-ink-500">
        {tr("Không tìm thấy câu trả lời?")}{" "}
        <Link to="/contact" className="font-semibold text-brand-600 hover:underline">
          {tr("Liên hệ chúng tôi")}
        </Link>
        .
      </p>
    </PageShell>
  );
}

export function ContactPage() {
  return (
    <PageShell title={tr("Liên hệ")} intro={tr("Cần hỗ trợ về giao dịch hoặc vé? Hãy liên hệ với chúng tôi.")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="card p-6 transition-all hover:-translate-y-0.5 hover:ring-brand-200">
          <p className="text-sm font-semibold text-ink-500">Email</p>
          <p className="mt-1 text-lg font-bold text-ink-900">{SUPPORT_EMAIL}</p>
          <p className="mt-2 text-sm text-ink-500">{tr("Phản hồi trong vòng 24 giờ làm việc.")}</p>
        </a>
        <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, "")}`} className="card p-6 transition-all hover:-translate-y-0.5 hover:ring-brand-200">
          <p className="text-sm font-semibold text-ink-500">Hotline</p>
          <p className="mt-1 text-lg font-bold text-ink-900">{SUPPORT_PHONE}</p>
          <p className="mt-2 text-sm text-ink-500">{tr("8:00 – 22:00 mỗi ngày.")}</p>
        </a>
      </div>
      <section className="card p-6">
        <h2 className="text-lg">{tr("Để được hỗ trợ nhanh hơn")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          {tr("Vui lòng gửi kèm mã giao dịch, email đăng ký tài khoản và ảnh chụp chuyển khoản (nếu có). Bạn cũng có thể xem trước")}{" "}
          <Link to="/faq" className="font-semibold text-brand-600 hover:underline">
            {tr("Câu hỏi thường gặp")}
          </Link>
          .
        </p>
      </section>
    </PageShell>
  );
}
