// Runs the tests in tests/ through Vite, so they see the game's path aliases and its YAML import as the game does.
// `npm test -- --update` rewrites tests/golden.json after a change in behaviour that was meant.
import { readdirSync } from 'node:fs';
import { createServer, createServerModuleRunner } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
  for (const file of readdirSync(new URL('../tests/', import.meta.url))) {
    if (file.endsWith('.test.ts')) await runner.import(`/tests/${file}`);
  }
} finally {
  await server.close();
}
