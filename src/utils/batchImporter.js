import * as XLSX from 'xlsx';

/**
 * Normalisasi nama header agar toleran terhadap variasi penulisan kolom spreadsheet riset.
 */
function normalizeHeaderName(header) {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Kamus sinonim kolom penelitian medis agar fleksibel membaca format Excel Kiara
 */
const COLUMN_ALIASES = {
  namaPasien: ['namapasien', 'nama', 'pasien', 'namasubjek', 'subjek', 'patientname', 'subject'],
  noResep: ['noresep', 'resep', 'norm', 'rekammedis', 'idsubjek', 'subjekid', 'nosubjek', 'id', 'nopeserta'],
  tanggal: ['tanggal', 'tgl', 'date', 'tglkunjungan'],
  namaObat: ['namaobat', 'obat', 'drug', 'drugname', 'regimen', 'namaobatdosis', 'intervensi', 'namaitem'],
  jenisSediaan: ['jenissediaan', 'sediaan', 'bentuk', 'form', 'dosageform'],
  aturanPakai: ['aturanpakai', 'aturan', 'signa', 'frekuensi', 'dosis', 'usage'],
  waktuMinum: ['waktuminum', 'waktu', 'timing', 'petunjukwaktu'],
  catatan: ['catatan', 'keterangan', 'ket', 'note', 'notes', 'peringatan', 'kelompok', 'grup'],
  copies: ['copies', 'jumlah', 'qty', 'salinan', 'jumlahcetak']
};

/**
 * Membaca berkas biner .xlsx / .xls maupun teks .csv dari input file browser.
 * @param {File} file - Berkas dari input type="file" atau drag-and-drop.
 * @returns {Promise<Array<Object>>} Raw baris data JSON.
 */
export async function parseSpreadsheetFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas spreadsheet tidak memiliki sheet aktif.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });

  if (!rawRows || rawRows.length === 0) {
    throw new Error('Sheet kosong atau tidak memiliki baris data yang valid.');
  }

  return rawRows;
}

/**
 * Memetakan baris spreadsheet ke struktur antrean etiket (queue).
 * @param {Array<Object>} rawRows - Data mentah hasil parse.
 * @param {Object} options - Pengaturan tambahan { instansi, defaultDate, groupByPatient }.
 * @returns {Array<Object>} Antrean etiket siap dimasukkan ke setQueue().
 */
export function mapRowsToQueue(rawRows, options = {}) {
  const {
    instansi = 'INSTALASI FARMASI',
    defaultDate = new Date().toLocaleDateString('id-ID'),
    groupByPatient = false
  } = options;

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return [];
  }

  // 1. Identifikasi pemetaan kolom berdasarkan baris pertama
  const sample = rawRows[0];
  const keyMap = {};

  Object.keys(sample).forEach((colHeader) => {
    const cleanCol = normalizeHeaderName(colHeader);
    for (const [targetKey, aliases] of Object.entries(COLUMN_ALIASES)) {
      if (aliases.includes(cleanCol)) {
        keyMap[colHeader] = targetKey;
        break;
      }
    }
  });

  // 2. Normalisasi setiap baris ke schema seragam
  const normalizedRows = rawRows.map((row) => {
    const norm = {
      namaPasien: '',
      noResep: '',
      tanggal: defaultDate,
      namaObat: '',
      jenisSediaan: '',
      aturanPakai: '',
      waktuMinum: '',
      catatan: '',
      copies: 1
    };

    Object.entries(row).forEach(([colHeader, val]) => {
      const mappedKey = keyMap[colHeader];
      if (mappedKey) {
        norm[mappedKey] = String(val).trim();
      }
    });

    norm.copies = Math.max(1, parseInt(norm.copies, 10) || 1);
    return norm;
  }).filter((r) => r.namaObat !== '');

  if (normalizedRows.length === 0) {
    throw new Error('Tidak ditemukan baris dengan kolom "Nama Obat" yang terisi.');
  }

  // 3. Mode Penggabungan Multi-Obat per Pasien jika dipilih
  if (groupByPatient) {
    const patientMap = new Map();

    normalizedRows.forEach((row, idx) => {
      const groupKey = (row.noResep || row.namaPasien || `row-${idx}`).toLowerCase();
      if (!patientMap.has(groupKey)) {
        patientMap.set(groupKey, {
          header: {
            instansi,
            namaPasien: row.namaPasien,
            noResep: row.noResep,
            tanggal: row.tanggal || defaultDate
          },
          medicines: [],
          copies: row.copies
        });
      }

      patientMap.get(groupKey).medicines.push({
        namaObat: row.namaObat,
        jenisSediaan: row.jenisSediaan,
        aturanPakai: row.aturanPakai,
        waktuMinum: row.waktuMinum,
        catatan: row.catatan
      });
    });

    return Array.from(patientMap.values()).map((item, idx) => ({
      id: `batch-${Date.now()}-${idx}`,
      status: 'pending',
      data: {
        header: item.header,
        medicines: item.medicines
      },
      copies: item.copies,
      createdAt: new Date().toISOString(),
      source: 'batch_import'
    }));
  }

  // 4. Mode Standar: 1 Baris Spreadsheet = 1 Stiker Etiket
  return normalizedRows.map((row, idx) => ({
    id: `batch-${Date.now()}-${idx}`,
    status: 'pending',
    data: {
      header: {
        instansi,
        namaPasien: row.namaPasien,
        noResep: row.noResep,
        tanggal: row.tanggal || defaultDate
      },
      medicines: [
        {
          namaObat: row.namaObat,
          jenisSediaan: row.jenisSediaan,
          aturanPakai: row.aturanPakai,
          waktuMinum: row.waktuMinum,
          catatan: row.catatan
        }
      ]
    },
    copies: row.copies,
    createdAt: new Date().toISOString(),
    source: 'batch_import'
  }));
}
