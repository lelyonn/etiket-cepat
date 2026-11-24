/**
 * Mesin Render Canvas Hemat Memori untuk EtiketCepat
 * Didesain khusus untuk thermal printer 48mm / 384 piksel @ 203 DPI.
 * Mendukung etiket tunggal maupun multi-obat dalam satu kertas/stiker,
 * serta mode Standar Farmasi: Obat Dalam (Putih) vs Obat Luar (Inverted Black Banner).
 */

/**
 * Pemotongan baris otomatis (word-wrap) untuk teks Canvas
 */
export function wrapText(ctx, text, maxWidth) {
  if (!text) return [];
  const words = String(text).split(' ');
  const lines = [];
  let currentLine = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);

    if (metrics.width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      if (ctx.measureText(word).width > maxWidth) {
        let subWord = '';
        for (const char of word) {
          if (ctx.measureText(subWord + char).width <= maxWidth) {
            subWord += char;
          } else {
            lines.push(subWord);
            subWord = char;
          }
        }
        currentLine = subWord;
      } else {
        currentLine = word;
      }
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

/**
 * Normalisasi data masukan agar mendukung multi-obat maupun backward-compatibility
 */
export function normalizeLabelData(input) {
  if (!input) {
    return {
      header: { instansi: 'INSTALASI FARMASI', namaPasien: '', noResep: '', tanggal: '', tipeEtiket: 'dalam' },
      medicines: []
    };
  }

  const tipeEtiket = input.header?.tipeEtiket || input.tipeEtiket || 'dalam';

  // Jika format baru: memiliki properti medicines array
  if (Array.isArray(input.medicines)) {
    return {
      header: {
        instansi: input.header?.instansi || 'INSTALASI FARMASI',
        namaPasien: input.header?.namaPasien || '',
        noResep: input.header?.noResep || '',
        tanggal: input.header?.tanggal || '',
        tipeEtiket
      },
      medicines: input.medicines
    };
  }

  // Jika format lama: input langsung berupa key-value fields obat tunggal
  const singleMed = { ...input };
  delete singleMed.header;
  delete singleMed.copies;
  delete singleMed.id;

  return {
    header: {
      instansi: input.header?.instansi || 'INSTALASI FARMASI',
      namaPasien: input.header?.namaPasien || '',
      noResep: input.header?.noResep || '',
      tanggal: input.header?.tanggal || '',
      tipeEtiket
    },
    medicines: [singleMed]
  };
}

/**
 * Hitung tinggi canvas yang dibutuhkan secara dinamis
 */
export function calculateRequiredHeight(labelData, calibration = {}) {
  const baseHeight = calibration.printer?.tinggiCanvas || 240;
  const autoHeight = calibration.printer?.autoHeightMulti ?? true;
  const meds = labelData.medicines || [];
  const isLuar = labelData.header?.tipeEtiket === 'luar';
  const extraLuar = isLuar ? 28 : 0;

  if (meds.length <= 1 || !autoHeight) {
    return baseHeight + extraLuar;
  }

  // Header info (~48px) + per-obat (~76px) + footer (~24px) + extraLuar
  const estimatedHeight = 48 + (meds.length * 76) + 24 + extraLuar;
  return Math.max(baseHeight + extraLuar, estimatedHeight);
}

/**
 * Gambar bingkai etiket cadangan minimalis dan header informasi
 */
function drawLabelFrame(ctx, width, height, headerInfo = {}, isMultiMed = false) {
  const isLuar = headerInfo.tipeEtiket === 'luar';

  // Latar putih bersih
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Garis batas luar presisi
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, width - 14, height - 14);

  let headerStartY = 19;
  let line1Y = 28;

  // BANNER INVERSI OBAT LUAR: Blok hitam pekat dengan teks putih tebal (Standar Permenkes)
  if (isLuar) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(8, 8, width - 16, 22);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OBAT LUAR - TIDAK BOLEH DITELAN', width / 2, 19);

    headerStartY = 41;
    line1Y = 50;
  }

  // Header Instansi
  const instansi = headerInfo.instansi || 'INSTALASI FARMASI';
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 11px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(instansi, width / 2, headerStartY);

  // Garis pemisah header
  ctx.beginPath();
  ctx.moveTo(8, line1Y);
  ctx.lineTo(width - 8, line1Y);
  ctx.stroke();

  // Sub-header informasi pasien / resep jika diisi
  const hasPatient = Boolean(headerInfo.namaPasien || headerInfo.noResep || headerInfo.tanggal);
  if (hasPatient) {
    const subheaderY = isLuar ? 55 : 33;
    const line2Y = isLuar ? 68 : 46;

    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const parts = [];
    if (headerInfo.namaPasien) parts.push(`Pasien: ${headerInfo.namaPasien}`);
    if (headerInfo.noResep) parts.push(`No: ${headerInfo.noResep}`);
    if (headerInfo.tanggal) parts.push(`Tgl: ${headerInfo.tanggal}`);

    const subheaderText = parts.join(' | ');
    ctx.fillText(subheaderText, 14, subheaderY);

    // Garis pemisah kedua di bawah nama pasien
    ctx.beginPath();
    ctx.moveTo(8, line2Y);
    ctx.lineTo(width - 8, line2Y);
    ctx.stroke();
  }

  // Footer etiket
  const footerY = height - 18;
  ctx.beginPath();
  ctx.moveTo(8, footerY - 5);
  ctx.lineTo(width - 8, footerY - 5);
  ctx.stroke();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isLuar ? 'OBAT LUAR' : 'SEMOGA LEKAS SEMBUH', width / 2, footerY + 2);
}

