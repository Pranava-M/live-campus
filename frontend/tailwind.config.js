const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: token("bg"),
        surface: token("surface"),
        sunken: token("sunken"),
        ink: token("ink"),
        muted: token("muted"),
        line: token("line"),
        accent: token("accent"),
        "accent-ink": token("accent-ink"),
        empty: token("lvl-empty"),
        low: token("lvl-low"),
        moderate: token("lvl-moderate"),
        busy: token("lvl-busy"),
        full: token("lvl-full"),
        danger: token("danger"),
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        sans: ['"Instrument Sans Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        tile: "22px",
        panel: "14px",
      },
      keyframes: {
        drift: {
          from: { maskPosition: "0 0", WebkitMaskPosition: "0 0" },
          to: { maskPosition: "48px 0", WebkitMaskPosition: "48px 0" },
        },
        pulseDot: {
          "0%": { boxShadow: "0 0 0 0 rgb(var(--lvl-low) / 0.55)" },
          "100%": { boxShadow: "0 0 0 9px rgb(var(--lvl-low) / 0)" },
        },
      },
      animation: {
        drift: "drift 3.2s linear infinite",
        "pulse-dot": "pulseDot 1.8s ease-out infinite",
      },
    },
  },
  plugins: [],
};
