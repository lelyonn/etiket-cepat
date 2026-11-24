import React, { useState, useRef } from 'react';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Upload,
  Download,
  Database,
  FileSpreadsheet,
  Check,
  X,
  AlertTriangle
} from 'lucide-react';
import { saveMedicines, exportAllData, importAllData } from '../utils/storage';

export default function MedicineTab({
  fieldSchema,
  medicines,
  setMedicines,
  onRefreshAll
}) {
  const [search, setSearch] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | 'import' | null
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [formData, setFormData] = useState({});
  const [feedback, setFeedback] = useState(null);

  const [importPreview, setImportPreview] = useState([]);
  const fileInputRef = useRef(null);
  const backupInputRef = useRef(null);

  const filteredMedicines = medicines.filter((m) => {
    const q = search.toLowerCase();
    return (
      (m.namaObat && m.namaObat.toLowerCase().includes(q)) ||
      (m.jenisSediaan && m.jenisSediaan.toLowerCase().includes(q)) ||
      (m.aturanPakai && m.aturanPakai.toLowerCase().includes(q)) ||
      (m.catatan && m.catatan.toLowerCase().includes(q))
    );
  });

  const showNotification = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const openAddModal = () => {
    const initial = {};
    fieldSchema.forEach((f) => {
      initial[f.key] = '';
    });
    setFormData(initial);
    setEditingMedicine(null);
    setModalMode('add');
  };

  const openEditModal = (medicine) => {
    const initial = {};
    fieldSchema.forEach((f) => {
      initial[f.key] = medicine[f.key] || '';
    });
    setFormData(initial);
    setEditingMedicine(medicine);
    setModalMode('edit');
  };

  const handleSaveMedicine = async (e) => {
    e.preventDefault();
    const primaryKey = fieldSchema[0]?.key || 'namaObat';
    if (!formData[primaryKey] || String(formData[primaryKey]).trim() === '') {
      showNotification('error', 'Nama obat wajib diisi!');
      return;
    }

    try {
      let updatedList = [];
      if (modalMode === 'add') {
        const newMed = {
          id: `med-${Date.now()}`,
          ...formData
        };
        updatedList = [newMed, ...medicines];
        showNotification('success', `Obat "${formData[primaryKey]}" berhasil ditambahkan.`);
      } else if (modalMode === 'edit' && editingMedicine) {
        updatedList = medicines.map((m) =>
          m.id === editingMedicine.id ? { ...m, ...formData } : m
        );
        showNotification('success', `Obat "${formData[primaryKey]}" berhasil diperbarui.`);
      }

      await saveMedicines(updatedList);
      setMedicines(updatedList);
      setModalMode(null);
    } catch (err) {
      showNotification('error', `Gagal menyimpan: ${err.message}`);
    }
  };

  const handleDeleteMedicine = async (med) => {
    if (!window.confirm(`Yakin ingin menghapus "${med.namaObat}" dari master obat?`)) {
      return;
    }

    try {
      const updatedList = medicines.filter((m) => m.id !== med.id);
      await saveMedicines(updatedList);
      setMedicines(updatedList);
      showNotification('success', `Obat "${med.namaObat}" berhasil dihapus.`);
    } catch (err) {
      showNotification('error', `Gagal menghapus: ${err.message}`);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const headers = fieldSchema.map((f) => f.key).join(',');
    const sampleRow = fieldSchema.map((f) => `"${f.placeholder || f.label}"`).join(',');
    const csvContent = `data:text/csv;charset=utf-8,${headers}\n${sampleRow}\n"Paracetamol 500mg","Tablet","3 x 1 Sehari","Sesudah Makan","Bila demam"`;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'template_master_obat.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (!content) return;

      try {
        let parsed = [];
        if (file.name.endsWith('.json')) {
          const raw = JSON.parse(content);
          parsed = Array.isArray(raw) ? raw : (raw.medicines || []);
        } else {
          const lines = content.split(/\r?\n/).filter((l) => l.trim() !== '');
          if (lines.length > 1) {
            const rawHeaders = lines[0].split(',').map((h) => h.replace(/["']/g, '').trim());
            for (let i = 1; i < lines.length; i++) {
              const rowValues = lines[i].split(',').map((v) => v.replace(/^"|"$/g, '').trim());
              const rowObj = {};
              rawHeaders.forEach((h, hIdx) => {
                rowObj[h] = rowValues[hIdx] || '';
              });
              if (rowObj.namaObat || rowObj[fieldSchema[0]?.key]) {
                parsed.push(rowObj);
              }
            }
          }
        }

        if (parsed.length === 0) {
          throw new Error('Tidak ada data obat valid yang ditemukan dalam berkas.');
        }

        const prepared = parsed.map((item, idx) => ({
          id: item.id || `import-${Date.now()}-${idx}`,
          ...item
        }));

        setImportPreview(prepared);
        setModalMode('import');
      } catch (err) {
        showNotification('error', `Gagal membaca file: ${err.message}`);
      }
    };

    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (importPreview.length === 0) return;
    try {
      const mergedList = [...importPreview, ...medicines];
      const unique = [];
      const seen = new Set();
      mergedList.forEach((m) => {
        const key = (m.namaObat || '').toLowerCase().trim();
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(m);
        }
      });

      await saveMedicines(unique);
      setMedicines(unique);
      setModalMode(null);
      setImportPreview([]);
      showNotification('success', `Berhasil mengimpor ${importPreview.length} data obat baru!`);
    } catch (err) {
      showNotification('error', `Gagal memproses impor: ${err.message}`);
    }
  };

  const handleExportBackup = async () => {
    try {
      const res = await exportAllData();
      showNotification('success', `Backup sistem berhasil diunduh (${res.count} obat).`);
    } catch (err) {
      showNotification('error', `Gagal mengekspor backup: ${err.message}`);
    }
  };

  const handleRestoreBackupFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result;
      if (!content) return;
      try {
        const res = await importAllData(content);
        showNotification(
          'success',
          `Pemulihan berhasil! (${res.medicineCount} obat, template: ${res.hasTemplate ? 'Ada' : 'Kosong'})`
        );
        if (onRefreshAll) {
          await onRefreshAll();
        }
      } catch (err) {
        showNotification('error', `Gagal memulihkan backup: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded text-xs font-semibold flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-blue-50 text-blue-950 border-blue-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-blue-900" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bar Atas: Pencarian, Tambah Obat, Impor Massal & Backup */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari obat berdasarkan nama, sediaan, aturan pakai..."
            className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:border-blue-900 font-medium"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className="bg-blue-900 hover:bg-blue-800 active:bg-blue-950 text-white px-3 py-2 rounded text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Obat</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-2 rounded text-xs font-semibold flex items-center gap-1.5 transition"
            title="Impor dari berkas .CSV atau .JSON"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-900" />
            <span>Impor CSV/JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportBackup}
            className="bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 rounded text-xs font-semibold flex items-center gap-1.5 transition"
            title="Download seluruh data obat, kalibrasi, dan template ke file JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup Sistem</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-2 rounded text-xs font-semibold flex items-center gap-1.5 transition"
            title="Pulihkan seluruh data dari file JSON backup"
          >
            <Upload className="w-3.5 h-3.5 text-slate-600" />
            <span>Restore Backup</span>
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            onChange={handleRestoreBackupFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Tabel Master Obat */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>
            Daftar Master Obat ({filteredMedicines.length} dari {medicines.length} total)
          </span>
          <span className="text-[11px] text-slate-400">
            Tersimpan di IndexedDB browser laptop
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs divide-y divide-slate-200">
            <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3">No</th>
                <th className="py-2.5 px-3">Nama Obat & Dosis</th>
                <th className="py-2.5 px-3">Sediaan</th>
                <th className="py-2.5 px-3">Aturan Pakai</th>
                <th className="py-2.5 px-3">Waktu Minum</th>
                <th className="py-2.5 px-3">Catatan / Peringatan</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredMedicines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Tidak ditemukan data obat yang cocok dengan pencarian "{search}".
                  </td>
                </tr>
              ) : (
                filteredMedicines.map((med, idx) => (
                  <tr key={med.id || idx} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{med.namaObat}</td>
                    <td className="py-2.5 px-3">
                      <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded text-[11px]">
                        {med.jenisSediaan || '-'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-blue-900">
                      {med.aturanPakai || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{med.waktuMinum || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                      {med.catatan || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(med)}
                        className="p-1 text-blue-800 hover:bg-blue-50 rounded"
                        title="Edit obat"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMedicine(med)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title="Hapus obat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: TAMBAH / EDIT OBAT */}
      {(modalMode === 'add' || modalMode === 'edit') && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-5 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-900" />
                {modalMode === 'add' ? 'Tambah Master Obat Baru' : 'Edit Data Master Obat'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMedicine} className="space-y-3">
              {fieldSchema.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {field.label}
                    {field.required && <span className="text-rose-500 ml-1">*</span>}
                  </label>
                  <input
                    type="text"
                    value={formData[field.key] || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, [field.key]: e.target.value })
                    }
                    placeholder={field.placeholder || `Masukkan ${field.label}...`}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-900 font-medium"
                  />
                  {field.quickOptions && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {field.quickOptions.slice(0, 5).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setFormData({ ...formData, [field.key]: opt })}
                          className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded shadow-xs"
                >
                  {modalMode === 'add' ? 'Simpan Obat' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRATINJAU IMPOR MASSAL */}
      {modalMode === 'import' && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-xl w-full p-5 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-900" />
                  Pratinjau Impor Data Obat
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ditemukan {importPreview.length} data obat dari berkas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded divide-y divide-slate-100 text-xs">
              {importPreview.map((item, idx) => (
                <div key={idx} className="p-2 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">
                      {idx + 1}. {item.namaObat || 'Tanpa Nama'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {item.jenisSediaan} • {item.aturanPakai} • {item.waktuMinum}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="text-xs text-blue-900 hover:underline flex items-center gap-1 font-semibold"
              >
                <Download className="w-3 h-3" />
                Unduh Contoh CSV
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-4 py-1.5 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded shadow-xs"
                >
                  Konfirmasi & Gabungkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
