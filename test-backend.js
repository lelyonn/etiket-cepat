/**
 * Test Suite Komprehensif Backend WebEtiket
 * Menguji seluruh endpoint REST API, RBAC, HMAC Anti-Tampering, dan Penanganan Konflik
 */

import { handleApiRequest } from './src/api/router.js';
import { db } from './src/api/db/database.js';
import { EventEmitter } from 'node:events';

class MockReq extends EventEmitter {
  constructor(method, url, headers = {}, body = null) {
    super();
    this.method = method;
    this.url = url;
    this.headers = headers;
    this.socket = { remoteAddress: '127.0.0.1' };
    this._body = body;
  }
}

class MockRes extends EventEmitter {
  constructor() {
    super();
    this.statusCode = 200;
    this.headers = {};
    this.body = '';
    this.headersSent = false;
  }

  setHeader(name, value) {
    this.headers[name.toLowerCase()] = value;
  }

  writeHead(statusCode, headers = {}) {
    this.statusCode = statusCode;
    for (const [k, v] of Object.entries(headers)) {
      this.setHeader(k, v);
    }
    this.headersSent = true;
  }

  end(data = '') {
    this.body += data;
    this.emit('finish');
  }
}

async function request(method, url, headers = {}, body = null) {
  const req = new MockReq(method, url, headers, body);
  const res = new MockRes();

  const promise = new Promise(resolve => {
    res.on('finish', () => {
      let json = null;
      try {
        json = JSON.parse(res.body);
      } catch {
        json = res.body;
      }
      resolve({
        status: res.statusCode,
        headers: res.headers,
        body: json
      });
    });
  });

  // Jalankan request handler
  const handlerPromise = handleApiRequest(req, res);

  // Push body data
  if (body) {
    const payloadStr = typeof body === 'object' ? JSON.stringify(body) : String(body);
    req.emit('data', Buffer.from(payloadStr));
  }
  req.emit('end');

  await handlerPromise;
  return promise;
}

