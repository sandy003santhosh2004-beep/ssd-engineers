/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef3fb',
          100: '#d6e1f3',
          200: '#aac0e4',
          300: '#7898cc',
          400: '#4a70b0',
          500: '#2c5394',
          600: '#1f4078',
          700: '#163262',
          800: '#0f2547',
          900: '#0a1a33',
          950: '#060f20',
        },
        steel: {
          50: '#f6f8fa',
          100: '#eceff3',
          200: '#d9dee5',
          300: '#bac3cf',
          400: '#94a1b2',
          500: '#728196',
          600: '#5a677b',
          700: '#485364',
          800: '#3a4351',
          900: '#2b323c',
        },
        accent: {
          50: '#fff5ed',
          100: '#ffe6d1',
          200: '#ffc9a1',
          300: '#ffa366',
          400: '#ff8838',
          500: '#f26b1d',
          600: '#d65410',
          700: '#b14110',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(10,26,51,0.06), 0 8px 24px -12px rgba(10,26,51,0.18)',
        lift: '0 2px 4px rgba(10,26,51,0.08), 0 20px 40px -16px rgba(10,26,51,0.35)',
      },
      backgroundImage: {
        'metal-sheen': 'linear-gradient(135deg, #f6f8fa 0%, #d9dee5 45%, #f6f8fa 55%, #bac3cf 100%)',
        perforation: 'radial-gradient(circle, rgba(255,255,255,0.09) 1.5px, transparent 1.6px)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.7s ease-out both',
      },
    },
  },
  plugins: [],
};
