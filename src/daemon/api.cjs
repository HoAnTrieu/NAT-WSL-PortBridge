'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const paths = require('./paths.cjs');
const portproxy = require('./portproxy.cjs');
const scanner = require('./scanner.cjs');
const wsl = require('./wsl.cjs');
const ros2 = require('./ros2.cjs');
const firewall = require('./firewall.cjs');
const {
  sanitizeForward,
  sanitizeFirewall,
  sanitizeSettings,
  saveConfig,
  readMcpConfigPath,
} = require('./config.cjs');
const { run, isElevated, spawnDetached } = require('./win.cjs');
const {
  isPort,
  isIpv4,
  normalizeProtocol,
  normalizeProfiles,
  safeName,
  nowIso,
  psEscape,
  isPortSpec,
  networkCidr,
} = require('./util.cjs');

const TASK_NAME = 'PortBridge';
const MAX_BODY = 1024 * 1024;

class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new ApiError(413, 'Payload quá lớn.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON phải là object.');
        resolve(data);
      } catch (error) {
        reject(new ApiError(400, `JSON không hợp lệ: ${error.message}`));
      }
    });
    req.on('error', reject);
  });
}

function authorized(req, token) {
  const header = String(req.headers['x-pf-token'] || '');
  let provided = header;
  if (!provided) {
    try {
      provided = new URL(req.url, 'http://127.0.0.1').searchParams.get('token') || '';
    } catch {
      provided = '';
    }
  }
  if (!provided || provided.length !== token.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(token));
  } catch {
    return false;
  }
}

function sameForwardListen(a, b) {
  return (
    (a.listenAddress || '0.0.0.0') === (b.listenAddress || '0.0.0.0') &&
    Number(a.listenPort) === Number(b.listenPort) &&
    a.protocol === b.protocol
  );
}

function bridgeExePath() {
  // Nếu đã cài, ưu tiên bản EXE trong data dir (đường dẫn ổn định cho shortcut/MCP).
  const installed = path.join(paths.dataDir(), 'PortBridge.exe');
  if (paths.IS_COMPILED && fs.existsSync(installed)) return installed;
  return process.execPath;
}

function buildMcpEntry(ctx) {
  const compiled = paths.IS_COMPILED;
  const exePath = bridgeExePath();
  const serverPath = compiled ? exePath : path.join(paths.projectRoot(), 'src', 'mcp', 'server.cjs');
  const command = compiled ? [exePath, '--mcp'] : [process.execPath, serverPath];
  const entry = {
    type: 'local',
    command,
    environment: {
      MYCOBOT_PF_URL: `http://127.0.0.1:${ctx.port}`,
    },
    enabled: true,
  };
  if (process.env.PF_DATA_DIR) entry.environment.PF_DATA_DIR = process.env.PF_DATA_DIR;
  return {
    serverPath,
    exePath: compiled ? exePath : null,
    isCompiled: compiled,
    runtime: exePath,
    runtimeLabel: compiled
      ? `PortBridge EXE · Bun ${process.versions.bun || '?'}`
      : process.versions.bun
        ? `Bun ${process.versions.bun}`
        : `Node ${process.version}`,
    entry,
    snippet: {
      mcp: {
        servers: {
          portbridge: entry,
        },
      },
    },
    configPath: readMcpConfigPath(),
  };
}

async function taskStatus() {
  const result = await run('schtasks.exe', ['/Query', '/TN', TASK_NAME, '/FO', 'LIST'], { timeout: 12000 });
  return {
    name: TASK_NAME,
    installed: result.code === 0,
    detail: (result.stdout || result.stderr || '').trim().slice(0, 1200),
  };
}

