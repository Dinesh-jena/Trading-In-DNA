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
        bg: "#0a0c10",
        panel: "#12161d",
        panel2: "#181d26",
        line: "#232a36",
        muted: "#8a93a3",
        text: "#eef2f8",
        brand: "#d6e2ff",
        up: "#34d399",
        down: "#fb7185",
        warn: "#fbbf24",
      },
      boxShadow: {
        soft: "0 10px 30px rgba(0,0,0,0.25)",
      },
    },
  },
  plugins: [],
};
