import React, { useState, useEffect } from 'react';
import { Users, Cloud, UploadCloud, DownloadCloud, X, CheckCircle2, AlertCircle, RefreshCw, Copy, Link2 } from 'lucide-react';
import {
  getSharedRoom,
  saveSharedRoom,
  getMedicines,
  saveMedicines,
  getCustomPresets,
  saveCustomPresets,
  encodeRoomSyncCode,
  decodeRoomSyncCode
} from '../utils/storage';

export default function SharedRoomModal({ isOpen, onClose, onDataUpdated }) {
  const [roomCode, setRoomCode] = useState('');
  const [pasteSyncInput, setPasteSyncInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadRoom();
    }
  }, [isOpen]);

  const loadRoom = async () => {
    const saved = await getSharedRoom();
    setRoomCode(saved || '');
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const showStatus = (text, isError = false) => {
    if (isError) {
      setErrorMsg(text);
      setStatusMsg(null);
    } else {
      setStatusMsg(text);
      setErrorMsg(null);
    }
    setTimeout(() => {
      setStatusMsg(null);
      setErrorMsg(null);
    }, 4000);
  };

  // Upload data lokal ke Cloudflare Pages Functions
  const handlePushToCloud = async () => {
    const cleanRoom = roomCode.trim().toUpperCase();
    if (!cleanRoom) {
      showStatus('Masukkan kode ruang penelitian terlebih dahulu.', true);
      return;
    }

    setIsLoading(true);
    try {
      await saveSharedRoom(cleanRoom);
      const medicines = await getMedicines();
      const presets = await getCustomPresets();

      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room: cleanRoom,
          data: { medicines, presets }
        })
      });

      const res = await response.json();
      if (!response.ok || !res.success) {
        throw new Error(res.error || 'Gagal menyimpan ke cloud');
      }

      showStatus(`Sukses! ${medicines.length} obat & preset berhasil dibagikan ke ruang "${cleanRoom}".`);
    } catch (err) {
      showStatus(`Sinkronisasi gagal: ${err.message}`, true);
    } finally {
      setIsLoading(false);
    }
  };

  // Tarik data cloud ke lokal
  const handlePullFromCloud = async () => {
    const cleanRoom = roomCode.trim().toUpperCase();
    if (!cleanRoom) {
      showStatus('Masukkan kode ruang penelitian terlebih dahulu.', true);
      return;
    }

    setIsLoading(true);
    try {
      await saveSharedRoom(cleanRoom);
      const response = await fetch(`/api/sync?room=${encodeURIComponent(cleanRoom)}`);
      const res = await response.json();

      if (!response.ok || !res.success) {
        throw new Error(res.error || 'Gagal mengambil data dari cloud');
      }

      if (!res.data) {
        showStatus(`Ruang "${cleanRoom}" belum memiliki data obat tersimpan di cloud.`, true);
        return;
      }

      if (Array.isArray(res.data.medicines)) {
        await saveMedicines(res.data.medicines);
      }
      if (Array.isArray(res.data.presets)) {
        await saveCustomPresets(res.data.presets);
      }

      showStatus(`Sukses! Data obat & preset tim berhasil disinkronkan ke HP ini.`);
      if (onDataUpdated) await onDataUpdated();
    } catch (err) {
      showStatus(`Tarik data gagal: ${err.message}`, true);
    } finally {
      setIsLoading(false);
    }
  };

  // Salin link sinkronisasi langsung tanpa perlu server/Cloudflare D1
  const handleCopyShareLink = async () => {
    setIsLoading(true);
    try {
      const cleanRoom = roomCode.trim().toUpperCase();
      if (cleanRoom) {
        await saveSharedRoom(cleanRoom);
      }
      const medicines = await getMedicines();
      const presets = await getCustomPresets();
      const token = encodeRoomSyncCode({
        room: cleanRoom || 'TIM-KIARA',
        medicines,
        presets
      });
      const shareUrl = `${window.location.origin}/?sync=${token}`;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }

      showStatus(`Link sinkronisasi (${medicines.length} obat & preset) disalin! Tinggal kirim ke teman via WA.`);
    } catch (err) {
      showStatus(`Gagal membuat link: ${err.message}`, true);
    } finally {
      setIsLoading(false);
    }
  };

  // Terapkan link/kode sinkronisasi yang ditempel dari teman
  const handleApplyPastedCode = async () => {
    setIsLoading(true);
    try {
      const decoded = decodeRoomSyncCode(pasteSyncInput);
      if (Array.isArray(decoded.medicines)) {
        await saveMedicines(decoded.medicines);
      }
      if (Array.isArray(decoded.presets)) {
        await saveCustomPresets(decoded.presets);
      }
      if (decoded.room) {
        await saveSharedRoom(decoded.room);
        setRoomCode(decoded.room);
      }
      setPasteSyncInput('');
      const count = Array.isArray(decoded.medicines) ? decoded.medicines.length : 0;
      showStatus(`Sukses! ${count} obat & preset dari teman berhasil dimuat ke HP ini.`);
      if (onDataUpdated) await onDataUpdated();
    } catch (err) {
      showStatus(`Gagal membaca kode/link: ${err.message}`, true);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
        {/* Header Modal */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-100 text-blue-900 rounded-lg">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ruang Kolaborasi Tim Riset (Shared Room)
              </h2>
              <p className="text-[11px] text-slate-500">
                Berbagi katalog obat riset yang sama ke HP Kiara dan rekan tim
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
        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Kode Ruang Penelitian Tim (Room Code)
            </label>
            <div className="relative">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="Contoh: KIARA-LAB atau RISIK-UNS"
                className="w-full px-3 py-2 text-sm font-mono font-bold uppercase tracking-wider bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Bagikan kode ini ke rekan tim risetmu agar mereka bisa langsung menyamakan data obat di HP masing-masing.
            </p>
          </div>

          {statusMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={isLoading || !roomCode.trim()}
              onClick={handlePushToCloud}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center space-y-1.5 transition ${
                !isLoading && roomCode.trim()
                  ? 'bg-blue-900 hover:bg-blue-800 text-white border-blue-900 shadow-xs'
                  : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
              }`}
            >
              <UploadCloud className="w-5 h-5" />
              <span className="font-bold text-[11px]">Bagikan Data Lokal ke Tim</span>
              <span className="text-[10px] opacity-80">Upload obat & preset</span>
            </button>

            <button
              type="button"
              disabled={isLoading || !roomCode.trim()}
              onClick={handlePullFromCloud}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center space-y-1.5 transition ${
                !isLoading && roomCode.trim()
                  ? 'bg-white hover:bg-slate-50 text-slate-900 border-slate-300 shadow-xs'
                  : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
              }`}
            >
              <DownloadCloud className="w-5 h-5 text-blue-900" />
              <span className="font-bold text-[11px]">Tarik Data Tim ke HP Ini</span>
              <span className="text-[10px] text-slate-500">Update obat dari rekan</span>
            </button>
          </div>

          {/* BAGIKAN LANGSUNG TANPA SERVER (LINK / KODE WA) */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-900" />
                Bagikan Langsung Tanpa Server (Via Link / WA)
              </span>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleCopyShareLink}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
              >
                <Copy className="w-3 h-3" />
                <span>Salin Link Tim</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={pasteSyncInput}
                onChange={(e) => setPasteSyncInput(e.target.value)}
                placeholder="Tempel link (?sync=...) atau kode dari teman di sini..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-900"
              />
              <button
                type="button"
                disabled={isLoading || !pasteSyncInput.trim()}
                onClick={handleApplyPastedCode}
                className={`px-3 py-2 rounded-lg text-xs font-bold transition ${
                  !isLoading && pasteSyncInput.trim()
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                Muat
              </button>
            </div>
            <p className="text-[10px] text-slate-500">
              Jika server cloud belum aktif, cukup klik <strong>Salin Link Tim</strong> dan kirim ke teman. Teman tinggal buka link tersebut atau tempel di kolom di atas.
            </p>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-950 transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
