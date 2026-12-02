/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAFAFA',
        surface: '#F2F3F5',
        ink: '#141517',
        muted: '#6E737D',
        accent: '#FF5A1F',
        'accent-hover': '#E04810',
        line: '#E4E6EB'
      },
      fontFamily: { sans: ['InterVariable', 'Inter', 'sans-serif'] },
      boxShadow: { soft: '0 16px 50px rgba(20,21,23,.08)' }
    }
  },
  plugins: []
};
