import { defineConfig } from 'vite';
import path from 'path';
import { createNfcBridgePlugin } from './nfc-bridge/index.js';
import { createPaperReloadPlugin } from './vite-plugins/paper-reload.js';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5175,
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
  },
  plugins: [
    createNfcBridgePlugin({
      relayUrl: 'http://150.158.174.16:5178',
    }),
    createPaperReloadPlugin(),
  ]
});
