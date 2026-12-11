import type { Config } from "tailwindcss";

// Design tokens — inspired by Ticketbox's red/orange-on-white energy (the palette has since moved to blue)
// (docs/spec/05-project-structure-and-tech-stack.md §2 picked Tailwind)
// but with this project's own palette, not a copy of their exact brand.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // 4.5 isn't in Tailwind's default spacing scale (jumps 4 -> 5) — several
      // hand-written icons in this codebase use h-4.5/w-4.5 for an 18px size
      // in between those two, which silently generated no CSS at all without
      // this and fell back to the browser's default SVG size (~300x150px).
      spacing: {
        "4.5": "1.125rem",
      },
      colors: {
        brand: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          200: "#BFDBFE",
          300: "#93C5FD",
          400: "#60A5FA",
          500: "#2563EB", // primary
          600: "#1D4ED8",
          700: "#1E40AF",
          800: "#1E3A8A",
          900: "#172554",
        },
        ink: {
          50: "#F5F6FA",
          100: "#E9EBF3",
          200: "#CDD1E1",
          300: "#A6ACC4",
          400: "#7A81A0",
          500: "#565D7D",
          600: "#3D4360",
          700: "#2A2E45",
          800: "#1B1E30",
          900: "#11121D",
        },
        // The buyers' site chrome: header, hero, footer — the dark of a hall before the lights go up.
        night: {
          700: "#1A2A57",
          800: "#122047",
          900: "#0C1733",
        },
        gold: {
          400: "#FFC94A",
          500: "#F5B21B",
        },
      },
      fontFamily: {
        sans: ["'Be Vietnam Pro'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(17,18,29,.04), 0 8px 24px -12px rgba(17,18,29,.16)",
        pop: "0 4px 12px -2px rgba(37,99,235,.35)",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
    },
  },
  plugins: [],
} satisfies Config;
