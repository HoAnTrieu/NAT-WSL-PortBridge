'use strict';

const net = require('net');
const { psJson } = require('./win.cjs');
const { hostsInCidr, isIpv4, isPort } = require('./util.cjs');

const DEFAULT_SCAN_PORTS = [22, 80, 443, 3000, 5000, 8000, 8080, 8443, 8888, 9000, 9090, 11311, 11811, 7400];
const PRIMARY_PORTS = [22, 80, 443, 8080, 9000, 9090, 11311];

let interfaceCache = { at: 0, data: null, promise: null };
let listenerCache = { at: 0, data: null, promise: null };
let scanLock = false;

function normalizeAddress(address) {
  const value = String(address || '').trim();
  if (value === '::' || value === '0.0.0.0' || value === '::ffff:0.0.0.0') return '0.0.0.0';
  return value;
}

async function listInterfaces(force = false) {
  if (!force && interfaceCache.data && Date.now() - interfaceCache.at < 30000) return interfaceCache.data;
  if (interfaceCache.promise) return interfaceCache.promise;
  interfaceCache.promise = (async () => {
    const script = `
$ErrorActionPreference='SilentlyContinue'
$addrs = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' }
$routes = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric)
$out = foreach ($a in $addrs) {
  $route = $routes | Where-Object { $_.InterfaceAlias -eq $a.InterfaceAlias } | Select-Object -First 1
  [pscustomobject]@{
    name = $a.InterfaceAlias
    ip = $a.IPAddress
    prefix = [int]$a.PrefixLength
    gateway = if ($route) { $route.NextHop } else { '' }
  }
}
@($out) | Sort-Object name, ip | ConvertTo-Json -Compress
`;
    const data = await psJson(script, { timeout: 15000 });
    const list = data == null ? [] : Array.isArray(data) ? data : [data];
    const interfaces = list
      .filter((item) => item && isIpv4(item.ip))
      .map((item) => {
        const prefix = Number(item.prefix) || 24;
        return {
          name: String(item.name || ''),
          ip: String(item.ip),
          prefix,
          cidr: `${item.ip}/${prefix}`,
          gateway: String(item.gateway || ''),
          scanCidr: `${item.ip}/${prefix < 24 ? 24 : prefix}`,
          isVirtual: /vEthernet|VMware|VirtualBox|Loopback|Tailscale|Hyper-V|WSL/i.test(String(item.name || '')),
          isDefault: Boolean(item.gateway),
        };
      })
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));
    interfaceCache = { at: Date.now(), data: interfaces, promise: null };
    return interfaces;
  })();
  try {
    return await interfaceCache.promise;
  } catch {
    interfaceCache = { at: Date.now(), data: [], promise: null };
    return [];
  }
}

