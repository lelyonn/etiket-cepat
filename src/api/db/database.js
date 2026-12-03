import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, generateTicketSignature, generateUuid } from '../utils/crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../../data');
const DB_FILE = path.join(DATA_DIR, 'webetiket.json');

class Database {
  constructor() {
    this.data = {
      users: [],
      events: [],
      tickets: [],
      checkins: [],
      audit_logs: [],
      shared_rooms: {}
    };
    this.isLoaded = false;
    this.init();
  }

  init() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
        this.isLoaded = true;
      } else {
        this.seedInitialData();
        this.persistSync();
        this.isLoaded = true;
      }
    } catch (err) {
      console.error('[DB] Gagal membaca basis data, inisialisasi ulang memori:', err);
      this.seedInitialData();
      this.persistSync();
      this.isLoaded = true;
    }
  }

  seedInitialData() {
    const adminPass = hashPassword('AdminWebEtiket2026!');
    const orgPass = hashPassword('Organizer2026!');
    const scanPass = hashPassword('Scanner2026!');
    const attendeePass = hashPassword('User123456!');

    const now = new Date().toISOString();

    const adminUser = {
      id: 'usr-admin-1',
      name: 'System Administrator',
      email: 'admin@webetiket.local',
      passwordHash: adminPass.hash,
      salt: adminPass.salt,
      role: 'admin',
      createdAt: now,
      updatedAt: now
    };

    const orgUser = {
      id: 'usr-org-1',
      name: 'Kiara Event Organizer',
      email: 'organizer@webetiket.local',
      passwordHash: orgPass.hash,
      salt: orgPass.salt,
      role: 'organizer',
      createdAt: now,
      updatedAt: now
    };

    const scannerUser = {
      id: 'usr-scan-1',
      name: 'Gate Scanner Staff',
      email: 'scanner@webetiket.local',
      passwordHash: scanPass.hash,
      salt: scanPass.salt,
      role: 'scanner',
      createdAt: now,
      updatedAt: now
    };

    const attendeeUser = {
      id: 'usr-att-1',
      name: 'Leonard Jonathan',
      email: 'leonard@example.com',
      passwordHash: attendeePass.hash,
      salt: attendeePass.salt,
      role: 'attendee',
      createdAt: now,
      updatedAt: now
    };

    const event1 = {
      id: 'evt-konser-akustik-2026',
      title: 'Konser Musik Akustik Kiara 2026',
      description: 'Malam pertunjukan musik akustik langsung dengan tata panggung audio modern.',
      date: '2026-12-15T19:00:00.000Z',
      location: 'Grand Hall Kiara Surakarta',
      price: 75000,
      quota: 300,
      bookedCount: 1,
      status: 'active',
      organizerId: orgUser.id,
      createdAt: now,
      updatedAt: now
    };

    const event2 = {
      id: 'evt-cloud-security-2026',
      title: 'Seminar Nasional Cloud Security & DevOps 2026',
      description: 'Bedah arsitektur keamanan cloud terdistribusi, zero trust, dan audit kepatuhan DevSecOps.',
      date: '2026-12-20T09:00:00.000Z',
      location: 'Auditorium TI UNS Surakarta',
      price: 50000,
      quota: 200,
      bookedCount: 1,
      status: 'active',
      organizerId: orgUser.id,
      createdAt: now,
      updatedAt: now
    };

    const ticketCode1 = 'ETK-2612-A1B2-C3D4';
    const sig1 = generateTicketSignature(ticketCode1, event1.id, attendeeUser.email);
    const qrPayload1 = JSON.stringify({
      code: ticketCode1,
      eventId: event1.id,
      email: attendeeUser.email,
      sig: sig1
    });

    const ticket1 = {
      id: 'tkt-demo-1',
      ticketCode: ticketCode1,
      eventId: event1.id,
      eventTitle: event1.title,
      userId: attendeeUser.id,
      customerName: attendeeUser.name,
      customerEmail: attendeeUser.email,
      customerPhone: '081234567890',
      token: sig1,
      qrCodePayload: qrPayload1,
      status: 'valid',
      usedAt: null,
      usedBy: null,
      usedByName: null,
      createdAt: now,
      updatedAt: now
    };

    this.data = {
      users: [adminUser, orgUser, scannerUser, attendeeUser],
      events: [event1, event2],
      tickets: [ticket1],
      checkins: [],
      audit_logs: [
        {
          id: generateUuid(),
          userId: 'system',
          action: 'SYSTEM_INIT',
          resource: 'DATABASE',
          resourceId: null,
          status: 'SUCCESS',
          ipAddress: '127.0.0.1',
          userAgent: 'System Seed Initializer',
          details: 'Inisialisasi basis data WebEtiket dengan data bawaan selesai.',
          createdAt: now
        }
      ]
    };
  }

  persistSync() {
    this.schedulePersist();
  }

  schedulePersist() {
    if (this._persistTimer) return;
    this._persistTimer = setTimeout(() => {
      this._persistTimer = null;
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
      } catch (err) {
        // Abaikan atau log galat jika ada temporary file lock
      }
    }, 100);
  }

  flush() {
    if (this._persistTimer) {
      clearTimeout(this._persistTimer);
      this._persistTimer = null;
    }
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch {
      // safe fallback
    }
  }

  // --- Users ---
  findUserById(id) {
    return this.data.users.find(u => u.id === id) || null;
  }

  findUserByEmail(email) {
    const normalized = (email || '').toLowerCase().trim();
    return this.data.users.find(u => u.email.toLowerCase() === normalized) || null;
  }

  createUser(userData) {
    const now = new Date().toISOString();
    const newUser = {
      id: generateUuid(),
      ...userData,
      createdAt: now,
      updatedAt: now
    };
    this.data.users.push(newUser);
    this.persistSync();
    return newUser;
  }

  // --- Events ---
  getEvents(filter = {}) {
    let result = [...this.data.events];
    if (filter.status && filter.status !== 'all') {
      result = result.filter(e => e.status === filter.status);
    }
    if (filter.search) {
      const q = filter.search.toLowerCase();
      result = result.filter(e => e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q));
    }
    return result;
  }

  findEventById(id) {
    return this.data.events.find(e => e.id === id) || null;
  }

  createEvent(eventData) {
    const now = new Date().toISOString();
    const newEvent = {
      id: generateUuid(),
      ...eventData,
      bookedCount: 0,
      status: eventData.status || 'active',
      createdAt: now,
      updatedAt: now
    };
    this.data.events.push(newEvent);
    this.persistSync();
    return newEvent;
  }

  updateEvent(id, updates) {
    const idx = this.data.events.findIndex(e => e.id === id);
    if (idx === -1) return null;
    this.data.events[idx] = {
      ...this.data.events[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.persistSync();
    return this.data.events[idx];
  }

  // --- Tickets ---
  getTickets(filter = {}) {
    let result = [...this.data.tickets];
    if (filter.userId) {
      result = result.filter(t => t.userId === filter.userId);
    }
    if (filter.eventId) {
      result = result.filter(t => t.eventId === filter.eventId);
    }
    if (filter.status) {
      result = result.filter(t => t.status === filter.status);
    }
    return result;
  }

  findTicketById(id) {
    return this.data.tickets.find(t => t.id === id) || null;
  }

  findTicketByCode(ticketCode) {
    return this.data.tickets.find(t => t.ticketCode === ticketCode) || null;
  }

  createTicket(ticketData) {
    const now = new Date().toISOString();
    const newTicket = {
      id: generateUuid(),
      ...ticketData,
      status: 'valid',
      usedAt: null,
      usedBy: null,
      usedByName: null,
      createdAt: now,
      updatedAt: now
    };
    this.data.tickets.push(newTicket);

    // Update bookedCount pada event terkait
    const event = this.findEventById(newTicket.eventId);
    if (event) {
      event.bookedCount = (event.bookedCount || 0) + 1;
    }

    this.persistSync();
    return newTicket;
  }

  updateTicket(id, updates) {
    const idx = this.data.tickets.findIndex(t => t.id === id);
    if (idx === -1) return null;
    this.data.tickets[idx] = {
      ...this.data.tickets[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.persistSync();
    return this.data.tickets[idx];
  }

  // --- Check-ins ---
  createCheckIn(checkInData) {
    const now = new Date().toISOString();
    const newCheckIn = {
      id: generateUuid(),
      ...checkInData,
      scannedAt: checkInData.scannedAt || now
    };
    this.data.checkins.push(newCheckIn);
    this.persistSync();
    return newCheckIn;
  }

  getCheckIns(filter = {}) {
    let result = [...this.data.checkins];
    if (filter.eventId) {
      result = result.filter(c => c.eventId === filter.eventId);
    }
    return result;
  }

  // --- Audit Logs ---
  createAuditLog(logData) {
    const now = new Date().toISOString();
    const newLog = {
      id: generateUuid(),
      ...logData,
      createdAt: now
    };
    this.data.audit_logs.push(newLog);
    // Pertahankan maksimal 1000 entri log terbaru
    if (this.data.audit_logs.length > 1000) {
      this.data.audit_logs = this.data.audit_logs.slice(-1000);
    }
    this.persistSync();
    return newLog;
  }

  getAuditLogs(limit = 50) {
    return [...this.data.audit_logs].reverse().slice(0, limit);
  }

  // --- Shared Research Rooms ---
  getSharedRoom(room) {
    if (!this.data.shared_rooms) return null;
    return this.data.shared_rooms[room] || null;
  }

  saveSharedRoom(room, data) {
    if (!this.data.shared_rooms) {
      this.data.shared_rooms = {};
    }
    const record = {
      data,
      updatedAt: new Date().toISOString()
    };
    this.data.shared_rooms[room] = record;
    this.persistSync();
    return record;
  }
}

export const db = new Database();
