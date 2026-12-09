import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { ORGANIZATION_URL } from "../../lib/area";

const linkClass = "text-white/60 transition-colors hover:text-white";

/** `flush`: no gap above the footer (sign-in pages fill the screen down to it). */
export function Footer({ flush = false }: { flush?: boolean }) {
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });

  return (
    <footer className={`${flush ? "" : "mt-24"} bg-gradient-to-r from-[#0b2559] via-[#133b8c] to-[#1e56c8] text-white`}>
      <div className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="text-lg font-extrabold">
            Event<span className="text-sky-300">Pass</span>
          </span>
          <p className="mt-3 max-w-xs text-sm text-white/60">
            Nền tảng bán vé sự kiện trực tuyến — âm nhạc, sân khấu, thể thao, hội thảo. Đồ án minh họa kiến trúc
            microservices.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">Khám phá</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/events" className={linkClass}>
                Sự kiện sắp diễn ra
              </Link>
            </li>
            {[...(categories ?? [])].reverse().map((c) => (
              <li key={c.id}>
                <Link to={`/events?category=${c.slug}`} className={linkClass}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">Dành cho ban tổ chức</p>
          <ul className="space-y-2 text-sm">
            <li>
              <a href={`${ORGANIZATION_URL}/login`} className={linkClass}>
                Tạo sự kiện
              </a>
            </li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">Hỗ trợ</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/faq" className={linkClass}>
                Câu hỏi thường gặp
              </Link>
            </li>
            <li>
              <Link to="/contact" className={linkClass}>
                Liên hệ
              </Link>
            </li>
            <li>
              <Link to="/terms" className={linkClass}>
                Điều khoản người dùng
              </Link>
            </li>
            <li>
              <Link to="/privacy" className={linkClass}>
                Chính sách bảo mật
              </Link>
            </li>
            <li>
              <Link to="/cancel-policy" className={linkClass}>
                Chính sách hủy vé
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/40">
        © {new Date().getFullYear()} EventPass — đồ án booking-ticket-system.
      </div>
    </footer>
  );
}
