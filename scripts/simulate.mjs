// Runs scripts/simulate.ts. It is bundled with Vite first, so it sees the game's path aliases and its YAML import as
// the game does, and so its worker threads can start from one plain file instead of each going through Vite.
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const outDir = 'node_modules/.cache/simulate';
await build({
  logLevel: 'error',
  build: { ssr: 'scripts/simulate.ts', outDir, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'simulate.mjs' } } },
});
await import(pathToFileURL(`${outDir}/simulate.mjs`).href);
