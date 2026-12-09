import { Outlet } from "react-router-dom";

/** The sign-in style pages of the organizer / admin / gate-staff sites: no storefront header, categories or footer. */
export function BareLayout() {
  return (
    <div className="min-h-screen bg-white">
      <Outlet />
    </div>
  );
}
