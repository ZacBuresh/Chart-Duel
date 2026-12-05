/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./hooks/**/*.{js,jsx,ts,tsx}",
    "./services/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        duel: {
          bg: "#09090F",
          surface: "#12131F",
          card: "#181A2A",
          border: "#2A2E47",
          up: "#10B981",
          down: "#F43F5E",
          accent: "#8B5CF6",
          gold: "#F59E0B",
        },
      },
    },
  },
  plugins: [],
};
