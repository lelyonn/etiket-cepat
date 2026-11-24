import React, { useState, useEffect } from 'react';
import { BookOpen, Download, Trash2, X, Calendar, CheckCircle2 } from 'lucide-react';
import { getResearchLogbook, clearResearchLogbook } from '../utils/storage';
import { exportLogbookToCsv } from '../utils/logbookExporter';

export default function ResearchLogbookModal({ isOpen, onClose }) {
  const [logbook, setLogbook] = useState([]);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadLogbook();
    }
  }, [isOpen]);

  const loadLogbook = async () => {
    const data = await getResearchLogbook();
    setLogbook(data);
  };

  const handleExport = () => {
    try {
      const res = exportLogbookToCsv(logbook);
      setStatusMsg(`Berhasil mengekspor ${res.count} riwayat ke CSV.`);
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err) {
      alert(`Gagal mengekspor: ${err.message}`);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Yakin ingin membersihkan seluruh riwayat logbook riset ini?')) {
      return;
    }
    await clearResearchLogbook();
    setLogbook([]);
    setStatusMsg('Logbook riset telah dibersihkan.');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-100 text-blue-900 rounded-lg">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Logbook & Riwayat Cetak Riset
              </h2>
              <p className="text-[11px] text-slate-500">
                Tercatat otomatis di penyimpanan offline untuk bukti dan rekap riset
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

        {/* Konten Logbook */}
        <div className="p-5 overflow-y-auto space-y-3 flex-1 text-xs">
          {statusMsg && (
            <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-900 font-semibold flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <span>{statusMsg}</span>
            </div>
          )}

          {logbook.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              Belum ada riwayat cetak yang tersimpan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {logbook.map((entry, idx) => (
                <div key={idx} className="p-3 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-slate-900">
                        {entry.namaPasien || 'Tanpa Nama Pasien'}
                      </span>
                      {entry.noResep && (
                        <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-mono">
                          {entry.noResep}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono">
                        {entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString('id-ID') : ''}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      <strong className="text-slate-800">{entry.namaObat}</strong>
                      {entry.jenisSediaan ? ` (${entry.jenisSediaan})` : ''} • {entry.aturanPakai}
                      {entry.catatan ? ` • Ket: ${entry.catatan}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 flex items-center space-x-2 text-[10px] font-mono text-slate-500">
                    <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded font-bold">
                      {entry.copies}x Salinan
                    </span>
                    <span>{entry.tanggal}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            disabled={logbook.length === 0}
            onClick={handleClear}
            className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center space-x-1 transition ${
              logbook.length > 0
                ? 'text-rose-600 hover:bg-rose-50'
                : 'text-slate-300 cursor-not-allowed'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan Riwayat</span>
          </button>

          <button
            type="button"
            disabled={logbook.length === 0}
            onClick={handleExport}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              logbook.length > 0
                ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV Logbook ({logbook.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
