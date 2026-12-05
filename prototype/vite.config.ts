import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site at /Scholia/; local dev stays at /.
export default defineConfig({
  base: process.env.PAGES ? '/Scholia/' : '/',
  plugins: [react()],
});
