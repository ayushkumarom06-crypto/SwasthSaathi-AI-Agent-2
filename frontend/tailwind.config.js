/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        heading: ['"Baloo 2"', 'cursive', 'sans-serif'],
        body: ['"Nunito"', 'sans-serif'],
      },
      colors: {
        primary: 'var(--color-primary)',
        secondary: 'var(--color-secondary)',
        accentYellow: 'var(--color-accent-yellow)',
        accentCoral: 'var(--color-accent-coral)',
        surface: 'var(--color-surface)',
        bgCanvas: 'var(--color-bg)',
      },
      borderRadius: {
        card: '24px',
        pill: '28px',
      },
    },
  },
  plugins: [],
};
