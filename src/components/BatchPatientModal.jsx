import React, { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, X, Check, AlertCircle, Layers, FileText } from 'lucide-react';
import { parseSpreadsheetFile, mapRowsToQueue } from '../utils/batchImporter';

export default function BatchPatientModal({ isOpen, onClose, onImportToQueue }) {
  const [file, setFile] = useState(null);
  const [rawRows, setRawRows] = useState([]);
  const [previewQueue, setPreviewQueue] = useState([]);
  const [groupByPatient, setGroupByPatient] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleFileSelect = async (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setError(null);
    setIsLoading(true);
    setFile(selectedFile);

    try {
      const rows = await parseSpreadsheetFile(selectedFile);
      setRawRows(rows);
      const generated = mapRowsToQueue(rows, { groupByPatient });
      setPreviewQueue(generated);
    } catch (err) {
      setError(err.message || 'Gagal membaca berkas spreadsheet.');
      setRawRows([]);
      setPreviewQueue([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleGroup = (grouped) => {
    setGroupByPatient(grouped);
    if (rawRows.length > 0) {
      try {
        const generated = mapRowsToQueue(rawRows, { groupByPatient: grouped });
        setPreviewQueue(generated);
      } catch (err) {
        setError(err.message);
      }
    }
  };

  const handleApply = () => {
    if (previewQueue.length === 0) return;
    onImportToQueue(previewQueue);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-100 text-blue-900 rounded-lg">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Impor Pasien Riset Massal (Batch Importer)
              </h2>
              <p className="text-[11px] text-slate-500">
                Mendukung file Excel (.xlsx, .xls) dan CSV otomatis terisi ke antrean
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Isi Modal */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Area Upload File */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 rounded-xl p-5 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-2"
          >
            <Upload className="w-8 h-8 text-blue-800" />
            <div className="text-xs text-slate-700 font-semibold">
              {file ? file.name : 'Klik untuk memilih atau seret file Excel/CSV ke sini'}
            </div>
            <p className="text-[10px] text-slate-500">
              Format kolom otomatis dikenali: Nama Pasien, No. RM/Resep, Nama Obat, Sediaan, Aturan Pakai, Catatan
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          {/* Opsi Penggabungan */}
          {rawRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
              <span className="font-semibold text-slate-700">
                Ditemukan {rawRows.length} baris data pasien
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleToggleGroup(false)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                    !groupByPatient
                      ? 'bg-blue-900 text-white font-bold shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  1 Baris = 1 Stiker
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleGroup(true)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                    groupByPatient
                      ? 'bg-blue-900 text-white font-bold shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Gabung Multi-Obat per Pasien
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Tabel Pratinjau Antrean */}
          {previewQueue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">
                  Pratinjau Hasil Konversi ({previewQueue.length} Stiker Etiket)
                </span>
                <span className="text-[11px] text-slate-500">
                  Total {previewQueue.reduce((acc, q) => acc + (q.copies || 1), 0)} lembar cetak
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100 text-xs">
                {previewQueue.slice(0, 100).map((item, idx) => {
                  const header = item.data?.header || {};
                  const meds = item.data?.medicines || [];
                  return (
                    <div key={idx} className="p-2.5 hover:bg-slate-50 flex items-center justify-between">
                      <div className="min-w-0 flex-1 pr-3">
                        <p className="font-bold text-slate-900 truncate">
                          #{idx + 1}. {header.namaPasien || 'Tanpa Nama'} {header.noResep ? `(${header.noResep})` : ''}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {meds.map((m) => `${m.namaObat} [${m.aturanPakai || '-'}]`).join(' • ')}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-mono font-bold bg-blue-50 text-blue-900 px-2 py-0.5 rounded border border-blue-200">
                        {meds.length} Obat • {item.copies}x
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={previewQueue.length === 0 || isLoading}
            onClick={handleApply}
            className={`px-5 py-2 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              previewQueue.length > 0 && !isLoading
                ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Masukkan {previewQueue.length} Stiker ke Antrean</span>
          </button>
        </div>
      </div>
    </div>
  );
}
