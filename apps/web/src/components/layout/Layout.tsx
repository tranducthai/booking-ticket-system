import { Outlet, useLocation } from "react-router-dom";
import { CategoryNavBar } from "./CategoryNavBar";
import { Footer } from "./Footer";
import { Header } from "./Header";

export function Layout() {
  // The homepage shows the category bar itself, right under its banner (pages/HomePage.tsx).
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  // Sign-in style pages are a focused two-column layout — no category bar above it.
  const isAuth = ["/login", "/register", "/forgot-password", "/reset-password", "/accept-invite"].includes(pathname);
  // Account screens (orders, tickets, favorites, profile, memberships, my resale listings) have their own side menu — no category bar there.
  const isAccount = ["/orders", "/my-tickets", "/favorites", "/profile", "/memberships", "/resale/mine", "/resale/sell"].some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
  // The events list has its own category chips (with "Tất cả"), so the global bar would just repeat them.
  const isEventsList = pathname === "/events";
  return (
    <div
      className="flex min-h-screen flex-col"
      style={{
        // The photo is near-white at its left edge, so a soft blue wash on top keeps both margins tinted.
        backgroundColor: "#dce9f7",
        backgroundImage:
          "linear-gradient(90deg, rgba(150,190,235,0.45) 0%, rgba(150,190,235,0.18) 22%, rgba(150,190,235,0) 45%), url(/ticket-bg.jpg)",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <Header />
      {!isHome && !isAuth && !isAccount && !isEventsList && <CategoryNavBar />}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer flush={isAuth} />
    </div>
  );
}
