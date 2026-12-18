import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { artistsApi } from "../../api/artists";
import { eventsApi } from "../../api/events";
import { refundsApi } from "../../api/refunds";
import { ConsoleShell, type ConsoleNavSection } from "../../components/layout/ConsoleShell";

/** Admin console — its own shell (components/layout/ConsoleShell.tsx), not the storefront Layout. */
export function AdminLayout() {
  const { pathname: p } = useLocation();

  // Work waiting on an admin: events to approve + organizer cancellation requests.
  const { data: pending } = useQuery({ queryKey: ["admin", "pending-events", "count"], queryFn: () => eventsApi.pendingApproval({ limit: 1 }) });
  const { data: pendingArtists } = useQuery({ queryKey: ["artists", "pending", "count"], queryFn: () => artistsApi.pending() });
  const { data: refunds } = useQuery({ queryKey: ["admin", "refund-requests", "count"], queryFn: () => refundsApi.adminList({ status: "PENDING", limit: 1 }) });
  const approvals = pending?.total ?? 0;

  const sections: ConsoleNavSection[] = [
    { title: "", items: [{ to: "/admin", label: "Thống kê", active: p === "/admin" }] },
    {
      title: "Sự kiện",
      items: [
        { to: "/admin/events", label: "Tất cả sự kiện", active: p.startsWith("/admin/events") && p !== "/admin/events/new" },
        { to: "/admin/events/new", label: "Tạo sự kiện", active: p === "/admin/events/new" },
        { to: "/admin/approvals", label: "Duyệt sự kiện", active: p === "/admin/approvals", badge: approvals },
        { to: "/admin/refunds", label: "Hoàn tiền", active: p === "/admin/refunds", badge: refunds?.counts.PENDING ?? 0 },
        { to: "/admin/promotions", label: "Khuyến mãi", active: p.startsWith("/admin/promotions") },
      ],
    },
    {
      title: "Đối tác & người dùng",
      items: [
        { to: "/admin/partners", label: "Đối tác (ban tổ chức)", active: p.startsWith("/admin/partners") },
        { to: "/admin/users", label: "Người dùng", active: p.startsWith("/admin/users") },
      ],
    },
    {
      title: "Nội dung",
      items: [
        { to: "/admin/categories", label: "Danh mục", active: p.startsWith("/admin/categories") },
        { to: "/admin/artists", label: "Nghệ sĩ", active: p.startsWith("/admin/artists"), badge: pendingArtists?.total ?? 0 },
      ],
    },
    { title: "", items: [{ to: "/profile", label: "Hồ sơ", active: false }] },
  ];

  return <ConsoleShell homeTo="/admin" sections={sections} />;
}
