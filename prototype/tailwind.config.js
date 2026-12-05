/** @type {import('tailwindcss').Config} */
const v = (name) => `var(--${name})`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: v('paper'), sheet: v('sheet'), sunk: v('sunk'), rule: v('rule'),
        ink: { DEFAULT: v('ink'), 2: v('ink-2'), 3: v('ink-3') },
        verdigris: { DEFAULT: v('verdigris'), soft: v('verdigris-soft'), ink: v('verdigris-ink') },
        copper: { DEFAULT: v('copper'), soft: v('copper-soft'), ink: v('copper-ink') },
        rail: { DEFAULT: v('rail'), 2: v('rail-2'), ink: v('rail-ink'), dim: v('rail-dim') },
        c: { 1: v('c-1'), 2: v('c-2'), 3: v('c-3'), 4: v('c-4') },
      },
      fontFamily: {
        ui: ['Manrope', 'Segoe UI', 'system-ui', 'sans-serif'],
        read: ['Newsreader', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      fontSize: {
        meta: ['0.75rem', { lineHeight: '1.4' }],
        sm: ['0.8125rem', { lineHeight: '1.45' }],
        base: ['0.9375rem', { lineHeight: '1.55' }],
        read: ['1.0625rem', { lineHeight: '1.6' }],
      },
      borderRadius: { ctl: '9999px', field: '14px', card: '14px', tile: '22px' },
      maxWidth: { read: '68ch' },
    },
  },
  plugins: [],
};
