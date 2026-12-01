import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Image as ImageIcon,
  Trash2,
  Save,
  RotateCcw,
  Sliders,
  Bluetooth,
  SlidersHorizontal,
  Check,
  Eye
} from 'lucide-react';
import { renderLabel } from '../utils/labelRenderer';
import { saveCalibration, saveTemplate, removeTemplate, getDefaultCalibration } from '../utils/storage';

export default function CalibrationTab({
  fieldSchema,
  calibration,
  setCalibration,
  templateImage,
  setTemplateImage,
  onRefreshAll
}) {
  const [localCalib, setLocalCalib] = useState(calibration);
  const [selectedFieldKey, setSelectedFieldKey] = useState(fieldSchema[0]?.key || 'namaObat');
  const [previewMode, setPreviewMode] = useState('single');
  const [multiSampleCount, setMultiSampleCount] = useState(6);
  const [statusMessage, setStatusMessage] = useState(null);

  // Sample data hingga 8 obat untuk menguji layout single & multi-obat
  const [sampleData, setSampleData] = useState({
    header: {
      instansi: '',
      namaPasien: 'Tn. Hendra Wijaya',
      tanggal: '22/11/2026'
    },
    medicines: [
      {
        namaObat: 'Paracetamol 500mg',
        jenisSediaan: 'Tablet',
        aturanPakai: '3 x 1 Sehari',
        waktuMinum: 'Sesudah Makan',
        catatan: 'Bila demam atau nyeri'
      },
      {
        namaObat: 'Amoxicillin 500mg',
        jenisSediaan: 'Kaplet',
        aturanPakai: '3 x 1 Sehari',
        waktuMinum: 'Sesudah Makan',
        catatan: 'Habiskan (Antibiotik)'
      },
      {
        namaObat: 'Cetirizine 10mg',
        jenisSediaan: 'Tablet',
        aturanPakai: '1 x 1 Sehari',
        waktuMinum: 'Sebelum Tidur',
        catatan: 'Bila gatal / alergi'
      },
      {
        namaObat: 'Omeprazole 20mg',
        jenisSediaan: 'Kapsul',
        aturanPakai: '2 x 1 Sehari',
        waktuMinum: 'Sebelum Makan',
        catatan: 'Untuk lambung'
      },
      {
        namaObat: 'Ambroxol 30mg',
        jenisSediaan: 'Tablet',
        aturanPakai: '3 x 1 Sehari',
        waktuMinum: 'Sesudah Makan',
        catatan: 'Pengencer dahak'
      },
      {
        namaObat: 'Vitamin B Complex',
        jenisSediaan: 'Tablet',
        aturanPakai: '1 x 1 Sehari',
        waktuMinum: 'Sesudah Makan',
        catatan: ''
      },
      {
        namaObat: 'Asam Mefenamat 500mg',
        jenisSediaan: 'Kaplet',
        aturanPakai: '3 x 1 Sehari',
        waktuMinum: 'Sesudah Makan',
        catatan: 'Bila nyeri'
      },
      {
        namaObat: 'Antasida Doen',
        jenisSediaan: 'Tablet',
        aturanPakai: '3 x 1 Sehari',
        waktuMinum: 'Sebelum Makan',
        catatan: 'Kunyah dahulu'
      }
    ]
  });

  const previewCanvasRef = useRef(null);
  const templateInputRef = useRef(null);

  useEffect(() => {
    setLocalCalib(calibration);
  }, [calibration]);

  useEffect(() => {
    if (previewCanvasRef.current) {
      const previewData =
        previewMode === 'single'
          ? { ...sampleData, medicines: sampleData.medicines.slice(0, 1) }
          : { ...sampleData, medicines: sampleData.medicines.slice(0, multiSampleCount) };
      renderLabel(
        previewCanvasRef.current,
        previewData,
        fieldSchema,
        localCalib,
        templateImage,
        true
      );
    }
  }, [localCalib, fieldSchema, sampleData, templateImage, previewMode, multiSampleCount]);

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handlePrinterPropChange = (prop, value) => {
    setLocalCalib((prev) => ({
      ...prev,
      printer: {
        ...prev.printer,
        [prop]: value
      }
    }));
  };

  const handleFieldPropChange = (fieldKey, prop, value) => {
    setLocalCalib((prev) => ({
      ...prev,
      fields: {
        ...prev.fields,
        [fieldKey]: {
          ...(prev.fields?.[fieldKey] || {}),
          [prop]: value
        }
      }
    }));
  };

  const handleUploadTemplate = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.includes('png')) {
      showStatus('Harap gunakan format gambar PNG murni.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result;
      if (!dataUrl) return;

      const img = new Image();
      img.onload = async () => {
        try {
          await saveTemplate(dataUrl);
          setTemplateImage(img);
          showStatus(`Template "${file.name}" (${img.width}x${img.height}px) berhasil dipasang.`);
        } catch (err) {
          showStatus(`Gagal menyimpan template: ${err.message}`, 'error');
        }
      };
      img.src = dataUrl;
    };

    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveTemplate = async () => {
    try {
      await removeTemplate();
      setTemplateImage(null);
      showStatus('Template latar dihapus. Menggunakan bingkai cadangan.');
    } catch (err) {
      showStatus(`Gagal menghapus template: ${err.message}`, 'error');
    }
  };

  const handleSaveCalibration = async () => {
    try {
      await saveCalibration(localCalib);
      setCalibration(localCalib);
      showStatus('Pengaturan kalibrasi berhasil disimpan!');
    } catch (err) {
      showStatus(`Gagal menyimpan: ${err.message}`, 'error');
    }
  };

  const handleResetCalibration = async () => {
    if (!window.confirm('Kembalikan seluruh koordinat dan ukuran font ke nilai bawaan?')) {
      return;
    }

    try {
      const defaultCalib = getDefaultCalibration();
      await saveCalibration(defaultCalib);
      setLocalCalib(defaultCalib);
      setCalibration(defaultCalib);
      showStatus('Kalibrasi dikembalikan ke pengaturan default pabrik.');
    } catch (err) {
      showStatus(`Gagal mereset: ${err.message}`, 'error');
    }
  };

  const activeFieldConfig =
    localCalib.fields?.[selectedFieldKey] ||
    fieldSchema.find((f) => f.key === selectedFieldKey)?.defaultPrint ||
    {};

  const currentFieldSchema = fieldSchema.find((f) => f.key === selectedFieldKey);

  return (
    <div className="space-y-5">
      {/* Status banner */}
      {statusMessage && (
        <div
          className={`p-3 rounded text-xs font-semibold flex items-center gap-2 border ${
            statusMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-blue-50 text-blue-950 border-blue-200'
          }`}
        >
          <Check className="w-4 h-4 text-blue-900" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Bagian 1: Template Latar PNG & Dimensi Utama */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-blue-900" />
              Template Latar PNG
            </h3>
            {templateImage && (
              <span className="text-[10px] bg-blue-100 text-blue-900 font-bold px-2 py-0.2 rounded">
                Terpasang
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600">
            Unggah gambar latar kosong PNG (lebar 384 piksel). Template berlaku untuk etiket obat tunggal.
            Untuk multi-obat, aplikasi otomatis menggambar tabel format rapi.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => templateInputRef.current?.click()}
              className="bg-blue-900 hover:bg-blue-800 text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah Template PNG</span>
            </button>
            <input
              ref={templateInputRef}
              type="file"
              accept="image/png"
              onChange={handleUploadTemplate}
              className="hidden"
            />

            {templateImage && (
              <button
                type="button"
                onClick={handleRemoveTemplate}
                className="bg-white hover:bg-slate-50 text-rose-700 border border-slate-300 px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 transition"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus</span>
              </button>
            )}
          </div>

          {templateImage && (
            <div className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center gap-3">
              <img
                src={templateImage.src}
                alt="Thumbnail Template"
                className="h-14 w-auto border border-slate-300 rounded bg-white"
              />
              <div className="text-xs text-slate-700">
                <p className="font-bold">Template Aktif</p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {templateImage.naturalWidth} x {templateImage.naturalHeight} px
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Dimensi Kertas & Threshold */}
        <div className="lg:col-span-6 bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
            <Sliders className="w-3.5 h-3.5 text-blue-900" />
            Dimensi Kertas & Ketajaman Thermal
          </h3>

          <div className="space-y-3 text-xs">
            {/* Panjang Stiker Landscape */}
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Panjang Stiker Landscape (Tinggi Roll: 48 mm / 384 px)</span>
                <span className="font-mono text-blue-900">
                  {localCalib.printer?.lebarCanvas || 640} px (~
                  {Math.round(((localCalib.printer?.lebarCanvas || 640) * 25.4) / 203)} mm)
                </span>
              </div>
              <input
                type="range"
                min={480}
                max={800}
                step={8}
                value={localCalib.printer?.lebarCanvas || 640}
                onChange={(e) =>
                  handlePrinterPropChange('lebarCanvas', parseInt(e.target.value, 10))
                }
                className="w-full accent-blue-900"
              />
            </div>

            {/* Otomatis Panjangkan Stiker untuk Multi-Obat */}
            <div className="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-200">
              <div>
                <span className="font-bold text-slate-800 block">
                  Auto-Panjangkan Stiker (Multi-Obat)
                </span>
                <span className="text-[11px] text-slate-500">
                  Menyesuaikan panjang roll otomatis saat memuat 2+ obat
                </span>
              </div>
              <input
                type="checkbox"
                checked={localCalib.printer?.autoHeightMulti ?? true}
                onChange={(e) =>
                  handlePrinterPropChange('autoHeightMulti', e.target.checked)
                }
                className="w-4 h-4 accent-blue-900 rounded"
              />
            </div>

            {/* Threshold Monokrom */}
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Threshold Monokrom (1-Bit)</span>
                <span className="font-mono text-blue-900">
                  {localCalib.printer?.thresholdMonokrom || 140} / 255
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={210}
                step={2}
                value={localCalib.printer?.thresholdMonokrom || 140}
                onChange={(e) =>
                  handlePrinterPropChange('thresholdMonokrom', parseInt(e.target.value, 10))
                }
                className="w-full accent-blue-900"
              />
            </div>

            {/* Ukuran Font Header Pasien & Tanggal */}
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Ukuran Font Header (Pasien & Tgl)</span>
                <span className="font-mono text-blue-900">
                  {localCalib.printer?.headerFontSize || 18} px
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={28}
                step={1}
                value={localCalib.printer?.headerFontSize || 18}
                onChange={(e) =>
                  handlePrinterPropChange('headerFontSize', parseInt(e.target.value, 10))
                }
                className="w-full accent-blue-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bagian 2: Slider Koordinat & Font Per Field */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-2 gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-900" />
              {previewMode === 'single'
                ? 'Kalibrasi Posisi & Font Dinamis (Obat Tunggal)'
                : 'Kalibrasi Ukuran Font & Spasi (Multi-Obat)'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {previewMode === 'single'
                ? 'Pengaturan koordinat ini diterapkan saat mencetak etiket obat tunggal.'
                : 'Kecilkan ukuran font & jarak agar 6–8 obat muat dalam tinggi roll 48mm (384 px).'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetCalibration}
              className="text-xs text-slate-600 hover:text-slate-900 border border-slate-300 px-2.5 py-1 rounded flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Default
            </button>
            <button
              type="button"
              onClick={handleSaveCalibration}
              className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-3 py-1 rounded flex items-center gap-1 shadow-xs transition"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Kalibrasi
            </button>
          </div>
        </div>

        {/* Tab Field Skema (Mode Tunggal) atau Pilihan Jumlah Obat (Mode Multi-Obat) */}
        {previewMode === 'single' ? (
          <div className="flex flex-wrap gap-1 border-b border-slate-100 pb-2">
            {fieldSchema.map((field) => {
              const isSelected = selectedFieldKey === field.key;
              return (
                <button
                  key={field.key}
                  type="button"
                  onClick={() => setSelectedFieldKey(field.key)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {field.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2 text-xs">
            <span className="font-semibold text-slate-600">Simulasi Jumlah Obat:</span>
            {[2, 4, 6, 8].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setMultiSampleCount(count)}
                className={`px-2.5 py-1 rounded font-semibold transition ${
                  multiSampleCount === count
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {count} Obat
              </button>
            ))}
          </div>
        )}

        {/* Slider Kolom Terpilih / Multi-Obat + Live Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3 text-xs">
            {previewMode === 'single' ? (
              <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-900">
                  Kolom: {currentFieldSchema?.label}
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  key: {selectedFieldKey}
                </span>
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Posisi X (Horizontal)</span>
                  <span className="font-mono text-blue-900">{activeFieldConfig.x ?? 16} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={600}
                  value={activeFieldConfig.x ?? 20}
                  onChange={(e) =>
                    handleFieldPropChange(selectedFieldKey, 'x', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Posisi Y (Vertikal)</span>
                  <span className="font-mono text-blue-900">{activeFieldConfig.y ?? 40} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={localCalib.printer?.tinggiCanvas || 384}
                  value={activeFieldConfig.y ?? 40}
                  onChange={(e) =>
                    handleFieldPropChange(selectedFieldKey, 'y', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Ukuran Font</span>
                  <span className="font-mono text-blue-900">{activeFieldConfig.fontSize ?? 14} px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={48}
                  value={activeFieldConfig.fontSize ?? 18}
                  onChange={(e) =>
                    handleFieldPropChange(selectedFieldKey, 'fontSize', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Batas Lebar Teks Maksimal</span>
                  <span className="font-mono text-blue-900">{activeFieldConfig.maxWidth ?? 352} px</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={384}
                  value={activeFieldConfig.maxWidth ?? 352}
                  onChange={(e) =>
                    handleFieldPropChange(selectedFieldKey, 'maxWidth', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ketebalan Font
                  </label>
                  <select
                    value={activeFieldConfig.fontWeight || 'bold'}
                    onChange={(e) =>
                      handleFieldPropChange(selectedFieldKey, 'fontWeight', e.target.value)
                    }
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="bold">Tebal (Bold)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Perataan Teks
                  </label>
                  <select
                    value={activeFieldConfig.align || 'left'}
                    onChange={(e) =>
                      handleFieldPropChange(selectedFieldKey, 'align', e.target.value)
                    }
                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none"
                  >
                    <option value="left">Rata Kiri</option>
                    <option value="center">Rata Tengah</option>
                    <option value="right">Rata Kanan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Teks Awalan Otomatis (Prefix)
                </label>
                <input
                  type="text"
                  value={activeFieldConfig.prefix || ''}
                  onChange={(e) =>
                    handleFieldPropChange(selectedFieldKey, 'prefix', e.target.value)
                  }
                  placeholder="Contoh: 'Sediaan: ' atau 'Ket: '"
                  className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none"
                />
              </div>
            </div>
            ) : (
            <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-900">
                  Tata Letak Multi-Obat (Roll 48mm / 384 px)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {multiSampleCount} obat aktif
                </span>
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Ukuran Font Nama Obat & Sediaan</span>
                  <span className="font-mono text-blue-900">
                    {localCalib.printer?.multiTitleFontSize || 20} px
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={26}
                  step={1}
                  value={localCalib.printer?.multiTitleFontSize || 20}
                  onChange={(e) =>
                    handlePrinterPropChange('multiTitleFontSize', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Ukuran Font Aturan Pakai & Waktu Minum</span>
                  <span className="font-mono text-blue-900">
                    {localCalib.printer?.multiAturanFontSize || 18} px
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={24}
                  step={1}
                  value={localCalib.printer?.multiAturanFontSize || 18}
                  onChange={(e) =>
                    handlePrinterPropChange('multiAturanFontSize', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Ukuran Font Catatan</span>
                  <span className="font-mono text-blue-900">
                    {localCalib.printer?.multiNoteFontSize || 15} px
                  </span>
                </div>
                <input
                  type="range"
                  min={9}
                  max={20}
                  step={1}
                  value={localCalib.printer?.multiNoteFontSize || 15}
                  onChange={(e) =>
                    handlePrinterPropChange('multiNoteFontSize', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <span>Jarak Vertikal Antar-Obat</span>
                  <span className="font-mono text-blue-900">
                    {localCalib.printer?.multiItemSpacing ?? 5} px
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={1}
                  value={localCalib.printer?.multiItemSpacing ?? 5}
                  onChange={(e) =>
                    handlePrinterPropChange('multiItemSpacing', parseInt(e.target.value, 10))
                  }
                  className="w-full accent-blue-900"
                />
              </div>
            </div>
            )}
          </div>

          {/* Mini Canvas Preview */}
          <div className="lg:col-span-5 bg-slate-950 p-3 rounded text-center space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-bold flex items-center gap-1.5">
                <Eye className="w-3 h-3 text-blue-400" />
                Live Preview Kalibrasi
              </span>
              <div className="inline-flex rounded bg-slate-900 p-0.5 border border-slate-800 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setPreviewMode('single')}
                  className={`px-2 py-0.5 rounded transition ${
                    previewMode === 'single'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Tunggal
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('multi')}
                  className={`px-2 py-0.5 rounded transition ${
                    previewMode === 'multi'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Multi-Obat
                </button>
              </div>
            </div>

            <div className="flex justify-center bg-slate-900 p-2 rounded">
              <canvas
                ref={previewCanvasRef}
                width={localCalib.printer?.lebarCanvas || 640}
                height={localCalib.printer?.tinggiCanvas || 384}
                className="block max-w-full h-auto bg-white border border-slate-400 shadow-sm"
              />
            </div>
            <p className="text-[10px] text-slate-400">
              {previewMode === 'single'
                ? 'Pratinjau 1-Bit Monokrom obat tunggal (Tn. Hendra Wijaya - 1 Obat).'
                : `Pratinjau 1-Bit Monokrom multi-obat (Tn. Hendra Wijaya - ${multiSampleCount} Obat).`}
            </p>
          </div>
        </div>
      </div>

      {/* Bagian 3: Parameter Koneksi Bluetooth & Serial */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-3">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
          <Bluetooth className="w-3.5 h-3.5 text-blue-900" />
          Koneksi Bluetooth BLE & Serial COM
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              BLE Service UUID
            </label>
            <input
              type="text"
              value={localCalib.printer?.bleServiceUuid || ''}
              onChange={(e) => handlePrinterPropChange('bleServiceUuid', e.target.value)}
              className="w-full px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              BLE Write Characteristic UUID
            </label>
            <input
              type="text"
              value={localCalib.printer?.bleWriteCharUuid || ''}
              onChange={(e) => handlePrinterPropChange('bleWriteCharUuid', e.target.value)}
              className="w-full px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              BLE Chunk Size (Bytes)
            </label>
            <input
              type="number"
              value={localCalib.printer?.bleChunkSize || 96}
              onChange={(e) =>
                handlePrinterPropChange('bleChunkSize', parseInt(e.target.value, 10))
              }
              className="w-full px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              BLE Chunk Delay (ms)
            </label>
            <input
              type="number"
              value={localCalib.printer?.bleChunkDelayMs || 15}
              onChange={(e) =>
                handlePrinterPropChange('bleChunkDelayMs', parseInt(e.target.value, 10))
              }
              className="w-full px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded focus:bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