async function windowsListeners(force = false) {
  if (!force && listenerCache.data && Date.now() - listenerCache.at < 15000) return listenerCache.data;
  if (listenerCache.promise) return listenerCache.promise;
  listenerCache.promise = (async () => {
    const script = `
$ErrorActionPreference='SilentlyContinue'
$conns = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue)
$out = foreach ($c in $conns) {
  $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
  [pscustomobject]@{
    address = [string]$c.LocalAddress
    port = [int]$c.LocalPort
    pid = [int]$c.OwningProcess
    process = if ($p) { $p.ProcessName } else { '' }
  }
}
@($out) | Sort-Object port,address -Unique | ConvertTo-Json -Compress
`;
    const data = await psJson(script, { timeout: 20000 });
    const list = data == null ? [] : Array.isArray(data) ? data : [data];
    const listeners = list
      .filter((item) => item && isPort(item.port))
      .map((item) => ({
        address: normalizeAddress(item.address),
        port: Number(item.port),
        pid: Number(item.pid) || null,
        process: String(item.process || ''),
      }))
      .sort((a, b) => a.port - b.port);
    const unique = [];
    const seen = new Set();
    for (const item of listeners) {
      const key = `${item.address}:${item.port}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
    }
    listenerCache = { at: Date.now(), data: unique, promise: null };
    return unique;
  })();
  try {
    return await listenerCache.promise;
  } catch {
    listenerCache = { at: Date.now(), data: [], promise: null };
    return [];
  }
}

function tcpProbe(host, port, options = {}) {
  const timeout = options.timeout == null ? 380 : options.timeout;
  const banner = Boolean(options.banner);
  return new Promise((resolve) => {
    let settled = false;
    let bannerText = '';
    let socket;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
      resolve({ open, banner: bannerText.trim().slice(0, 220) });
    };
    try {
      socket = net.connect({ host, port });
    } catch {
      resolve({ open: false, banner: '' });
      return;
    }
    socket.setTimeout(timeout);
    socket.once('connect', () => {
      if (!banner) finish(true);
    });
    socket.on('data', (chunk) => {
      bannerText += chunk.toString('utf8');
      if (banner) finish(true);
    });
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.once('close', () => finish(false));
  });
}

async function runPool(tasks, concurrency, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (index < tasks.length) {
      const current = tasks[index];
      index += 1;
      await worker(current);
    }
  });
  await Promise.all(runners);
}

function detectKind(ports, banner, piIp) {
  const set = new Set(ports);
  if (piIp && set.has(22)) return 'pi';
  if (set.has(9000)) return 'mycobot';
  if (set.has(11311)) return 'ros1';
  if (set.has(7400) || set.has(11811)) return 'ros2';
  if (set.has(9090)) return 'rosbridge';
  if (/raspbian|raspberry|debian|ubuntu|linux/i.test(banner)) return 'linux';
  if (set.has(22)) return 'ssh';
  return 'unknown';
}

async function scanLan(options = {}) {
  if (scanLock) throw new Error('Đang có một lượt quét LAN khác chạy.');
  const interfaces = await listInterfaces();
  const requestedIp = String(options.ip || '').trim();
  const iface =
    interfaces.find((item) => item.ip === requestedIp) ||
    interfaces.find((item) => item.isDefault) ||
    interfaces[0];
  if (!iface) throw new Error('Không tìm thấy card mạng IPv4 phù hợp.');

  let prefix = Number(options.prefix);
  if (!Number.isInteger(prefix)) prefix = iface.prefix;
  const hosts = hostsInCidr(iface.ip, prefix, 256).filter((ip) => ip !== iface.ip);
  if (!hosts.length) throw new Error('Không tạo được danh sách IP để quét.');

  const requestedPorts = Array.isArray(options.ports)
    ? options.ports.map(Number).filter((port) => isPort(port))
    : [];
  const ports = [...new Set([...PRIMARY_PORTS, ...requestedPorts, ...DEFAULT_SCAN_PORTS])].sort((a, b) => a - b);
  const secondary = ports.filter((port) => !PRIMARY_PORTS.includes(port));
  const timeout = Math.min(Math.max(Number(options.timeoutMs) || 320, 120), 1500);
  const started = Date.now();
  const candidates = new Map();
  const piIp = options.piIp || null;

  scanLock = true;
  try {
    // Lượt 1: chỉ các cổng phổ biến để tìm host nhanh.
    const primaryTasks = [];
    for (const host of hosts) {
      for (const port of PRIMARY_PORTS) primaryTasks.push({ host, port });
    }
    await runPool(primaryTasks, 120, async ({ host, port }) => {
      const result = await tcpProbe(host, port, { timeout, banner: port === 22 });
      if (!result.open) return;
      if (!candidates.has(host)) candidates.set(host, { ports: [], banner: '' });
      const entry = candidates.get(host);
      entry.ports.push(port);
      if (result.banner && !entry.banner) entry.banner = result.banner;
    });

    // Lượt 2: quét nốt cổng phụ trên các host đã sống.
    const secondaryTasks = [];
    for (const host of candidates.keys()) {
      for (const port of secondary) secondaryTasks.push({ host, port });
    }
    await runPool(secondaryTasks, 96, async ({ host, port }) => {
      if (Date.now() - started > 45000) return;
      const result = await tcpProbe(host, port, { timeout });
      if (!result.open) return;
      const entry = candidates.get(host);
      if (entry && !entry.ports.includes(port)) entry.ports.push(port);
    });

    const results = [...candidates.entries()]
      .map(([ip, entry]) => {
        const openPorts = [...new Set(entry.ports)].sort((a, b) => a - b);
        return {
          ip,
          ports: openPorts,
          banner: entry.banner,
          kind: detectKind(openPorts, entry.banner, piIp === ip ? piIp : null),
        };
      })
      .sort((a, b) => {
        const rank = { pi: 0, mycobot: 1, ros2: 2, rosbridge: 3, ros1: 4, linux: 5, ssh: 6, unknown: 7 };
        return (rank[a.kind] ?? 8) - (rank[b.kind] ?? 8) || a.ip.localeCompare(b.ip);
      });

    return {
      interface: iface,
      cidr: `${iface.ip}/${prefix}`,
      scanned: hosts.length,
      ports,
      durationMs: Date.now() - started,
      hosts: results,
      scannedAt: new Date().toISOString(),
    };
  } finally {
    scanLock = false;
  }
}

async function probePort(host, port, timeout = 1200) {
  if (!isPort(port)) throw new Error('Cổng không hợp lệ.');
  const address = String(host || '').trim();
  if (!address) throw new Error('Thiếu địa chỉ.');
  const started = Date.now();
  const result = await tcpProbe(address, Number(port), { timeout, banner: true });
  return { host: address, port: Number(port), open: result.open, banner: result.banner, ms: Date.now() - started };
}

module.exports = {
  DEFAULT_SCAN_PORTS,
  PRIMARY_PORTS,
  listInterfaces,
  windowsListeners,
  scanLan,
  probePort,
  tcpProbe,
  detectKind,
  invalidate: () => {
    interfaceCache.at = 0;
    listenerCache.at = 0;
  },
};
