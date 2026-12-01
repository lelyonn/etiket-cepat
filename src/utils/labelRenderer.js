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
      header: { instansi: '', namaPasien: '', noResep: '', tanggal: '', tipeEtiket: 'dalam' },
      medicines: []
    };
  }

  const tipeEtiket = input.header?.tipeEtiket || input.tipeEtiket || 'dalam';

  // Jika format baru: memiliki properti medicines array
  if (Array.isArray(input.medicines)) {
    return {
      header: {
        instansi: input.header?.instansi || '',
        namaPasien: input.header?.namaPasien || '',
        noResep: '',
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
      instansi: input.header?.instansi || '',
      namaPasien: input.header?.namaPasien || '',
      noResep: '',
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
  const baseHeight = calibration.printer?.tinggiCanvas || 384;
  const autoHeight = calibration.printer?.autoHeightMulti ?? true;
  const meds = labelData.medicines || [];
  const isLuar = labelData.header?.tipeEtiket === 'luar';
  const isLandscape = (calibration.printer?.orientasi || 'landscape') === 'landscape';

  if (isLandscape) {
    // Pada mode landscape, tinggi canvas = lebar fisik roll thermal (384 px)
    return baseHeight;
  }

  const extraLuar = isLuar ? 28 : 0;
  if (meds.length <= 1 || !autoHeight) {
    return baseHeight + extraLuar;
  }

  const estimatedHeight = 48 + (meds.length * 76) + 24 + extraLuar;
  return Math.max(baseHeight + extraLuar, estimatedHeight);
}

/**
 * Gambar bingkai etiket cadangan minimalis dan header informasi (Landscape)
 */
function drawLabelFrame(ctx, width, height, headerInfo = {}, calibration = {}) {
  const isLuar = headerInfo.tipeEtiket === 'luar';
  const instansi = (headerInfo.instansi || '').trim();
  const hasInstansi = instansi !== '';
  const headerFontSize = calibration.printer?.headerFontSize || 18;

  // Latar putih bersih
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Garis batas luar presisi
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, width - 14, height - 14);

  let cursorY = 10;

  // BANNER INVERSI OBAT LUAR: Blok hitam pekat dengan teks putih tebal (Standar Permenkes)
  if (isLuar) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(8, 8, width - 16, 28);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OBAT LUAR - TIDAK BOLEH DITELAN', width / 2, 22);

    cursorY = 38;
  }

  // Header Instansi (hanya digambar jika diisi)
  if (hasInstansi) {
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(instansi, width / 2, cursorY + 10);

    const line1Y = cursorY + 22;
    ctx.beginPath();
    ctx.moveTo(8, line1Y);
    ctx.lineTo(width - 8, line1Y);
    ctx.stroke();

    cursorY = line1Y + 4;
  }

  // Sub-header informasi pasien & tanggal (tanpa No. Resep / RM)
  const hasPatient = Boolean(headerInfo.namaPasien || headerInfo.tanggal);
  if (hasPatient) {
    const subheaderY = cursorY + 4;
    const line2Y = cursorY + headerFontSize + 11;

    ctx.fillStyle = '#000000';
    ctx.font = `bold ${headerFontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const parts = [];
    if (headerInfo.namaPasien) parts.push(`Pasien: ${headerInfo.namaPasien}`);
    if (headerInfo.tanggal) parts.push(`Tgl: ${headerInfo.tanggal}`);

    const subheaderText = parts.join('   |   ');
    ctx.fillText(subheaderText, 18, subheaderY);

    // Garis pemisah di bawah nama pasien
    ctx.beginPath();
    ctx.moveTo(8, line2Y);
    ctx.lineTo(width - 8, line2Y);
    ctx.stroke();
  }

  // Footer etiket
  const footerLineY = height - 32;
  ctx.beginPath();
  ctx.moveTo(8, footerLineY);
  ctx.lineTo(width - 8, footerLineY);
  ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isLuar ? 'OBAT LUAR' : 'SEMOGA LEKAS SEMBUH', width / 2, height - 18);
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
  const hasInstansi = Boolean((labelData.header?.instansi || '').trim());
  const luarOffset = isLuar ? 28 : 0;
  const instansiOffset = hasInstansi ? 24 : 0;

  const width = calibration.printer?.lebarCanvas || 640;
  const height = calculateRequiredHeight(labelData, calibration);
  const threshold = calibration.printer?.thresholdMonokrom || 140;
  const headerFontSize = calibration.printer?.headerFontSize || 18;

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
    drawLabelFrame(ctx, width, height, labelData.header, calibration);
  }

  // 2. Render Konten Obat
  const calibFields = calibration.fields || {};

  if (!isMulti) {
    // Mode Obat Tunggal (Single Medicine)
    const single = meds[0] || labelData.medicines[0] || {};
    const hasPatientSubheader = Boolean(
      labelData.header?.namaPasien || labelData.header?.tanggal
    );
    const yOffset = (hasPatientSubheader ? headerFontSize + 7 : 0) + instansiOffset + luarOffset;

    fieldSchema.forEach((field) => {
      const rawVal = single[field.key];
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return;
      }

      const fieldConfig = calibFields[field.key] || field.defaultPrint || {};
      const x = fieldConfig.x ?? 20;
      const y = (fieldConfig.y ?? 26) + yOffset;
      const fontSize = fieldConfig.fontSize ?? 20;
      const fontWeight = fieldConfig.fontWeight ?? 'bold';
      const maxWidth = fieldConfig.maxWidth ?? (width - 40);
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
    // Mode Multi-Obat dalam 1 Kertas Landscape
    const titleFontSize = calibration.printer?.multiTitleFontSize || 20;
    const aturanFontSize = calibration.printer?.multiAturanFontSize || 18;
    const noteFontSize = calibration.printer?.multiNoteFontSize || 15;
    const itemSpacing = calibration.printer?.multiItemSpacing ?? 5;

    const titleStep = Math.round(titleFontSize * 1.25);
    const aturanStep = Math.round(aturanFontSize * 1.28);
    const noteStep = Math.round(noteFontSize * 1.2);

    const hasPatientSubheader = Boolean(labelData.header?.namaPasien || labelData.header?.tanggal);
    const startY = (hasPatientSubheader ? (headerFontSize + 29) : 20) + instansiOffset + luarOffset;
    let currentY = startY;

    meds.forEach((med, idx) => {
      ctx.save();

      // Nama Obat & Sediaan (Baris 1)
      ctx.fillStyle = '#000000';
      ctx.font = `bold ${titleFontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const titleText = `${idx + 1}. ${med.namaObat}${med.jenisSediaan ? ` (${med.jenisSediaan})` : ''}`;
      ctx.fillText(titleText, 18, currentY, width - 36);
      currentY += titleStep;

      // Aturan Pakai & Waktu Minum (Baris 2)
      ctx.font = `bold ${aturanFontSize}px system-ui, -apple-system, sans-serif`;
      const aturanText = `${med.aturanPakai || '-'}  •  ${med.waktuMinum || '-'}`;
      ctx.fillText(aturanText, 34, currentY, width - 52);
      currentY += aturanStep;

      // Catatan Obat jika ada (Baris 3)
      if (med.catatan) {
        ctx.font = `italic ${noteFontSize}px system-ui, -apple-system, sans-serif`;
        const noteLines = wrapText(ctx, `Ket: ${med.catatan}`, width - 52);
        noteLines.forEach((nLine) => {
          ctx.fillText(nLine, 34, currentY);
          currentY += noteStep;
        });
      }

      ctx.restore();

      // Garis pemisah antar-obat (kecuali item terakhir)
      if (idx < meds.length - 1) {
        currentY += itemSpacing;
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(18, currentY);
        ctx.lineTo(width - 18, currentY);
        ctx.stroke();
        ctx.restore();
        currentY += itemSpacing + 4;
      } else {
        currentY += itemSpacing + 3;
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
 * Putar canvas landscape 90 derajat searah jarum jam agar lebarnya cocok
 * dengan printhead 48mm / 384 piksel sebelum dikonversi ke ESC/POS raster.
 */
export function rotateCanvasForThermalPrint(sourceCanvas) {
  if (!sourceCanvas || sourceCanvas.width <= sourceCanvas.height) {
    return sourceCanvas;
  }

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = sourceCanvas.height;
  rotCanvas.height = sourceCanvas.width;

  const rCtx = rotCanvas.getContext('2d', { willReadFrequently: true });
  if (!rCtx) return sourceCanvas;

  rCtx.fillStyle = '#FFFFFF';
  rCtx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
  rCtx.translate(rotCanvas.width, 0);
  rCtx.rotate(Math.PI / 2);
  rCtx.drawImage(sourceCanvas, 0, 0);

  return rotCanvas;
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

  const width = calibration.printer?.lebarCanvas || 640;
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
