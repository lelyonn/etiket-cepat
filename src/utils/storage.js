import { get, set, del } from 'idb-keyval';
import { INITIAL_MEDICINES, DEFAULT_PRINTER_SETTINGS, DEFAULT_FIELD_SCHEMA } from '../config/appConfig';

const STORAGE_KEYS = {
  MEDICINES: 'etiket_medicines',
  CALIBRATION: 'etiket_calibration',
  TEMPLATE: 'etiket_template',
  LOGBOOK: 'etiket_research_logbook',
  QUEUE_CHECKPOINT: 'etiket_queue_checkpoint',
  CUSTOM_PRESETS: 'etiket_custom_presets',
  SHARED_ROOM: 'etiket_shared_room'
};

/**
 * Mendapatkan daftar kalibrasi bawaan dari appConfig
 */
export function getDefaultCalibration() {
  const fields = {};
  DEFAULT_FIELD_SCHEMA.forEach(f => {
    fields[f.key] = { ...f.defaultPrint };
  });

  return {
    printer: { ...DEFAULT_PRINTER_SETTINGS },
    fields
  };
}

/**
 * Mengambil daftar master obat dari IndexedDB
 */
export async function getMedicines() {
  try {
    const data = await get(STORAGE_KEYS.MEDICINES);
    if (Array.isArray(data) && data.length > 0) {
      return data;
    }
    await set(STORAGE_KEYS.MEDICINES, INITIAL_MEDICINES);
    return INITIAL_MEDICINES;
  } catch (err) {
    console.error('Gagal membaca data obat dari IndexedDB:', err);
    return INITIAL_MEDICINES;
  }
}

/**
 * Menyimpan daftar master obat ke IndexedDB
 */
export async function saveMedicines(medicines) {
  try {
    await set(STORAGE_KEYS.MEDICINES, medicines);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan data obat:', err);
    throw err;
  }
}

/**
 * Mengambil kalibrasi posisi dan printer dari IndexedDB
 */
export async function getCalibration() {
  try {
    const calib = await get(STORAGE_KEYS.CALIBRATION);
    const defaultCalib = getDefaultCalibration();
    if (!calib || !calib.printer?.version || calib.printer.version < 2) {
      await set(STORAGE_KEYS.CALIBRATION, defaultCalib);
      return defaultCalib;
    }
    return {
      printer: { ...defaultCalib.printer, ...(calib.printer || {}) },
      fields: {
        ...defaultCalib.fields,
        ...(calib.fields || {})
      }
    };
  } catch (err) {
    console.error('Gagal membaca kalibrasi:', err);
    return getDefaultCalibration();
  }
}

/**
 * Menyimpan kalibrasi posisi dan printer ke IndexedDB
 */
export async function saveCalibration(calibration) {
  try {
    await set(STORAGE_KEYS.CALIBRATION, calibration);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan kalibrasi:', err);
    throw err;
  }
}

/**
 * Mengambil data template latar PNG (data URL base64)
 */
export async function getTemplate() {
  try {
    return await get(STORAGE_KEYS.TEMPLATE);
  } catch (err) {
    console.error('Gagal membaca template latar:', err);
    return null;
  }
}

/**
 * Menyimpan data template latar PNG
 */
export async function saveTemplate(dataUrl) {
  try {
    await set(STORAGE_KEYS.TEMPLATE, dataUrl);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan template:', err);
    throw err;
  }
}

/**
 * Menghapus data template latar PNG
 */
export async function removeTemplate() {
  try {
    await del(STORAGE_KEYS.TEMPLATE);
    return true;
  } catch (err) {
    console.error('Gagal menghapus template:', err);
    throw err;
  }
}

/**
 * Mengambil seluruh logbook penelitian dari IndexedDB
 */
export async function getResearchLogbook() {
  try {
    const data = await get(STORAGE_KEYS.LOGBOOK);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Gagal membaca logbook riset:', err);
    return [];
  }
}

/**
 * Menambahkan catatan etiket yang berhasil dicetak ke logbook riset
 */
export async function appendResearchLogbook(entries) {
  try {
    const current = await getResearchLogbook();
    const newItems = Array.isArray(entries) ? entries : [entries];
    const updated = [...newItems, ...current].slice(0, 500);
    await set(STORAGE_KEYS.LOGBOOK, updated);
    return updated;
  } catch (err) {
    console.error('Gagal menyimpan logbook riset:', err);
    return [];
  }
}

/**
 * Membersihkan logbook penelitian
 */
export async function clearResearchLogbook() {
  try {
    await del(STORAGE_KEYS.LOGBOOK);
    return true;
  } catch (err) {
    console.error('Gagal membersihkan logbook:', err);
    return false;
  }
}

/**
 * Menyimpan checkpoint antrean cetak agar tidak hilang saat browser refresh / ganti kertas
 */
export async function saveQueueCheckpoint(queue) {
  try {
    await set(STORAGE_KEYS.QUEUE_CHECKPOINT, queue);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan checkpoint antrean:', err);
    return false;
  }
}

