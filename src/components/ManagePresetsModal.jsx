import React, { useState } from 'react';
import { Sliders, Plus, Trash2, X, Check, RotateCcw } from 'lucide-react';

export default function ManagePresetsModal({
  isOpen,
  onClose,
  presets,
  onSavePresets,
  defaultPresets
}) {
  const [localPresets, setLocalPresets] = useState(presets);
  const [newPreset, setNewPreset] = useState({
    label: '',
    namaObat: '',
    jenisSediaan: 'Tablet',
    aturanPakai: '3 x 1 Sehari',
    waktuMinum: 'Sesudah Makan',
    catatan: ''
  });
  const [showAddForm, setShowAddForm] = useState(false);

  if (!isOpen) return null;

  const handleAddPreset = (e) => {
    e.preventDefault();
    if (!newPreset.label || !newPreset.namaObat) {
      alert('Label tombol dan Nama Obat wajib diisi!');
      return;
    }

    const updated = [...localPresets, { ...newPreset }];
    setLocalPresets(updated);
    onSavePresets(updated);
    setNewPreset({
      label: '',
      namaObat: '',
      jenisSediaan: 'Tablet',
      aturanPakai: '3 x 1 Sehari',
      waktuMinum: 'Sesudah Makan',
      catatan: ''
    });
    setShowAddForm(false);
  };

  const handleDelete = (index) => {
    const updated = localPresets.filter((_, i) => i !== index);
    setLocalPresets(updated);
    onSavePresets(updated);
  };

  const handleResetDefault = () => {
    if (window.confirm('Kembalikan tombol preset ke daftar standar awal?')) {
      setLocalPresets(defaultPresets);
      onSavePresets(defaultPresets);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-100 text-blue-900 rounded-lg">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Kelola Tombol Cepat Obat Riset
              </h2>
              <p className="text-[11px] text-slate-500">
                Atur tombol chip 1-tap autofill sesuai protokol penelitianmu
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

        {/* Konten Modal */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">
              Daftar Preset Aktif ({localPresets.length})
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-2.5 py-1 bg-blue-900 text-white font-bold rounded-lg flex items-center gap-1 hover:bg-blue-800 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Tutup Form' : 'Tambah Preset'}</span>
            </button>
          </div>

          {/* Form Tambah Preset */}
          {showAddForm && (
            <form onSubmit={handleAddPreset} className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
              <span className="font-bold text-blue-950 block text-[11px] uppercase tracking-wider">
                Preset Obat Baru
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Label Tombol</label>
                  <input
                    type="text"
                    value={newPreset.label}
                    onChange={(e) => setNewPreset({ ...newPreset, label: e.target.value })}
                    placeholder="Misal: Metformin 500"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Nama & Dosis Obat</label>
                  <input
                    type="text"
                    value={newPreset.namaObat}
                    onChange={(e) => setNewPreset({ ...newPreset, namaObat: e.target.value })}
                    placeholder="Metformin HCl 500mg"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-medium"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Sediaan</label>
                  <input
                    type="text"
                    value={newPreset.jenisSediaan}
                    onChange={(e) => setNewPreset({ ...newPreset, jenisSediaan: e.target.value })}
                    placeholder="Tablet"
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Aturan Pakai</label>
                  <input
                    type="text"
                    value={newPreset.aturanPakai}
                    onChange={(e) => setNewPreset({ ...newPreset, aturanPakai: e.target.value })}
                    placeholder="2 x 1 Sehari"
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Waktu Minum</label>
                  <input
                    type="text"
                    value={newPreset.waktuMinum}
                    onChange={(e) => setNewPreset({ ...newPreset, waktuMinum: e.target.value })}
                    placeholder="Bersama Makan"
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Catatan Riset (Opsional)</label>
                <input
                  type="text"
                  value={newPreset.catatan}
                  onChange={(e) => setNewPreset({ ...newPreset, catatan: e.target.value })}
                  placeholder="Grup Intervensi A"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-blue-900 text-white font-bold rounded-lg hover:bg-blue-800 transition"
              >
                Simpan Preset
              </button>
            </form>
          )}

          {/* List Preset */}
          <div className="space-y-1.5 max-h-56 overflow-y-auto divide-y divide-slate-100">
            {localPresets.map((p, idx) => (
              <div key={idx} className="pt-2 flex items-center justify-between text-xs hover:bg-slate-50 p-1.5 rounded">
                <div className="min-w-0 flex-1 pr-2">
                  <span className="font-bold text-slate-900 block truncate">
                    {p.label}
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate">
                    {p.namaObat} • {p.aturanPakai} • {p.waktuMinum}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(idx)}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded"
                  title="Hapus preset"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={handleResetDefault}
            className="text-[11px] text-slate-500 hover:text-slate-900 flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Bawaan</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 text-white font-bold rounded-lg text-xs hover:bg-slate-800 transition"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
