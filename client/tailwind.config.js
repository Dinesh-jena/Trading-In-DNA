/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Playfair Display"', "Georgia", "serif"],
        body: ['"DM Sans"', "system-ui", "sans-serif"],
      },
      colors: {
        bg: "#ffffff",
        panel: "#ffffff",
        panel2: "#f6f6f6",
        line: "#e5e5e5",
        muted: "#666666",
        text: "#111111",
        brand: "#111111",
        up: "#16a34a",
        down: "#dc2626",
        warn: "#ca8a04",
      },
      boxShadow: {
        soft: "0 8px 24px rgba(0,0,0,0.06)",
      },
    },
  },
  plugins: [],
};
