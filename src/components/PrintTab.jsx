import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Bluetooth,
  Cable,
  Download,
  RotateCcw,
  Eye,
  CheckCircle2,
  AlertCircle,
  FileText,
  User,
  Calendar,
  Layers,
  Edit3,
  FileSpreadsheet,
  BookOpen,
  Pause,
  Play,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Sparkles,
  RefreshCw,
  Sliders,
  Users,
  BookmarkPlus,
  X
} from 'lucide-react';
import { renderLabel, canvasToMonochromeBitmap, rotateCanvasForThermalPrint, renderBatchStripPng } from '../utils/labelRenderer';
import {
  buildEscPosRasterPayload,
  openBleSession,
  sendRasterToCharacteristic,
  closeBleSession,
  printViaSerial,
  sleep
} from '../services/t02Printer';
import {
  appendResearchLogbook,
  saveQueueCheckpoint,
  getQueueCheckpoint,
  clearQueueCheckpoint,
  getCustomPresets,
  saveCustomPresets,
  getSharedRoom
} from '../utils/storage';
import BatchPatientModal from './BatchPatientModal';
import ResearchLogbookModal from './ResearchLogbookModal';
import ManagePresetsModal from './ManagePresetsModal';
import SharedRoomModal from './SharedRoomModal';

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

