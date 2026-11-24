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
    { id: 'medicines', label: 'Master Obat', icon: Pill },
    { id: 'calibration', label: 'Kalibrasi', icon: Sliders }
  ];

  return (
    <header className="bg-slate-950 border-b border-slate-800 text-white sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16">
          {/* Brand & Identity */}
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-blue-900 border border-blue-700 flex items-center justify-center font-bold text-white tracking-wider text-xs sm:text-sm shadow-xs shrink-0">
              EC
            </div>
            <div>
              <div className="flex items-center space-x-1.5 sm:space-x-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white">
                  EtiketCepat
                </h1>
                <span className="text-[9px] sm:text-[10px] font-mono uppercase bg-slate-800 text-slate-300 px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded border border-slate-700">
                  48mm
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                Generator & Pencetak Etiket Obat Thermal (T02 / AIMO)
              </p>
            </div>
          </div>

          {/* Navigasi Tab & Status */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* Indikator Online/Offline */}
            <div
              className={`flex items-center space-x-1 text-[11px] sm:text-xs px-2 py-1 rounded border font-medium ${
                isOnline
                  ? 'bg-slate-900 text-slate-200 border-slate-800'
                  : 'bg-amber-950 text-amber-200 border-amber-800'
              }`}
              title={isOnline ? 'Terhubung ke jaringan' : 'Mode offline aktif, data aman di IndexedDB'}
            >
              {isOnline ? <Wifi className="w-3 h-3 text-blue-400" /> : <WifiOff className="w-3 h-3 text-amber-400" />}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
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
                    className={`flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors min-h-[36px] ${
                      isActive
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                    title={tab.label}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden md:inline">{tab.label}</span>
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
