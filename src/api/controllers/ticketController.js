import { db } from '../db/database.js';
import {
  generateTicketCode,
  generateTicketSignature,
  verifyTicketSignature
} from '../utils/crypto.js';
import { validateTicketInput, sanitizeString } from '../utils/validator.js';

export const ticketController = {
  async list(req, res, query) {
    const filter = {};

    // Pencegahan Broken Access Control (IDOR - OWASP A01):
    // Attendee hanya boleh melihat tiket miliknya sendiri
    if (req.user.role === 'attendee') {
      filter.userId = req.user.id;
    } else {
      if (query.get('userId')) filter.userId = query.get('userId');
    }

    if (query.get('eventId')) filter.eventId = query.get('eventId');
    if (query.get('status')) filter.status = query.get('status');

    const tickets = db.getTickets(filter);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        data: tickets
      })
    );
  },

  async getById(req, res, id) {
    const ticket = db.findTicketById(id);
    if (!ticket) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Tiket tidak ditemukan' }));
    }

    // Pencegahan IDOR: User hanya boleh mengakses detail tiket miliknya kecuali staf
    if (req.user.role === 'attendee' && ticket.userId !== req.user.id) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: false,
          error: 'Akses ditolak. Anda tidak berhak melihat tiket ini.',
          code: 'ACCESS_DENIED'
        })
      );
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        data: ticket
      })
    );
  },

  async create(req, res, body) {
    const { isValid, errors, data } = validateTicketInput(body);
    if (!isValid) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: errors.join(', ') }));
    }

    const event = db.findEventById(data.eventId);
    if (!event) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Acara tidak ditemukan' }));
    }

    if (event.status !== 'active') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Acara tidak sedang aktif menerima pesanan' }));
    }

    if ((event.bookedCount || 0) >= event.quota) {
      res.writeHead(409, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Kuota tiket untuk acara ini telah habis' }));
    }

    const ticketCode = generateTicketCode();
    const token = generateTicketSignature(ticketCode, event.id, data.customerEmail);

    const qrPayload = JSON.stringify({
      code: ticketCode,
      eventId: event.id,
      email: data.customerEmail,
      sig: token
    });

    const newTicket = db.createTicket({
      ticketCode,
      eventId: event.id,
      eventTitle: event.title,
      userId: req.user ? req.user.id : 'guest',
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      customerPhone: data.customerPhone,
      token,
      qrCodePayload: qrPayload
    });

    db.createAuditLog({
      userId: req.user ? req.user.id : 'guest',
      action: 'TICKET_ISSUED',
      resource: 'TICKET',
      resourceId: newTicket.id,
      status: 'SUCCESS',
      ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || '',
      details: `Tiket diterbitkan: ${ticketCode} untuk ${data.customerName}`
    });

    res.writeHead(201, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        message: 'Tiket berhasil diterbitkan',
        data: newTicket
      })
    );
  },

  async verify(req, res, body) {
    const rawPayload = body.payload;
    const notes = sanitizeString(body.notes || '', 255);
    const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';

    if (!rawPayload || typeof rawPayload !== 'string') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Payload scan QR code wajib diisi' }));
    }

    let code = '';
    let eventId = '';
    let email = '';
    let sig = '';

    // Parsing payload QR: format JSON terstruktur atau kode tiket langsung
    try {
      if (rawPayload.startsWith('{')) {
        const parsed = JSON.parse(rawPayload);
        code = parsed.code || parsed.ticketCode || '';
        eventId = parsed.eventId || '';
        email = parsed.email || '';
        sig = parsed.sig || parsed.signature || '';
      } else {
        code = rawPayload.trim();
      }
    } catch {
      code = rawPayload.trim();
    }

    const ticket = db.findTicketByCode(code);
    if (!ticket) {
      db.createAuditLog({
        userId: req.user.id,
        action: 'VERIFY_FAIL_NOT_FOUND',
        resource: 'TICKET',
        resourceId: code,
        status: 'FAILED',
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'] || '',
        details: `Kode tiket tidak ditemukan: ${code}`
      });

      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: false,
          verdict: 'NOT_FOUND',
          error: 'Tiket tidak terdaftar di dalam sistem'
        })
      );
    }

    // Validasi Anti-Tampering Kriptografi (jika payload QR menyertakan signature)
    if (sig) {
      const isValidSig = verifyTicketSignature(ticket.ticketCode, ticket.eventId, ticket.customerEmail, sig);
      if (!isValidSig) {
        db.createCheckIn({
          ticketId: ticket.id,
          ticketCode: ticket.ticketCode,
          eventId: ticket.eventId,
          scannedBy: req.user.id,
          scannerName: req.user.name,
          result: 'INVALID_TOKEN',
          ipAddress: clientIp,
          notes: 'Tanda tangan kriptografi QR rusak atau dipalsukan'
        });

        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            success: false,
            verdict: 'INVALID_TOKEN',
            error: 'Tanda tangan tiket tidak valid (indikasi manipulasi/pemalsuan token QR)'
          })
        );
      }
    }

    // Deteksi Double Check-in (Status sudah digunakan)
    if (ticket.status === 'used') {
      db.createCheckIn({
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: ticket.eventId,
        scannedBy: req.user.id,
        scannerName: req.user.name,
        result: 'ALREADY_USED',
        ipAddress: clientIp,
        notes: `Percobaan scan ulang pada tiket yang sudah terpakai (${ticket.usedAt})`
      });

      res.writeHead(409, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: false,
          verdict: 'ALREADY_USED',
          error: 'Tiket ini SUDAH PERNAH DIGUNAKAN sebelumnya (Double Check-in Terdeteksi)',
          ticketCode: ticket.ticketCode,
          usedAt: ticket.usedAt,
          usedByName: ticket.usedByName || 'Staf Pintu Masuk'
        })
      );
    }

    if (ticket.status === 'cancelled') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          success: false,
          verdict: 'CANCELLED',
          error: 'Tiket ini telah dibatalkan / ditarik'
        })
      );
    }

    // Tiket Sah: Eksekusi check-in atomik
    const now = new Date().toISOString();
    const updatedTicket = db.updateTicket(ticket.id, {
      status: 'used',
      usedAt: now,
      usedBy: req.user.id,
      usedByName: req.user.name
    });

    db.createCheckIn({
      ticketId: ticket.id,
      ticketCode: ticket.ticketCode,
      eventId: ticket.eventId,
      scannedBy: req.user.id,
      scannerName: req.user.name,
      result: 'SUCCESS',
      ipAddress: clientIp,
      notes: notes || 'Check-in berhasil di pintu masuk'
    });

    db.createAuditLog({
      userId: req.user.id,
      action: 'CHECKIN_SUCCESS',
      resource: 'TICKET',
      resourceId: ticket.id,
      status: 'SUCCESS',
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || '',
      details: `Tiket ${ticket.ticketCode} diverifikasi berhasil oleh ${req.user.name}`
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        verdict: 'SUCCESS',
        message: 'Tiket VALID! Selamat datang.',
        ticket: updatedTicket,
        scannedAt: now
      })
    );
  },

  async syncOffline(req, res, body) {
    const scans = Array.isArray(body.scans) ? body.scans : [];
    const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
    const results = [];

    for (const item of scans) {
      const { idempotencyKey, payload, scannedAt } = item;
      if (!idempotencyKey || !payload) {
        results.push({ idempotencyKey, status: 'INVALID', message: 'Payload tidak lengkap' });
        continue;
      }

      let code = '';
      try {
        if (payload.startsWith('{')) {
          const p = JSON.parse(payload);
          code = p.code || p.ticketCode || '';
        } else {
          code = payload.trim();
        }
      } catch {
        code = payload.trim();
      }

      const ticket = db.findTicketByCode(code);
      if (!ticket) {
        results.push({ idempotencyKey, status: 'NOT_FOUND', message: 'Tiket tidak ditemukan' });
        continue;
      }

      if (ticket.status === 'used') {
        results.push({
          idempotencyKey,
          status: 'DUPLICATE',
          message: `Sudah check-in sebelumnya pada ${ticket.usedAt}`
        });
        continue;
      }

      const timestamp = scannedAt || new Date().toISOString();
      db.updateTicket(ticket.id, {
        status: 'used',
        usedAt: timestamp,
        usedBy: req.user.id,
        usedByName: req.user.name
      });

      db.createCheckIn({
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: ticket.eventId,
        scannedAt: timestamp,
        scannedBy: req.user.id,
        scannerName: req.user.name,
        result: 'SUCCESS',
        ipAddress: clientIp,
        notes: `Offline sync [${idempotencyKey}]`
      });

      results.push({ idempotencyKey, status: 'SUCCESS', message: 'Sinkronisasi offline berhasil' });
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        syncedCount: results.filter(r => r.status === 'SUCCESS').length,
        results
      })
    );
  }
};
