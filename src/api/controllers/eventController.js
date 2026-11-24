import { db } from '../db/database.js';
import { validateEventInput } from '../utils/validator.js';

export const eventController = {
  async list(req, res, query) {
    const events = db.getEvents({
      status: query.get('status') || undefined,
      search: query.get('search') || undefined
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        data: events
      })
    );
  },

  async getById(req, res, id) {
    const event = db.findEventById(id);
    if (!event) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Acara tidak ditemukan' }));
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        data: event
      })
    );
  },

  async create(req, res, body) {
    const { isValid, errors, data } = validateEventInput(body);
    if (!isValid) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: errors.join(', ') }));
    }

    const newEvent = db.createEvent({
      ...data,
      organizerId: req.user.id
    });

    db.createAuditLog({
      userId: req.user.id,
      action: 'EVENT_CREATED',
      resource: 'EVENT',
      resourceId: newEvent.id,
      status: 'SUCCESS',
      ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || '',
      details: `Acara dibuat: ${newEvent.title}`
    });

    res.writeHead(201, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        message: 'Acara berhasil dibuat',
        data: newEvent
      })
    );
  }
};
