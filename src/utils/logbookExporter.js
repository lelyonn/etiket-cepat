/**
 * Utilitas Ekspor Logbook Penelitian ke CSV (RFC 4180 dengan UTF-8 BOM)
 * Menjamin file rapi saat dibuka langsung di Microsoft Excel Windows tanpa masalah delimiter.
 */

export function exportLogbookToCsv(logbookEntries) {
  if (!Array.isArray(logbookEntries) || logbookEntries.length === 0) {
    throw new Error('Tidak ada data logbook untuk diekspor.');
  }

  const headers = [
    'Waktu Cetak',
    'Tanggal',
    'No Resep/RM',
    'Nama Pasien/Subjek',
    'Nama Obat & Dosis',
    'Sediaan',
    'Aturan Pakai',
    'Waktu Minum',
    'Catatan Riset',
    'Jumlah Cetak',
    'Metode Cetak'
  ];

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes(';')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = logbookEntries.map((item) => {
    return [
      escapeCsv(item.timestamp ? new Date(item.timestamp).toLocaleString('id-ID') : ''),
      escapeCsv(item.tanggal || ''),
      escapeCsv(item.noResep || ''),
      escapeCsv(item.namaPasien || ''),
      escapeCsv(item.namaObat || ''),
      escapeCsv(item.jenisSediaan || ''),
      escapeCsv(item.aturanPakai || ''),
      escapeCsv(item.waktuMinum || ''),
      escapeCsv(item.catatan || ''),
      escapeCsv(item.copies || 1),
      escapeCsv(item.printMethod || 'BLE')
    ].join(',');
  });

  // UTF-8 BOM (\uFEFF) sangat penting untuk Microsoft Excel di Windows
  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStr = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Logbook_Riset_Etiket_${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, count: logbookEntries.length };
}
