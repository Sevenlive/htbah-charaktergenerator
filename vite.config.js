import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  base: './',
  build: {
    target: 'es2015',
    cssTarget: 'chrome61',
    minify: 'esbuild',
    sourcemap: false,
  },
  server: {
    port: 5173,
    open: false,
  },
});
