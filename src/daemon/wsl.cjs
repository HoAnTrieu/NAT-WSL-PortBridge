'use strict';

const { run } = require('./win.cjs');
const { isIpv4 } = require('./util.cjs');

let cache = { at: 0, data: null, promise: null };
let ipCache = { at: 0, data: null, promise: null };

function parseDistroList(text) {
  const distros = [];
  const lines = String(text || '')
    .replace(/\u0000/g, '')
    .split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    if (/^\s*NAME\s+STATE\s+VERSION/i.test(line)) continue;
    const isDefault = /^\s*\*/.test(line);
    const cleaned = line.replace(/^\s*\*\s*/, '').trim();
    if (!cleaned) continue;
    const parts = cleaned.split(/\t+|\s{2,}/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 3) continue;
    const version = parts.pop();
    const stateRaw = parts.pop();
    const name = parts.join(' ');
    if (!/^\d+$/.test(version)) continue;
    if (!/^[A-Za-z][A-Za-z-]*$/.test(stateRaw)) continue;
    const state = stateRaw.toLowerCase();
    distros.push({
      name,
      state,
      running: state === 'running' || state === 'starting',
      version: Number(version),
      default: isDefault,
    });
  }
  return distros;
}

async function listDistros(force = false) {
  if (!force && cache.data && Date.now() - cache.at < 2000) return cache.data;
  if (cache.promise) return cache.promise;
  cache.promise = (async () => {
    const result = await run('wsl.exe', ['-l', '-v'], { timeout: 12000 });
    let data = [];
    if (result.code === 0) data = parseDistroList(result.stdout);
    // Nếu WSL chưa cài distro, wsl.exe trả lỗi; coi như danh sách rỗng.
    cache = { at: Date.now(), data, promise: null };
    return data;
  })();
  try {
    return await cache.promise;
  } catch {
    cache = { at: Date.now(), data: [], promise: null };
    return [];
  }
}

async function findActiveDistro(preferred) {
  const distros = await listDistros();
  if (preferred) {
    const hit = distros.find((d) => d.name.toLowerCase() === String(preferred).toLowerCase());
    if (hit && hit.running) return hit;
  }
  return distros.find((d) => d.default && d.running) || distros.find((d) => d.running) || null;
}

function firstIpv4(text) {
  const matches = String(text || '').match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
  return matches.find((ip) => isIpv4(ip) && !ip.startsWith('127.')) || null;
}

async function getWslIp(preferredDistro, force = false) {
  if (!force && ipCache.data && Date.now() - ipCache.at < 4000) return ipCache.data;
  if (ipCache.promise && !force) return ipCache.promise;
  ipCache.promise = (async () => {
    const distro = await findActiveDistro(preferredDistro);
    if (!distro) {
      const empty = { ip: null, distro: null, at: Date.now(), reason: 'no-running-distro' };
      ipCache = { at: Date.now(), data: empty, promise: null };
      return empty;
    }
    // Không dùng $/awk trong chuỗi lệnh: một số runtime Windows có thể mở rộng
    // biến trước khi wsl.exe nhận được lệnh. Parse kết quả ở phía Node thay vào đó.
    const command = "ip -4 -o addr show eth0 2>/dev/null || hostname -I";
    const result = await run('wsl.exe', ['-d', distro.name, '--', 'sh', '-lc', command], { timeout: 15000 });
    let ip = null;
    const inet = String(result.stdout || '').match(/inet\s+((?:\d{1,3}\.){3}\d{1,3})/);
    if (inet) ip = inet[1];
    if (!ip) ip = firstIpv4(result.stdout);
    if (!ip) {
      const fallback = await run('wsl.exe', ['-d', distro.name, '--', 'sh', '-lc', 'hostname -I'], {
        timeout: 15000,
      });
      ip = firstIpv4(fallback.stdout);
    }
    const data = {
      ip: ip || null,
      distro: distro.name,
      at: Date.now(),
      reason: ip ? 'ok' : 'no-ip',
    };
    ipCache = { at: Date.now(), data, promise: null };
    return data;
  })();
  try {
    return await ipCache.promise;
  } catch (error) {
    ipCache = { at: Date.now(), data: null, promise: null };
    return { ip: null, distro: null, at: Date.now(), reason: error.message };
  }
}

function serviceName(port) {
  const names = {
    22: 'SSH',
    53: 'DNS',
    80: 'HTTP',
    443: 'HTTPS',
    3000: 'Node/web dev',
    3306: 'MySQL',
    5432: 'PostgreSQL',
    5900: 'VNC',
    6379: 'Redis',
    8080: 'HTTP alt',
    8888: 'Jupyter',
    9090: 'rosbridge',
    11311: 'ROS 1 master',
    11811: 'DDS discovery',
  };
  return names[port] || `Cổng ${port}`;
}