async function runTests() {
  console.log('=== MEMULAI TEST BACKEND WEBETIKET ===\n');
  let passed = 0;
  let total = 0;

  function assert(condition, testName) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
    }
  }

  // 1. Health check
  const healthRes = await request('GET', '/api/health');
  assert(healthRes.status === 200 && healthRes.body.status === 'ok', '1. Health check /api/health (200 OK)');

  // 2. Auth: Login Admin
  const adminLoginRes = await request('POST', '/api/auth/login', { 'content-type': 'application/json' }, {
    email: 'admin@webetiket.local',
    password: 'AdminWebEtiket2026!'
  });
  assert(adminLoginRes.status === 200 && adminLoginRes.body.token, '2. Login Admin berhasil & terbitkan JWT');
  const adminToken = adminLoginRes.body.token;

  // 3. Auth: Login Scanner
  const scanLoginRes = await request('POST', '/api/auth/login', { 'content-type': 'application/json' }, {
    email: 'scanner@webetiket.local',
    password: 'Scanner2026!'
  });
  assert(scanLoginRes.status === 200 && scanLoginRes.body.user.role === 'scanner', '3. Login Scanner dengan peran yang sesuai');
  const scannerToken = scanLoginRes.body.token;

  // 4. Auth: Register Attendee
  const regRes = await request('POST', '/api/auth/register', { 'content-type': 'application/json' }, {
    name: 'Budi Santoso',
    email: 'budi.santoso@gmail.com',
    password: 'UserBudi2026!'
  });
  assert(regRes.status === 201 && regRes.body.token, '4. Register Pengguna Baru (Attendee)');
  const attendeeToken = regRes.body.token;

  // 5. Auth: Me
  const meRes = await request('GET', '/api/auth/me', { authorization: `Bearer ${attendeeToken}` });
  assert(meRes.status === 200 && meRes.body.user.email === 'budi.santoso@gmail.com', '5. Profil /api/auth/me via Bearer Token');

  // 6. Events: List Events
  const eventsRes = await request('GET', '/api/events');
  assert(eventsRes.status === 200 && Array.isArray(eventsRes.body.data) && eventsRes.body.data.length >= 2, '6. Ambil katalog acara /api/events');
  const sampleEvent = eventsRes.body.data[0];

  // 7. Events: RBAC Check (Attendee coba buat event -> harus 403 Forbidden)
  const forbiddenEventRes = await request('POST', '/api/events', {
    authorization: `Bearer ${attendeeToken}`,
    'content-type': 'application/json'
  }, {
    title: 'Hacked Event',
    date: '2026-12-30T10:00:00.000Z',
    location: 'Unknown',
    price: 0,
    quota: 10
  });
  assert(forbiddenEventRes.status === 403, '7. RBAC: Attendee dilarang membuat acara (403 Forbidden)');

  // 8. Events: Admin buat event baru
  const adminEventRes = await request('POST', '/api/events', {
    authorization: `Bearer ${adminToken}`,
    'content-type': 'application/json'
  }, {
    title: 'Workshop DevSecOps & Cloud Security 2026',
    description: 'Panduan praktis pengamanan kontainer dan pipeline CI/CD',
    date: '2026-12-28T09:00:00.000Z',
    location: 'Lab TI UNS',
    price: 35000,
    quota: 50
  });
  assert(adminEventRes.status === 201 && adminEventRes.body.data.id, '8. Admin berhasil membuat acara baru (201 Created)');

  // 9. Tickets: Issue Ticket baru
  const ticketRes = await request('POST', '/api/tickets', {
    authorization: `Bearer ${attendeeToken}`,
    'content-type': 'application/json'
  }, {
    eventId: sampleEvent.id,
    customerName: 'Budi Santoso',
    customerEmail: 'budi.santoso@gmail.com',
    customerPhone: '081299998888'
  });
  assert(ticketRes.status === 201 && ticketRes.body.data.ticketCode, '9. Penerbitan tiket baru dengan kode & tanda tangan kriptografi');
  const issuedTicket = ticketRes.body.data;

  // 10. Tickets: Scanner verifikasi QR sah
  const verifyRes = await request('POST', '/api/tickets/verify', {
    authorization: `Bearer ${scannerToken}`,
    'content-type': 'application/json'
  }, {
    payload: issuedTicket.qrCodePayload,
    notes: 'Gate 1 Entrance'
  });
  assert(verifyRes.status === 200 && verifyRes.body.verdict === 'SUCCESS', '10. Verifikasi QR code tiket sah di scanner (200 OK, SUCCESS)');

  // 11. Tickets: Anti-Double-Spend (Scan ulang tiket yang sama -> 409 Conflict)
  const doubleScanRes = await request('POST', '/api/tickets/verify', {
    authorization: `Bearer ${scannerToken}`,
    'content-type': 'application/json'
  }, {
    payload: issuedTicket.qrCodePayload
  });
  assert(doubleScanRes.status === 409 && doubleScanRes.body.verdict === 'ALREADY_USED', '11. Anti-Double Check-in: Deteksi tiket sudah digunakan (409 Conflict)');

  // 12. Tickets: Anti-Tampering (Scan tiket dengan signature yang diubah)
  const tamperedPayload = JSON.stringify({
    code: issuedTicket.ticketCode,
    eventId: sampleEvent.id,
    email: 'budi.santoso@gmail.com',
    sig: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' // Tampered!
  });
  const tamperedRes = await request('POST', '/api/tickets/verify', {
    authorization: `Bearer ${scannerToken}`,
    'content-type': 'application/json'
  }, {
    payload: tamperedPayload
  });
  assert(tamperedRes.status === 400 && tamperedRes.body.verdict === 'INVALID_TOKEN', '12. Anti-Tampering: Tolak QR code dengan manipulasi kriptografi (400 Bad Request)');

  // 13. Audit Log: Scanner dilarang akses log (403 Forbidden)
  const forbiddenAuditRes = await request('GET', '/api/audit-logs', {
    authorization: `Bearer ${scannerToken}`
  });
  assert(forbiddenAuditRes.status === 403, '13. RBAC: Scanner dilarang melihat audit logs (403 Forbidden)');

  // 14. Audit Log: Admin melihat log jejak audit
  const auditRes = await request('GET', '/api/audit-logs', {
    authorization: `Bearer ${adminToken}`
  });
  assert(auditRes.status === 200 && Array.isArray(auditRes.body.data) && auditRes.body.data.length > 0, '14. Admin melihat jejak audit log keamanan (200 OK)');

  db.flush();
  console.log(`\nHASIL: ${passed}/${total} pengujian berhasil dijalankan tanpa galat.\n`);
  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
