/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // PONTO CAR PREMIUM DARK TOKENS (Direct hex enables full alpha-modifier support)
        'bg-0': '#060607',
        'bg-1': '#0C0C0E',
        'bg-2': '#131316',
        'bg-3': '#1B1B20',
        line: {
          DEFAULT: '#26262C',
          strong: '#34343B',
        },
        brand: {
          DEFAULT: '#E01F29',
          hot: '#FF3B45',
          dark: '#B71C24',
          text: '#FF5059',
        },
        'brand-glow': 'rgba(224, 31, 41, 0.22)',
        text: {
          DEFAULT: '#F4F2EF',
          muted: '#A7ABB2',
        },
        silver: {
          DEFAULT: '#CBCCCE',
          dark: '#8F9193',
        },
        whatsapp: {
          DEFAULT: '#25D366',
          dark: '#20BA5A',
        },
      },
      fontFamily: {
        display: ['var(--font-outfit)', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '20px',
        '3xl': '24px',
      },
      boxShadow: {
        card: '0 8px 24px -8px rgba(0, 0, 0, 0.55)',
        'card-hover': '0 16px 36px -10px rgba(0, 0, 0, 0.75)',
        'brand-glow': '0 0 35px -6px rgba(224, 31, 41, 0.35)',
        'brand-sm': '0 0 16px -4px rgba(224, 31, 41, 0.28)',
      },
    },
  },
  plugins: [],
};
