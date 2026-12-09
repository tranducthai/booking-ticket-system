import { useLocation } from "react-router-dom";
import { ConsoleShell, type ConsoleNavSection } from "../../components/layout/ConsoleShell";

/** Organizer channel — same back-office shell as the admin console. */
export function OrganizerLayout() {
  const { pathname: p } = useLocation();
  const sections: ConsoleNavSection[] = [
    { title: "", items: [{ to: "/organization", label: "Thống kê", active: p === "/organization" }] },
    {
      title: "",
      items: [
        // Stays lit while one of the events is open.
        { to: "/organization/events", label: "Sự kiện của tôi", active: p.startsWith("/organization/events") && p !== "/organization/events/new" },
        { to: "/organization/events/new", label: "Tạo sự kiện mới", active: p === "/organization/events/new" },
        { to: "/organization/artists", label: "Nghệ sĩ", active: p === "/organization/artists" },
      ],
    },
    { title: "", items: [{ to: "/organization/profile", label: "Hồ sơ", active: p === "/organization/profile" }] },
  ];

  return <ConsoleShell homeTo="/organization" sections={sections} />;
}
