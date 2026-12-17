import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useProfile } from "../../auth/useProfile";
import { NotificationBell } from "../notifications/NotificationBell";
import { HeaderSearch } from "./HeaderSearch";
import { tr } from "../../i18n";
import { LanguageSwitch } from "./LanguageSwitch";

export function Header() {
  const { isAuthenticated, role, logout } = useAuth();
  // Login / sign-up links carry this page, so signing in comes back here (lib/returnTo.ts).
  const location = useLocation();
  const profile = useProfile();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-white/70 bg-white/70 shadow-[0_1px_12px_-6px_rgba(9,58,53,.25)] backdrop-blur-md">
      <div className="container-page flex h-[68px] items-center gap-3">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="text-lg font-extrabold tracking-tight text-ink-900">
            EventPass
          </span>
        </Link>

        <HeaderSearch />
        {[
          { to: "/artists", label: tr("Nghệ sĩ") },
          { to: "/organizers", label: tr("Nhà tổ chức") },
        ].map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `hidden whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-all md:block ${
                isActive ? "bg-brand-50 text-brand-700 ring-brand-200" : "text-ink-600 ring-transparent hover:bg-ink-900/5 hover:text-ink-900"
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}

        <nav className="ml-auto flex items-center gap-2">
          <LanguageSwitch tone="light" />
          {role === "ORGANIZER" && (
            <Link to="/organization" className="hidden rounded-full px-4 py-2 text-sm font-semibold text-ink-600 ring-1 ring-transparent transition-all hover:bg-ink-900/5 hover:text-ink-900 md:block">
              {tr("Kênh tổ chức")}
            </Link>
          )}
          {role === "ADMIN" && (
            <Link to="/admin" className="hidden rounded-full px-4 py-2 text-sm font-semibold text-ink-600 ring-1 ring-transparent transition-all hover:bg-ink-900/5 hover:text-ink-900 md:block">
              {tr("Quản trị")}
            </Link>
          )}

          {isAuthenticated && <NotificationBell />}

          {isAuthenticated ? (
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                onBlur={() => setTimeout(() => setMenuOpen(false), 150)}
                className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-4 ring-1 ring-ink-200 transition-all hover:bg-ink-50"
              >
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white">
                    {profile.fullName[0]?.toUpperCase() ?? "U"}
                  </span>
                )}
                <span className="hidden max-w-[22rem] truncate text-sm font-semibold text-ink-800 sm:block">{profile.fullName}</span>
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 w-56 overflow-hidden rounded-xl border border-ink-100 bg-white py-1 shadow-card"
                  // Keep focus on the trigger while pressing an item: its onBlur would otherwise unmount the menu mid-click
                  // (a press held >150 ms lost the click). Any click inside closes it.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMenuOpen(false)}
                >
                  <Link to="/my-tickets" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50">
                    {tr("Vé của tôi")}
                  </Link>
                  <Link to="/favorites" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50">
                    {tr("Sự kiện yêu thích")}
                  </Link>
                  <Link to="/artists" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50 md:hidden">
                    {tr("Nghệ sĩ")}
                  </Link>
                  <Link to="/organizers" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50 md:hidden">
                    {tr("Nhà tổ chức")}
                  </Link>
                  <Link to="/profile" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50">
                    {tr("Hồ sơ")}
                  </Link>
                  {role === "ORGANIZER" && (
                    <Link to="/organization" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50 md:hidden">
                      {tr("Kênh tổ chức")}
                    </Link>
                  )}
                  {role === "ADMIN" && (
                    <Link to="/admin" className="block px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50 md:hidden">
                      {tr("Quản trị")}
                    </Link>
                  )}
                  <button onClick={() => logout({ reload: true })} className="block w-full px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50">
                    {tr("Đăng xuất")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" state={{ from: location }} className="btn hidden whitespace-nowrap text-ink-700 hover:bg-ink-900/5 sm:inline-flex">
                {tr("Đăng nhập")}
              </Link>
              <Link to="/login" state={{ from: location }} className="btn whitespace-nowrap bg-brand-500 px-4 text-white hover:bg-brand-600 sm:hidden">
                {tr("Đăng nhập")}
              </Link>
              <Link to="/register" state={{ from: location }} className="btn hidden whitespace-nowrap bg-brand-500 text-white hover:bg-brand-600 sm:inline-flex">
                {tr("Đăng ký")}
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
