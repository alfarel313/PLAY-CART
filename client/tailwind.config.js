/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#171A21',
        surface: '#222936',
        accent: '#A3E635',
        secondary: '#64748B',
        text: '#F1F5F9',
        muted: '#A7AFBD',
        border: '#343C49',
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
