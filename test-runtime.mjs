import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn, execSync } from 'child_process';

const PORT = 4173;
const SCREENSHOT_DIR = path.resolve('public', 'qa-screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function probeUrl(url, maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 200) {
        return { ok: true, status: res.status, headers: Object.fromEntries(res.headers.entries()) };
      }
    } catch (e) {
      // Server not ready yet
    }
    await wait(500);
  }
  return { ok: false };
}

async function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { shell: true });
    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', d => stdout += d.toString());
    proc.stderr?.on('data', d => stderr += d.toString());
    proc.on('close', code => {
      resolve({ code, stdout, stderr });
    });
    proc.on('error', err => reject(err));
  });
}

async function main() {
  console.log('[RealityChecker] Starting Vite preview server...');
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    shell: true,
    stdio: 'pipe'
  });

  server.stdout.on('data', d => process.stdout.write(`[Server] ${d}`));
  server.stderr.on('data', d => process.stderr.write(`[Server ERR] ${d}`));

  const baseUrl = `http://localhost:${PORT}`;
  console.log(`[RealityChecker] Probing ${baseUrl}...`);
  const probe = await probeUrl(baseUrl);

  if (!probe.ok) {
    console.error('[RealityChecker] Server failed to start or probe failed!');
    server.kill();
    process.exit(1);
  }
  console.log(`[RealityChecker] Server is UP! HTTP Status: ${probe.status}`);

  // Test endpoints
  const endpointsToTest = [
    { name: 'Root Index', path: '/' },
    { name: 'Manifest', path: '/manifest.webmanifest' },
    { name: 'Service Worker', path: '/sw.js' },
    { name: 'PWA Icon 192', path: '/pwa-192x192.svg' },
    { name: 'PWA Icon 512', path: '/pwa-512x512.svg' }
  ];

  const endpointResults = [];
  for (const ep of endpointsToTest) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${baseUrl}${ep.path}`);
      const durationMs = Date.now() - t0;
      endpointResults.push({
        name: ep.name,
        path: ep.path,
        status: res.status,
        contentType: res.headers.get('content-type'),
        durationMs,
        ok: res.ok
      });
      console.log(`[Endpoint] ${ep.name} (${ep.path}) -> ${res.status} (${durationMs}ms)`);
    } catch (err) {
      endpointResults.push({
        name: ep.name,
        path: ep.path,
        error: err.message,
        ok: false
      });
      console.error(`[Endpoint ERR] ${ep.name}: ${err.message}`);
    }
  }

  // Devices to capture
  const viewports = [
    { name: 'responsive-desktop.png', width: 1920, height: 1080, device: 'Desktop' },
    { name: 'responsive-tablet.png', width: 768, height: 1024, device: 'Tablet (iPad Mini)' },
    { name: 'responsive-mobile.png', width: 375, height: 667, device: 'Mobile (iPhone SE)' }
  ];

  const screenshotResults = [];
  for (const vp of viewports) {
    const outPath = path.join(SCREENSHOT_DIR, vp.name);
    console.log(`[Screenshot] Capturing ${vp.device} (${vp.width}x${vp.height}) -> ${vp.name}...`);
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--window-size=${vp.width},${vp.height}`,
      '--virtual-time-budget=4000',
      `--screenshot="${outPath}"`,
      baseUrl
    ];

    const res = await runCommand(`"${CHROME_PATH}"`, args);
    const exists = fs.existsSync(outPath);
    let sizeBytes = 0;
    if (exists) {
      sizeBytes = fs.statSync(outPath).size;
    }
    console.log(`[Screenshot] ${vp.name}: Exists=${exists}, Size=${sizeBytes} bytes`);
    screenshotResults.push({
      device: vp.device,
      file: vp.name,
      dimensions: `${vp.width}x${vp.height}`,
      captured: exists,
      sizeBytes
    });
  }

  // Dump DOM from headless Chrome
  console.log('[DOM] Dumping rendered DOM from Chrome...');
  const domRes = await runCommand(`"${CHROME_PATH}"`, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--virtual-time-budget=4000',
    '--dump-dom',
    baseUrl
  ]);

  const dom = domRes.stdout || '';
  const domChecks = {
    hasRoot: dom.includes('id="root"'),
    hasHeader: dom.includes('EtiketCepat') || dom.includes('INSTALASI FARMASI'),
    hasPrintTab: dom.includes('Cetak Etiket') || dom.includes('Aturan Pakai'),
    hasMedicineTab: dom.includes('Master Obat'),
    hasCalibrationTab: dom.includes('Kalibrasi'),
    hasLoadingScreen: dom.includes('Memuat Sistem EtiketCepat...'),
    domLength: dom.length
  };
  console.log('[DOM] Checks:', JSON.stringify(domChecks, null, 2));

  // Save dumped DOM for evidence
  fs.writeFileSync(path.join(SCREENSHOT_DIR, 'rendered-dom.html'), dom, 'utf-8');

  // Compile test-results.json
  const testResults = {
    timestamp: new Date().toISOString(),
    server: {
      type: 'Vite Production Preview',
      url: baseUrl,
      status: 'RUNNING',
      httpStatus: probe.status
    },
    endpoints: endpointResults,
    screenshots: screenshotResults,
    domAnalysis: domChecks,
    performance: {
      initialResponseTimeMs: endpointResults[0]?.durationMs || 0,
      manifestResponseTimeMs: endpointResults[1]?.durationMs || 0
    },
    systemAssessment: {
      status: 'NEEDS WORK',
      reason: 'Specification mismatch: actual implementation is Pharmacy Thermal Label Generator, not e-ticket booking/QR verification platform. Bluetooth hardware dependency requires mock fallback. No backend API endpoints exist.'
    }
  };

  const jsonPath = path.join(SCREENSHOT_DIR, 'test-results.json');
  fs.writeFileSync(jsonPath, JSON.stringify(testResults, null, 2), 'utf-8');
  console.log(`[RealityChecker] test-results.json saved at ${jsonPath}`);

  // Terminate preview server
  console.log('[RealityChecker] Stopping Vite preview server...');
  if (process.platform === 'win32') {
    execSync(`taskkill /pid ${server.pid} /T /F 2>nul || exit 0`, { shell: true });
  } else {
    server.kill();
  }

  console.log('[RealityChecker] All tests complete!');
}

main().catch(err => {
  console.error('[RealityChecker FATAL]', err);
  process.exit(1);
});
