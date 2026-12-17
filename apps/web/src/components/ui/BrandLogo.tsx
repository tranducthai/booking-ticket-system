/**
 * The EventPass logo: "event / pass" in lower case, stacked, inside a ticket frame with a torn stub on the left
 * (chosen design: "Kiểu D, chữ thường — hai tầng"). Pure CSS on the site font, so it scales with `size` (the
 * font size in px) and stays crisp at any zoom. `tone`: "light" on pale backgrounds, "dark" on dark or brand ones.
 */
export function BrandLogo({ size = 18, tone = "light", className = "" }: { size?: number; tone?: "light" | "dark"; className?: string }) {
  const dark = tone === "dark";
  const frame = dark ? "#5FD3BF" : "#0D7F72";
  return (
    <span
      role="img"
      aria-label="EventPass"
      className={`inline-flex shrink-0 select-none items-stretch overflow-hidden font-extrabold ${className}`}
      style={{ fontSize: size, lineHeight: 0.95, border: `0.07em solid ${frame}`, borderRadius: "0.2em" }}
    >
      {/* the stub, torn off along a dashed line */}
      <span
        aria-hidden="true"
        style={{ width: "0.55em", background: frame, borderRight: `0.07em dashed ${dark ? "rgba(0,0,0,.45)" : "#FFFFFF"}` }}
      />
      <span
        aria-hidden="true"
        className={dark ? "text-white" : "text-ink-900"}
        style={{ display: "flex", flexDirection: "column", padding: "0.16em 0.42em 0.24em 0.36em", letterSpacing: "0.01em" }}
      >
        <span>event</span>
        <span>pass</span>
      </span>
    </span>
  );
}
