import { create } from 'zustand';

export type AccentColor = 'indigo' | 'violet' | 'rose' | 'emerald' | 'amber' | 'cyan';

export interface AccentTheme {
  key: AccentColor;
  label: string;
  css: string;
  preview: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  {
    key: 'indigo',
    label: 'Indigo',
    preview: '#6366f1',
    css: `
      --pulse-50: 240 240 255;
      --pulse-100: 224 224 255;
      --pulse-200: 196 196 255;
      --pulse-300: 160 153 255;
      --pulse-400: 124 110 245;
      --pulse-500: 99 102 241;
      --pulse-600: 79 81 212;
      --pulse-700: 61 63 184;
      --pulse-800: 47 49 151;
      --pulse-900: 30 32 112;
    `,
  },
  {
    key: 'violet',
    label: 'Violet',
    preview: '#8b5cf6',
    css: `
      --pulse-50: 245 243 255;
      --pulse-100: 237 233 254;
      --pulse-200: 221 214 254;
      --pulse-300: 196 181 253;
      --pulse-400: 167 139 250;
      --pulse-500: 139 92 246;
      --pulse-600: 124 58 237;
      --pulse-700: 109 40 217;
      --pulse-800: 91 33 182;
      --pulse-900: 76 29 149;
    `,
  },
  {
    key: 'rose',
    label: 'Rose',
    preview: '#f43f5e',
    css: `
      --pulse-50: 255 241 242;
      --pulse-100: 255 228 230;
      --pulse-200: 254 205 211;
      --pulse-300: 253 164 175;
      --pulse-400: 251 113 133;
      --pulse-500: 244 63 94;
      --pulse-600: 225 29 72;
      --pulse-700: 190 18 60;
      --pulse-800: 159 18 57;
      --pulse-900: 136 19 55;
    `,
  },
  {
    key: 'emerald',
    label: 'Emerald',
    preview: '#10b981',
    css: `
      --pulse-50: 236 253 245;
      --pulse-100: 209 250 229;
      --pulse-200: 167 243 208;
      --pulse-300: 110 231 183;
      --pulse-400: 52 211 153;
      --pulse-500: 16 185 129;
      --pulse-600: 5 150 105;
      --pulse-700: 4 120 87;
      --pulse-800: 6 95 70;
      --pulse-900: 6 78 59;
    `,
  },
  {
    key: 'amber',
    label: 'Amber',
    preview: '#f59e0b',
    css: `
      --pulse-50: 255 251 235;
      --pulse-100: 254 243 199;
      --pulse-200: 253 230 138;
      --pulse-300: 252 211 77;
      --pulse-400: 251 191 36;
      --pulse-500: 245 158 11;
      --pulse-600: 217 119 6;
      --pulse-700: 180 83 9;
      --pulse-800: 146 64 14;
      --pulse-900: 120 53 15;
    `,
  },
  {
    key: 'cyan',
    label: 'Cyan',
    preview: '#06b6d4',
    css: `
      --pulse-50: 236 254 255;
      --pulse-100: 207 250 254;
      --pulse-200: 165 243 252;
      --pulse-300: 103 232 249;
      --pulse-400: 34 211 238;
      --pulse-500: 6 182 212;
      --pulse-600: 8 145 178;
      --pulse-700: 14 116 144;
      --pulse-800: 21 94 117;
      --pulse-900: 22 78 99;
    `,
  },
];

const STORAGE_KEY = 'pulse_accent_color';

interface ThemeState {
  accent: AccentColor;
  setAccent: (accent: AccentColor) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  accent: (localStorage.getItem(STORAGE_KEY) as AccentColor) || 'indigo',
  setAccent: (accent) => {
    localStorage.setItem(STORAGE_KEY, accent);
    applyAccent(accent);
    set({ accent });
  },
}));

export function applyAccent(accent: AccentColor) {
  const theme = ACCENT_THEMES.find(t => t.key === accent);
  if (!theme) return;
  // Parse CSS variable lines and set on :root
  const lines = theme.css.trim().split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^(--[\w-]+):\s*(.+);$/);
    if (match) {
      document.documentElement.style.setProperty(match[1], match[2]);
    }
  }
}

// Apply on module load
applyAccent((localStorage.getItem(STORAGE_KEY) as AccentColor) || 'indigo');
