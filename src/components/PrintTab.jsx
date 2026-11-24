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
  Edit3
} from 'lucide-react';
import { renderLabel, canvasToMonochromeBitmap, renderBatchStripPng } from '../utils/labelRenderer';
import { buildEscPosRasterPayload, printViaBluetooth, printViaSerial } from '../services/t02Printer';

export default function PrintTab({
  fieldSchema,
  calibration,
  medicines,
  templateImage,
  queue,
  setQueue
}) {
  // Informasi Header Stiker (Opsional Pasien, No. Resep, Tanggal)
  const [headerData, setHeaderData] = useState({
    instansi: 'INSTALASI FARMASI',
    namaPasien: '',
    noResep: '',
    tanggal: new Date().toLocaleDateString('id-ID')
  });

  // Daftar obat yang sedang dimasukkan ke dalam 1 kertas stiker aktif
  const [labelMedicines, setLabelMedicines] = useState([]);

  // Form input obat aktif yang sedang diketik
  const [currentDrugForm, setCurrentDrugForm] = useState(() => {
    const initial = {};
    fieldSchema.forEach((f) => {
      initial[f.key] = '';
    });
    return initial;
  });

  // State indeks obat yang sedang diedit (-1 jika sedang menambah obat baru)
  const [editingIndex, setEditingIndex] = useState(-1);

  // Autocomplete pencarian master obat
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  // Mode preview: false = normal, true = simulasi 1-bit monokrom
  const [isMonochromePreview, setIsMonochromePreview] = useState(true);

  // Status proses cetak & riwayat log
  const [isPrinting, setIsPrinting] = useState(false);
  const [printProgress, setPrintProgress] = useState(0);
  const [statusLogs, setStatusLogs] = useState([
    {
      time: new Date().toLocaleTimeString(),
      level: 'info',
      text: 'Sistem siap. Driver ESC/POS Raster 384px aktif.'
    }
  ]);

  const searchInputRef = useRef(null);
  const canvasRef = useRef(null);
  const logsEndRef = useRef(null);

  // Filter master obat
  const filteredMedicines = searchQuery.trim()
    ? medicines.filter((m) =>
        m.namaObat.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const addLog = useCallback((entry) => {
    setStatusLogs((prev) => [
      ...prev.slice(-30),
      {
        time: new Date().toLocaleTimeString(),
        ...entry
      }
    ]);
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [statusLogs]);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  // Objek label lengkap yang sedang aktif dirender ke Canvas
  const currentActiveLabel = {
    header: headerData,
    medicines:
      labelMedicines.length > 0
        ? labelMedicines
        : currentDrugForm.namaObat?.trim()
        ? [currentDrugForm]
        : []
  };

  // Render ulang canvas setiap kali ada perubahan pada header, daftar obat, form, atau kalibrasi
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

  // Handler input field obat aktif
  const handleDrugFieldChange = (key, value) => {
    setCurrentDrugForm((prev) => ({
      ...prev,
      [key]: value
    }));
  };

  // Pilih obat dari dropdown autocomplete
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

  // Bersihkan form isian obat aktif
  const clearCurrentDrugForm = () => {
    const emptyForm = {};
    fieldSchema.forEach((f) => {
      emptyForm[f.key] = '';
    });
    setCurrentDrugForm(emptyForm);
    setSearchQuery('');
    setEditingIndex(-1);
    setShowSuggestions(false);
    searchInputRef.current?.focus();
  };

  // Tambah / Simpan obat aktif ke daftar obat dalam 1 kertas stiker
  const handleSaveDrugToCurrentPaper = () => {
    const primaryKey = fieldSchema[0]?.key || 'namaObat';
    if (!currentDrugForm[primaryKey] || String(currentDrugForm[primaryKey]).trim() === '') {
      addLog({ level: 'warn', text: 'Nama obat wajib diisi sebelum ditambahkan ke kertas.' });
      searchInputRef.current?.focus();
      return;
    }

    if (editingIndex >= 0) {
      // Perbarui obat yang sedang diedit
      setLabelMedicines((prev) => {
        const next = [...prev];
        next[editingIndex] = { ...currentDrugForm };
        return next;
      });
      addLog({ level: 'info', text: `Obat #${editingIndex + 1} diperbarui di kertas ini.` });
    } else {
      // Tambahkan sebagai obat baru di kertas ini
      setLabelMedicines((prev) => [...prev, { ...currentDrugForm }]);
      addLog({
        level: 'info',
        text: `Obat "${currentDrugForm[primaryKey]}" ditambahkan ke stiker ini (${labelMedicines.length + 1} obat).`
      });
    }

    clearCurrentDrugForm();
  };

  // Hapus satu obat dari kertas stiker aktif
  const handleRemoveDrugFromPaper = (indexToRemove) => {
    setLabelMedicines((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    if (editingIndex === indexToRemove) {
      clearCurrentDrugForm();
    }
  };

  // Edit obat yang sudah ada di kertas
  const handleEditDrugInPaper = (drugItem, index) => {
    setCurrentDrugForm({ ...drugItem });
    setSearchQuery(drugItem.namaObat || '');
    setEditingIndex(index);
    searchInputRef.current?.focus();
  };

  // Masukkan SELURUH stiker kertas (1 atau multi-obat) ke dalam Antrean Cetak
  const addCompletedPaperToQueue = useCallback(() => {
    let finalMedicines = [...labelMedicines];

    // Jika di form obat ada data yang belum ditekan "+ Tambah Obat", otomatis sertakan
    const primaryKey = fieldSchema[0]?.key || 'namaObat';
    if (currentDrugForm[primaryKey] && String(currentDrugForm[primaryKey]).trim() !== '') {
      if (editingIndex >= 0) {
        finalMedicines[editingIndex] = { ...currentDrugForm };
      } else {
        finalMedicines.push({ ...currentDrugForm });
      }
    }

    if (finalMedicines.length === 0) {
      addLog({ level: 'warn', text: 'Tidak ada obat untuk dimasukkan ke antrean cetak!' });
      searchInputRef.current?.focus();
      return;
    }

    const newQueueItem = {
      id: `label-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      data: {
        header: { ...headerData },
        medicines: finalMedicines
      },
      copies: 1,
      createdAt: new Date()
    };

    setQueue((prev) => [...prev, newQueueItem]);
    addLog({
      level: 'success',
      text: `Stiker masuk antrean (${finalMedicines.length} obat${
        headerData.namaPasien ? ` • Pasien: ${headerData.namaPasien}` : ''
      }).`
    });

    // Reset stiker untuk pasien/pencetakan berikutnya
    setLabelMedicines([]);
    clearCurrentDrugForm();
    setHeaderData((prev) => ({
      ...prev,
      namaPasien: '',
      noResep: ''
    }));
  }, [labelMedicines, currentDrugForm, editingIndex, fieldSchema, headerData, setQueue, addLog]);

  // Shortcut keyboard Ctrl+Enter
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        addCompletedPaperToQueue();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addCompletedPaperToQueue]);

  // Navigasi keyboard autocomplete
  const handleSearchKeyDown = (e) => {
    if (!showSuggestions || filteredMedicines.length === 0) {
      if (e.key === 'ArrowDown' && filteredMedicines.length > 0) {
        setShowSuggestions(true);
        setHighlightedIndex(0);
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filteredMedicines.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filteredMedicines.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredMedicines.length) {
        selectMedicineFromAutocomplete(filteredMedicines[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setHighlightedIndex(-1);
    }
  };

  // Antrean: Ubah salinan (copies)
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
  };

  const clearQueue = () => {
    setQueue([]);
    addLog({ level: 'info', text: 'Seluruh antrean cetak telah dikosongkan.' });
  };

  // Bangun paket byte ESC/POS untuk seluruh antrean
  const buildQueuePayload = () => {
    if (queue.length === 0) {
      throw new Error('Antrean cetak kosong.');
    }

    const tempCanvas = document.createElement('canvas');
    const width = calibration.printer?.lebarCanvas || 384;
    const threshold = calibration.printer?.thresholdMonokrom || 140;
    const feedLines = calibration.printer?.feedLinesAkhir || 40;
    const allPackets = [];

    queue.forEach((item, itemIdx) => {
      const copies = Math.max(1, parseInt(item.copies, 10) || 1);
      const labelPayload = item.data || item.values || item;

      renderLabel(
        tempCanvas,
        labelPayload,
        fieldSchema,
        calibration,
        templateImage,
        false
      );

      const height = tempCanvas.height;
      const { bitmap } = canvasToMonochromeBitmap(tempCanvas, threshold);

      for (let c = 0; c < copies; c++) {
        const isLast = itemIdx === queue.length - 1 && c === copies - 1;
        const currentFeed = isLast ? feedLines : 16;
        const packet = buildEscPosRasterPayload(bitmap, width, height, currentFeed);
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

    return fullPayload;
  };

  // Aksi Cetak Bluetooth BLE
  const handlePrintBluetooth = async () => {
    if (queue.length === 0) return;
    setIsPrinting(true);
    setPrintProgress(0);
    addLog({ level: 'info', text: 'Menghubungkan ke printer via Web Bluetooth (BLE)...' });

    try {
      const payload = buildQueuePayload();
      await printViaBluetooth(payload, calibration.printer, (status) => {
        if (status.progress !== undefined) setPrintProgress(status.progress);
        addLog({ level: status.level, text: status.text });
      });
      addLog({ level: 'success', text: `Cetak BLE berhasil selesai (${queue.length} stiker).` });
    } catch (err) {
      addLog({ level: 'error', text: `Cetak BLE gagal: ${err.message}` });
    } finally {
      setIsPrinting(false);
      setPrintProgress(0);
    }
  };

  // Aksi Cetak Serial COM
  const handlePrintSerial = async () => {
    if (queue.length === 0) return;
    setIsPrinting(true);
    setPrintProgress(0);
    addLog({ level: 'info', text: 'Menghubungkan ke COM Port via Web Serial API...' });

    try {
      const payload = buildQueuePayload();
      await printViaSerial(payload, calibration.printer, (status) => {
        if (status.progress !== undefined) setPrintProgress(status.progress);
        addLog({ level: status.level, text: status.text });
      });
      addLog({ level: 'success', text: 'Cetak via COM Port selesai.' });
    } catch (err) {
      addLog({ level: 'error', text: `Cetak Serial gagal: ${err.message}` });
    } finally {
      setIsPrinting(false);
      setPrintProgress(0);
    }
  };

  // Aksi Unduh Batch PNG
  const handleDownloadBatchPng = async () => {
    if (queue.length === 0) return;
    try {
      addLog({ level: 'info', text: 'Menghasilkan file gambar PNG gabungan vertikal...' });
      const res = await renderBatchStripPng(queue, fieldSchema, calibration, templateImage);
      addLog({ level: 'success', text: `PNG strip (${res.count} stiker) berhasil diunduh.` });
    } catch (err) {
      addLog({ level: 'error', text: `Gagal unduh PNG: ${err.message}` });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* KOLOM KIRI: FORMULIR HEADER, FORM OBAT & DAFTAR MULTI-OBAT */}
      <div className="lg:col-span-7 space-y-4">
        {/* BAGIAN 1: INFORMASI HEADER STIKER (PASIEN & RESEP) */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-900" />
              Identitas Pasien & Resep (Opsional per Kertas)
            </h2>
            <span className="text-[11px] text-slate-500">
              Mendukung multi-obat dalam 1 etiket
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Nama Pasien
              </label>
              <input
                type="text"
                value={headerData.namaPasien}
                onChange={(e) => setHeaderData({ ...headerData, namaPasien: e.target.value })}
                placeholder="Contoh: Tn. Bambang"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                No. Resep / RM
              </label>
              <input
                type="text"
                value={headerData.noResep}
                onChange={(e) => setHeaderData({ ...headerData, noResep: e.target.value })}
                placeholder="Contoh: R/042"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                type="text"
                value={headerData.tanggal}
                onChange={(e) => setHeaderData({ ...headerData, tanggal: e.target.value })}
                placeholder="DD/MM/YYYY"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
              />
            </div>
          </div>
        </div>

        {/* BAGIAN 2: DAFTAR OBAT YANG SUDAH MASUK KE KERTAS INI */}
        {labelMedicines.length > 0 && (
          <div className="bg-blue-50/60 p-3.5 rounded-lg border border-blue-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-blue-950 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-900" />
                Daftar Obat pada Kertas Ini ({labelMedicines.length} Obat)
              </span>
              <span className="text-[11px] text-blue-800">
                Akan dicetak bersambung dalam 1 stiker
              </span>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {labelMedicines.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white p-2.5 rounded border border-blue-200 flex items-center justify-between text-xs shadow-xs"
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
                      title="Edit obat ini"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveDrugFromPaper(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="Hapus dari kertas ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BAGIAN 3: PENCARIAN CEPAT & FORM INPUT OBAT */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-blue-900" />
              {editingIndex >= 0
                ? `Edit Obat #${editingIndex + 1} di Kertas Ini`
                : labelMedicines.length > 0
                ? `Tambah Obat #${labelMedicines.length + 1} ke Kertas Ini`
                : 'Pilih & Isi Data Obat'}
            </h2>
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

          {/* Autocomplete Pencarian */}
          <div className="relative">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Cari Cepat Master Obat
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
                onKeyDown={handleSearchKeyDown}
                placeholder="Ketik nama obat (contoh: Paracetamol, Amoxicillin)..."
                className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:border-blue-900 font-medium transition"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>

            {/* Dropdown Autocomplete */}
            {showSuggestions && filteredMedicines.length > 0 && (
              <div className="absolute left-0 right-0 top-[60px] z-30 bg-white border border-slate-300 rounded-md shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                {filteredMedicines.map((med, idx) => (
                  <div
                    key={med.id || idx}
                    onClick={() => selectMedicineFromAutocomplete(med)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`px-3 py-2 cursor-pointer text-xs flex items-center justify-between ${
                      highlightedIndex === idx
                        ? 'bg-blue-50 text-blue-950 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <span className="font-bold text-slate-900 block">{med.namaObat}</span>
                      <span className="text-[11px] text-slate-500">
                        {med.jenisSediaan} • {med.aturanPakai} • {med.waktuMinum}
                      </span>
                    </div>
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                      Pilih ↵
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Form Dinamis Berdasarkan Skema Kolom */}
          <div className="space-y-3 pt-1">
            {fieldSchema.map((field) => {
              const value = currentDrugForm[field.key] || '';
              return (
                <div key={field.key} className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                    <span>
                      {field.label}
                      {field.required && <span className="text-rose-500 ml-1">*</span>}
                    </span>
                  </label>

                  <input
                    type="text"
                    value={value}
                    onChange={(e) => handleDrugFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder || `Masukkan ${field.label}...`}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-900 font-medium"
                  />

                  {/* Tombol Opsi Pilihan Cepat */}
                  {field.quickOptions && field.quickOptions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {field.quickOptions.map((opt) => {
                        const isSelected = value === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleDrugFieldChange(field.key, opt)}
                            className={`px-2 py-0.5 text-[11px] rounded border transition ${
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
            {/* Tombol Tambah Obat ke Kertas Ini */}
            <button
              type="button"
              onClick={handleSaveDrugToCurrentPaper}
              className="bg-white hover:bg-slate-50 text-blue-900 border border-blue-900 px-3 py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {editingIndex >= 0
                  ? 'Simpan Perubahan Obat'
                  : '+ Tambah Obat ke Kertas Ini'}
              </span>
            </button>

            {/* Tombol Simpan Kertas ke Antrean Cetak (Ctrl+Enter) */}
            <button
              type="button"
              onClick={addCompletedPaperToQueue}
              className="bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white px-4 py-2 rounded text-xs sm:text-sm font-bold shadow-xs flex items-center justify-center gap-2 transition"
            >
              <span>Simpan Stiker ke Antrean</span>
              <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-800 border border-slate-700 rounded font-mono text-slate-300">
                Ctrl + Enter
              </kbd>
            </button>
          </div>
        </div>
      </div>

      {/* KOLOM KANAN: PREVIEW CANVAS, ANTREAN CETAK, AKSI & KONSOL */}
      <div className="lg:col-span-5 space-y-4">
        {/* Panel Pratinjau Canvas Langsung */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-blue-900" />
              Pratinjau Stiker ({currentActiveLabel.medicines.length} Obat)
            </h3>

            {/* Toggle Normal / Monokrom */}
            <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded text-xs">
              <button
                type="button"
                onClick={() => setIsMonochromePreview(false)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                  !isMonochromePreview ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setIsMonochromePreview(true)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                  isMonochromePreview ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                1-Bit Monokrom
              </button>
            </div>
          </div>

          <div className="flex justify-center p-3 bg-slate-950 rounded border border-slate-800 overflow-x-auto">
            <canvas
              ref={canvasRef}
              width={calibration.printer?.lebarCanvas || 384}
              height={calibration.printer?.tinggiCanvas || 240}
              className="block max-w-full h-auto bg-white border border-slate-300 shadow-sm"
            />
          </div>
          <p className="text-[11px] text-slate-500 text-center">
            {isMonochromePreview
              ? `Simulasi monokrom titik bakar thermal (Threshold: ${calibration.printer?.thresholdMonokrom || 140})`
              : 'Rendering canvas layout normal'}
          </p>
        </div>

        {/* Panel Antrean Cetak */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Antrean Cetak
              </h3>
              <span className="text-xs font-bold bg-blue-100 text-blue-900 px-2 py-0.2 rounded-full">
                {queue.length} stiker
              </span>
            </div>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                className="text-[11px] text-rose-600 hover:underline flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Kosongkan
              </button>
            )}
          </div>

          {queue.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded">
              Antrean cetak kosong.
              <br />
              Isi data etiket lalu tekan <strong className="text-slate-700">Ctrl + Enter</strong>.
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {queue.map((item, idx) => {
                const labelData = item.data || item.values || {};
                const meds = labelData.medicines || [labelData];
                const patientName = labelData.header?.namaPasien;

                return (
                  <div
                    key={item.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between text-xs"
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="font-bold text-slate-900 truncate">
                        #{idx + 1}. {patientName ? `Pasien: ${patientName}` : meds[0]?.namaObat || 'Etiket'}
                        {meds.length > 1 && (
                          <span className="ml-1.5 text-[10px] bg-blue-100 text-blue-900 font-semibold px-1.5 py-0.2 rounded">
                            {meds.length} Obat
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {meds.map((m) => m.namaObat).filter(Boolean).join(', ')}
                      </p>
                    </div>

                    {/* Pengatur Salinan */}
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCopies(item.id, -1)}
                        className="w-5 h-5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold flex items-center justify-center text-xs"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-bold font-mono text-slate-800">
                        {item.copies}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCopies(item.id, 1)}
                        className="w-5 h-5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold flex items-center justify-center text-xs"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(item.id)}
                        className="ml-2 text-slate-400 hover:text-rose-600 p-0.5 rounded"
                        title="Hapus dari antrean"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 3 Tombol Aksi Utama */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={queue.length === 0 || isPrinting}
              onClick={handlePrintBluetooth}
              className={`w-full py-2.5 px-3 rounded text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
                queue.length > 0 && !isPrinting
                  ? 'bg-blue-900 hover:bg-blue-800 active:bg-blue-950 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Bluetooth className="w-4 h-4" />
              <span>Cetak via Bluetooth (BLE Phomemo T02)</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={queue.length === 0 || isPrinting}
                onClick={handlePrintSerial}
                className={`py-2 px-2.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
                  queue.length > 0 && !isPrinting
                    ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <Cable className="w-3.5 h-3.5" />
                <span>Cetak COM Port</span>
              </button>

              <button
                type="button"
                disabled={queue.length === 0 || isPrinting}
                onClick={handleDownloadBatchPng}
                className={`py-2 px-2.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
                  queue.length > 0 && !isPrinting
                    ? 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG Strip</span>
              </button>
            </div>
          </div>
        </div>

        {/* Konsol Mini Driver Status */}
        <div className="bg-slate-950 text-slate-200 p-3 rounded border border-slate-800 font-mono text-[11px] space-y-2">
          <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-1">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <span className={`w-1.5 h-1.5 rounded-full ${isPrinting ? 'bg-amber-400' : 'bg-blue-400'}`}></span>
              Log Konsol Driver Printer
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
                <span>Pengiriman data raster...</span>
                <span>{printProgress}%</span>
              </div>
              <div className="w-full bg-slate-800 h-1 rounded overflow-hidden">
                <div
                  className="bg-blue-500 h-full transition-all duration-150"
                  style={{ width: `${printProgress}%` }}
                ></div>
              </div>
            </div>
          )}

          <div className="h-24 overflow-y-auto space-y-1 pr-1">
            {statusLogs.map((log, index) => {
              let colorClass = 'text-slate-300';
              if (log.level === 'warn') colorClass = 'text-amber-400';
              if (log.level === 'error') colorClass = 'text-rose-400 font-bold';
              if (log.level === 'success') colorClass = 'text-blue-300 font-semibold';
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
  );
}
