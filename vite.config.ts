import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  // PGlite resolves its WASM and data assets relative to its own modules.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  server: {
    host: process.env.VITE_HOST || 'localhost',
    port: 8139,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
