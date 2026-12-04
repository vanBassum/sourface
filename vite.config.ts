import { type Plugin, defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { parse as parseYaml } from 'yaml';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const EXTRA_PAGES = ['editor', 'scene'];

/** The dev server serves the game's index.html for `/editor` (no slash), so send that to `/editor/`. */
function pageSlash(): Plugin {
  return {
    name: 'page-slash',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!EXTRA_PAGES.includes(url.pathname.slice(1))) return next();
        res.statusCode = 301;
        res.setHeader('Location', `${url.pathname}/${url.search}`);
        res.end();
      });
    },
  };
}

/** `import data from './x.yaml'` gives the parsed data, so the game ships no YAML parser. */
function yaml(): Plugin {
  return {
    name: 'yaml',
    transform(code, id) {
      if (!id.endsWith('.yaml')) return null;
      return { code: `export default ${JSON.stringify(parseYaml(code))};`, map: null };
    },
  };
}

export default defineConfig({
  plugins: [pageSlash(), yaml()],
  // Relative asset URLs, so the build works under any subpath (GitHub Pages serves it at /sourface/).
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
  build: {
    rollupOptions: {
      input: Object.fromEntries([['main', r('./index.html')], ...EXTRA_PAGES.map((page) => [page, r(`./${page}/index.html`)])]),
    },
  },
});
