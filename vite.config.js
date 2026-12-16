import { defineConfig } from 'vite';

// GitHub Pages serves the game from https://gabriel975.github.io/scorma-crawler/, so every
// asset URL is prefixed with the repo name. The same base is used in dev and preview.
export default defineConfig({
  base: '/scorma-crawler/',
  build: {
    target: 'es2019',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: { phaser: ['phaser'], peerjs: ['peerjs'] },
      },
    },
  },
  server: { host: true, port: 5173 },
  preview: { port: 4173 },
});
