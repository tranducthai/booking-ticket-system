import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { ORGANIZATION_URL } from "../../lib/area";
import { tr } from "../../i18n";
import { LanguageSwitch } from "./LanguageSwitch";
import { BrandLogo } from "../ui/BrandLogo";

const linkClass = "text-ink-500 transition-colors hover:text-ink-900";

/** `flush`: no gap above the footer (sign-in pages fill the screen down to it). */
export function Footer({ flush = false }: { flush?: boolean }) {
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });

  return (
    <footer className={`${flush ? "" : "mt-24"} border-t border-white/70 bg-white/60 text-ink-900 backdrop-blur-md`}>
      <div className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <BrandLogo size={18} />
          <p className="mt-3 max-w-xs text-sm text-ink-500">
            {tr("Nền tảng bán vé sự kiện trực tuyến — âm nhạc, sân khấu, thể thao, hội thảo. Đồ án minh họa kiến trúc microservices.")}
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">{tr("Khám phá")}</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/events" className={linkClass}>
                {tr("Sự kiện sắp diễn ra")}
              </Link>
            </li>
            {[...(categories ?? [])].reverse().map((c) => (
              <li key={c.id}>
                <Link to={`/events?category=${c.slug}`} className={linkClass}>
                  {tr(c.name)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">{tr("Dành cho ban tổ chức")}</p>
          <ul className="space-y-2 text-sm">
            <li>
              <a href={`${ORGANIZATION_URL}/login`} className={linkClass}>
                {tr("Tạo sự kiện")}
              </a>
            </li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold">{tr("Hỗ trợ")}</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/faq" className={linkClass}>
                {tr("Câu hỏi thường gặp")}
              </Link>
            </li>
            <li>
              <Link to="/contact" className={linkClass}>
                {tr("Liên hệ")}
              </Link>
            </li>
            <li>
              <Link to="/terms" className={linkClass}>
                {tr("Điều khoản người dùng")}
              </Link>
            </li>
            <li>
              <Link to="/privacy" className={linkClass}>
                {tr("Chính sách bảo mật")}
              </Link>
            </li>
            <li>
              <Link to="/cancel-policy" className={linkClass}>
                {tr("Chính sách hủy vé")}
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center gap-3 border-t border-ink-900/10 py-5 text-center text-xs text-ink-400 sm:flex-row sm:gap-6">
        <LanguageSwitch tone="light" placement="up" />
        <span>
          © {new Date().getFullYear()}{" "}{tr("EventPass — đồ án booking-ticket-system.")}
        </span>
      </div>
    </footer>
  );
}