function parseServices(text, distro, ip) {
  const services = [];
  const seen = new Set();
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const lower = line.toLowerCase();
    let protocol = null;
    if (/\budp\b/.test(lower)) protocol = 'udp';
    else if (/\btcp\b/.test(lower)) protocol = 'tcp';
    if (!protocol) continue;
    if (!/listen/i.test(lower) && !/^udp/i.test(lower) && !/^tcp/i.test(lower)) continue;
    // Bỏ hậu tố interface (%lo, %tailscale0, %eth0) trước khi parse địa chỉ.
    const cleaned = line.replace(/%[A-Za-z0-9_.-]+/g, '');
    const match = cleaned.match(
      /(?:^|\s)(\[[0-9a-fA-F:]+\]|(?:\d{1,3}\.){3}\d{1,3}|\*|[\da-fA-F:]+):(\d{1,5})(?=\s|$)/
    );
    if (!match) continue;
    const port = Number(match[2]);
    if (!port) continue;
    const key = `${protocol}:${match[1]}:${port}`;
    if (seen.has(key)) continue;
    seen.add(key);
    services.push({
      protocol,
      address: match[1],
      port,
      distro,
      wslIp: ip,
      name: serviceName(port),
    });
  }
  return services.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));
}

async function getServices(distroName) {
  const distros = await listDistros();
  const distro = distros.find((d) => d.name.toLowerCase() === String(distroName || '').toLowerCase());
  if (!distro) throw new Error(`Không tìm thấy distro "${distroName}".`);
  if (!distro.running) {
    return { distro: distro.name, running: false, ip: null, services: [] };
  }
  const ipInfo = await getWslIp(distro.name, true);
  const command =
    'ss -H -tuln 2>/dev/null || netstat -tuln 2>/dev/null || (echo "ss/netstat không khả dụng" >&2; exit 1)';
  const result = await run('wsl.exe', ['-d', distro.name, '--', 'sh', '-lc', command], { timeout: 15000 });
  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout || 'Không quét được dịch vụ trong WSL.').trim().slice(0, 400));
  }
  return {
    distro: distro.name,
    running: true,
    ip: ipInfo.ip,
    services: parseServices(result.stdout, distro.name, ipInfo.ip),
    raw: String(result.stdout || '').slice(0, 20000),
  };
}

async function getHostAddress(distroName) {
  const distro = await findActiveDistro(distroName);
  if (!distro) {
    return { running: false, distro: null, gateway: null, nameserver: null };
  }
  const command =
    "ip route show default 2>/dev/null; grep -m1 '^nameserver' /etc/resolv.conf 2>/dev/null; hostname -I";
  const result = await run('wsl.exe', ['-d', distro.name, '--', 'sh', '-lc', command], { timeout: 12000 });
  const text = String(result.stdout || '');
  const gatewayMatch = text.match(/default\s+via\s+((?:\d{1,3}\.){3}\d{1,3})/);
  const nameserverMatch = text.match(/nameserver\s+((?:\d{1,3}\.){3}\d{1,3})/);
  const gateway = gatewayMatch ? gatewayMatch[1] : null;
  const nameserver = nameserverMatch ? nameserverMatch[1] : null;
  return {
    running: true,
    distro: distro.name,
    gateway,
    nameserver,
    hostIps: (text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || []).filter((v, i, arr) => arr.indexOf(v) === i),
  };
}

async function startDistro(distroName) {
  const name = String(distroName || '').trim();
  if (!name) throw new Error('Thiếu tên distro.');
  const result = await run('wsl.exe', ['-d', name, '--', 'true'], { timeout: 60000 });
  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout || `Không khởi động được ${name}.`).trim().slice(0, 500));
  }
  cache.at = 0;
  ipCache.at = 0;
  const distros = await listDistros(true);
  const ipInfo = await getWslIp(name, true);
  return { distro: name, distros, ip: ipInfo.ip };
}

async function shutdownDistro(distroName) {
  const name = String(distroName || '').trim();
  if (!name) throw new Error('Thiếu tên distro.');
  const result = await run('wsl.exe', ['--terminate', name], { timeout: 30000 });
  cache.at = 0;
  ipCache.at = 0;
  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout || `Không tắt được ${name}.`).trim().slice(0, 500));
  }
  return { ok: true };
}

function summary() {
  return {
    cachedIp: ipCache.data ? ipCache.data.ip : null,
    cachedAt: ipCache.data ? ipCache.data.at : null,
  };
}

module.exports = {
  parseDistroList,
  parseServices,
  listDistros,
  findActiveDistro,
  getWslIp,
  getHostAddress,
  getServices,
  startDistro,
  shutdownDistro,
  summary,
};
