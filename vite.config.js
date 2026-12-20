import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveGameCommit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  if (process.env.VITE_GAME_COMMIT) return process.env.VITE_GAME_COMMIT;
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch (e) {
    return 'dev';
  }
}

function resolveGameVersion() {
  if (process.env.VITE_GAME_VERSION) return process.env.VITE_GAME_VERSION;
  try {
    const pkg = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8'));
    return pkg.version || '0.0.0';
  } catch (e) {
    return '0.0.0';
  }
}

const GAME_COMMIT = resolveGameCommit();
const GAME_VERSION = resolveGameVersion();

// GitHub Pages serves the game from https://gabriel975.github.io/scorma-crawler/, so every
// asset URL is prefixed with the repo name. The same base is used in dev and preview.
export default defineConfig({
  base: '/scorma-crawler/',
  define: {
    'import.meta.env.VITE_GAME_COMMIT': JSON.stringify(GAME_COMMIT),
    'import.meta.env.VITE_GAME_VERSION': JSON.stringify(GAME_VERSION),
  },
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
