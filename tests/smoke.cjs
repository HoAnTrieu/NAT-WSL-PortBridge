'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(os.tmpdir(), `portbridge-smoke-${process.pid}-${Date.now()}`);
const PORT = 17800 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;

let child = null;
let token = '';
let stderr = '';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(fn, label, timeout = 15000, interval = 250) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await sleep(interval);
  }
  throw new Error(`Timeout chờ ${label}${last ? `: ${last.message}` : ''}`);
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
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const error = new Error((data && data.error && data.error.message) || `HTTP ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

function cleanup() {
  try {
    if (child && child.pid) child.kill();
  } catch {
    /* ignore */
  }
  try {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  child = spawn(process.execPath, [path.join(ROOT, 'src', 'daemon', 'index.cjs')], {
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
  child.stderr.on('data', (d) => {
    stderr += String(d);
  });

  const health = await waitFor(async () => {
    const res = await fetch(`${BASE}/api/health`);
    return res.ok ? res.json() : null;
  }, 'daemon health');
  assert.strictEqual(health.app, 'portbridge');

  token = fs.readFileSync(path.join(DATA_DIR, 'token'), 'utf8').trim();
  assert(token.length > 20, 'token phải tồn tại');

  // State rỗng
  let state = await api('/api/state');
  assert.strictEqual(state.system.app, 'portbridge');
  assert(Array.isArray(state.distros));
  assert(Array.isArray(state.forwards));

  // Tạo forward TCP
  const created = await api('/api/forwards', {
    method: 'POST',
    body: {
      name: 'Smoke Web',
      protocol: 'tcp',
      listenAddress: '0.0.0.0',
      listenPort: 18081,
      targetType: 'static',
      targetAddress: '127.0.0.1',
      targetPort: 18081,
      firewall: true,
      profiles: ['Private', 'Domain'],
    },
  });
  assert.strictEqual(created.ok, true);
  const forwardId = created.forward.id;
  await sleep(350);
  state = await api('/api/state');
  const forward = state.forwards.find((f) => f.id === forwardId);
  assert(forward, 'forward phải có trong state');
  assert.strictEqual(forward.status.state, 'active');
  assert(state.portproxy.some((p) => p.listenPort === 18081 && p.managed), 'portproxy phải được tạo');
  assert(state.firewall.managed.some((r) => r.ports === '18081'), 'firewall rule phải được tạo');

  // Rule firewall thủ công có RemoteAddress
  const fw = await api('/api/firewall', {
    method: 'POST',
    body: {
      name: 'Smoke DDS',
      ports: '7400-7500,11811',
      protocol: 'udp',
      profiles: ['Private', 'Domain'],
      remoteAddress: '172.23.112.0/20',
    },
  });
  assert.strictEqual(fw.ok, true);
  assert(fw.state.firewall.managed.some((r) => r.ports === '7400-7500,11811' && r.remoteAddress === '172.23.112.0/20'));

  // Sửa forward
  const patched = await api(`/api/forwards/${forwardId}`, {
    method: 'PATCH',
    body: { name: 'Smoke Web 2', targetPort: 18082 },
  });
  assert.strictEqual(patched.forward.name, 'Smoke Web 2');
  assert.strictEqual(patched.forward.targetPort, 18082);

  // Tắt forward -> portproxy biến mất
  await api(`/api/forwards/${forwardId}/toggle`, { method: 'POST', body: { enabled: false } });
  await sleep(250);
  state = await api('/api/state');
  assert.strictEqual(state.forwards.find((f) => f.id === forwardId).status.state, 'off');
  assert(!state.portproxy.some((p) => p.listenPort === 18081 && p.managed), 'portproxy phải bị xoá khi tắt');

  // Bật lại
  await api(`/api/forwards/${forwardId}/toggle`, { method: 'POST', body: { enabled: true } });
  await sleep(250);
  state = await api('/api/state');
  assert.strictEqual(state.forwards.find((f) => f.id === forwardId).status.state, 'active');

  // UDP relay thật (dry-run chỉ giả lập netsh/firewall)
  const udpPort = 20000 + Math.floor(Math.random() * 1000);
  await api('/api/forwards', {
    method: 'POST',
    body: {
      name: 'Smoke UDP',
      protocol: 'udp',
      listenAddress: '0.0.0.0',
      listenPort: udpPort,
      targetType: 'static',
      targetAddress: '127.0.0.1',
      targetPort: 9,
      firewall: false,
    },
  });
  const udpState = await waitFor(async () => {
    const s = await api('/api/state');
    const f = s.forwards.find((x) => x.name === 'Smoke UDP');
    return f && f.status.state === 'active' ? s : null;
  }, 'UDP relay active');
  assert(udpState.relays.some((r) => r.listenPort === udpPort && r.bound), 'UDP relay phải bind');

  // Tạo cấu hình ROS 2
  const ros2 = await api('/api/ros2/generate', {
    method: 'POST',
    body: { piIp: '192.168.1.50', windowsIp: '192.168.1.10', domainId: 42, middleware: 'fastdds' },
  });
  assert(ros2.ok);
  assert(ros2.result.files.length >= 8);
  assert(ros2.result.files.some((f) => f.name === 'fastdds_wsl.xml' && f.content.includes('192.168.1.50')));
  assert(fs.existsSync(path.join(DATA_DIR, 'ros2', 'fastdds_wsl.xml')), 'file ROS 2 phải được ghi');

  // Xóa forward
  const del = await api(`/api/forwards/${forwardId}`, { method: 'DELETE' });
  assert(del.ok);
  state = await api('/api/state');
  assert(!state.forwards.some((f) => f.id === forwardId));

  // Log + auth
  const logs = await api('/api/logs?limit=10');
  assert(Array.isArray(logs.logs) && logs.logs.length > 0);
  const unauthorized = await fetch(`${BASE}/api/state`);
  assert.strictEqual(unauthorized.status, 401);

  // Dừng daemon
  await api('/api/daemon/stop', { method: 'POST', body: {} }).catch(() => {});
  await sleep(600);
  cleanup();
  console.log('SMOKE OK: API, forward TCP/UDP, firewall, ROS2, auth.');
}

main().catch((error) => {
  console.error('SMOKE FAILED:', error.stack || error.message);
  if (stderr) console.error('daemon stderr:', stderr.slice(0, 2000));
  cleanup();
  process.exit(1);
});
