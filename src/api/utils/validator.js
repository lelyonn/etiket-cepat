/**
 * Sanitasi dan Validasi Input untuk perlindungan Injection & XSS (OWASP Top 10)
 */

export function sanitizeString(val, maxLength = 255) {
  if (typeof val !== 'string') return '';
  return val
    .trim()
    .replace(/[<>]/g, '') // Netralkan tag HTML
    .slice(0, maxLength);
}

export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return re.test(email) && email.length <= 255;
}

export function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 6 && password.length <= 128;
}

export function isValidRole(role) {
  const ALLOWED_ROLES = ['admin', 'organizer', 'scanner', 'attendee'];
  return ALLOWED_ROLES.includes(role);
}

export function validateEventInput(body) {
  const errors = [];
  const title = sanitizeString(body.title, 200);
  const description = sanitizeString(body.description || '', 1000);
  const location = sanitizeString(body.location, 255);
  const date = body.date;
  const price = Number(body.price);
  const quota = parseInt(body.quota, 10);

  if (!title || title.length < 3) errors.push('Judul acara minimal 3 karakter');
  if (!location || location.length < 3) errors.push('Lokasi acara wajib diisi');
  if (!date || isNaN(Date.parse(date))) errors.push('Format tanggal tidak valid');
  if (isNaN(price) || price < 0) errors.push('Harga tidak valid');
  if (isNaN(quota) || quota < 1) errors.push('Kuota tiket minimal 1');

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      title,
      description,
      location,
      date: new Date(date).toISOString(),
      price,
      quota
    }
  };
}

export function validateTicketInput(body) {
  const errors = [];
  const eventId = sanitizeString(body.eventId, 100);
  const customerName = sanitizeString(body.customerName, 100);
  const customerEmail = (body.customerEmail || '').trim().toLowerCase();
  const customerPhone = sanitizeString(body.customerPhone || '', 30);

  if (!eventId) errors.push('ID Acara wajib diisi');
  if (!customerName || customerName.length < 2) errors.push('Nama pemesan minimal 2 karakter');
  if (!isValidEmail(customerEmail)) errors.push('Format email pemesan tidak valid');

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      eventId,
      customerName,
      customerEmail,
      customerPhone
    }
  };
}
