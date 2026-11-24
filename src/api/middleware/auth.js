import { verifyJwt } from '../utils/crypto.js';
import { db } from '../db/database.js';

// In-memory rate limiting store: IP -> { count, resetTime }
const rateLimitStore = new Map();

/**
 * Middleware Rate Limiter sederhana untuk mitigasi Brute-Force & Denial of Service (OWASP A07 & A04)
 */
export function rateLimiter(windowMs = 60 * 1000, maxRequests = 60) {
  return (req, res) => {
    const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
    const key = `${ip}:${req.url}`;
    const now = Date.now();

    const record = rateLimitStore.get(key) || { count: 0, resetTime: now + windowMs };

    if (now > record.resetTime) {
      record.count = 1;
      record.resetTime = now + windowMs;
    } else {
      record.count += 1;
    }

    rateLimitStore.set(key, record);

    if (record.count > maxRequests) {
      res.writeHead(429, {
        'Content-Type': 'application/json',
        'Retry-After': Math.ceil((record.resetTime - now) / 1000)
      });
      res.end(
        JSON.stringify({
          success: false,
          error: 'Batas frekuensi permintaan terlampaui. Silakan coba beberapa saat lagi.',
          code: 'RATE_LIMIT_EXCEEDED'
        })
      );
      return false;
    }

    return true;
  };
}

/**
 * Autentikasi Pengguna via Bearer JWT Token
 */
export function authenticate(req, res) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        error: 'Autentikasi diperlukan. Header Authorization Bearer tidak ditemukan.',
        code: 'UNAUTHORIZED'
      })
    );
    return false;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);

  if (!payload || !payload.sub) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        error: 'Token sesi tidak valid atau telah kedaluwarsa.',
        code: 'INVALID_TOKEN'
      })
    );
    return false;
  }

  const user = db.findUserById(payload.sub);
  if (!user) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        error: 'Akun pengguna pemilik token tidak ditemukan.',
        code: 'USER_NOT_FOUND'
      })
    );
    return false;
  }

  // Pasang user ke objek request (tanpa passwordHash & salt)
  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };

  return true;
}

/**
 * Penegakan Hak Akses Berbasis Peran (RBAC) - Mencegah Broken Access Control (OWASP A01)
 */
export function requireRole(...allowedRoles) {
  return (req, res) => {
    if (!req.user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: false,
          error: 'Autentikasi pengguna diperlukan.',
          code: 'UNAUTHORIZED'
        })
      );
      return false;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: false,
          error: `Akses ditolak. Peran '${req.user.role}' tidak memiliki izin untuk tindakan ini.`,
          code: 'FORBIDDEN_ROLE'
        })
      );
      return false;
    }

    return true;
  };
}
