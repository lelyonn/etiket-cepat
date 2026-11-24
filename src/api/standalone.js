import http from 'node:http';
import { handleApiRequest } from './router.js';

const PORT = process.env.PORT || 3001;

const server = http.createServer(async (req, res) => {
  await handleApiRequest(req, res);
});

server.listen(PORT, () => {
  console.log(`[WebEtiket Standalone Server] Running on http://localhost:${PORT}`);
  console.log(`[WebEtiket Health Check] http://localhost:${PORT}/api/health`);
});
