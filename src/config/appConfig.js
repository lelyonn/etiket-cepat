/**
 * Konfigurasi Terpusat dan Skema Fleksibel EtiketCepat
 * Setiap komponen antarmuka formulir dan mesin render Canvas membaca konfigurasi ini secara dinamis.
 */

export const DEFAULT_HEADER_CONFIG = {
  instansi: '',
  tampilkanPasien: true,
  tampilkanTanggal: true,
  tampilkanNoResep: false
};

export const DEFAULT_FIELD_SCHEMA = [
  {
    key: 'namaObat',
    label: 'Nama Obat & Dosis',
    type: 'text',
    placeholder: 'Contoh: Paracetamol 500mg',
    required: true,
    quickOptions: [
      'Paracetamol 500mg',
      'Amoxicillin 500mg',
      'Cetirizine 10mg',
      'Ibuprofen 400mg',
      'Antasida DOEN',
      'Metformin 500mg',
      'Amlodipine 5mg'
    ],
    defaultPrint: {
      x: 20,
      y: 26,
      fontSize: 28,
      fontWeight: 'bold',
      maxWidth: 600,
      align: 'left',
      prefix: ''
    }
  },
  {
    key: 'jenisSediaan',
    label: 'Jenis Sediaan',
    type: 'text',
    placeholder: 'Contoh: Tablet',
    required: false,
    quickOptions: [
      'Tablet',
      'Kaplet',
      'Kapsul',
      'Sirup',
      'Salep',
      'Tetes Mata',
      'Puyer'
    ],
    defaultPrint: {
      x: 20,
      y: 66,
      fontSize: 18,
      fontWeight: 'normal',
      maxWidth: 600,
      align: 'left',
      prefix: 'Sediaan: '
    }
  },
  {
    key: 'aturanPakai',
    label: 'Aturan Pakai',
    type: 'text',
    placeholder: 'Contoh: 3 x 1 Sehari',
    required: true,
    quickOptions: [
      '3 x 1 Sehari',
      '2 x 1 Sehari',
      '1 x 1 Sehari',
      '4 x 1 Sehari',
      '3 x 1 Sendok Teh',
      '1 x 1 Malam Hari'
    ],
    defaultPrint: {
      x: 20,
      y: 108,
      fontSize: 36,
      fontWeight: 'bold',
      maxWidth: 600,
      align: 'left',
      prefix: ''
    }
  },
  {
    key: 'waktuMinum',
    label: 'Waktu Minum',
    type: 'text',
    placeholder: 'Contoh: Sesudah Makan',
    required: false,
    quickOptions: [
      'Sesudah Makan',
      'Sebelum Makan',
      'Bersama Makan',
      'Sebelum Tidur',
      'Pagi Hari',
      'Tiap 8 Jam'
    ],
    defaultPrint: {
      x: 20,
      y: 164,
      fontSize: 22,
      fontWeight: 'bold',
      maxWidth: 600,
      align: 'left',
      prefix: 'Waktu: '
    }
  },
  {
    key: 'catatan',
    label: 'Catatan / Peringatan',
    type: 'text',
    placeholder: 'Contoh: Habiskan / Bila demam',
    required: false,
    quickOptions: [
      'Habiskan (Antibiotik)',
      'Bila demam atau nyeri',
      'Kocok dahulu',
      'Dapat menyebabkan kantuk',
      'Simpan di tempat sejuk'
    ],
    defaultPrint: {
      x: 20,
      y: 206,
      fontSize: 18,
      fontWeight: 'normal',
      maxWidth: 600,
      align: 'left',
      prefix: 'Ket: '
    }
  }
];

export const DEFAULT_PRINTER_SETTINGS = {
  version: 2,
  orientasi: 'landscape',
  lebarCanvas: 640, // Panjang stiker landscape (~80 mm @ 203 DPI)
  tinggiCanvas: 384, // Lebar fisik roll thermal 48 mm (384 dot @ 203 DPI)
  autoHeightMulti: true, // Otomatis menyesuaikan panjang label jika ada 2+ obat
  headerFontSize: 18, // Ukuran font sub-header Pasien & Tanggal
  multiTitleFontSize: 20, // Ukuran font nama obat pada mode multi-obat
  multiAturanFontSize: 18, // Ukuran font aturan pakai pada mode multi-obat
  multiNoteFontSize: 15, // Ukuran font catatan pada mode multi-obat
  multiItemSpacing: 5, // Jarak vertikal antar-obat pada mode multi-obat
  thresholdMonokrom: 140,
  feedLinesAkhir: 40,
  bleServiceUuid: '0000ff00-0000-1000-8000-00805f9b34fb',
  bleWriteCharUuid: '0000ff02-0000-1000-8000-00805f9b34fb',
  bleChunkSize: 64,
  bleChunkDelayMs: 10,
  serialBaudRate: 9600
};

export const INITIAL_MEDICINES = [
  {
    id: 'med-1',
    namaObat: 'Paracetamol 500mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Bila demam atau nyeri'
  },
  {
    id: 'med-2',
    namaObat: 'Amoxicillin 500mg',
    jenisSediaan: 'Kaplet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Antibiotik - Wajib dihabiskan'
  },
  {
    id: 'med-3',
    namaObat: 'Cetirizine 10mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '1 x 1 Sehari',
    waktuMinum: 'Sebelum Tidur',
    catatan: 'Dapat menyebabkan kantuk'
  },
  {
    id: 'med-4',
    namaObat: 'Ibuprofen 400mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Minum bersama segelas air'
  },
  {
    id: 'med-5',
    namaObat: 'Antasida DOEN',
    jenisSediaan: 'Tablet Kunyah',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sebelum Makan',
    catatan: 'Dikunyah halus 1 jam sebelum makan'
  },
  {
    id: 'med-6',
    namaObat: 'Metformin 500mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '2 x 1 Sehari',
    waktuMinum: 'Bersama Makan',
    catatan: 'Jangan menghentikan pengobatan sendiri'
  },
  {
    id: 'med-7',
    namaObat: 'Amlodipine 5mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '1 x 1 Sehari',
    waktuMinum: 'Pagi Hari',
    catatan: 'Kontrol tekanan darah teratur'
  },
  {
    id: 'med-8',
    namaObat: 'Salbutamol 2mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Jika terasa sesak nafas'
  },
  {
    id: 'med-9',
    namaObat: 'Dexamethasone 0.5mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Minum teratur sesuai anjuran'
  },
  {
    id: 'med-10',
    namaObat: 'Captopril 25mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '2 x 1 Sehari',
    waktuMinum: 'Sebelum Makan',
    catatan: '1 jam sebelum makan pada perut kosong'
  }
];
