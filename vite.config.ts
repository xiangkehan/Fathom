import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  server: {
    port: 8080,
    open: true,
    fs: {
      allow: ['..', './node_modules/@mediapipe']
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  },
  resolve: {
    alias: {
      '@mediapipe': path.resolve(__dirname, 'node_modules/@mediapipe')
    }
  }
});