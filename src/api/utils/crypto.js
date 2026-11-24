import crypto from 'node:crypto';

const APP_SECRET = process.env.APP_SECRET || 'webetiket-security-secret-key-2026-unbreakable-token';
const JWT_EXPIRES_IN_SECONDS = 24 * 60 * 60; // 24 jam

/**
 * Hash password menggunakan scrypt dengan garam acak (salt) unik
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

/**
 * Verifikasi password menggunakan timing-safe constant time comparison (Cegah Timing Attack)
 */
export function verifyPassword(password, storedHash, salt) {
  if (!password || !storedHash || !salt) return false;
  try {
    const computedHash = crypto.scryptSync(password, salt, 64).toString('hex');
    const computedBuffer = Buffer.from(computedHash, 'hex');
    const storedBuffer = Buffer.from(storedHash, 'hex');
    if (computedBuffer.length !== storedBuffer.length) return false;
    return crypto.timingSafeEqual(computedBuffer, storedBuffer);
  } catch {
    return false;
  }
}

/**
 * Helper Base64URL encode/decode
 */
function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) {
    str += '=';
  }
  return Buffer.from(str, 'base64').toString('utf8');
}

/**
 * Buat JSON Web Token (JWT) HS256
 */
export function createJwt(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));

  const exp = Math.floor(Date.now() / 1000) + JWT_EXPIRES_IN_SECONDS;
  const fullPayload = { ...payload, exp, iat: Math.floor(Date.now() / 1000) };
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));

  const dataToSign = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac('sha256', APP_SECRET)
    .update(dataToSign)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${dataToSign}.${signature}`;
}

/**
 * Verifikasi JWT dengan validasi tanda tangan kriptografi & kadaluarsa
 */
export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, receivedSignature] = parts;
  const dataToSign = `${encodedHeader}.${encodedPayload}`;

  const expectedSignature = crypto
    .createHmac('sha256', APP_SECRET)
    .update(dataToSign)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const expectedBuffer = Buffer.from(expectedSignature);
  const receivedBuffer = Buffer.from(receivedSignature);

  if (expectedBuffer.length !== receivedBuffer.length) return null;
  if (!crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // Token kedaluwarsa
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Tanda tangan anti-tampering untuk tiket QR code
 * Memastikan payload QR code tidak dapat dipalsukan atau diubah oleh pengguna
 */
export function generateTicketSignature(ticketCode, eventId, customerEmail) {
  const payload = `${ticketCode}::${eventId}::${customerEmail}`;
  return crypto
    .createHmac('sha256', APP_SECRET)
    .update(payload)
    .digest('hex');
}

/**
 * Verifikasi tanda tangan QR code secara timing-safe
 */
export function verifyTicketSignature(ticketCode, eventId, customerEmail, signature) {
  if (!ticketCode || !eventId || !signature) return false;
  const expectedSig = generateTicketSignature(ticketCode, eventId, customerEmail);
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  const receivedBuf = Buffer.from(signature, 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Hasilkan kode unik tiket (format: ETK-XXXX-YYYY-ZZZZ)
 */
export function generateTicketCode() {
  const bytes = crypto.randomBytes(6).toString('hex').toUpperCase();
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `ETK-${dateStr}-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}

/**
 * Hasilkan UUID v4
 */
export function generateUuid() {
  return crypto.randomUUID();
}
