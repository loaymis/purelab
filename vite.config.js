import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';

// `base: './'` makes the build loadable from file:// inside Electron AND from
// any sub-path when served by the LAN hub or a static web host.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173, strictPort: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    // Two pages: the PureLab app, and the small public price list for retail stores.
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), catalog: resolve(__dirname, 'catalog.html') } },
  },
});
