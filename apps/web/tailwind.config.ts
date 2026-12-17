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
        // Teal, to sit on the mint page background (white text on 500 is 5:1).
        brand: {
          50: "#ECFBF7",
          100: "#D1F5EC",
          200: "#A6EBDB",
          300: "#6FD9C3",
          400: "#2FBFA7",
          500: "#0D7F72", // primary
          600: "#0B6B61",
          700: "#0A584F",
          800: "#0B4740",
          900: "#093A35",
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
        pop: "0 4px 12px -2px rgba(13,127,114,.35)",
      },
      // Tighter than Tailwind's defaults (md 6, lg 8, xl 12, 2xl 16, 3xl 24 px):
      // the whole UI's corners come from this scale, so it's tuned here once
      // instead of rewriting every rounded-* class. rounded-full (pills,
      // avatars) is untouched.
      borderRadius: {
        sm: "0.125rem", // 2px
        DEFAULT: "0.1875rem", // 3px
        md: "0.25rem", // 4px
        lg: "0.375rem", // 6px
        xl: "0.5rem", // 8px
        "2xl": "0.625rem", // 10px
        "3xl": "0.75rem", // 12px
        xl2: "0.625rem", // 10px
      },
    },
  },
  plugins: [],
} satisfies Config;