function getTodayFormatted() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${now.getFullYear()}`;
}

function parseDateParts(dateStr) {
  const now = new Date();
  const fallback = {
    day: now.getDate(),
    month: now.getMonth() + 1,
    year: now.getFullYear()
  };
  if (!dateStr || typeof dateStr !== 'string') return fallback;
  const parts = dateStr.trim().split(/[/-]/).map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return fallback;
  const [day, month, year] = parts;
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return fallback;
  }
  return { day, month, year };
}

function formatDateParts(day, month, year) {
  const maxDay = new Date(year, month, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), maxDay);
  return `${String(safeDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

// Preset bawaan default jika pengguna belum menyesuaikan
const DEFAULT_RESEARCH_PRESETS = [
  {
    label: 'Paracetamol 500mg',
    namaObat: 'Paracetamol 500mg',
    jenisSediaan: 'Kaplet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Bila demam / nyeri'
  },
  {
    label: 'Amoxicillin 500mg',
    namaObat: 'Amoxicillin 500mg',
    jenisSediaan: 'Kapsul',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Habiskan (Antibiotik)'
  },
  {
    label: 'Metformin 500mg',
    namaObat: 'Metformin 500mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '2 x 1 Sehari',
    waktuMinum: 'Bersama Makan',
    catatan: 'Riset Terapi Oral'
  },
  {
    label: 'Amlodipine 5mg',
    namaObat: 'Amlodipine 5mg',
    jenisSediaan: 'Tablet',
    aturanPakai: '1 x 1 Pagi',
    waktuMinum: 'Sesudah Makan',
    catatan: 'Kontrol Tekanan Darah'
  },
  {
    label: 'Salep Gentamicin',
    namaObat: 'Gentamicin Salep Kulit 0.1%',
    jenisSediaan: 'Salep',
    aturanPakai: '2 x 1 Sehari',
    waktuMinum: 'Oleskan tipis',
    catatan: 'Obat Luar - Bersihkan luka dahulu'
  },
  {
    label: 'Tetes Mata Cendo',
    namaObat: 'Cendo Cenchol Tetes Mata',
    jenisSediaan: 'Tetes Mata',
    aturanPakai: '3 x 1 Tetes',
    waktuMinum: 'Teteskan pada mata kanan/kiri',
    catatan: 'Obat Luar - Jangan ditelan'
  }
];

const PATIENT_PREFIXES = ['An.', 'Tn.', 'Ny.'];

const getActivePatientPrefix = (name) => {
  const trimmed = String(name || '').trimStart();
  return PATIENT_PREFIXES.find((p) => trimmed.startsWith(`${p} `) || trimmed === p) || '';
};

const togglePatientPrefix = (currentName, prefix) => {
  const trimmedStart = String(currentName || '').trimStart();
  const active = getActivePatientPrefix(trimmedStart);
  const withoutPrefix = active ? trimmedStart.slice(active.length).trimStart() : trimmedStart;

  if (active === prefix) {
    return withoutPrefix;
  }
  return withoutPrefix ? `${prefix} ${withoutPrefix}` : `${prefix} `;
};

export default function PrintTab({
  fieldSchema,
  calibration,
  medicines,
  templateImage,
  queue,
  setQueue,
  onRefreshAll
}) {
  // Informasi Header Stiker (Pasien & Standar Obat Dalam/Luar)
  const [headerData, setHeaderData] = useState({
    instansi: '',
    namaPasien: '',
    noResep: '',
    tanggal: getTodayFormatted(),
    tipeEtiket: 'dalam' // 'dalam' = Etiket Putih | 'luar' = Inverted Black Banner
  });

  const [labelMedicines, setLabelMedicines] = useState([]);

  const [currentDrugForm, setCurrentDrugForm] = useState(() => {
    const initial = {};
    fieldSchema.forEach((f) => {
      initial[f.key] = '';
    });
    return initial;
  });

  const [editingIndex, setEditingIndex] = useState(-1);
  const [editingQueueId, setEditingQueueId] = useState(null);

  // Autocomplete pencarian
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  // Mode pratinjau & collapsible mobile
  const [isMonochromePreview, setIsMonochromePreview] = useState(true);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Preset obat kustom yang bisa diedit langsung
  const [customPresets, setCustomPresets] = useState(DEFAULT_RESEARCH_PRESETS);
  const [currentRoom, setCurrentRoom] = useState('');

  // Kontrol cetak bertingkat (Staggered loop)
  const [isPrinting, setIsPrinting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [printProgress, setPrintProgress] = useState(0);
  const [activePrintingIndex, setActivePrintingIndex] = useState(-1);
  const [activeBleSession, setActiveBleSession] = useState(null);

  // Modals
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isLogbookModalOpen, setIsLogbookModalOpen] = useState(false);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);

  // Log status konsol
  const [statusLogs, setStatusLogs] = useState([
    {
      time: new Date().toLocaleTimeString(),
      level: 'info',
      text: 'Sistem siap. Driver Staggered BLE 384px aktif.'
    }
  ]);

  const searchInputRef = useRef(null);
  const isPrintingRef = useRef(false);
  const canvasRef = useRef(null);
  const logsEndRef = useRef(null);
  const pauseRequestedRef = useRef(false);
  const abortControllerRef = useRef(null);

  // Muat preset kustom, room, & checkpoint dari IndexedDB
  useEffect(() => {
    async function loadInitialPresetsAndState() {
      const savedPresets = await getCustomPresets();
      if (savedPresets && savedPresets.length > 0) {
        setCustomPresets(savedPresets);
      }
      const savedRoom = await getSharedRoom();
      if (savedRoom) {
        setCurrentRoom(savedRoom);
      }

      if (queue.length === 0) {
        const savedQueue = await getQueueCheckpoint();
        if (savedQueue && savedQueue.length > 0) {
          setQueue(savedQueue);
          addLog({
            level: 'info',
            text: `Memulihkan antrean tersimpan (${savedQueue.length} stiker).`
          });
        }
      }
    }
    loadInitialPresetsAndState();
  }, []);

  // Simpan checkpoint antrean
  useEffect(() => {
    if (queue.length > 0) {
      saveQueueCheckpoint(queue);
    }
  }, [queue]);

  const filteredMedicines = searchQuery.trim()
    ? medicines.filter((m) =>
        m.namaObat.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const addLog = useCallback((entry) => {
    setStatusLogs((prev) => [
      ...prev.slice(-40),
      {
        time: new Date().toLocaleTimeString(),
        ...entry
      }
    ]);
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [statusLogs]);

  // Objek label aktif
  const currentActiveLabel = {
    header: headerData,
    medicines:
      labelMedicines.length > 0
        ? labelMedicines
        : currentDrugForm.namaObat?.trim()
        ? [currentDrugForm]
        : []
  };

  useEffect(() => {
    if (canvasRef.current) {
      renderLabel(
        canvasRef.current,
        currentActiveLabel,
        fieldSchema,
        calibration,
        templateImage,
        isMonochromePreview
      );
    }
  }, [headerData, labelMedicines, currentDrugForm, fieldSchema, calibration, templateImage, isMonochromePreview]);

  const handleDrugFieldChange = (key, value) => {
    setCurrentDrugForm((prev) => ({
      ...prev,
      [key]: value
    }));
  };

  const selectMedicineFromAutocomplete = (medicine) => {
    const newForm = { ...currentDrugForm };
    fieldSchema.forEach((f) => {
      newForm[f.key] = medicine[f.key] || '';
    });
    setCurrentDrugForm(newForm);
    setSearchQuery(medicine.namaObat);
    setShowSuggestions(false);
    setHighlightedIndex(-1);
  };

  // Terapkan chip preset obat riset (1-tap autofill)
  const applyResearchPreset = (preset) => {
    setCurrentDrugForm((prev) => ({
      ...prev,
      namaObat: preset.namaObat,
      jenisSediaan: preset.jenisSediaan,
      aturanPakai: preset.aturanPakai,
      waktuMinum: preset.waktuMinum,
      catatan: preset.catatan
    }));
    setSearchQuery(preset.namaObat);

    // Auto-toggle tipe etiket jika obat luar terdeteksi
    const isLuar = (preset.catatan && preset.catatan.toLowerCase().includes('luar')) ||
                   (preset.jenisSediaan && ['salep', 'tetes', 'krim', 'gel', 'lotion'].some(s => preset.jenisSediaan.toLowerCase().includes(s)));
    if (isLuar) {
      setHeaderData(prev => ({ ...prev, tipeEtiket: 'luar' }));
    }

    addLog({
      level: 'info',
      text: `Preset diterapkan: ${preset.namaObat}`
    });
  };

  // Simpan form saat ini langsung menjadi preset baru
  const handleSaveCurrentAsPreset = async () => {
    if (!currentDrugForm.namaObat) {
      alert('Isi nama obat terlebih dahulu untuk disimpan sebagai preset!');
      return;
    }
    const label = prompt('Masukkan nama label untuk tombol cepat ini:', currentDrugForm.namaObat.slice(0, 20));
    if (!label) return;

    const newPresetObj = {
      label: label.trim(),
      namaObat: currentDrugForm.namaObat,
      jenisSediaan: currentDrugForm.jenisSediaan || 'Tablet',
      aturanPakai: currentDrugForm.aturanPakai || '3 x 1 Sehari',
      waktuMinum: currentDrugForm.waktuMinum || 'Sesudah Makan',
      catatan: currentDrugForm.catatan || ''
    };

    const updated = [...customPresets, newPresetObj];
    setCustomPresets(updated);
    await saveCustomPresets(updated);
    addLog({ level: 'success', text: `Tombol preset "${label}" berhasil disimpan.` });
  };

  const handleSavePresetsList = async (newList) => {
    setCustomPresets(newList);
    await saveCustomPresets(newList);
  };

  const clearCurrentDrugForm = () => {
    const emptyForm = {};
    fieldSchema.forEach((f) => {
      emptyForm[f.key] = '';
    });
    setCurrentDrugForm(emptyForm);
    setSearchQuery('');
    setEditingIndex(-1);
  };

  const handleSaveDrugToCurrentPaper = () => {
    const primaryKey = fieldSchema[0]?.key || 'namaObat';
    if (!currentDrugForm[primaryKey] || String(currentDrugForm[primaryKey]).trim() === '') {
      addLog({ level: 'error', text: 'Nama obat wajib diisi sebelum menambahkan ke kertas.' });
      return;
    }

    if (editingIndex >= 0) {
      const updated = [...labelMedicines];
      updated[editingIndex] = { ...currentDrugForm };
      setLabelMedicines(updated);
      addLog({ level: 'info', text: `Obat #${editingIndex + 1} di kertas diperbarui.` });
      setEditingIndex(-1);
    } else {
      setLabelMedicines((prev) => [...prev, { ...currentDrugForm }]);
      addLog({ level: 'info', text: `Obat #${labelMedicines.length + 1} ditambahkan ke kertas.` });
    }

    clearCurrentDrugForm();
  };

  const handleEditDrugInPaper = (drug, index) => {
    setCurrentDrugForm({ ...drug });
    setSearchQuery(drug.namaObat || '');
    setEditingIndex(index);
  };

  const handleRemoveDrugFromPaper = (index) => {
    setLabelMedicines((prev) => prev.filter((_, i) => i !== index));
    if (editingIndex === index) {
      clearCurrentDrugForm();
    }
  };

  const handleEditQueueItem = (item, idx) => {
    const labelData = item.data || item.values || {};
    const header = labelData.header || {};
    const meds = (labelData.medicines && labelData.medicines.length > 0
      ? labelData.medicines
      : [labelData]
    ).map((m) => ({ ...m }));

    setHeaderData({
      instansi: '',
      namaPasien: '',
      noResep: '',
      tanggal: getTodayFormatted(),
      tipeEtiket: 'dalam',
      ...header
    });

    if (meds.length === 1) {
      const single = meds[0] || {};
      const nextForm = {};
      fieldSchema.forEach((f) => {
        nextForm[f.key] = single[f.key] || '';
      });
      setLabelMedicines([]);
      setCurrentDrugForm(nextForm);
      setSearchQuery(single.namaObat || '');
      setEditingIndex(-1);
    } else {
      setLabelMedicines(meds);
      const first = meds[0] || {};
      const nextForm = {};
      fieldSchema.forEach((f) => {
        nextForm[f.key] = first[f.key] || '';
      });
      setCurrentDrugForm(nextForm);
      setSearchQuery(first.namaObat || '');
      setEditingIndex(0);
    }

    setEditingQueueId(item.id);
    addLog({ level: 'info', text: `Mengedit stiker #${idx + 1} dari antrean.` });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditQueueItem = () => {
    setEditingQueueId(null);
    setLabelMedicines([]);
    clearCurrentDrugForm();
    setHeaderData((prev) => ({
      ...prev,
      namaPasien: '',
      noResep: ''
    }));
  };

  // Simpan stiker lengkap ke antrean (atau perbarui item antrean yang sedang diedit)
  const addCompletedPaperToQueue = () => {
    const primaryKey = fieldSchema[0]?.key || 'namaObat';
    let finalMedicines = [...labelMedicines];

    if (finalMedicines.length === 0) {
      if (currentDrugForm[primaryKey] && String(currentDrugForm[primaryKey]).trim() !== '') {
        finalMedicines = [{ ...currentDrugForm }];
      } else {
        addLog({ level: 'error', text: 'Tidak ada obat yang valid untuk dimasukkan ke antrean.' });
        return;
      }
    } else if (
      editingIndex >= 0 &&
      editingIndex < finalMedicines.length &&
      currentDrugForm[primaryKey] &&
      String(currentDrugForm[primaryKey]).trim() !== ''
    ) {
      finalMedicines[editingIndex] = { ...currentDrugForm };
    }

    const maskedPatient = headerData.namaPasien
      ? ` • Pasien: ${headerData.namaPasien.slice(0, 2)}***`
      : '';

    if (editingQueueId) {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === editingQueueId
            ? {
                ...item,
                status: 'pending',
                data: {
                  header: { ...headerData },
                  medicines: finalMedicines
                }
              }
            : item
        )
      );
      setEditingQueueId(null);
      setLabelMedicines([]);
      clearCurrentDrugForm();
      addLog({
        level: 'success',
        text: `Perubahan stiker di antrean disimpan (${headerData.tipeEtiket === 'luar' ? 'OBAT LUAR' : 'Obat Dalam'}${maskedPatient}).`
      });
    } else {
      const newQueueItem = {
        id: `paper-${Date.now()}`,
        status: 'pending',
        selected: true,
        data: {
          header: { ...headerData },
          medicines: finalMedicines
        },
        copies: 1,
        createdAt: new Date().toISOString()
      };

      setQueue((prev) => [...prev, newQueueItem]);
      setLabelMedicines([]);
      clearCurrentDrugForm();

      addLog({
        level: 'success',
        text: `Stiker masuk antrean (${headerData.tipeEtiket === 'luar' ? 'OBAT LUAR' : 'Obat Dalam'}${maskedPatient}).`
      });
    }

    setHeaderData((prev) => ({
      ...prev,
      namaPasien: '',
      noResep: ''
    }));
  };

  const handleImportBatch = (newItems) => {
    setQueue((prev) => [...prev, ...newItems]);
    addLog({
      level: 'success',
      text: `Berhasil menambahkan ${newItems.length} etiket dari spreadsheet!`
    });
  };

  const updateCopies = (id, delta) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newCopies = Math.max(1, (item.copies || 1) + delta);
          return { ...item, copies: newCopies };
        }
        return item;
      })
    );
  };

  const removeFromQueue = (id) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
    if (editingQueueId === id) {
      cancelEditQueueItem();
    }
  };

  const requeueItem = (id) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'pending' } : item))
    );
    setIsPaused(false);
    addLog({ level: 'info', text: 'Etiket disiapkan untuk cetak ulang.' });
  };

  const requeueAllDone = () => {
    setQueue((prev) => prev.map((item) => ({ ...item, status: 'pending' })));
    setIsPaused(false);
    addLog({ level: 'info', text: 'Seluruh antrean disiapkan untuk cetak ulang.' });
  };

  const toggleSelectQueueItem = (id) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: item.selected === false } : item
      )
    );
  };

  const toggleSelectAllQueue = () => {
    const allSelectedNow = queue.length > 0 && queue.every((item) => item.selected !== false);
    setQueue((prev) => prev.map((item) => ({ ...item, selected: !allSelectedNow })));
  };

  const clearQueue = async () => {
    setQueue([]);
    if (editingQueueId) {
      cancelEditQueueItem();
    }
    await clearQueueCheckpoint();
    addLog({ level: 'info', text: 'Seluruh antrean cetak telah dikosongkan.' });
  };

  // Selesai Sesi Penelitian & Bersihkan Data Privasi Pasien
  const handlePurgeSession = async () => {
    if (!window.confirm('Selesaikan sesi penelitian? Seluruh antrean dan identitas pasien akan dihapus permanen dari memori HP.')) {
      return;
    }
    setQueue([]);
    setEditingQueueId(null);
    setLabelMedicines([]);
    clearCurrentDrugForm();
    await clearQueueCheckpoint();
    setHeaderData({
      instansi: '',
      namaPasien: '',
      noResep: '',
      tanggal: getTodayFormatted(),
      tipeEtiket: 'dalam'
    });
    setStatusLogs([
      {
        time: new Date().toLocaleTimeString(),
        level: 'info',
        text: 'Sesi selesai. Seluruh data pasien telah dibersihkan demi privasi medis.'
      }
    ]);
  };

  // Helper untuk menghasilkan raster 1 etiket (rotasi 90° jika landscape agar pas 384px roll thermal)
  const generateSingleLabelPacket = (item, isLast) => {
    const tempCanvas = document.createElement('canvas');
    const threshold = calibration.printer?.thresholdMonokrom || 140;
    const feedLines = isLast ? (calibration.printer?.feedLinesAkhir || 40) : 18;
    const labelPayload = item.data || item.values || item;

    renderLabel(tempCanvas, labelPayload, fieldSchema, calibration, templateImage, false);
    const printCanvas = rotateCanvasForThermalPrint(tempCanvas);
    const { bitmap } = canvasToMonochromeBitmap(printCanvas, threshold);
    return buildEscPosRasterPayload(bitmap, printCanvas.width, printCanvas.height, feedLines);
  };

  // PENCETAKAN STAGGERED BLE (Aman Hardware & Bisa Resume saat Ganti Roll)
  const handlePrintBluetoothStaggered = async () => {
    if (queue.length === 0 || isPrinting || isPrintingRef.current) return;
    const selectedItems = queue.filter((q) => q.selected !== false);
    if (selectedItems.length === 0) {
      addLog({ level: 'error', text: 'Pilih minimal 1 etiket di antrean untuk dicetak.' });
      return;
    }

    isPrintingRef.current = true;
    pauseRequestedRef.current = false;
    abortControllerRef.current = new AbortController();
    setIsPrinting(true);
    setIsPaused(false);
    setPrintProgress(0);

    let session = activeBleSession;

    try {
      if (!session || !session.device?.gatt?.connected) {
        addLog({ level: 'info', text: 'Membuka sesi Bluetooth (Phomemo T02)...' });
        session = await openBleSession(calibration.printer, addLog);
        if (!session) {
          setIsPrinting(false);
          return;
        }
        setActiveBleSession(session);
      }

      const totalItems = queue.length;
      const isReprintAll = selectedItems.every((q) => q.status === 'done');
      if (isReprintAll) {
        setQueue((prev) =>
          prev.map((q) => (q.selected !== false ? { ...q, status: 'pending' } : q))
        );
        addLog({
          level: 'info',
          text: `Memulai cetak ulang ${selectedItems.length} etiket terpilih...`
        });
      }

      const printableIndices = queue.reduce((acc, q, idx) => {
        if (q.selected !== false && (isReprintAll || q.status !== 'done')) {
          acc.push(idx);
        }
        return acc;
      }, []);
      const lastPrintableIdx = printableIndices[printableIndices.length - 1] ?? -1;

      let processedCount = 0;

      for (let i = 0; i < totalItems; i++) {
        const item = queue[i];

        if (item.selected === false || (!isReprintAll && item.status === 'done')) {
          processedCount++;
          continue;
        }

        if (pauseRequestedRef.current) {
          addLog({
            level: 'warn',
            text: `Pencetakan dijeda pada etiket #${i + 1}. Pasang roll kertas baru lalu klik Resume.`
          });
          setIsPaused(true);
          setIsPrinting(false);
          return;
        }

        setActivePrintingIndex(i);
        setQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, status: 'printing' } : q))
        );

        const patientName = item.data?.header?.namaPasien || 'Pasien';
        addLog({
          level: 'info',
          text: `Mencetak #${i + 1}/${totalItems} (${patientName})...`
        });

        const copies = Math.max(1, parseInt(item.copies, 10) || 1);
        for (let c = 0; c < copies; c++) {
          if (pauseRequestedRef.current) {
            throw new Error('Pencetakan dibatalkan.');
          }
          const isLastInQueue = i === lastPrintableIdx && c === copies - 1;
          const payload = generateSingleLabelPacket(item, isLastInQueue);

          await sendRasterToCharacteristic(
            session.characteristic,
            payload,
            calibration.printer,
            (progress) => setPrintProgress(progress),
            abortControllerRef.current.signal
          );

          if (!isLastInQueue) {
            const delay = i > 0 && i % 10 === 0 ? 5000 : 2000;
            if (delay > 2000) {
              addLog({ level: 'info', text: `Jeda pendinginan printhead (5 detik)...` });
            }
            await sleep(delay);
          }
        }

        setQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, status: 'done' } : q))
        );
        processedCount++;

        // Catat ke Logbook Riset
        const meds = item.data?.medicines || [];
        const logEntries = meds.map((m) => ({
          id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          timestamp: new Date().toISOString(),
          tanggal: item.data?.header?.tanggal || new Date().toLocaleDateString('id-ID'),
          noResep: item.data?.header?.noResep || '',
          namaPasien: item.data?.header?.namaPasien || '',
          namaObat: m.namaObat || '',
          jenisSediaan: m.jenisSediaan || '',
          aturanPakai: m.aturanPakai || '',
          waktuMinum: m.waktuMinum || '',
          catatan: m.catatan || '',
          copies: item.copies || 1,
          printMethod: 'BLE'
        }));
        await appendResearchLogbook(logEntries);
      }

      addLog({
        level: 'success',
        text: `Seluruh antrean (${totalItems} etiket) berhasil dicetak sempurna!`
      });
      setIsPrinting(false);
      setIsPaused(false);
      setActivePrintingIndex(-1);
    } catch (err) {
      const isUserPause = pauseRequestedRef.current || err.message === 'Pencetakan dibatalkan.';
      if (isUserPause) {
        addLog({ level: 'warn', text: 'Pencetakan dijeda dan transmisi BLE dihentikan.' });
        setQueue((prev) =>
          prev.map((q) => (q.status === 'printing' ? { ...q, status: 'pending' } : q))
        );
        closeBleSession(session, addLog);
        setActiveBleSession(null);
      } else {
        addLog({ level: 'error', text: `Proses cetak terhenti: ${err.message}` });
        setQueue((prev) =>
          prev.map((q) => (q.status === 'printing' ? { ...q, status: 'failed' } : q))
        );
      }
      setIsPaused(true);
      setIsPrinting(false);
    } finally {
      isPrintingRef.current = false;
    }
  };

  const handlePausePrint = () => {
    pauseRequestedRef.current = true;
    abortControllerRef.current?.abort();
    addLog({ level: 'warn', text: 'Menghentikan transmisi cetak...' });
  };

  // Cetak Serial COM Port
  const handlePrintSerial = async () => {
    const selectedItems = queue.filter((q) => q.selected !== false);
    if (selectedItems.length === 0) {
      addLog({ level: 'error', text: 'Pilih minimal 1 etiket di antrean untuk dicetak.' });
      return;
    }
    setIsPrinting(true);
    addLog({ level: 'info', text: `Menghubungkan ke COM Port serial (${selectedItems.length} etiket terpilih)...` });

    try {
      const tempCanvas = document.createElement('canvas');
      const threshold = calibration.printer?.thresholdMonokrom || 140;
      const allPackets = [];

      selectedItems.forEach((item, itemIdx) => {
        const copies = Math.max(1, parseInt(item.copies, 10) || 1);
        const labelPayload = item.data || item.values || item;
        renderLabel(tempCanvas, labelPayload, fieldSchema, calibration, templateImage, false);
        const printCanvas = rotateCanvasForThermalPrint(tempCanvas);
        const { bitmap } = canvasToMonochromeBitmap(printCanvas, threshold);

        for (let c = 0; c < copies; c++) {
          const isLast = itemIdx === selectedItems.length - 1 && c === copies - 1;
          const packet = buildEscPosRasterPayload(bitmap, printCanvas.width, printCanvas.height, isLast ? 40 : 18);
          allPackets.push(packet);
        }
      });

      const totalBytes = allPackets.reduce((acc, p) => acc + p.length, 0);
      const fullPayload = new Uint8Array(totalBytes);
      let offset = 0;
      for (const p of allPackets) {
        fullPayload.set(p, offset);
        offset += p.length;
      }

      await printViaSerial(fullPayload, calibration.printer, addLog);
      addLog({ level: 'success', text: 'Cetak via kabel COM Port selesai!' });
    } catch (err) {
      addLog({ level: 'error', text: `Cetak serial gagal: ${err.message}` });
    } finally {
      setIsPrinting(false);
    }
  };

  // Unduh PNG Strip
  const handleDownloadBatchPng = async () => {
    const selectedItems = queue.filter((q) => q.selected !== false);
    if (selectedItems.length === 0) {
      addLog({ level: 'error', text: 'Pilih minimal 1 etiket di antrean untuk diunduh.' });
      return;
    }
    try {
      addLog({ level: 'info', text: 'Menghasilkan berkas gambar PNG vertikal...' });
      const res = await renderBatchStripPng(selectedItems, fieldSchema, calibration, templateImage);
      addLog({ level: 'success', text: `PNG strip (${res.count} stiker) berhasil diunduh.` });
    } catch (err) {
      addLog({ level: 'error', text: `Gagal unduh PNG: ${err.message}` });
    }
  };

  const pendingCount = queue.filter((q) => q.status !== 'done').length;
  const doneCount = queue.filter((q) => q.status === 'done').length;
  const selectedQueue = queue.filter((q) => q.selected !== false);
  const selectedCount = selectedQueue.length;
  const selectedPendingCount = selectedQueue.filter((q) => q.status !== 'done').length;
  const allSelected = queue.length > 0 && selectedCount === queue.length;
  const dateParts = parseDateParts(headerData.tanggal);
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    new Set([
      ...Array.from({ length: 8 }, (_, idx) => currentYear - 2 + idx),
      dateParts.year
    ])
  ).sort((a, b) => a - b);

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      {/* BAR SPEED-DIAL PRESETS RISET KIARA (DAPAT DIEDIT LANGSUNG) */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-blue-900" />
              Pilihan Cepat Obat Riset (1-Tap Autofill)
            </span>
            {currentRoom && (
              <span className="text-[10px] font-mono font-bold bg-blue-100 text-blue-900 px-2 py-0.5 rounded border border-blue-200">
                Ruang: {currentRoom}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              type="button"
              onClick={() => setIsRoomModalOpen(true)}
              className="text-[11px] font-semibold text-blue-900 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1 transition"
              title="Sinkronisasi Ruang Riset Bersama"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Ruang Tim</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPresetModalOpen(true)}
              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200 flex items-center gap-1 transition"
              title="Kelola Tombol Preset"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Kelola</span>
            </button>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
          {customPresets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyResearchPreset(preset)}
              className="shrink-0 px-3 py-1.5 bg-blue-50/80 hover:bg-blue-100/90 text-blue-950 font-semibold rounded-lg border border-blue-200 transition min-h-[36px] flex items-center gap-1"
            >
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KOLOM KIRI: FORMULIR INPUT */}
        <div className="lg:col-span-7 space-y-4">
          {editingQueueId && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-900 font-semibold">
                <Edit3 className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Sedang mengedit stiker dari antrean.</span>
              </div>
              <button
                type="button"
                onClick={cancelEditQueueItem}
                className="text-rose-700 hover:underline font-bold shrink-0"
              >
                Batal Edit
              </button>
            </div>
          )}
          {/* IDENTITAS PASIEN, RESEP & TOGGLE STANDAR OBAT LUAR */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-blue-900" />
                Identitas Pasien & Standar Etiket
              </h2>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsBatchModalOpen(true)}
                  className="px-2.5 py-1 bg-blue-900 text-white rounded text-[11px] font-bold flex items-center gap-1 hover:bg-blue-800 transition"
                  title="Impor banyak pasien dari Excel/CSV"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Impor Excel/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLogbookModalOpen(true)}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold flex items-center gap-1 transition"
                  title="Lihat riwayat cetak riset"
                >
                  <BookOpen className="w-3.5 h-3.5 text-slate-600" />
                  <span className="hidden sm:inline">Logbook</span>
                </button>
              </div>
            </div>

            {/* TOGGLE STANDAR FARMASI: OBAT DALAM VS OBAT LUAR (INVERSI) */}
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <span className="font-semibold text-slate-700">
                Standar Etiket Farmasi:
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => setHeaderData({ ...headerData, tipeEtiket: 'dalam' })}
                  className={`px-3 py-1 rounded text-xs font-bold transition ${
                    headerData.tipeEtiket === 'dalam'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Obat Dalam (Putih)
                </button>
                <button
                  type="button"
                  onClick={() => setHeaderData({ ...headerData, tipeEtiket: 'luar' })}
                  className={`px-3 py-1 rounded text-xs font-bold transition ${
                    headerData.tipeEtiket === 'luar'
                      ? 'bg-slate-950 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Obat Luar (Inversi)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Nama Pasien / Subjek
                  </label>
                  <div className="flex items-center gap-1" role="group" aria-label="Sapaan Pasien">
                    {PATIENT_PREFIXES.map((prefix) => {
                      const isActive = getActivePatientPrefix(headerData.namaPasien) === prefix;
                      return (
                        <button
                          key={prefix}
                          type="button"
                          onClick={() =>
                            setHeaderData((prev) => ({
                              ...prev,
                              namaPasien: togglePatientPrefix(prev.namaPasien, prefix)
                            }))
                          }
                          className={`px-2 py-0.5 rounded text-[11px] font-bold transition ${
                            isActive
                              ? 'bg-blue-900 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {prefix}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  type="text"
                  value={headerData.namaPasien}
                  onChange={(e) => setHeaderData({ ...headerData, namaPasien: e.target.value })}
                  placeholder="Contoh: Budi Santoso / Subjek-01"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  maxLength={60}
                  className="w-full px-3 py-2 text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Tanggal
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    aria-label="Tanggal"
                    value={dateParts.day}
                    onChange={(e) =>
                      setHeaderData({
                        ...headerData,
                        tanggal: formatDateParts(
                          parseInt(e.target.value, 10),
                          dateParts.month,
                          dateParts.year
                        )
                      })
                    }
                    className="w-full px-2 py-2 text-sm sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {String(d).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Bulan"
                    value={dateParts.month}
                    onChange={(e) =>
                      setHeaderData({
                        ...headerData,
                        tanggal: formatDateParts(
                          dateParts.day,
                          parseInt(e.target.value, 10),
                          dateParts.year
                        )
                      })
                    }
                    className="w-full px-2 py-2 text-sm sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
                  >
                    {MONTH_NAMES_ID.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Tahun"
                    value={dateParts.year}
                    onChange={(e) =>
                      setHeaderData({
                        ...headerData,
                        tanggal: formatDateParts(
                          dateParts.day,
                          dateParts.month,
                          parseInt(e.target.value, 10)
                        )
                      })
                    }
                    className="w-full px-2 py-2 text-sm sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* DAFTAR OBAT DALAM KERTAS AKTIF */}
          {labelMedicines.length > 0 && (
            <div className="bg-blue-50/70 p-3.5 rounded-xl border border-blue-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-blue-950 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-900" />
                  Daftar Obat pada Kertas Ini ({labelMedicines.length} Obat)
                </span>
                <span className="text-[11px] text-blue-800">
                  Dicetak bersambung dalam 1 etiket
                </span>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {labelMedicines.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white p-2.5 rounded-lg border border-blue-200 flex items-center justify-between text-xs shadow-xs"
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <span className="font-bold text-slate-900 block truncate">
                        {idx + 1}. {item.namaObat} {item.jenisSediaan ? `(${item.jenisSediaan})` : ''}
                      </span>
                      <span className="text-[11px] text-slate-600 block truncate">
                        {item.aturanPakai} • {item.waktuMinum} {item.catatan ? `• ${item.catatan}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditDrugInPaper(item, idx)}
                        className="p-1 text-blue-700 hover:bg-blue-50 rounded"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDrugFromPaper(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FORM PENCARIAN & INPUT OBAT */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-blue-900" />
                {editingIndex >= 0
                  ? `Edit Obat #${editingIndex + 1}`
                  : labelMedicines.length > 0
                  ? `Tambah Obat #${labelMedicines.length + 1} ke Kertas Ini`
                  : 'Rincian Obat & Dosis'}
              </h2>
              <div className="flex items-center space-x-2">
                {currentDrugForm.namaObat && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentAsPreset}
                    className="text-[11px] text-blue-800 hover:underline flex items-center gap-0.5"
                    title="Simpan obat ini menjadi tombol chip preset"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>+ Jadi Preset</span>
                  </button>
                )}
                {editingIndex >= 0 && (
                  <button
                    type="button"
                    onClick={clearCurrentDrugForm}
                    className="text-[11px] text-rose-600 hover:underline"
                  >
                    Batal Edit
                  </button>
                )}
              </div>
            </div>

            {/* Autocomplete Pencarian */}
            <div className="relative">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Cari Master Obat
              </label>
              <div className="relative">
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowSuggestions(true);
                    setHighlightedIndex(-1);
                  }}
                  onFocus={() => {
                    if (searchQuery.trim()) setShowSuggestions(true);
                  }}
                  placeholder="Ketik nama obat..."
                  autoComplete="off"
                  className="w-full pl-8 pr-8 py-2 text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 sm:top-2.5" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setShowSuggestions(false);
                      setHighlightedIndex(-1);
                    }}
                    title="Bersihkan pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showSuggestions && filteredMedicines.length > 0 && (
                <div className="absolute left-0 right-0 top-[64px] z-30 bg-white border border-slate-300 rounded-lg shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredMedicines.map((med, idx) => (
                    <div
                      key={med.id || idx}
                      onClick={() => selectMedicineFromAutocomplete(med)}
                      className="px-3 py-2 cursor-pointer text-xs hover:bg-blue-50 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-slate-900 block">{med.namaObat}</span>
                        <span className="text-[11px] text-slate-500">
                          {med.jenisSediaan} • {med.aturanPakai}
                        </span>
                      </div>
                      <span className="text-[10px] text-blue-900 font-bold">Pilih</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Field Dinamis Form Obat */}
            <div className="space-y-3 pt-1">
              {fieldSchema.map((field) => {
                const value = currentDrugForm[field.key] || '';
                return (
                  <div key={field.key} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      {field.label}
                      {field.required && <span className="text-rose-500 ml-1">*</span>}
                    </label>

                    <div className="relative">
                      <input
                        type="text"
                        value={value}
                        onChange={(e) => handleDrugFieldChange(field.key, e.target.value)}
                        placeholder={field.placeholder || `Masukkan ${field.label}...`}
                        autoComplete="off"
                        className="w-full pl-3 pr-8 py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900 font-medium"
                      />
                      {value && (
                        <button
                          type="button"
                          onClick={() => handleDrugFieldChange(field.key, '')}
                          title={`Hapus ${field.label}`}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {field.quickOptions && field.quickOptions.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {field.quickOptions.map((opt) => {
                          const isSelected = value === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleDrugFieldChange(field.key, opt)}
                              className={`px-2.5 py-1 text-xs rounded-lg border transition min-h-[32px] ${
                                isSelected
                                  ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tombol Aksi Form */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSaveDrugToCurrentPaper}
                className="bg-white hover:bg-slate-50 text-blue-900 border border-blue-900 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 min-h-[40px] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {editingIndex >= 0
                    ? 'Simpan Perubahan Obat'
                    : '+ Tambah Obat ke Kertas Ini'}
                </span>
              </button>

              <button
                type="button"
                onClick={addCompletedPaperToQueue}
                className={`px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold shadow-xs flex items-center justify-center gap-2 min-h-[44px] transition text-white ${
                  editingQueueId
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <span>
                  {editingQueueId ? 'Simpan Perubahan Antrean' : 'Simpan Stiker ke Antrean'}
                </span>
                <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-black/20 border border-white/20 rounded font-mono text-slate-200">
                  Ctrl + Enter
                </kbd>
              </button>
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: PRATINJAU & ANTREAN CETAK */}
        <div className="lg:col-span-5 space-y-4">
          {/* PRATINJAU CANVAS (Collapsible di Mobile) */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-blue-900" />
                Pratinjau Stiker ({currentActiveLabel.medicines.length} Obat)
              </h3>

              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setIsMonochromePreview(!isMonochromePreview)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                    isMonochromePreview
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {isMonochromePreview ? '1-Bit Monokrom' : 'Normal'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(!isPreviewOpen)}
                  className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
                >
                  {isPreviewOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className={`${isPreviewOpen ? 'block' : 'hidden lg:block'}`}>
              <div className="flex justify-center p-3 bg-slate-950 rounded-lg border border-slate-800 overflow-x-auto">
                <canvas
                  ref={canvasRef}
                  width={calibration.printer?.lebarCanvas || 640}
                  height={calibration.printer?.tinggiCanvas || 384}
                  className="block max-w-full h-auto bg-white border border-slate-300 shadow-sm"
                />
              </div>
            </div>
          </div>

          {/* PANEL ANTREAN CETAK & HARDWARE CHECKPOINT */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Antrean Cetak
                </h3>
                <span className="text-xs font-bold bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full">
                  {doneCount}/{queue.length} Selesai
                </span>
              </div>

              <div className="flex items-center space-x-2">
                {doneCount > 0 && !isPrinting && (
                  <button
                    type="button"
                    onClick={requeueAllDone}
                    className="text-[11px] text-blue-700 hover:underline flex items-center gap-0.5 font-semibold"
                    title="Reset status selesai agar semua stiker bisa dicetak ulang"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Cetak Ulang
                  </button>
                )}
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="text-[11px] text-rose-600 hover:underline flex items-center gap-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                    Kosongkan
                  </button>
                )}
              </div>
            </div>

            {/* Virtual Roll Odometry Meter */}
            {queue.length > 0 && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                <div className="flex justify-between font-medium text-slate-600 text-[11px]">
                  <span>Estimasi Panjang Kertas:</span>
                  <span className="font-bold text-slate-900">
                    ~{Math.round((queue.length * 35) / 100) / 10} Meter ({queue.length} etiket)
                  </span>
                </div>
                {queue.length > 40 && (
                  <div className="text-[10px] text-amber-700 bg-amber-50 p-1.5 rounded border border-amber-200 flex items-start gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      1 roll kertas thermal biasanya hanya muat ~40–50 etiket. Siapkan roll cadangan dan sambungkan printer ke charger USB.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Bar Pilih Semua (Print Selection) */}
            {queue.length > 0 && (
              <div className="flex items-center justify-between px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    disabled={isPrinting}
                    onChange={toggleSelectAllQueue}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                  />
                  <span>Pilih Semua untuk Cetak</span>
                </label>
                <span className="font-bold text-blue-900">
                  {selectedCount}/{queue.length} dipilih
                </span>
              </div>
            )}

            {/* Daftar Antrean dengan Checkpoint Status */}
            {queue.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl space-y-1">
                <p>Antrean cetak kosong.</p>
                <p className="text-[11px] text-slate-500">
                  Gunakan form atau klik <strong>Impor Excel/CSV</strong> untuk memuat data.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 divide-y divide-slate-100">
                {queue.map((item, idx) => {
                  const labelData = item.data || item.values || {};
                  const meds = labelData.medicines || [labelData];
                  const patientName = labelData.header?.namaPasien;
                  const isLuar = labelData.header?.tipeEtiket === 'luar';
                  const isDone = item.status === 'done';
                  const isPrintingThis = idx === activePrintingIndex && isPrinting;
                  const isEditingThis = item.id === editingQueueId;
                  const isSelected = item.selected !== false;

                  return (
                    <div
                      key={item.id}
                      className={`pt-2 p-2 rounded-lg flex items-center justify-between text-xs transition ${
                        !isSelected
                          ? 'bg-slate-50/50 border border-slate-200/70 opacity-60'
                          : isEditingThis
                          ? 'bg-amber-50 border border-amber-300 ring-2 ring-amber-400/30'
                          : isDone
                          ? 'bg-emerald-50/70 border border-emerald-200 opacity-80'
                          : isPrintingThis
                          ? 'bg-blue-50 border border-blue-300 ring-2 ring-blue-400/20'
                          : 'bg-slate-50 border border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isPrinting}
                          onChange={() => toggleSelectQueueItem(item.id)}
                          aria-label={`Pilih stiker ${idx + 1}`}
                          className="w-3.5 h-3.5 shrink-0 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isEditingThis
                                  ? 'bg-amber-500'
                                  : isDone
                                  ? 'bg-emerald-500'
                                  : isPrintingThis
                                  ? 'bg-blue-500 animate-ping'
                                  : 'bg-slate-300'
                              }`}
                            />
                            <p className="font-bold text-slate-900 truncate">
                              #{idx + 1}. {patientName ? `Pasien: ${patientName}` : meds[0]?.namaObat || 'Etiket'}
                            </p>
                            {isEditingThis && (
                              <span className="text-[9px] bg-amber-600 text-white font-mono px-1 rounded uppercase">
                                Diedit
                              </span>
                            )}
                            {isLuar && (
                              <span className="text-[9px] bg-slate-900 text-white font-mono px-1 rounded uppercase">
                                Luar
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate pl-3.5">
                            {meds.map((m) => m.namaObat).filter(Boolean).join(', ')}
                          </p>
                        </div>
                      </div>

                      {/* Kontrol Kopi, Edit & Hapus */}
                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          disabled={isPrinting}
                          onClick={() => updateCopies(item.id, -1)}
                          className="w-5 h-5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold flex items-center justify-center text-xs"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-bold font-mono text-slate-800 text-xs">
                          {item.copies}
                        </span>
                        <button
                          type="button"
                          disabled={isPrinting}
                          onClick={() => updateCopies(item.id, 1)}
                          className="w-5 h-5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold flex items-center justify-center text-xs"
                        >
                          +
                        </button>
                        {isDone && (
                          <button
                            type="button"
                            disabled={isPrinting}
                            onClick={() => requeueItem(item.id)}
                            title="Siapkan untuk cetak ulang"
                            className="ml-1 text-emerald-700 hover:text-blue-700 p-0.5 rounded"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isPrinting}
                          onClick={() => handleEditQueueItem(item, idx)}
                          title="Edit obat & etiket di antrean"
                          className={`ml-1 p-0.5 rounded transition ${
                            isEditingThis
                              ? 'text-amber-700 bg-amber-100'
                              : 'text-slate-500 hover:text-blue-700'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isPrinting}
                          onClick={() => removeFromQueue(item.id)}
                          title="Hapus dari antrean"
                          className="text-slate-400 hover:text-rose-600 p-0.5 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TOMBOL AKSI CETAK STAGGERED BLE DENGAN RESUME */}
            <div className="pt-2 space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={selectedCount === 0 || (isPrinting && !isPaused)}
                  onClick={handlePrintBluetoothStaggered}
                  className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition min-h-[46px] ${
                    selectedCount > 0 && !isPrinting
                      ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>
                    {isPaused
                      ? `Lanjutkan Sisa Terpilih (${selectedPendingCount} Stiker)`
                      : selectedCount === 0
                      ? 'Pilih Etiket di Antrean'
                      : selectedPendingCount === 0
                      ? `Cetak Ulang Terpilih (${selectedCount} Stiker)`
                      : `Cetak Terpilih (${selectedCount} Stiker)`}
                  </span>
                </button>

                {isPrinting && (
                  <button
                    type="button"
                    onClick={handlePausePrint}
                    className="px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    title="Jeda untuk ganti roll kertas"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Jeda</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={selectedCount === 0 || isPrinting}
                  onClick={handlePrintSerial}
                  className={`py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    selectedCount > 0 && !isPrinting
                      ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
                      : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <Cable className="w-3.5 h-3.5" />
                  <span>Cetak COM Port</span>
                </button>

                <button
                  type="button"
                  disabled={selectedCount === 0 || isPrinting}
                  onClick={handleDownloadBatchPng}
                  className={`py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    selectedCount > 0 && !isPrinting
                      ? 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                      : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PNG Strip</span>
                </button>
              </div>

              {/* Tombol Purge Sesi Penelitian */}
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handlePurgeSession}
                  className="text-[11px] text-slate-500 hover:text-rose-600 flex items-center justify-center gap-1 mx-auto"
                >
                  <ShieldAlert className="w-3 h-3" />
                  <span>Selesai Sesi Penelitian (Bersihkan Privasi Pasien)</span>
                </button>
              </div>
            </div>
          </div>

          {/* KONSOL MINI DRIVER LOG */}
          <div className="bg-slate-950 text-slate-200 p-3 rounded-xl border border-slate-800 font-mono text-[11px] space-y-2">
            <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-1">
              <span className="flex items-center gap-1.5 font-bold text-slate-300">
                <span className={`w-1.5 h-1.5 rounded-full ${isPrinting ? 'bg-amber-400 animate-ping' : 'bg-blue-400'}`} />
                Log Driver Phomemo T02
              </span>
              <button
                type="button"
                onClick={() => setStatusLogs([])}
                className="hover:text-slate-200 text-[10px]"
              >
                Clear
              </button>
            </div>

            {isPrinting && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Mencetak etiket...</span>
                  <span>{printProgress}%</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-500 h-full transition-all duration-150"
                    style={{ width: `${printProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="h-20 overflow-y-auto space-y-1 pr-1">
              {statusLogs.map((log, index) => {
                let colorClass = 'text-slate-300';
                if (log.level === 'warn') colorClass = 'text-amber-400';
                if (log.level === 'error') colorClass = 'text-rose-400 font-bold';
                if (log.level === 'success') colorClass = 'text-emerald-400 font-semibold';
                return (
                  <div key={index} className="leading-tight flex items-start gap-1">
                    <span className="text-slate-500 shrink-0">[{log.time}]</span>
                    <span className={colorClass}>{log.text}</span>
                  </div>
                );
              })}
              <div ref={logsEndRef} />
            </div>
          </div>
        </div>
      </div>

      {/* STICKY MOBILE BOTTOM ACTION DOCK (Khusus Tampilan HP) */}
      <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-slate-950/95 backdrop-blur-md border-t border-slate-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
            Antrean Kiara
          </span>
          <span className="text-sm font-extrabold text-white">
            {doneCount}/{queue.length} Stiker
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {selectedCount > 0 && !isPrinting && (
            <button
              type="button"
              onClick={handlePrintBluetoothStaggered}
              className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md min-h-[40px]"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>
                {isPaused
                  ? 'Resume'
                  : selectedPendingCount === 0
                  ? `Cetak Ulang (${selectedCount})`
                  : `Cetak (${selectedCount})`}
              </span>
            </button>
          )}

          {isPrinting && (
            <button
              type="button"
              onClick={handlePausePrint}
              className="bg-amber-500 text-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 min-h-[40px]"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Jeda</span>
            </button>
          )}

          <button
            type="button"
            onClick={addCompletedPaperToQueue}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1 min-h-[40px] ${
              editingQueueId ? 'bg-amber-500 text-white' : 'bg-white text-slate-950'
            }`}
          >
            {editingQueueId ? <Edit3 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{editingQueueId ? 'Update' : 'Simpan'}</span>
          </button>
        </div>
      </div>

      {/* MODALS */}
      <BatchPatientModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        onImportToQueue={handleImportBatch}
      />

      <ResearchLogbookModal
        isOpen={isLogbookModalOpen}
        onClose={() => setIsLogbookModalOpen(false)}
      />

      <ManagePresetsModal
        isOpen={isPresetModalOpen}
        onClose={() => setIsPresetModalOpen(false)}
        presets={customPresets}
        onSavePresets={handleSavePresetsList}
        defaultPresets={DEFAULT_RESEARCH_PRESETS}
      />

      <SharedRoomModal
        isOpen={isRoomModalOpen}
        onClose={() => setIsRoomModalOpen(false)}
        onDataUpdated={async () => {
          const updatedPresets = await getCustomPresets();
          if (updatedPresets) setCustomPresets(updatedPresets);
          const savedRoom = await getSharedRoom();
          setCurrentRoom(savedRoom);
          if (onRefreshAll) await onRefreshAll();
        }}
      />
    </div>
  );
}
