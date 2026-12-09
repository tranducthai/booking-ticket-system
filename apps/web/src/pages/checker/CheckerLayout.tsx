import { useLocation } from "react-router-dom";
import { ConsoleShell, type ConsoleNavSection } from "../../components/layout/ConsoleShell";

/** Gate staff area (/checker): scan tickets with the camera, and review what this account admitted. */
export function CheckerLayout() {
  const { pathname: p } = useLocation();
  const sections: ConsoleNavSection[] = [
    {
      title: "",
      items: [
        { to: "/checker", label: "Soát vé", active: p === "/checker" },
        { to: "/checker/history", label: "Lịch sử soát vé", active: p === "/checker/history" },
      ],
    },
  ];
  return <ConsoleShell homeTo="/checker" sections={sections} />;
}