async function setTask(enabled, ctx) {
  if (!ctx.sync.elevated) {
    throw new ApiError(403, 'Cần quyền Administrator để thay đổi tác vụ khởi động cùng Windows.');
  }
  if (enabled) {
    const tr = paths.IS_COMPILED
      ? `"${bridgeExePath()}" --task`
      : `powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${path.join(paths.projectRoot(), 'scripts', 'start.ps1')}" -Task`;
    const result = await run(
      'schtasks.exe',
      ['/Create', '/TN', TASK_NAME, '/TR', tr, '/SC', 'ONLOGON', '/RL', 'HIGHEST', '/F'],
      { timeout: 20000 }
    );
    if (result.code !== 0) {
      throw new ApiError(500, (result.stderr || result.stdout || 'Không tạo được tác vụ.').trim().slice(0, 600));
    }
    ctx.logger.success('Đã bật khởi động cùng Windows (Task Scheduler, quyền cao nhất).');
  } else {
    const result = await run('schtasks.exe', ['/Delete', '/TN', TASK_NAME, '/F'], { timeout: 15000 });
    if (result.code !== 0 && !/not exist|không tồn tại|cannot find/i.test(result.stderr + result.stdout)) {
      throw new ApiError(500, (result.stderr || result.stdout || 'Không xóa được tác vụ.').trim().slice(0, 600));
    }
    ctx.logger.info('Đã tắt khởi động cùng Windows.');
  }
  return taskStatus();
}

function registerMcp(ctx) {
  const info = buildMcpEntry(ctx);
  const file = info.configPath;
  let doc = {};
  let backup = null;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8');
    try {
      doc = text.trim() ? JSON.parse(text) : {};
    } catch (error) {
      throw new ApiError(
        400,
        `Không parse được ${file}. Hãy sửa JSON hoặc thêm MCP thủ công bằng snippet trong Cài đặt.`,
        { configPath: file }
      );
    }
    backup = `${file}.bak-portbridge-${Date.now()}`;
    fs.copyFileSync(file, backup);
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) doc = {};
  if (!doc.mcp || typeof doc.mcp !== 'object') doc.mcp = {};
  if (!doc.mcp.servers || typeof doc.mcp.servers !== 'object') doc.mcp.servers = {};
  doc.mcp.servers.portbridge = info.entry;
  fs.writeFileSync(file, JSON.stringify(doc, null, 2), 'utf8');
  ctx.logger.success(`Đã thêm MCP "portbridge" vào ${file}`);
  return { ok: true, configPath: file, backup, entry: info.entry };
}

async function assertExternalConflict(forward, cfg, replaceExternal, selfForward = null) {
  if (forward.protocol !== 'tcp') return;
  const entries = await portproxy.list();
  if (!Array.isArray(entries)) return;
  const hit = entries.find(
    (entry) =>
      entry.listenAddress === (forward.listenAddress || '0.0.0.0') &&
      Number(entry.listenPort) === Number(forward.listenPort)
  );
  if (!hit) return;
  if (
    selfForward &&
    (selfForward.listenAddress || '0.0.0.0') === hit.listenAddress &&
    Number(selfForward.listenPort) === Number(hit.listenPort)
  ) {
    return;
  }
  const managed = cfg.forwards.find(
    (f) =>
      f.id !== forward.id &&
      f.protocol === 'tcp' &&
      (f.listenAddress || '0.0.0.0') === (forward.listenAddress || '0.0.0.0') &&
      Number(f.listenPort) === Number(forward.listenPort)
  );
  if (managed) {
    throw new ApiError(409, `Cổng ${forward.listenAddress}:${forward.listenPort} đã được forward "${managed.name}" dùng.`, {
      code: 'managed-conflict',
      conflict: hit,
    });
  }
  if (!replaceExternal) {
    throw new ApiError(
      409,
      `Cổng ${forward.listenAddress}:${forward.listenPort} đang có portproxy bên ngoài app (${hit.connectAddress}:${hit.connectPort}).`,
      { code: 'external-conflict', conflict: hit }
    );
  }
}

function writeRos2Files(result) {
  const dir = path.join(paths.dataDir(), 'ros2');
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  for (const file of result.files) {
    const target = path.join(dir, file.name);
    fs.writeFileSync(target, file.content, 'utf8');
    written.push(target);
  }
  return { dir, files: written };
}

