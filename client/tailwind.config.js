/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,jsx}',
    './public/index.html',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0F2557',
          royal: '#1D4ED8',
          sky: '#38BDF8',
          teal: '#0D9488',
          bg: '#F5F8FC',
          slate: '#0F172A',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(15, 37, 87, 0.06)',
        card: '0 10px 30px -5px rgba(15, 37, 87, 0.08)',
        glow: '0 8px 25px -4px rgba(29, 78, 216, 0.35)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
