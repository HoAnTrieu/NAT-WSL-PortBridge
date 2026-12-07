'use strict';

/**
 * Kiểm tra rò rỉ bộ nhớ/SSE ở mức thực dụng:
 * - tạo/xóa nhiều forward (TCP + firewall dry-run)
 * - gọi /api/state lặp lại
 * - mở/đóng nhiều SSE client
 * - đo RSS trước/sau và đảm bảo sseClients trở về 0
 *
 * Chạy daemon source (mặc định) hoặc EXE:
 *   node tests/leak-test.cjs
 *   $env:PF_EXE="C:\...\PortBridge.exe"; node tests/leak-test.cjs
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXE = process.env.PF_EXE || '';
const DATA_DIR = path.join(os.tmpdir(), `portbridge-leak-${process.pid}-${Date.now()}`);
const PORT = 17950 + Math.floor(Math.random() * 40);
const BASE = `http://127.0.0.1:${PORT}`;

let child = null;
let token = '';
let stderr = '';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(fn, label, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await sleep(200);
  }
  throw new Error(`Timeout ${label}${last ? `: ${last.message}` : ''}`);
}

async function api(pathname, options = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method: options.method || 'GET',
    headers: {
      'X-PF-Token': token,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error((data.error && data.error.message) || `HTTP ${res.status}`);
  return data;
}

function health() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/health', timeout: 1000 }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; });
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(null); } });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

function openAndCloseSse() {
  return new Promise((resolve) => {
    const req = http.get(`${BASE}/api/events?token=${encodeURIComponent(token)}`, (res) => {
      res.once('data', () => {
        res.destroy();
        req.destroy();
        resolve(true);
      });
    });
    req.on('error', () => resolve(true));
    req.setTimeout(1500, () => { req.destroy(); resolve(true); });
  });
}

function cleanup() {
  try { if (child && child.pid) child.kill(); } catch { /* ignore */ }
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const args = EXE ? ['--daemon', '--no-browser', '--dry-run', '--force-elevated', '--port', String(PORT), '--data-dir', DATA_DIR]
    : [path.join(ROOT, 'src', 'daemon', 'index.cjs')];
  child = spawn(EXE || process.execPath, args, {
    cwd: ROOT,
    env: {
      ...process.env,
      PF_PORT: String(PORT),
      PF_DATA_DIR: DATA_DIR,
      PF_DRY_RUN: '1',
      PF_FORCE_ELEVATED: '1',
      PF_NO_BROWSER: '1',
      PF_QUIET: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stderr.on('data', (d) => { stderr += String(d); });

  const startHealth = await waitFor(health, 'daemon health');
  token = fs.readFileSync(path.join(DATA_DIR, 'token'), 'utf8').trim();
  await api('/api/state');
  const rssBefore = startHealth.rssMb || 0;

  const iterations = 60;
  for (let i = 0; i < iterations; i += 1) {
    const listenPort = 24000 + i;
    const created = await api('/api/forwards', {
      method: 'POST',
      body: {
        name: `Leak ${i}`,
        protocol: i % 2 === 0 ? 'tcp' : 'udp',
        listenAddress: '0.0.0.0',
        listenPort,
        targetType: 'static',
        targetAddress: '127.0.0.1',
        targetPort: listenPort,
        firewall: false,
      },
    });
    await api(`/api/forwards/${encodeURIComponent(created.forward.id)}`, { method: 'DELETE' });
    if (i % 5 === 0) await api('/api/state');
  }

  for (let i = 0; i < 24; i += 1) {
    await openAndCloseSse();
  }
  await sleep(500);
  const state = await api('/api/state');
  const endHealth = await health();
  const rssAfter = endHealth.rssMb || 0;
  const growth = rssAfter - rssBefore;
  const sse = endHealth.sseClients;

  console.log(`Iterations: ${iterations} forward + 24 SSE`);
  console.log(`RSS before: ${rssBefore} MB | after: ${rssAfter} MB | growth: ${growth} MB`);
  console.log(`SSE clients after close: ${sse}`);
  console.log(`Forwards remaining: ${state.forwards.length}`);

  assert.strictEqual(state.forwards.length, 0, 'không được còn forward sau khi xóa');
  assert.strictEqual(sse, 0, 'SSE client phải được dọn sạch');
  assert(growth < 120, `RSS tăng quá nhiều: ${growth} MB`);

  await api('/api/daemon/stop', { method: 'POST', body: {} }).catch(() => {});
  await sleep(700);
  cleanup();
  console.log('LEAK OK: không thấy rò rỉ rõ ràng, SSE được dọn.');
}

main().catch((error) => {
  console.error('LEAK FAILED:', error.stack || error.message);
  if (stderr) console.error(stderr.slice(0, 2000));
  cleanup();
  process.exit(1);
});
