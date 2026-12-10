import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        manila: "#e6d3a1",
        paper: "#f4ead0",
        ink: "#1b1b1b",
        stamp: "#b3201c",
        term: "#0b130d",
        phos: "#6dff8a",
      },
      fontFamily: {
        type: ["var(--font-type)", "Courier New", "monospace"],
        stamp: ["var(--font-stamp)", "Impact", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
