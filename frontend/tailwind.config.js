/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        pulse: {
          50:  'rgb(var(--pulse-50) / <alpha-value>)',
          100: 'rgb(var(--pulse-100) / <alpha-value>)',
          200: 'rgb(var(--pulse-200) / <alpha-value>)',
          300: 'rgb(var(--pulse-300) / <alpha-value>)',
          400: 'rgb(var(--pulse-400) / <alpha-value>)',
          500: 'rgb(var(--pulse-500) / <alpha-value>)',
          600: 'rgb(var(--pulse-600) / <alpha-value>)',
          700: 'rgb(var(--pulse-700) / <alpha-value>)',
          800: 'rgb(var(--pulse-800) / <alpha-value>)',
          900: 'rgb(var(--pulse-900) / <alpha-value>)',
          950: 'rgb(var(--pulse-950, 15 16 64) / <alpha-value>)',
        },
        dark: {
          50:  '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { transform: 'translateY(10px)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
        slideInRight: { '0%': { transform: 'translateX(20px)', opacity: '0' }, '100%': { transform: 'translateX(0)', opacity: '1' } },
        pulseGlow: { '0%, 100%': { boxShadow: '0 0 0 0 rgba(99, 102, 241, 0.4)' }, '50%': { boxShadow: '0 0 0 8px rgba(99, 102, 241, 0)' } },
      },
    },
  },
  plugins: [],
};
