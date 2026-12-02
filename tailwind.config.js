/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        indigo: Object.fromEntries([50,100,200,300,400,500,600,700,800,900].map(shade => [shade, `var(--color-indigo-${shade})`])),
        zinc: Object.fromEntries([50,100,200,300,400,500,600,700,800,900,950].map(shade => [shade, `var(--color-zinc-${shade})`])),
        primary: "#4F46E5",
        secondary: "#F59E0B",
      },
    },
  },
  plugins: [],
};
