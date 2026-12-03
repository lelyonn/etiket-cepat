import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import PrintTab from './components/PrintTab';
import MedicineTab from './components/MedicineTab';
import CalibrationTab from './components/CalibrationTab';
import { DEFAULT_FIELD_SCHEMA } from './config/appConfig';
import {
  getCalibration,
  getMedicines,
  getTemplate,
  saveMedicines,
  saveCustomPresets,
  saveSharedRoom,
  decodeRoomSyncCode
} from './utils/storage';

export default function App() {
  const [activeTab, setActiveTab] = useState('print');
  const [fieldSchema, setFieldSchema] = useState(DEFAULT_FIELD_SCHEMA);
  const [calibration, setCalibration] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [templateImage, setTemplateImage] = useState(null);
  const [queue, setQueue] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const loadInitialData = useCallback(async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const syncToken = params.get('sync');
      if (syncToken) {
        try {
          const decoded = decodeRoomSyncCode(syncToken);
          if (Array.isArray(decoded.medicines)) {
            await saveMedicines(decoded.medicines);
          }
          if (Array.isArray(decoded.presets)) {
            await saveCustomPresets(decoded.presets);
          }
          if (decoded.room) {
            await saveSharedRoom(decoded.room);
          }
          window.history.replaceState({}, '', window.location.pathname);
        } catch (syncErr) {
          console.error('Gagal memproses link sinkronisasi:', syncErr);
        }
      }

      const [calibData, medsData, templateDataUrl] = await Promise.all([
        getCalibration(),
        getMedicines(),
        getTemplate()
      ]);

      setCalibration(calibData);
      setMedicines(medsData);

      if (templateDataUrl) {
        const img = new Image();
        img.onload = () => setTemplateImage(img);
        img.src = templateDataUrl;
      } else {
        setTemplateImage(null);
      }
    } catch (err) {
      console.error('Gagal membaca IndexedDB:', err);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  if (!isLoaded || !calibration) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-3">
        <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-semibold tracking-wider uppercase text-slate-400">
          Memuat Sistem EtiketCepat...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-800 antialiased font-sans">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        queueCount={queue.reduce((acc, q) => acc + (q.copies || 1), 0)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === 'print' && (
          <PrintTab
            fieldSchema={fieldSchema}
            calibration={calibration}
            medicines={medicines}
            templateImage={templateImage}
            queue={queue}
            setQueue={setQueue}
            onRefreshAll={loadInitialData}
          />
        )}

        {activeTab === 'medicines' && (
          <MedicineTab
            fieldSchema={fieldSchema}
            medicines={medicines}
            setMedicines={setMedicines}
            onRefreshAll={loadInitialData}
          />
        )}

        {activeTab === 'calibration' && (
          <CalibrationTab
            fieldSchema={fieldSchema}
            calibration={calibration}
            setCalibration={setCalibration}
            templateImage={templateImage}
            setTemplateImage={setTemplateImage}
            onRefreshAll={loadInitialData}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-3 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px]">
          <span>
            <strong className="text-slate-800 font-bold">EtiketCepat</strong> • Driver ESC/POS Thermal 384px (48mm T02/AIMO)
          </span>
          <span className="text-slate-500 font-medium">
            Multi-Obat per Kertas • 100% Offline IndexedDB • Bebas Ketergantungan CDN
          </span>
        </div>
      </footer>
    </div>
  );
}
