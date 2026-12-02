import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Relative asset URLs, so the build works under any subpath (GitHub Pages serves it at /pleps/).
  base: './',
  resolve: {
    alias: [
      { find: /^@engine$/, replacement: r('./src/engine/index.ts') },
      { find: '@engine', replacement: r('./src/engine') },
      { find: '@game', replacement: r('./src/game') },
      { find: '@assets', replacement: r('./src/assets') },
    ],
  },
  server: { open: true },
});
