import type { Config } from "tailwindcss";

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
      },
      keyframes: {
        // Admin mobile nav drawer: enters from the right edge (RTL start).
        "drawer-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        // Admin modal dialogs: short rise + fade, transform/opacity only.
        "dialog-in": { from: { opacity: "0", transform: "translateY(8px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "drawer-in": "drawer-in 200ms cubic-bezier(0.16, 1, 0.3, 1)",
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
