/**
 * Kerangka Driver Printer Thermal Phomemo T02 / AIMO (ESC/POS Raster)
 * Lebar cetak: 384 dot (48 mm @ 203 DPI)
 * Mendukung Web Bluetooth (BLE) & Web Serial (Bluetooth COM Port Windows)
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

  // 1. Inisialisasi printer: ESC @ (1B 40)
  packets.push(new Uint8Array([0x1b, 0x40]));

  // 2. Potong bitmap menjadi blok-blok maksimal 255 baris
  for (let startRow = 0; startRow < height; startRow += MAX_SLICE_HEIGHT) {
    const sliceHeight = Math.min(MAX_SLICE_HEIGHT, height - startRow);
    const sliceDataSize = rowBytes * sliceHeight;
    const sliceData = bitmap.subarray(
      startRow * rowBytes,
      startRow * rowBytes + sliceDataSize
    );

    // Header ESC/POS Raster: GS v 0 m xL xH yL yH
    // 0x1D, 0x76, 0x30, 0x00, xL (48), xH (0), yL (sliceHeight), yH (0)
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

  // 3. Feed kertas akhir: ESC d n (1B 64 n)
  const feedCount = Math.max(0, Math.min(255, parseInt(feedLinesAkhir, 10) || 40));
  if (feedCount > 0) {
    packets.push(new Uint8Array([0x1b, 0x64, feedCount]));
  }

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
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Cetak data raster melalui Web Bluetooth API (BLE)
 *
 * @param {Uint8Array} rasterPayload - Data byte ESC/POS lengkap
 * @param {Object} config - Pengaturan printer (UUID BLE, chunk size, delay)
 * @param {Function} onStatus - Callback untuk status langkah demi langkah
 */
export async function printViaBluetooth(rasterPayload, config, onStatus = () => {}) {
  const serviceUuid = (config.bleServiceUuid || '0000ff00-0000-1000-8000-00805f9b34fb').toLowerCase();
  const writeCharUuid = (config.bleWriteCharUuid || '0000ff02-0000-1000-8000-00805f9b34fb').toLowerCase();
  const chunkSize = config.bleChunkSize || 96;
  const chunkDelay = config.bleChunkDelayMs || 15;

  if (!navigator.bluetooth) {
    const errorMsg = 'Web Bluetooth API tidak didukung pada browser ini. Pastikan menggunakan Google Chrome desktop.';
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
      onStatus({ level: 'warn', text: 'Pemilihan perangkat Bluetooth dibatalkan pengguna.' });
      return { success: false, cancelled: true };
    }
    onStatus({ level: 'error', text: `Gagal memilih perangkat: ${err.message}` });
    throw err;
  }

  onStatus({ level: 'info', text: `Terhubung ke "${device.name || 'Printer Thermal'}"...` });

  let server;
  try {
    server = await device.gatt.connect();
    onStatus({ level: 'info', text: 'Mencari GATT Service printer...' });

    // Coba temukan service yang cocok
    let service;
    try {
      service = await server.getPrimaryService(serviceUuid);
    } catch {
      // Cadangan coba service umum thermal printer
      service = await server.getPrimaryService('0000ff00-0000-1000-8000-00805f9b34fb');
    }

    onStatus({ level: 'info', text: 'Mendapatkan GATT Characteristic write...' });
    let characteristic;
    try {
      characteristic = await service.getCharacteristic(writeCharUuid);
    } catch {
      characteristic = await service.getCharacteristic('0000ff02-0000-1000-8000-00805f9b34fb');
    }

    // Mengirim data per-chunk
    const totalBytes = rasterPayload.length;
    let sentBytes = 0;
    onStatus({
      level: 'info',
      text: `Mengirim ${totalBytes} bytes (chunk: ${chunkSize}b, jeda: ${chunkDelay}ms)...`,
      progress: 0
    });

    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      const chunk = rasterPayload.subarray(offset, Math.min(offset + chunkSize, totalBytes));
      
      // Kirim tanpa respon jika didukung untuk kecepatan, fallback dengan writeValue
      if (characteristic.writeValueWithoutResponse) {
        await characteristic.writeValueWithoutResponse(chunk);
      } else {
        await characteristic.writeValue(chunk);
      }

      sentBytes += chunk.length;
      const progress = Math.round((sentBytes / totalBytes) * 100);
      onStatus({
        level: 'progress',
        text: `Terkirim ${sentBytes}/${totalBytes} byte (${progress}%)`,
        progress
      });

      if (chunkDelay > 0 && offset + chunkSize < totalBytes) {
        await sleep(chunkDelay);
      }
    }

    onStatus({ level: 'success', text: 'Cetak BLE berhasil selesai!', progress: 100 });
    return { success: true, totalBytes };
  } catch (err) {
    onStatus({ level: 'error', text: `Error transmisi BLE: ${err.message}` });
    throw err;
  } finally {
    if (device && device.gatt && device.gatt.connected) {
      device.gatt.disconnect();
      onStatus({ level: 'info', text: 'Koneksi BLE ditutup dengan aman.' });
    }
  }
}

/**
 * Cetak data raster melalui Web Serial API (Bluetooth COM Port Windows)
 *
 * @param {Uint8Array} rasterPayload - Data byte ESC/POS lengkap
 * @param {Object} config - Pengaturan printer (baudRate)
 * @param {Function} onStatus - Callback untuk status langkah demi langkah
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
      const chunk = rasterPayload.subarray(offset, Math.min(offset + chunkSize, totalBytes));
      await writer.write(chunk);
      sentBytes += chunk.length;

      const progress = Math.round((sentBytes / totalBytes) * 100);
      onStatus({
        level: 'progress',
        text: `Serial terkirim ${sentBytes}/${totalBytes} byte (${progress}%)`,
        progress
      });

      // Jeda 5ms agar buffer serial Windows tidak tersedak
      await sleep(5);
    }

    writer.releaseLock();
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
      // Abaikan jika port sudah tertutup
    }
  }
}