async function handleApi(req, res, ctx) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = url.pathname;
  const method = req.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    return json(res, 200, {
      ok: true,
      app: 'portbridge',
      version: require('../../package.json').version,
      pid: process.pid,
      elevated: ctx.sync.elevated,
      uptimeSec: Math.round((Date.now() - ctx.sync.startedAt) / 1000),
      port: ctx.port,
      rssMb: Math.round(process.memoryUsage().rss / 1048576),
      sseClients: ctx.sseCount ? ctx.sseCount() : null,
      time: nowIso(),
    });
  }

  if (!authorized(req, ctx.token)) {
    return json(res, 401, { error: { code: 'unauthorized', message: 'Thiếu hoặc sai token nội bộ.' } });
  }

  const { cfg, sync } = ctx;

  if (pathname === '/api/state' && method === 'GET') {
    return json(res, 200, sync.snapshot());
  }

  if (pathname === '/api/sync' && method === 'POST') {
    await sync.apply('manual');
    ctx.broadcast();
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/scan' && method === 'POST') {
    scanner.invalidate();
    await sync.refreshCore(true);
    await sync.apply('manual');
    ctx.broadcast();
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/forwards' && method === 'POST') {
    const body = await readBody(req);
    const raw = {
      ...body,
      id: undefined,
      profiles: body.profiles == null ? cfg.settings.defaultProfiles : body.profiles,
      firewall: body.firewall == null ? cfg.settings.defaultFirewall : body.firewall,
    };
    if (raw.name == null && raw.listenPort != null) raw.name = `Cổng ${raw.listenPort}`;
    const forward = sanitizeForward(raw, cfg.forwards.length);
    if (!forward) throw new ApiError(400, 'Thông tin forward không hợp lệ (kiểm tra cổng, giao thức).');
    if (forward.targetType === 'static' && !isIpv4(forward.targetAddress)) {
      throw new ApiError(400, 'Forward kiểu static cần IP đích IPv4 hợp lệ.');
    }
    if (cfg.forwards.some((f) => sameForwardListen(f, forward))) {
      throw new ApiError(409, 'Đã có forward dùng cùng giao thức và cổng lắng nghe.');
    }
    await assertExternalConflict(forward, cfg, Boolean(body.replaceExternal));
    cfg.forwards.push(forward);
    ctx.save();
    await sync.apply('create');
    ctx.broadcast();
    ctx.logger.success(`Đã tạo forward ${forward.name} (${forward.protocol.toUpperCase()} ${forward.listenPort}).`);
    return json(res, 201, { ok: true, forward, state: sync.snapshot() });
  }

  const forwardToggle = pathname.match(/^\/api\/forwards\/([^/]+)\/toggle$/);
  if (forwardToggle && method === 'POST') {
    const id = decodeURIComponent(forwardToggle[1]);
    const forward = cfg.forwards.find((f) => f.id === id);
    if (!forward) throw new ApiError(404, 'Không tìm thấy forward.');
    const body = await readBody(req);
    forward.enabled = Boolean(body.enabled);
    forward.updatedAt = nowIso();
    if (!forward.enabled) await sync.removePortproxyFor(forward);
    ctx.save();
    await sync.apply('toggle');
    ctx.broadcast();
    ctx.logger.info(`${forward.enabled ? 'Bật' : 'Tắt'} forward ${forward.name}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  const forwardId = pathname.match(/^\/api\/forwards\/([^/]+)$/);
  if (forwardId && method === 'PATCH') {
    const id = decodeURIComponent(forwardId[1]);
    const index = cfg.forwards.findIndex((f) => f.id === id);
    if (index < 0) throw new ApiError(404, 'Không tìm thấy forward.');
    const body = await readBody(req);
    const old = cfg.forwards[index];
    const merged = {
      ...old,
      ...body,
      id: old.id,
      createdAt: old.createdAt,
    };
    const updated = sanitizeForward(merged, index);
    if (!updated) throw new ApiError(400, 'Thông tin forward không hợp lệ.');
    if (updated.targetType === 'static' && !isIpv4(updated.targetAddress)) {
      throw new ApiError(400, 'Forward kiểu static cần IP đích IPv4 hợp lệ.');
    }
    if (cfg.forwards.some((f) => f.id !== id && sameForwardListen(f, updated))) {
      throw new ApiError(409, 'Đã có forward khác dùng cùng giao thức và cổng lắng nghe.');
    }
    await assertExternalConflict(updated, cfg, Boolean(body.replaceExternal), old);
    const listenChanged =
      old.protocol !== updated.protocol ||
      Number(old.listenPort) !== Number(updated.listenPort) ||
      (old.listenAddress || '0.0.0.0') !== (updated.listenAddress || '0.0.0.0');
    if (listenChanged) await sync.removePortproxyFor(old);
    updated.updatedAt = nowIso();
    cfg.forwards[index] = updated;
    ctx.save();
    await sync.apply('update');
    ctx.broadcast();
    ctx.logger.info(`Đã cập nhật forward ${updated.name}.`);
    return json(res, 200, { ok: true, forward: updated, state: sync.snapshot() });
  }

  if (forwardId && method === 'DELETE') {
    const id = decodeURIComponent(forwardId[1]);
    const index = cfg.forwards.findIndex((f) => f.id === id);
    if (index < 0) throw new ApiError(404, 'Không tìm thấy forward.');
    const [removed] = cfg.forwards.splice(index, 1);
    await sync.removeForwardArtifacts(removed);
    ctx.save();
    await sync.apply('delete');
    ctx.broadcast();
    ctx.logger.info(`Đã xóa forward ${removed.name}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/forwards/adopt' && method === 'POST') {
    const body = await readBody(req);
    const entry = body.entry || body;
    if (!entry || !isPort(entry.listenPort) || !isPort(entry.connectPort) || !isIpv4(entry.connectAddress)) {
      throw new ApiError(400, 'Rule portproxy không hợp lệ.');
    }
    if (cfg.forwards.some((f) => f.protocol === 'tcp' && Number(f.listenPort) === Number(entry.listenPort))) {
      throw new ApiError(409, 'Cổng này đã nằm trong danh sách forward.');
    }
    const forward = sanitizeForward(
      {
        name: body.name || `Portproxy ${entry.listenPort}`,
        protocol: 'tcp',
        listenAddress: entry.listenAddress || '0.0.0.0',
        listenPort: entry.listenPort,
        targetType: 'static',
        targetAddress: entry.connectAddress,
        targetPort: entry.connectPort,
        autoSync: false,
        firewall: true,
        profiles: cfg.settings.defaultProfiles,
      },
      cfg.forwards.length
    );
    cfg.forwards.push(forward);
    ctx.save();
    await sync.apply('adopt');
    ctx.broadcast();
    ctx.logger.success(`Đã nhập rule portproxy ${entry.listenPort} vào app.`);
    return json(res, 201, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/portproxy/delete' && method === 'POST') {
    const body = await readBody(req);
    if (!isPort(body.listenPort)) throw new ApiError(400, 'Cổng không hợp lệ.');
    const managed = cfg.forwards.find(
      (f) =>
        f.protocol === 'tcp' &&
        Number(f.listenPort) === Number(body.listenPort) &&
        (f.listenAddress || '0.0.0.0') === (body.listenAddress || '0.0.0.0')
    );
    if (managed) {
      throw new ApiError(409, `Cổng này thuộc forward "${managed.name}". Hãy xóa hoặc sửa forward thay vì xóa rule rời.`);
    }
    if (!sync.elevated) throw new ApiError(403, 'Cần quyền Administrator để xóa portproxy.');
    await portproxy.remove({ listenAddress: body.listenAddress || '0.0.0.0', listenPort: body.listenPort });
    await sync.apply('portproxy-delete');
    ctx.broadcast();
    ctx.logger.info(`Đã xóa portproxy ngoài app tại cổng ${body.listenPort}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  const wslServices = pathname === '/api/wsl/services' && method === 'GET';
  if (wslServices) {
    const distro = url.searchParams.get('distro') || '';
    const result = await wsl.getServices(distro);
    return json(res, 200, result);
  }

  if (pathname === '/api/wsl/start' && method === 'POST') {
    const body = await readBody(req);
    const result = await wsl.startDistro(body.distro);
    await sync.refreshCore(true);
    await sync.apply('wsl-start');
    ctx.broadcast();
    ctx.logger.success(`Đã khởi động WSL ${body.distro} (IP ${result.ip || 'chưa rõ'}).`);
    return json(res, 200, { ok: true, ...result, state: sync.snapshot() });
  }

  if (pathname === '/api/wsl/terminate' && method === 'POST') {
    const body = await readBody(req);
    await wsl.shutdownDistro(body.distro);
    await sync.apply('wsl-terminate');
    ctx.broadcast();
    ctx.logger.info(`Đã tắt WSL ${body.distro}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/interfaces' && method === 'GET') {
    const list = await scanner.listInterfaces(url.searchParams.get('refresh') === '1');
    sync.interfaces = list;
    return json(res, 200, { interfaces: list });
  }

  if (pathname === '/api/network' && method === 'GET') {
    const interfaces = sync.interfaces.length ? sync.interfaces : await scanner.listInterfaces();
    const wslAdapter = interfaces.find((item) => /vEthernet.*WSL|WSL/i.test(item.name));
    return json(res, 200, {
      interfaces,
      wslHost: wslAdapter
        ? {
            ip: wslAdapter.ip,
            prefix: wslAdapter.prefix,
            subnet: networkCidr(wslAdapter.ip, wslAdapter.prefix),
            interface: wslAdapter.name,
          }
        : null,
      windowsIps: interfaces.filter((item) => !item.isVirtual && !item.ip.startsWith('100.')).map((item) => item.ip),
    });
  }

  if (pathname === '/api/wsl/host' && method === 'GET') {
    const distro = url.searchParams.get('distro') || '';
    const host = await wsl.getHostAddress(distro);
    return json(res, 200, host);
  }

  if (pathname === '/api/listeners' && method === 'GET') {
    const list = await scanner.windowsListeners(true);
    sync.listeners = list;
    return json(res, 200, { listeners: list });
  }

  if (pathname === '/api/scan/lan' && method === 'POST') {
    const body = await readBody(req);
    const scan = await scanner.scanLan({
      ip: body.ip,
      prefix: body.prefix,
      ports: body.ports,
      timeoutMs: body.timeoutMs,
      piIp: cfg.pi ? cfg.pi.ip : null,
    });
    sync.lanScan = scan;
    ctx.broadcast();
    ctx.logger.success(`Quét LAN xong: ${scan.hosts.length} thiết bị trong ${Math.round(scan.durationMs / 1000)}s.`);
    return json(res, 200, { ok: true, scan, state: sync.snapshot() });
  }

  if (pathname === '/api/devices' && method === 'POST') {
    const body = await readBody(req);
    if (!isIpv4(body.ip)) throw new ApiError(400, 'IP không hợp lệ.');
    const device = {
      ip: body.ip,
      label: safeName(body.label, 64) || body.ip,
      kind: safeName(body.kind, 24) || 'unknown',
      ports: Array.isArray(body.ports) ? body.ports.filter((p) => isPort(p)) : [],
      banner: safeName(body.banner, 200),
      lastSeen: nowIso(),
      savedAt: nowIso(),
    };
    const index = cfg.devices.findIndex((d) => d.ip === device.ip);
    if (index >= 0) cfg.devices[index] = { ...cfg.devices[index], ...device };
    else cfg.devices.push(device);
    if (body.setPi) cfg.pi = { ip: device.ip, label: device.label, lastSeen: nowIso() };
    ctx.save();
    ctx.broadcast();
    ctx.logger.info(`Đã lưu thiết bị ${device.label} (${device.ip}).`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  const deviceIp = pathname.match(/^\/api\/devices\/([^/]+)$/);
  if (deviceIp && method === 'DELETE') {
    const ip = decodeURIComponent(deviceIp[1]);
    cfg.devices = cfg.devices.filter((d) => d.ip !== ip);
    if (cfg.pi && cfg.pi.ip === ip) cfg.pi = null;
    ctx.save();
    ctx.broadcast();
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/pi' && method === 'POST') {
    const body = await readBody(req);
    if (body.ip == null) {
      cfg.pi = null;
    } else {
      if (!isIpv4(body.ip)) throw new ApiError(400, 'IP Pi không hợp lệ.');
      cfg.pi = { ip: body.ip, label: safeName(body.label, 64) || 'MyCobot Pi', lastSeen: nowIso() };
    }
    ctx.save();
    ctx.broadcast();
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/firewall' && method === 'POST') {
    const body = await readBody(req);
    const rule = sanitizeFirewall(
      {
        ...body,
        name: body.name || `Rule ${body.ports || ''}`,
        profiles: body.profiles == null ? cfg.settings.defaultProfiles : body.profiles,
      },
      cfg.firewall.length
    );
    if (!rule) throw new ApiError(400, 'Rule firewall không hợp lệ (cổng phải là số, dải hoặc danh sách).');
    cfg.firewall.push(rule);
    ctx.save();
    await sync.apply('firewall-create');
    ctx.broadcast();
    ctx.logger.success(`Đã tạo rule firewall ${rule.name} (${rule.protocol.toUpperCase()} ${rule.ports}).`);
    return json(res, 201, { ok: true, rule, state: sync.snapshot() });
  }

  const firewallId = pathname.match(/^\/api\/firewall\/([^/]+)$/);
  if (firewallId && method === 'PATCH') {
    const id = decodeURIComponent(firewallId[1]);
    const index = cfg.firewall.findIndex((r) => r.id === id);
    if (index < 0) throw new ApiError(404, 'Không tìm thấy rule firewall.');
    const body = await readBody(req);
    const old = cfg.firewall[index];
    const updated = sanitizeFirewall(
      {
        ...old,
        ...body,
        id: old.id,
        createdAt: old.createdAt,
        updatedAt: nowIso(),
      },
      index
    );
    if (!updated) throw new ApiError(400, 'Rule firewall không hợp lệ.');
    cfg.firewall[index] = updated;
    ctx.save();
    await sync.apply('firewall-update');
    ctx.broadcast();
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (firewallId && method === 'DELETE') {
    const id = decodeURIComponent(firewallId[1]);
    const index = cfg.firewall.findIndex((r) => r.id === id);
    if (index < 0) throw new ApiError(404, 'Không tìm thấy rule firewall.');
    const [removed] = cfg.firewall.splice(index, 1);
    ctx.save();
    await sync.apply('firewall-delete');
    ctx.broadcast();
    ctx.logger.info(`Đã xóa rule firewall ${removed.name}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/firewall/orphan/delete' && method === 'POST') {
    if (!sync.elevated) throw new ApiError(403, 'Cần quyền Administrator để xóa firewall rule.');
    const body = await readBody(req);
    const name = String(body.name || '');
    if (!name.startsWith(firewall.PREFIX)) throw new ApiError(400, 'Chỉ được xóa rule do PortBridge tạo.');
    await firewall.removeByLabel(firewall.shortName(name));
    await sync.refreshFirewall(true);
    ctx.broadcast();
    ctx.logger.info(`Đã xóa rule firewall mồ côi ${name}.`);
    return json(res, 200, { ok: true, state: sync.snapshot() });
  }

  if (pathname === '/api/ros2/generate' && method === 'POST') {
    const body = await readBody(req);
    let windowsIp = body.windowsIp;
    if (!isIpv4(windowsIp)) {
      const ifaces = sync.interfaces.length ? sync.interfaces : await scanner.listInterfaces();
      const preferred = ifaces.find((i) => i.isDefault && !i.isVirtual) || ifaces.find((i) => i.isDefault) || ifaces[0];
      windowsIp = preferred ? preferred.ip : '';
    }
    const result = ros2.generate({
      piIp: body.piIp,
      windowsIp,
      domainId: body.domainId,
      middleware: body.middleware,
      dataDir: paths.dataDir(),
    });
    const written = writeRos2Files(result);
    result.written = written;
    ctx.logger.success(`Đã tạo cấu hình ROS2 cho Pi ${result.piIp} tại ${written.dir}`);
    return json(res, 200, { ok: true, result });
  }

  if (pathname === '/api/logs' && method === 'GET') {
    const limit = Number(url.searchParams.get('limit') || 150);
    const level = url.searchParams.get('level') || 'all';
    const q = url.searchParams.get('q') || '';
    return json(res, 200, { logs: ctx.logger.tail(limit, level, q), status: ctx.logger.status() });
  }

  if (pathname === '/api/logs' && method === 'DELETE') {
    ctx.logger.clear();
    ctx.broadcast();
    return json(res, 200, { ok: true, logs: [] });
  }

  if (pathname === '/api/probe' && method === 'POST') {
    const body = await readBody(req);
    const result = await scanner.probePort(body.host, Number(body.port), body.timeout || 1200);
    return json(res, 200, { ok: true, result });
  }

  if (pathname === '/api/settings' && method === 'PATCH') {
    const body = await readBody(req);
    const next = sanitizeSettings({ ...cfg.settings, ...body, port: cfg.settings.port });
    cfg.settings = next;
    ctx.save();
    sync.setCfg(cfg);
    sync.startTimer();
    if (next.autoSync) await sync.apply('settings');
    ctx.broadcast();
    return json(res, 200, { ok: true, settings: next, state: sync.snapshot() });
  }

  if (pathname === '/api/integration' && method === 'GET') {
    const task = await taskStatus();
    const mcp = buildMcpEntry(ctx);
    const docs = {
      readme: path.join(paths.projectRoot(), 'README.md'),
      guide: path.join(paths.projectRoot(), 'docs', 'HUONG-DAN.md'),
      mcpTools: path.join(paths.projectRoot(), 'docs', 'MCP-TOOLS.md'),
      ros2: path.join(paths.projectRoot(), 'docs', 'ROS2-WSL-PI.md'),
      llms: path.join(paths.projectRoot(), 'llms.txt'),
      agents: path.join(paths.projectRoot(), 'AGENTS.md'),
    };
    return json(res, 200, {
      task,
      mcp,
      isCompiled: paths.IS_COMPILED,
      scripts: paths.IS_COMPILED
        ? {
            start: bridgeExePath(),
            install: `"${bridgeExePath()}" --install`,
            registerMcp: 'Cài đặt & MCP → Thêm vào OpenCode',
          }
        : {
            start: path.join(paths.projectRoot(), 'scripts', 'start.ps1'),
            install: path.join(paths.projectRoot(), 'scripts', 'install.ps1'),
            registerMcp: path.join(paths.projectRoot(), 'scripts', 'register-mcp.ps1'),
          },
      docs,
      docsAvailable: Object.values(docs).some((file) => fs.existsSync(file)),
      paths: {
        dataDir: paths.dataDir(),
        logFile: paths.logFile(),
        tokenFile: paths.tokenFile(),
        projectRoot: paths.projectRoot(),
        exePath: paths.IS_COMPILED ? bridgeExePath() : null,
      },
    });
  }

  if (pathname === '/api/integration/task' && method === 'POST') {
    const body = await readBody(req);
    const task = await setTask(Boolean(body.enabled), ctx);
    return json(res, 200, { ok: true, task });
  }

  if (pathname === '/api/integration/register-mcp' && method === 'POST') {
    const result = registerMcp(ctx);
    return json(res, 200, result);
  }

  if (pathname === '/api/config/export' && method === 'GET') {
    const data = JSON.stringify(cfg, null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mycobot-portforward-config.json"',
      'Content-Length': Buffer.byteLength(data),
      'Cache-Control': 'no-store',
    });
    return res.end(data);
  }

  if (pathname === '/api/daemon/stop' && method === 'POST') {
    json(res, 200, { ok: true, message: 'Daemon đang dừng.' });
    setTimeout(() => ctx.shutdown('api-stop'), 150);
    return;
  }

  if (pathname === '/api/daemon/relaunch-admin' && method === 'POST') {
    if (ctx.sync.elevated) {
      return json(res, 200, { ok: true, alreadyElevated: true, message: 'Ứng dụng đã chạy với quyền Administrator.' });
    }
    let command;
    if (paths.IS_COMPILED) {
      command =
        `Start-Sleep -Milliseconds 1400; Start-Process -Verb RunAs -FilePath '${psEscape(process.execPath)}' ` +
        `-ArgumentList '--no-browser'`;
    } else {
      const script = path.join(paths.projectRoot(), 'scripts', 'start.ps1');
      command = `Start-Sleep -Milliseconds 1400; Start-Process -Verb RunAs -FilePath 'powershell.exe' ` +
        `-ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ''${psEscape(script)}'''`;
    }
    spawnDetached('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command]);
    ctx.logger.warn('Đang khởi động lại với quyền Administrator (Windows sẽ hỏi UAC)...');
    json(res, 200, {
      ok: true,
      message: 'Ứng dụng sẽ khởi động lại. Hãy bấm "Yes" ở hộp thoại UAC của Windows.',
    });
    setTimeout(() => ctx.shutdown('relaunch-admin'), 350);
    return;
  }

  if (pathname === '/api/cleanup' && method === 'POST') {
    if (!ctx.sync.elevated) throw new ApiError(403, 'Cần quyền Administrator để dọn rule.');
    const body = await readBody(req);
    let removedProxy = 0;
    if (body.portproxy !== false) {
      for (const forward of cfg.forwards) {
        if (forward.protocol !== 'tcp') continue;
        const result = await sync.removePortproxyFor(forward);
        if (result.removed) removedProxy += 1;
      }
    }
    let firewallResult = null;
    if (body.firewall !== false) firewallResult = await firewall.removeAll();
    ctx.logger.warn(`Cleanup: ${removedProxy} portproxy, ${firewallResult ? firewallResult.removed : 0} firewall.`);
    await sync.apply('cleanup');
    ctx.broadcast();
    return json(res, 200, { ok: true, removedProxy, firewall: firewallResult, state: sync.snapshot() });
  }

  throw new ApiError(404, `Không có API ${method} ${pathname}.`);
}

module.exports = { handleApi, ApiError, json, TASK_NAME, authorized };
