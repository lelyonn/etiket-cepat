import { authController } from './controllers/authController.js';
import { eventController } from './controllers/eventController.js';
import { ticketController } from './controllers/ticketController.js';
import { auditController } from './controllers/auditController.js';
import { authenticate, requireRole, rateLimiter } from './middleware/auth.js';
import { db } from './db/database.js';

const authRateLimiter = rateLimiter(60 * 1000, 15); // Max 15 per menit
const verifyRateLimiter = rateLimiter(60 * 1000, 120); // Max 120 scan per menit

/**
 * Baca JSON stream dari request body secara aman (Buffer limit 1MB)
 */
async function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    const MAX_SIZE = 1024 * 1024; // 1 MB limit

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_SIZE) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(body);
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', err => reject(err));
  });
}

/**
 * Pasang Security Headers standar industri (OWASP A05)
 */
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
}

/**
 * Dispatcher utama request REST API WebEtiket
 */
export async function handleApiRequest(req, res) {
  setSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // Parse URL dan path (hilangkan prefix /api jika ada)
  const fullUrl = req.url || '/';
  const urlObj = new URL(fullUrl, 'http://localhost');
  let pathname = urlObj.pathname;
  if (pathname.startsWith('/api')) {
    pathname = pathname.slice(4) || '/';
  }

  const method = req.method;

  try {
    // 1. Health check
    if (method === 'GET' && (pathname === '/health' || pathname === '/health/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          status: 'ok',
          service: 'WebEtiket API',
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          uptime: process.uptime()
        })
      );
    }

    // 2. Auth: Register
    if (method === 'POST' && pathname === '/auth/register') {
      const body = await parseJsonBody(req);
      return await authController.register(req, res, body);
    }

    // 3. Auth: Login
    if (method === 'POST' && pathname === '/auth/login') {
      if (!authRateLimiter(req, res)) return;
      const body = await parseJsonBody(req);
      return await authController.login(req, res, body);
    }

    // 4. Auth: Me
    if (method === 'GET' && pathname === '/auth/me') {
      if (!authenticate(req, res)) return;
      return await authController.me(req, res);
    }

    // 5. Events: List
    if (method === 'GET' && pathname === '/events') {
      return await eventController.list(req, res, urlObj.searchParams);
    }

    // 6. Events: Create
    if (method === 'POST' && pathname === '/events') {
      if (!authenticate(req, res)) return;
      if (!requireRole('admin', 'organizer')(req, res)) return;
      const body = await parseJsonBody(req);
      return await eventController.create(req, res, body);
    }

    // 7. Events: Detail (/events/:id)
    const eventMatch = pathname.match(/^\/events\/([a-zA-Z0-9_-]+)$/);
    if (method === 'GET' && eventMatch) {
      return await eventController.getById(req, res, eventMatch[1]);
    }

    // 8. Tickets: List
    if (method === 'GET' && pathname === '/tickets') {
      if (!authenticate(req, res)) return;
      return await ticketController.list(req, res, urlObj.searchParams);
    }

    // 9. Tickets: Create
    if (method === 'POST' && pathname === '/tickets') {
      const body = await parseJsonBody(req);
      // Opsional: jika ada header Authorization, periksa token
      if (req.headers.authorization) {
        authenticate(req, res);
      }
      return await ticketController.create(req, res, body);
    }

    // 10. Tickets: Detail (/tickets/:id)
    const ticketMatch = pathname.match(/^\/tickets\/([a-zA-Z0-9_-]+)$/);
    if (method === 'GET' && ticketMatch) {
      if (!authenticate(req, res)) return;
      return await ticketController.getById(req, res, ticketMatch[1]);
    }

    // 11. Tickets: Verify / Scan QR
    if (method === 'POST' && pathname === '/tickets/verify') {
      if (!verifyRateLimiter(req, res)) return;
      if (!authenticate(req, res)) return;
      if (!requireRole('scanner', 'organizer', 'admin')(req, res)) return;
      const body = await parseJsonBody(req);
      return await ticketController.verify(req, res, body);
    }

    // 12. Tickets: Sync Offline
    if (method === 'POST' && pathname === '/tickets/sync') {
      if (!authenticate(req, res)) return;
      if (!requireRole('scanner', 'organizer', 'admin')(req, res)) return;
      const body = await parseJsonBody(req);
      return await ticketController.syncOffline(req, res, body);
    }

    // 13. Audit Logs (Admin only)
    if (method === 'GET' && pathname === '/audit-logs') {
      if (!authenticate(req, res)) return;
      if (!requireRole('admin')(req, res)) return;
      return await auditController.list(req, res, urlObj.searchParams);
    }

    // 14. Shared Research Room Sync (GET & POST /api/sync)
    if (method === 'GET' && pathname === '/sync') {
      const room = (urlObj.searchParams.get('room') || '').trim().toUpperCase();
      if (!room) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'Parameter room wajib diisi.' }));
      }
      const record = db.getSharedRoom(room);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: true,
          room,
          updatedAt: record?.updatedAt || null,
          data: record?.data || null
        })
      );
    }

    if (method === 'POST' && pathname === '/sync') {
      const body = await parseJsonBody(req);
      const room = String(body.room || '').trim().toUpperCase();
      const data = body.data;
      if (!room || !data) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'Data room dan payload wajib disertakan.' }));
      }
      const record = db.saveSharedRoom(room, data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: true,
          room,
          updatedAt: record.updatedAt,
          message: `Data ruang ${room} berhasil disimpan.`
        })
      );
    }

    // 404 Route Not Found
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: false,
        error: `Endpoint '${method} ${pathname}' tidak ditemukan`,
        code: 'ROUTE_NOT_FOUND'
      })
    );
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Ukuran payload melebihi batas 1MB' }));
    }
    if (err.message === 'INVALID_JSON') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Format JSON body tidak valid' }));
    }

    console.error('[API Router Error]', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: false,
        error: 'Terjadi kesalahan internal pada server',
        code: 'INTERNAL_SERVER_ERROR'
      })
    );
  }
}