/**
 * Render etiket (1 obat atau multi-obat) ke elemen HTML5 Canvas
 */
export function renderLabel(
  canvas,
  rawLabelData = {},
  fieldSchema = [],
  calibration = {},
  templateImage = null,
  isMonochromePreview = false
) {
  if (!canvas) return;

  const labelData = normalizeLabelData(rawLabelData);
  const meds = labelData.medicines.filter((m) => m && m.namaObat && String(m.namaObat).trim() !== '');
  const isMulti = meds.length > 1;
  const isLuar = labelData.header?.tipeEtiket === 'luar';
  const luarOffset = isLuar ? 22 : 0;

  const width = calibration.printer?.lebarCanvas || 384;
  const height = calculateRequiredHeight(labelData, calibration);
  const threshold = calibration.printer?.thresholdMonokrom || 140;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // 1. Gambar latar belakang / bingkai
  if (templateImage && templateImage.complete && templateImage.naturalWidth > 0 && !isMulti && !isLuar) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(templateImage, 0, 0, width, height);
  } else {
    drawLabelFrame(ctx, width, height, labelData.header, isMulti);
  }

  // 2. Render Konten Obat
  const calibFields = calibration.fields || {};

  if (!isMulti) {
    // Mode Obat Tunggal (Single Medicine)
    const single = meds[0] || labelData.medicines[0] || {};
    const hasPatientSubheader = Boolean(
      labelData.header?.namaPasien || labelData.header?.noResep || labelData.header?.tanggal
    );
    const yOffset = (hasPatientSubheader ? 18 : 0) + luarOffset;

    fieldSchema.forEach((field) => {
      const rawVal = single[field.key];
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return;
      }

      const fieldConfig = calibFields[field.key] || field.defaultPrint || {};
      const x = fieldConfig.x ?? 16;
      const y = (fieldConfig.y ?? 40) + yOffset;
      const fontSize = fieldConfig.fontSize ?? 14;
      const fontWeight = fieldConfig.fontWeight ?? 'bold';
      const maxWidth = fieldConfig.maxWidth ?? (width - 32);
      const align = fieldConfig.align ?? 'left';
      const prefix = fieldConfig.prefix ?? '';

      const textToPrint = `${prefix}${rawVal}`;

      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.font = `${fontWeight} ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = align;
      ctx.textBaseline = 'top';

      const lines = wrapText(ctx, textToPrint, maxWidth);
      const lineHeight = Math.round(fontSize * 1.25);

      lines.forEach((line, index) => {
        let renderX = x;
        if (align === 'center') renderX = x + maxWidth / 2;
        else if (align === 'right') renderX = x + maxWidth;
        ctx.fillText(line, renderX, y + index * lineHeight);
      });

      ctx.restore();
    });
  } else {
    // Mode Multi-Obat dalam 1 Kertas (Multi-Medicine)
    const startY = (labelData.header.namaPasien || labelData.header.noResep ? 52 : 36) + luarOffset;
    let currentY = startY;

    meds.forEach((med, idx) => {
      ctx.save();

      // Nama Obat & Sediaan (Baris 1)
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const titleText = `${idx + 1}. ${med.namaObat}${med.jenisSediaan ? ` (${med.jenisSediaan})` : ''}`;
      ctx.fillText(titleText, 14, currentY);
      currentY += 19;

      // Aturan Pakai & Waktu Minum (Baris 2)
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      const aturanText = `${med.aturanPakai || '-'}  •  ${med.waktuMinum || '-'}`;
      ctx.fillText(aturanText, 26, currentY);
      currentY += 18;

      // Catatan Obat jika ada (Baris 3)
      if (med.catatan) {
        ctx.font = 'italic 11px system-ui, -apple-system, sans-serif';
        const noteLines = wrapText(ctx, `Ket: ${med.catatan}`, width - 42);
        noteLines.forEach((nLine) => {
          ctx.fillText(nLine, 26, currentY);
          currentY += 14;
        });
      }

      ctx.restore();

      // Garis pemisah antar-obat (kecuali item terakhir)
      if (idx < meds.length - 1) {
        currentY += 4;
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(14, currentY);
        ctx.lineTo(width - 14, currentY);
        ctx.stroke();
        ctx.restore();
        currentY += 8;
      } else {
        currentY += 6;
      }
    });
  }

  // 3. Jika mode simulasi 1-bit aktif, terapkan binarisasi monokrom
  if (isMonochromePreview) {
    applyMonochromeFilter(ctx, width, height, threshold);
  }
}

/**
 * Filter monokrom 1-bit langsung pada konteks Canvas
 */
export function applyMonochromeFilter(ctx, width, height, threshold) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 128) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
      continue;
    }

    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    const isBlack = luminance < threshold;
    const val = isBlack ? 0 : 255;

    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Konversi Canvas menjadi bitmap monokrom 1-bit untuk driver printer ESC/POS
 */
export function canvasToMonochromeBitmap(canvas, threshold = 140) {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Konteks Canvas tidak ditemukan');

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const rowBytes = Math.ceil(width / 8); // 384 / 8 = 48 bytes
  const totalBytes = rowBytes * height;
  const bitmap = new Uint8Array(totalBytes);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowBytes;
    for (let x = 0; x < width; x++) {
      const pixelIdx = (y * width + x) * 4;
      const r = data[pixelIdx];
      const g = data[pixelIdx + 1];
      const b = data[pixelIdx + 2];
      const a = data[pixelIdx + 3];

      let isBlack = false;
      if (a >= 128) {
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        isBlack = luminance < threshold;
      }

      if (isBlack) {
        const byteIndex = rowOffset + (x >> 3);
        const bitIndex = 7 - (x & 7);
        bitmap[byteIndex] |= 1 << bitIndex;
      }
    }
  }

  return {
    width,
    height,
    rowBytes,
    bitmap
  };
}

/**
 * Gabungkan seluruh antrean label secara vertikal menjadi satu file PNG panjang
 */
export async function renderBatchStripPng(
  labelQueue,
  fieldSchema,
  calibration,
  templateImage
) {
  if (!labelQueue || labelQueue.length === 0) {
    throw new Error('Antrean cetak kosong.');
  }

  const expandedLabels = [];
  labelQueue.forEach((item) => {
    const copies = Math.max(1, parseInt(item.copies, 10) || 1);
    for (let i = 0; i < copies; i++) {
      expandedLabels.push(item);
    }
  });

  const width = calibration.printer?.lebarCanvas || 384;
  const separatorHeight = 24;

  // Hitung total tinggi seluruh antrean secara tepat
  const labelHeights = expandedLabels.map((lbl) => {
    const norm = normalizeLabelData(lbl.data || lbl.values || lbl);
    return calculateRequiredHeight(norm, calibration);
  });

  const totalHeight = labelHeights.reduce((acc, h) => acc + h + separatorHeight, 0);

  const batchCanvas = document.createElement('canvas');
  batchCanvas.width = width;
  batchCanvas.height = totalHeight;
  const bCtx = batchCanvas.getContext('2d');
  if (!bCtx) throw new Error('Gagal menginisialisasi canvas batch');

  bCtx.fillStyle = '#FFFFFF';
  bCtx.fillRect(0, 0, width, totalHeight);

  const singleCanvas = document.createElement('canvas');
  let currentOffsetY = 0;

  for (let i = 0; i < expandedLabels.length; i++) {
    const item = expandedLabels[i];
    const itemData = item.data || item.values || item;
    const h = labelHeights[i];

    renderLabel(
      singleCanvas,
      itemData,
      fieldSchema,
      calibration,
      templateImage,
      false
    );

    bCtx.drawImage(singleCanvas, 0, currentOffsetY);

    // Garis pemisah gunting
    const sepY = currentOffsetY + h + 12;
    bCtx.save();
    bCtx.strokeStyle = '#000000';
    bCtx.lineWidth = 1;
    bCtx.setLineDash([6, 6]);
    bCtx.beginPath();
    bCtx.moveTo(8, sepY);
    bCtx.lineTo(width - 8, sepY);
    bCtx.stroke();

    bCtx.fillStyle = '#475569';
    bCtx.font = '10px monospace';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText(`[ GUNTING DI SINI - LABEL #${i + 1} ]`, width / 2, sepY);
    bCtx.restore();

    currentOffsetY += h + separatorHeight;
  }

  return new Promise((resolve, reject) => {
    batchCanvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Gagal membuat blob gambar batch.'));
        return;
      }
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const timeStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.href = downloadUrl;
      link.download = `EtiketCepat_Batch_${expandedLabels.length}Label_${timeStr}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
        batchCanvas.width = 0;
        batchCanvas.height = 0;
        singleCanvas.width = 0;
        singleCanvas.height = 0;
      }, 1000);

      resolve({ count: expandedLabels.length });
    }, 'image/png');
  });
}
