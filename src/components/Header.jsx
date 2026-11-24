import React, { useEffect, useState } from 'react';
import { Printer, Pill, Sliders, Wifi, WifiOff } from 'lucide-react';

export default function Header({ activeTab, setActiveTab, queueCount = 0 }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const tabs = [
    { id: 'print', label: 'Cetak Etiket', icon: Printer, badge: queueCount > 0 ? queueCount : null },
    { id: 'medicines', label: 'Data Master Obat', icon: Pill },
    { id: 'calibration', label: 'Kalibrasi & Printer', icon: Sliders }
  ];

  return (
    <header className="bg-slate-950 border-b border-slate-800 text-white sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand & Identity */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-blue-900 border border-blue-700 flex items-center justify-center font-bold text-white tracking-wider text-sm shadow-xs">
              EC
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  EtiketCepat
                </h1>
                <span className="text-[10px] font-mono uppercase bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                  48mm / 384px
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Generator & Pencetak Etiket Obat Thermal (T02 / AIMO)</p>
            </div>
          </div>

          {/* Navigasi Tab & Status */}
          <div className="flex items-center space-x-4">
            {/* Indikator Online/Offline - Menandakan status riil tanpa animasi denyut semu */}
            <div
              className={`flex items-center space-x-1.5 text-xs px-2.5 py-1 rounded border font-medium ${
                isOnline
                  ? 'bg-slate-900 text-slate-200 border-slate-800'
                  : 'bg-amber-950 text-amber-200 border-amber-800'
              }`}
              title={isOnline ? 'Terhubung ke jaringan' : 'Mode offline aktif, data aman di IndexedDB'}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5 text-blue-400" /> : <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </div>

            {/* Tombol Tab */}
            <nav className="flex space-x-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                        isActive ? 'bg-slate-950 text-white' : 'bg-blue-900 text-white'
                      }`}>
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