/**
 * Mengambil checkpoint antrean cetak tersimpan
 */
export async function getQueueCheckpoint() {
  try {
    const data = await get(STORAGE_KEYS.QUEUE_CHECKPOINT);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Gagal membaca checkpoint antrean:', err);
    return [];
  }
}

/**
 * Membersihkan checkpoint antrean cetak
 */
export async function clearQueueCheckpoint() {
  try {
    await del(STORAGE_KEYS.QUEUE_CHECKPOINT);
    return true;
  } catch (err) {
    console.error('Gagal membersihkan checkpoint antrean:', err);
    return false;
  }
}

/**
 * Mengambil Custom Preset Obat Riset Kiara (bisa diedit langsung dari UI)
 */
export async function getCustomPresets() {
  try {
    const data = await get(STORAGE_KEYS.CUSTOM_PRESETS);
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.error('Gagal membaca custom presets:', err);
    return null;
  }
}

/**
 * Menyimpan Custom Preset Obat Riset Kiara
 */
export async function saveCustomPresets(presets) {
  try {
    await set(STORAGE_KEYS.CUSTOM_PRESETS, presets);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan custom presets:', err);
    return false;
  }
}

/**
 * Mengambil Kode Ruang Riset Bersama (Shared Room)
 */
export async function getSharedRoom() {
  try {
    return (await get(STORAGE_KEYS.SHARED_ROOM)) || '';
  } catch {
    return '';
  }
}

/**
 * Menyimpan Kode Ruang Riset Bersama (Shared Room)
 */
export async function saveSharedRoom(room) {
  try {
    await set(STORAGE_KEYS.SHARED_ROOM, String(room || '').trim().toUpperCase());
    return true;
  } catch {
    return false;
  }
}

/**
 * Backup seluruh data ke JSON siap unduh
 */
export async function exportAllData() {
  const medicines = await getMedicines();
  const calibration = await getCalibration();
  const template = await getTemplate();
  const logbook = await getResearchLogbook();
  const customPresets = await getCustomPresets();
  const sharedRoom = await getSharedRoom();

  const backupPayload = {
    appName: 'EtiketCepat',
    version: '1.2.0',
    exportTimestamp: new Date().toISOString(),
    medicines,
    calibration,
    template,
    logbook,
    customPresets,
    sharedRoom
  };

  const jsonString = JSON.stringify(backupPayload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const downloadUrl = URL.createObjectURL(blob);
  
  const dateStr = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = `EtiketCepat_Backup_${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(downloadUrl);
  }, 1000);

  return { success: true, count: medicines.length };
}

/**
 * Memulihkan seluruh data dari file backup JSON
 */
export async function importAllData(jsonStringOrObject) {
  let data = jsonStringOrObject;
  if (typeof jsonStringOrObject === 'string') {
    try {
      data = JSON.parse(jsonStringOrObject);
    } catch {
      throw new Error('Format JSON tidak valid.');
    }
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Data backup tidak valid.');
  }

  if (Array.isArray(data.medicines)) {
    await saveMedicines(data.medicines);
  }

  if (data.calibration && typeof data.calibration === 'object') {
    await saveCalibration(data.calibration);
  }

  if (data.template !== undefined) {
    if (data.template) {
      await saveTemplate(data.template);
    } else {
      await removeTemplate();
    }
  }

  if (Array.isArray(data.logbook)) {
    await set(STORAGE_KEYS.LOGBOOK, data.logbook);
  }

  if (Array.isArray(data.customPresets)) {
    await saveCustomPresets(data.customPresets);
  }

  if (data.sharedRoom) {
    await saveSharedRoom(data.sharedRoom);
  }

  return {
    success: true,
    medicineCount: Array.isArray(data.medicines) ? data.medicines.length : 0,
    hasCalibration: !!data.calibration,
    hasTemplate: !!data.template
  };
}

/**
 * Encode data ruang (medicines, presets, room) ke string URL-safe Base64 (UTF-8)
 * agar bisa dibagikan langsung lewat link/WhatsApp tanpa perlu server atau Cloudflare D1.
 */
export function encodeRoomSyncCode(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decode string/URL sinkronisasi dari teman menjadi objek { room, medicines, presets }
 */
export function decodeRoomSyncCode(rawInput) {
  let token = String(rawInput || '').trim();
  if (!token) {
    throw new Error('Kode atau link sinkronisasi kosong.');
  }

  // Jika user menempelkan URL lengkap (mis. https://.../ ?sync=...)
  if (token.includes('sync=')) {
    try {
      const url = new URL(token.startsWith('http') ? token : `https://dummy.local/${token.replace(/^\?/, '')}`);
      const param = url.searchParams.get('sync');
      if (param) token = param;
    } catch {
      const match = token.match(/[?&]sync=([^&\s]+)/);
      if (match) token = decodeURIComponent(match[1]);
    }
  }

  let base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);

  if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.medicines) && !Array.isArray(parsed.presets))) {
    throw new Error('Format kode sinkronisasi tidak valid.');
  }
  return parsed;
}
