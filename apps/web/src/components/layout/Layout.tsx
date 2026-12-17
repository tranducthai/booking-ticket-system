import { Outlet, useLocation } from "react-router-dom";
import { CategoryNavBar } from "./CategoryNavBar";
import { Footer } from "./Footer";
import { Header } from "./Header";

export function Layout() {
  // The homepage shows the category bar itself, right under its banner (pages/HomePage.tsx).
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  // Sign-in style pages are a focused two-column layout — no category bar above it.
  const isAuth = ["/login", "/register", "/register/verify", "/register/complete", "/forgot-password", "/reset-password", "/accept-invite"].includes(pathname);
  // Account screens (orders, tickets, favorites, profile, memberships) have their own side menu — no category bar there.
  const isAccount = ["/orders", "/my-tickets", "/favorites", "/profile", "/memberships"].some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
  // The events list has its own category chips (with "Tất cả"), so the global bar would just repeat them.
  const isEventsList = pathname === "/events";
  // The artist and organizer pages (directories and profiles) are about people, not categories — no category bar there.
  const isPeople = ["/artists", "/organizers"].some((base) => pathname === base || pathname.startsWith(`${base}/`));
  return (
    <div
      className="flex min-h-screen flex-col"
      style={{
        // Soft mint/aqua gradient photo; the color shows while it loads.
        backgroundColor: "#d6f1e6",
        backgroundImage: "url(/mint-bg.jpg)",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <Header />
      {!isHome && !isAuth && !isAccount && !isEventsList && !isPeople && <CategoryNavBar />}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer flush={isAuth} />
    </div>
  );
}
