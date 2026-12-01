/**
 * Kerangka Driver Printer Thermal Phomemo T02 / AIMO (ESC/POS Raster)
 * Lebar cetak: 384 dot (48 mm @ 203 DPI)
 * Mendukung Web Bluetooth (BLE Session & Staggered Printing) & Web Serial (Bluetooth COM Port Windows)
 */

/**
 * Format bitmap 1-bit ke serangkaian paket byte ESC/POS Raster (GS v 0)
 * Dipotong otomatis menjadi blok maksimal 255 baris piksel per raster command.
 *
 * @param {Uint8Array} bitmap - Data 1-bit monokrom (384 dot / 48 byte per baris)
 * @param {number} width - Lebar gambar dalam piksel (384)
 * @param {number} height - Tinggi gambar dalam baris piksel
 * @param {number} feedLinesAkhir - Jumlah baris feed kertas di akhir cetak
 * @returns {Uint8Array} Paket byte ESC/POS lengkap
 */
export function buildEscPosRasterPayload(bitmap, width, height, feedLinesAkhir = 40) {
  const rowBytes = Math.ceil(width / 8); // 48 bytes
  const MAX_SLICE_HEIGHT = 255;
  const packets = [];

  // 1. Inisialisasi printer Phomemo T02 / ESC/POS
  packets.push(new Uint8Array([0x1b, 0x40])); // ESC @
  packets.push(new Uint8Array([0x1b, 0x61, 0x01])); // ESC a 1
  packets.push(new Uint8Array([0x1f, 0x11, 0x02, 0x04])); // Header init Phomemo T02

  // 2. Potong bitmap menjadi blok-blok maksimal 255 baris
  for (let startRow = 0; startRow < height; startRow += MAX_SLICE_HEIGHT) {
    const sliceHeight = Math.min(MAX_SLICE_HEIGHT, height - startRow);
    const sliceDataSize = rowBytes * sliceHeight;
    const sliceData = bitmap.subarray(
      startRow * rowBytes,
      startRow * rowBytes + sliceDataSize
    );

    // Header ESC/POS Raster: GS v 0 m xL xH yL yH
    const header = new Uint8Array([
      0x1d,
      0x76,
      0x30,
      0x00,
      rowBytes & 0xff,
      (rowBytes >> 8) & 0xff,
      sliceHeight & 0xff,
      (sliceHeight >> 8) & 0xff
    ]);

    packets.push(header);
    packets.push(sliceData);
  }

  // 3. Feed kertas akhir & penutup blok Phomemo T02
  const feedCount = Math.max(0, Math.min(255, parseInt(feedLinesAkhir, 10) || 40));
  if (feedCount > 0) {
    packets.push(new Uint8Array([0x1b, 0x64, feedCount]));
  }
  packets.push(new Uint8Array([0x1f, 0x11, 0x08]));
  packets.push(new Uint8Array([0x1f, 0x11, 0x0e]));
  packets.push(new Uint8Array([0x1f, 0x11, 0x07]));
  packets.push(new Uint8Array([0x1f, 0x11, 0x09]));

  // Gabungkan seluruh packet ke satu Uint8Array tunggal
  const totalLength = packets.reduce((acc, p) => acc + p.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const packet of packets) {
    combined.set(packet, offset);
    offset += packet.length;
  }

  return combined;
}

/**
 * Pembantu jeda waktu (sleep)
 */
export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Membuka koneksi sesi Bluetooth BLE tunggal untuk pencetakan berkelanjutan (shared session)
 */
export async function openBleSession(config, onStatus = () => {}) {
  const serviceUuid = (config.bleServiceUuid || '0000ff00-0000-1000-8000-00805f9b34fb').toLowerCase();
  const writeCharUuid = (config.bleWriteCharUuid || '0000ff02-0000-1000-8000-00805f9b34fb').toLowerCase();

  if (!navigator.bluetooth) {
    const errorMsg = 'Web Bluetooth API tidak didukung pada browser ini. Pastikan menggunakan Google Chrome.';
    onStatus({ level: 'error', text: errorMsg });
    throw new Error(errorMsg);
  }

  onStatus({ level: 'info', text: 'Meminta izin perangkat Bluetooth...' });

  let device;
  try {
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [serviceUuid, '0000ff00-0000-1000-8000-00805f9b34fb', '000018f0-0000-1000-8000-00805f9b34fb']
    });
  } catch (err) {
    if (err.name === 'NotFoundError') {
      onStatus({ level: 'warn', text: 'Pemilihan Bluetooth dibatalkan.' });
      return null;
    }
    onStatus({ level: 'error', text: `Gagal memilih Bluetooth: ${err.message}` });
    throw err;
  }

  onStatus({ level: 'info', text: `Terhubung ke "${device.name || 'Printer Thermal'}"...` });

  const server = await device.gatt.connect();
  let service;
  try {
    service = await server.getPrimaryService(serviceUuid);
  } catch {
    service = await server.getPrimaryService('0000ff00-0000-1000-8000-00805f9b34fb');
  }

  let characteristic;
  try {
    characteristic = await service.getCharacteristic(writeCharUuid);
  } catch {
    characteristic = await service.getCharacteristic('0000ff02-0000-1000-8000-00805f9b34fb');
  }

  return { device, server, characteristic };
}

/**
 * Mengirim satu payload etiket ke characteristic yang sudah terbuka
 */
