/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0D0D0F',
        paper: '#F7F5F0',
        cream: '#EDE9DF',
        sage: '#4A7C6F',
        sage2: '#6BA894',
        rust: '#B85C38',
        gold: '#C9A84C',
        mist: '#8A9BAB',
        slate: '#2C3E50',
      },
      fontFamily: {
        serif: ['"DM Serif Display"', 'serif'],
        mono: ['"DM Mono"', 'monospace'],
        sans: ['"Instrument Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
