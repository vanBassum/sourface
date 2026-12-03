// Runs scripts/simulate.ts through Vite, so it sees the game's path aliases and its YAML import as the game does.
import { createServer, createServerModuleRunner } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
  await runner.import('/scripts/simulate.ts');
} finally {
  await server.close();
}
