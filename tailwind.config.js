const colors = require('tailwindcss/colors');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-inter)', 'ui-sans-serif', 'sans-serif'],
      },
      colors: {
        gray: colors.stone, // warm greys, so photos and the coral sit well next to them
        tile: '#F4F2F0', // what clothes lie on
        brand: {
          50: '#fff7f4',
          100: '#ffece6',
          200: '#ffd9cf',
          300: '#fdb5a6',
          400: '#f98a76',
          500: '#ef6650',
          600: '#c9412f',
          700: '#b83a28',
          800: '#942f21',
          900: '#782a20',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(28, 25, 23, 0.04), 0 6px 20px rgba(28, 25, 23, 0.06)',
        lift: '0 8px 40px rgba(28, 25, 23, 0.18)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(16px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'sheet-out': { from: { transform: 'translateY(var(--from, 0))' }, to: { transform: 'translateY(100%)' } },
        pop: { from: { opacity: '0', transform: 'scale(0.96)' }, to: { opacity: '1', transform: 'scale(1)' } },
        'pop-out': { from: { opacity: '1', transform: 'scale(1)' }, to: { opacity: '0', transform: 'scale(0.96)' } },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out both',
        'fade-out': 'fade-out 200ms ease-in both',
        'slide-up': 'slide-up 320ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'sheet-in': 'sheet-in 340ms cubic-bezier(0.32, 0.72, 0, 1) both',
        'sheet-out': 'sheet-out 200ms ease-in both',
        pop: 'pop 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'pop-out': 'pop-out 160ms ease-in both',
      },
    },
  },
  plugins: [],
};
