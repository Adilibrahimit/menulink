import type { Config } from "tailwindcss";

// Tenant-admin colour roles: CSS variables in app/globals.css (Material 3).
const md = (role: string) => `rgb(var(--md-${role}) / <alpha-value>)`;
const status = (name: string) => ({
  [name]: { DEFAULT: md(name), container: md(`${name}-container`), line: md(`${name}-line`) },
  [`on-${name}`]: { container: md(`on-${name}-container`) },
});

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#FAF6EE",
          primary: "#D32027",
          // Admin text + structure tokens (DESIGN.md §2: Ink, Muted Steel, Whisper Border)
          ink: "#18181B",
          muted: "#71717A",
          line: "#E5E7EB",
        },
        primary: { DEFAULT: md("primary"), container: md("primary-container") },
        "on-primary": { DEFAULT: md("on-primary"), container: md("on-primary-container") },
        "secondary-container": md("secondary-container"),
        "on-secondary-container": md("on-secondary-container"),
        surface: {
          DEFAULT: md("surface"),
          lowest: md("surface-lowest"),
          low: md("surface-low"),
          container: md("surface-container"),
          high: md("surface-high"),
        },
        "on-surface": { DEFAULT: md("on-surface"), variant: md("on-surface-variant") },
        outline: { DEFAULT: md("outline"), variant: md("outline-variant") },
        scrim: md("scrim"),
        ...status("error"),
        ...status("warn"),
        ...status("success"),
        ...status("info"),
        ...status("accent"),
      },
      keyframes: {
        // Admin mobile nav drawer: enters from the right edge (RTL start).
        "drawer-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        // Side sheet: enters from the left edge (RTL end).
        "sheet-in": { from: { transform: "translateX(-100%)" }, to: { transform: "none" } },
        // Bottom sheet on phones.
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        // Admin modal dialogs: short rise + fade, transform/opacity only.
        "dialog-in": { from: { opacity: "0", transform: "translateY(8px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "drawer-in": "drawer-in 200ms cubic-bezier(0.16, 1, 0.3, 1)",
        "sheet-in": "sheet-in 220ms cubic-bezier(0.16, 1, 0.3, 1)",
        "sheet-up": "sheet-up 240ms cubic-bezier(0.16, 1, 0.3, 1)",
        "dialog-in": "dialog-in 160ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
      fontFamily: {
        sans: ["Cairo", "system-ui", "sans-serif"],
        display: ["Tajawal", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
