import type { ReactNode } from "react";
import { Link } from "react-router-dom";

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

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "Tôi giữ chỗ được bao lâu khi đang thanh toán?",
    a: "Sau khi chọn vé hoặc ghế, hệ thống giữ chỗ cho bạn trong 10 phút. Đồng hồ đếm ngược hiển thị ở trang thanh toán; hết giờ mà chưa thanh toán thì giao dịch bị hủy và ghế được nhả cho người khác.",
  },
  {
    q: "Thanh toán bằng cách nào?",
    a: "Bạn chuyển khoản ngân hàng theo mã QR và nội dung chuyển khoản hiển thị ở trang thanh toán. Hệ thống tự ghi nhận khi tiền về và phát hành vé cho bạn.",
  },
  {
    q: "Tôi đã chuyển khoản nhưng chưa thấy vé?",
    a: "Thường vé xuất hiện sau ít phút. Hãy làm mới trang “Giao dịch của tôi”. Nếu sau 15 phút vẫn chưa có vé, hãy liên hệ hỗ trợ kèm mã giao dịch và ảnh chụp giao dịch.",
  },
  {
    q: "Vé của tôi nằm ở đâu và vào cổng bằng cách nào?",
    a: (
      <>
        Vào <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">Vé của tôi</Link> để xem mã QR của từng vé. Bạn đưa mã QR cho nhân viên soát vé tại cổng; vé đã được quét sẽ không dùng lại được.
      </>
    ),
  },
  {
    q: "Tôi có thể hoàn vé không?",
    a: (
      <>
        Không — vé đã mua không được hoàn tiền. Nếu không đi được, bạn có thể hủy vé tại mục{" "}
        <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">Vé của tôi</Link> (không hoàn tiền; suất vé được trả lại
        để người khác mua) hoặc rao bán lại vé.
      </>
    ),
  },
  {
    q: "Tôi không đi được, có bán lại vé được không?",
    a: (
      <>
        Có thể, nếu sự kiện cho phép. Mở <Link to="/my-tickets" className="font-semibold text-brand-600 hover:underline">Vé của tôi</Link>, chọn vé và đăng bán lại; vé của bạn sẽ hiển thị ở mục <Link to="/resale" className="font-semibold text-brand-600 hover:underline">Vé bán lại</Link>.
      </>
    ),
  },
  {
    q: "Tôi quên mật khẩu thì làm sao?",
    a: (
      <>
        Dùng chức năng <Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">Quên mật khẩu</Link> ở trang đăng nhập; chúng tôi sẽ gửi email hướng dẫn đặt lại mật khẩu.
      </>
    ),
  },
  {
    q: "Mỗi tài khoản mua được tối đa bao nhiêu vé?",
    a: "Mỗi sự kiện có thể đặt giới hạn số vé trên mỗi tài khoản. Giới hạn (nếu có) hiển thị ở trang chi tiết sự kiện và được kiểm tra khi bạn đặt vé.",
  },
];

export function FaqPage() {
  return (
    <PageShell title="Câu hỏi thường gặp" intro="Những thắc mắc phổ biến khi mua vé, thanh toán và sử dụng vé trên EventPass.">
      {FAQS.map((f) => (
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
        Không tìm thấy câu trả lời?{" "}
        <Link to="/contact" className="font-semibold text-brand-600 hover:underline">
          Liên hệ chúng tôi
        </Link>
        .
      </p>
    </PageShell>
  );
}

export function ContactPage() {
  return (
    <PageShell title="Liên hệ" intro="Cần hỗ trợ về giao dịch hoặc vé? Hãy liên hệ với chúng tôi.">
      <div className="grid gap-4 sm:grid-cols-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="card p-6 transition-all hover:-translate-y-0.5 hover:ring-brand-200">
          <p className="text-sm font-semibold text-ink-500">Email</p>
          <p className="mt-1 text-lg font-bold text-ink-900">{SUPPORT_EMAIL}</p>
          <p className="mt-2 text-sm text-ink-500">Phản hồi trong vòng 24 giờ làm việc.</p>
        </a>
        <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, "")}`} className="card p-6 transition-all hover:-translate-y-0.5 hover:ring-brand-200">
          <p className="text-sm font-semibold text-ink-500">Hotline</p>
          <p className="mt-1 text-lg font-bold text-ink-900">{SUPPORT_PHONE}</p>
          <p className="mt-2 text-sm text-ink-500">8:00 – 22:00 mỗi ngày.</p>
        </a>
      </div>
      <section className="card p-6">
        <h2 className="text-lg">Để được hỗ trợ nhanh hơn</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Vui lòng gửi kèm mã giao dịch, email đăng ký tài khoản và ảnh chụp chuyển khoản (nếu có). Bạn cũng có thể xem trước{" "}
          <Link to="/faq" className="font-semibold text-brand-600 hover:underline">
            Câu hỏi thường gặp
          </Link>
          .
        </p>
      </section>
    </PageShell>
  );
}
