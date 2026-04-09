import type { Config } from "tailwindcss"

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "dark-bg": "#0A0A0F",
        "dark-card": "#12121A",
        "dark-card-hover": "#1A1A2E",
        scholar: "#00C2FF",
        "scholar-secondary": "#8B6914",
        "scholar-muted": "#1a1810",
        trader: "#00D68F",
        "trader-secondary": "#FF4444",
        "trader-muted": "#101a14",
        operator: "#FFB800",
        "operator-secondary": "#FF6600",
        "operator-muted": "#0f1a10",
      },
      keyframes: {
        "pulse-alert": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.5", transform: "scale(1.2)" },
        },
        glow: {
          "0%, 100%": { boxShadow: "0 0 5px var(--glow-color)" },
          "50%": { boxShadow: "0 0 20px var(--glow-color)" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "quill-write": {
          "0%, 100%": { transform: "rotate(-2deg)" },
          "50%": { transform: "rotate(2deg)" },
        },
        "ticker-scroll": {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "100px 0" },
        },
        "terminal-blink": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
        "level-up": {
          "0%": { transform: "scale(1)", boxShadow: "0 0 0 transparent" },
          "50%": { transform: "scale(1.05)", boxShadow: "0 0 30px var(--glow-color)" },
          "100%": { transform: "scale(1)", boxShadow: "0 0 0 transparent" },
        },
      },
      animation: {
        "pulse-alert": "pulse-alert 2s ease-in-out infinite",
        glow: "glow 2s ease-in-out infinite",
        "slide-up": "slide-up 0.3s ease-out",
        shimmer: "shimmer 2s linear infinite",
        "quill-write": "quill-write 3s ease-in-out infinite",
        "ticker-scroll": "ticker-scroll 20s linear infinite",
        "terminal-blink": "terminal-blink 1s step-end infinite",
        "level-up": "level-up 0.6s ease-out",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
}

export default config
