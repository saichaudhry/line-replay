import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In production Vercel serves api/*.js as functions. In `npm run dev` this plugin does the
// same job locally, so no Vercel login is needed to run the app: /api/game -> api/game.js GET.
function localApi() {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = /^\/api\/([a-z]+)(?:\?|$)/.exec(req.url || '');
        if (!match) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${match[1]}.js`);
          const response = await mod.GET(new Request(`http://localhost${req.url}`));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: `No API route for ${req.url}` }));
        }
      });
    },
  };
}

export default defineConfig({ plugins: [react(), localApi()] });
