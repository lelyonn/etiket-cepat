import { db } from '../db/database.js';
import { hashPassword, verifyPassword, createJwt } from '../utils/crypto.js';
import { sanitizeString, isValidEmail, isValidPassword } from '../utils/validator.js';

export const authController = {
  async register(req, res, body) {
    const name = sanitizeString(body.name, 100);
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password;

    if (!name || name.length < 2) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Nama minimal 2 karakter' }));
    }

    if (!isValidEmail(email)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Format email tidak valid' }));
    }

    if (!isValidPassword(password)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Password minimal 6 karakter' }));
    }

    const existing = db.findUserByEmail(email);
    if (existing) {
      res.writeHead(409, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Alamat email sudah terdaftar' }));
    }

    const { hash, salt } = hashPassword(password);
    const newUser = db.createUser({
      name,
      email,
      passwordHash: hash,
      salt,
      role: 'attendee'
    });

    const token = createJwt({ sub: newUser.id, role: newUser.role, email: newUser.email });

    db.createAuditLog({
      userId: newUser.id,
      action: 'USER_REGISTER',
      resource: 'USER',
      resourceId: newUser.id,
      status: 'SUCCESS',
      ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || '',
      details: `Pendaftaran berhasil untuk email: ${email}`
    });

    res.writeHead(201, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        message: 'Registrasi berhasil',
        token,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          createdAt: newUser.createdAt
        }
      })
    );
  },

  async login(req, res, body) {
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password;

    if (!isValidEmail(email) || !password) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Email dan kata sandi wajib diisi' }));
    }

    const user = db.findUserByEmail(email);
    if (!user) {
      // Gunakan waktu verifikasi konstan untuk mitigasi User Enumeration & Timing Attacks
      verifyPassword('dummy-pass', '0'.repeat(128), '0'.repeat(32));
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Email atau kata sandi tidak cocok' }));
    }

    const isMatch = verifyPassword(password, user.passwordHash, user.salt);
    if (!isMatch) {
      db.createAuditLog({
        userId: user.id,
        action: 'LOGIN_FAILED',
        resource: 'AUTH',
        resourceId: user.id,
        status: 'FAILED',
        ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'] || '',
        details: 'Gagal mencocokkan kata sandi'
      });

      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Email atau kata sandi tidak cocok' }));
    }

    const token = createJwt({ sub: user.id, role: user.role, email: user.email });

    db.createAuditLog({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      resource: 'AUTH',
      resourceId: user.id,
      status: 'SUCCESS',
      ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || '',
      details: `Login berhasil untuk peran: ${user.role}`
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        message: 'Login berhasil',
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt
        }
      })
    );
  },

  async me(req, res) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        user: req.user
      })
    );
  }
};
