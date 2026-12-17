import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useProfile } from "../../auth/useProfile";
import { NotificationBell } from "../notifications/NotificationBell";
import { HeaderSearch } from "./HeaderSearch";
import { tr } from "../../i18n";
import { LanguageSwitch } from "./LanguageSwitch";

export function Header() {
  const { isAuthenticated, role, logout } = useAuth();
  const profile = useProfile();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-night-900">
      <div className="container-page flex h-[68px] items-center gap-3">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-400 text-night-900">
            <svg viewBox="0 0 24 24" fill="none" className="h-4.5 w-4.5">
              <path
                d="M4 9a2.5 2.5 0 000 5v3a1.5 1.5 0 001.5 1.5h13A1.5 1.5 0 0020 16v-3a2.5 2.5 0 000-5V5.5A1.5 1.5 0 0018.5 4h-13A1.5 1.5 0 004 5.5V9Z"
                fill="currentColor"
              />
              <path d="M11.5 6v1.5M11.5 16.5V18M11.5 10.75v2.5" stroke="#FFC94A" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-lg font-extrabold tracking-tight text-white">
            Event<span className="text-gold-400">Pass</span>
          </span>
        </Link>

        <HeaderSearch />

        <nav className="ml-auto flex items-center gap-2">
          <NavLink
            to="/artists"
            className={({ isActive }) =>
              `hidden whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-all md:block ${
                isActive ? "bg-white/10 text-white ring-white/15" : "text-white/80 ring-transparent hover:bg-white/10 hover:text-white hover:ring-white/15"
              }`
            }
          >
            {tr("Nghệ sĩ")}
          </NavLink>
          <LanguageSwitch />
          {role === "ORGANIZER" && (
            <Link to="/organization" className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white/80 ring-1 ring-transparent transition-all hover:bg-white/10 hover:text-white hover:ring-white/15 md:block">
              {tr("Kênh tổ chức")}
            </Link>
          )}
          {role === "ADMIN" && (
            <Link to="/admin" className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white/80 ring-1 ring-transparent transition-all hover:bg-white/10 hover:text-white hover:ring-white/15 md:block">
              {tr("Quản trị")}
            </Link>
          )}

          {isAuthenticated && <NotificationBell onDark />}

          {isAuthenticated ? (
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                onBlur={() => setTimeout(() => setMenuOpen(false), 150)}
                className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-4 ring-1 ring-white/15 transition-all hover:bg-white/15"
              >
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-bold text-brand-600">
                    {profile.fullName[0]?.toUpperCase() ?? "U"}
                  </span>
                )}
                <span className="hidden max-w-[22rem] truncate text-sm font-semibold text-white sm:block">{profile.fullName}</span>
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
                  <button onClick={logout} className="block w-full px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50">
                    {tr("Đăng xuất")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className="btn hidden whitespace-nowrap text-white/80 hover:bg-white/10 hover:text-white sm:inline-flex">
                {tr("Đăng nhập")}
              </Link>
              <Link to="/login" className="btn whitespace-nowrap bg-white px-4 text-night-900 hover:bg-ink-100 sm:hidden">
                {tr("Đăng nhập")}
              </Link>
              <Link to="/register" className="btn hidden whitespace-nowrap bg-gold-400 text-night-900 hover:bg-gold-500 sm:inline-flex">
                {tr("Đăng ký")}
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
