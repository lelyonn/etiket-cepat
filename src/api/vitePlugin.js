import { handleApiRequest } from './router.js';

/**
 * Vite Plugin untuk menyematkan rute REST API WebEtiket langsung ke dalam Vite Dev Server
 */
export function apiPlugin() {
  return {
    name: 'webetiket-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && (req.url === '/api' || req.url.startsWith('/api/'))) {
          try {
            await handleApiRequest(req, res);
          } catch (err) {
            console.error('[Vite API Middleware Error]', err);
            if (!res.headersSent) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: false, error: 'Internal Server Error' }));
            }
          }
        } else {
          next();
        }
      });
    }
  };
}