export async function sendRasterToCharacteristic(characteristic, rasterPayload, config, onProgress = () => {}, abortSignal = null) {
  const isIosBle =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod|Bluefy/i.test(navigator.userAgent || '');
  const rawChunkSize = config.bleChunkSize || 96;
  const rawChunkDelay = config.bleChunkDelayMs || 15;
  const chunkSize = isIosBle ? Math.min(rawChunkSize, 20) : rawChunkSize;
  const chunkDelay = isIosBle ? Math.max(rawChunkDelay, 20) : rawChunkDelay;
  const totalBytes = rasterPayload.length;
  let sentBytes = 0;

  for (let offset = 0; offset < totalBytes; offset += chunkSize) {
    if (abortSignal && abortSignal.aborted) {
      throw new Error('Pencetakan dibatalkan.');
    }

    // Gunakan slice() (bukan subarray) agar setiap chunk punya ArrayBuffer sendiri (byteOffset = 0)
    // untuk kompatibilitas bridge WKWebView seperti Bluefy di iOS.
    const chunk = rasterPayload.slice(offset, Math.min(offset + chunkSize, totalBytes));
    if (characteristic.properties?.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else if (characteristic.properties?.write && characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk);
    } else if (characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }

    sentBytes += chunk.length;
    const progress = Math.round((sentBytes / totalBytes) * 100);
    onProgress(progress, sentBytes, totalBytes);

    if (chunkDelay > 0 && offset + chunkSize < totalBytes) {
      await sleep(chunkDelay);
    }
  }

  return { success: true, totalBytes };
}

/**
 * Menutup sesi Bluetooth secara aman
 */
export function closeBleSession(session, onStatus = () => {}) {
  try {
    if (session && session.device && session.device.gatt && session.device.gatt.connected) {
      session.device.gatt.disconnect();
      onStatus({ level: 'info', text: 'Koneksi BLE ditutup dengan aman.' });
    }
  } catch (err) {
    console.warn('Gagal menutup koneksi BLE:', err);
  }
}

/**
 * Cetak data raster melalui Web Bluetooth API (BLE) - Mode Satuan / Monolitik
 */
export async function printViaBluetooth(rasterPayload, config, onStatus = () => {}) {
  const session = await openBleSession(config, onStatus);
  if (!session) return { success: false, cancelled: true };

  try {
    onStatus({
      level: 'info',
      text: `Mengirim ${rasterPayload.length} bytes ke printer...`,
      progress: 0
    });

    const res = await sendRasterToCharacteristic(
      session.characteristic,
      rasterPayload,
      config,
      (progress, sent, total) => {
        onStatus({
          level: 'progress',
          text: `Terkirim ${sent}/${total} byte (${progress}%)`,
          progress
        });
      }
    );

    onStatus({ level: 'success', text: 'Cetak BLE berhasil selesai!', progress: 100 });
    return res;
  } catch (err) {
    onStatus({ level: 'error', text: `Error transmisi BLE: ${err.message}` });
    throw err;
  } finally {
    closeBleSession(session, onStatus);
  }
}

/**
 * Cetak data raster melalui Web Serial API (Bluetooth COM Port Windows)
 */
export async function printViaSerial(rasterPayload, config, onStatus = () => {}) {
  const baudRate = parseInt(config.serialBaudRate, 10) || 9600;

  if (!navigator.serial) {
    const errorMsg = 'Web Serial API tidak didukung pada browser ini. Pastikan Google Chrome desktop.';
    onStatus({ level: 'error', text: errorMsg });
    throw new Error(errorMsg);
  }

  onStatus({ level: 'info', text: 'Membuka dialog pemilihan COM Port serial...' });

  let port;
  try {
    port = await navigator.serial.requestPort();
  } catch (err) {
    if (err.name === 'NotFoundError') {
      onStatus({ level: 'warn', text: 'Pemilihan port serial dibatalkan pengguna.' });
      return { success: false, cancelled: true };
    }
    onStatus({ level: 'error', text: `Gagal memilih port serial: ${err.message}` });
    throw err;
  }

  onStatus({ level: 'info', text: `Membuka port serial pada ${baudRate} baud...` });

  try {
    await port.open({ baudRate });
    onStatus({ level: 'info', text: 'Port serial terbuka. Menyiapkan stream pengiriman...' });

    const writer = port.writable.getWriter();
    const totalBytes = rasterPayload.length;
    const chunkSize = 512;
    let sentBytes = 0;

    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      // Gunakan slice() (bukan subarray) agar setiap chunk punya ArrayBuffer sendiri (byteOffset = 0)
    // untuk kompatibilitas bridge WKWebView seperti Bluefy di iOS.
    const chunk = rasterPayload.slice(offset, Math.min(offset + chunkSize, totalBytes));
      await writer.write(chunk);
      sentBytes += chunk.length;

      const progress = Math.round((sentBytes / totalBytes) * 100);
      onStatus({
        level: 'progress',
        text: `Serial terkirim ${sentBytes}/${totalBytes} byte (${progress}%)`,
        progress
      });

      await sleep(5);
    }

    writer.releaseLock();
    await sleep(300);
    onStatus({ level: 'success', text: 'Cetak via COM Port berhasil selesai!', progress: 100 });
    return { success: true, totalBytes };
  } catch (err) {
    onStatus({ level: 'error', text: `Error transmisi Serial: ${err.message}` });
    throw err;
  } finally {
    try {
      if (port) {
        await port.close();
        onStatus({ level: 'info', text: 'Port serial ditutup dengan bersih.' });
      }
    } catch {
      // ignore
    }
  }
}
