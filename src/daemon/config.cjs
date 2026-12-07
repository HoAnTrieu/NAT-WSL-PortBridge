'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const paths = require('./paths.cjs');
const {
  isPlainObject,
  isPort,
  isWildcardOrIpv4,
  isPortSpec,
  isAddressSpec,
  normalizeProtocol,
  normalizeProfiles,
  randomId,
  nowIso,
  deepMerge,
  clampInt,
  safeName,
  isIpv4,
} = require('./util.cjs');

const APP_ID = 'portbridge';
const DEFAULT_PORT = 17654;

function defaults() {
  return {
    version: 1,
    app: APP_ID,
    createdAt: nowIso(),
    settings: {
      port: DEFAULT_PORT,
      syncIntervalSec: 8,
      autoStartWsl: false,
      autoSync: true,
      openBrowser: true,
      defaultFirewall: true,
      defaultProfiles: ['Private', 'Domain'],
      theme: 'dark',
    },
    forwards: [],
    firewall: [],
    devices: [],
    pi: null,
  };
}

function ensureDataDir() {
  const dir = paths.dataDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeSettings(input) {
  const base = defaults().settings;
  const raw = isPlainObject(input) ? input : {};
  return {
    port: clampInt(raw.port, 1024, 65535, base.port),
    syncIntervalSec: clampInt(raw.syncIntervalSec, 5, 120, base.syncIntervalSec),
    autoStartWsl: Boolean(raw.autoStartWsl),
    autoSync: raw.autoSync !== false,
    openBrowser: raw.openBrowser !== false,
    defaultFirewall: raw.defaultFirewall !== false,
    defaultProfiles: normalizeProfiles(raw.defaultProfiles, base.defaultProfiles),
    theme: raw.theme === 'light' ? 'light' : 'dark',
  };
}

function sanitizeForward(raw, index = 0) {
  if (!isPlainObject(raw)) return null;
  const protocol = normalizeProtocol(raw.protocol) || 'tcp';
  const listenPort = Number(raw.listenPort);
  const targetPort = Number(raw.targetPort);
  if (!isPort(listenPort) || !isPort(targetPort)) return null;
  const targetType = raw.targetType === 'static' ? 'static' : 'wsl';
  const listenAddress =
    typeof raw.listenAddress === 'string' && isWildcardOrIpv4(raw.listenAddress) ? raw.listenAddress : '0.0.0.0';
  const targetAddress = isIpv4(raw.targetAddress) ? raw.targetAddress : '';
  return {
    id: typeof raw.id === 'string' && /^pf_[a-f0-9]{6,}$/i.test(raw.id) ? raw.id : randomId('pf'),
    name: safeName(raw.name, 64) || `Cổng ${listenPort}`,
    protocol,
    listenAddress,
    listenPort,
    targetType,
    distro: targetType === 'wsl' && typeof raw.distro === 'string' ? safeName(raw.distro, 80) : '',
    targetAddress,
    targetPort,
    autoSync: raw.autoSync !== false,
    firewall: raw.firewall !== false,
    profiles: normalizeProfiles(raw.profiles),
    enabled: raw.enabled !== false,
    note: safeName(raw.note, 200),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso(),
    sort: Number.isFinite(Number(raw.sort)) ? Number(raw.sort) : index,
  };
}

function sanitizeFirewall(raw, index = 0) {
  if (!isPlainObject(raw)) return null;
  const spec = String(raw.ports == null ? raw.port : raw.ports || '').trim();
  if (!isPortSpec(spec)) return null;
  const protocol = normalizeProtocol(raw.protocol) || 'tcp';
  return {
    id: typeof raw.id === 'string' && /^fw_[a-f0-9]{6,}$/i.test(raw.id) ? raw.id : randomId('fw'),
    name: safeName(raw.name, 64) || `Rule ${spec}`,
    ports: spec,
    protocol,
    profiles: normalizeProfiles(raw.profiles),
    remoteAddress: isAddressSpec(raw.remoteAddress) ? String(raw.remoteAddress || '').replace(/\s+/g, '') : '',
    enabled: raw.enabled !== false,
    note: safeName(raw.note, 160),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso(),
    sort: Number.isFinite(Number(raw.sort)) ? Number(raw.sort) : index,
  };
}

function sanitizeDevice(raw) {
  if (!isPlainObject(raw) || !isIpv4(raw.ip)) return null;
  return {
    ip: raw.ip,
    label: safeName(raw.label, 64) || raw.ip,
    kind: safeName(raw.kind, 24) || 'unknown',
    ports: Array.isArray(raw.ports) ? raw.ports.filter((p) => isPort(p)).slice(0, 64) : [],
    banner: safeName(raw.banner, 200),
    lastSeen: typeof raw.lastSeen === 'string' ? raw.lastSeen : nowIso(),
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : nowIso(),
  };
}

function sanitizeConfig(raw) {
  const base = defaults();
  if (!isPlainObject(raw)) return base;
  const forwards = Array.isArray(raw.forwards)
    ? raw.forwards.map(sanitizeForward).filter(Boolean)
    : [];
  const seenPorts = new Set();
  const uniqueForwards = [];
  for (const fw of forwards) {
    const key = `${fw.protocol}:${fw.listenAddress}:${fw.listenPort}`;
    if (seenPorts.has(key)) continue;
    seenPorts.add(key);
    uniqueForwards.push(fw);
  }
  const firewall = Array.isArray(raw.firewall) ? raw.firewall.map(sanitizeFirewall).filter(Boolean) : [];
  const devices = Array.isArray(raw.devices) ? raw.devices.map(sanitizeDevice).filter(Boolean) : [];
  let pi = null;
  if (isPlainObject(raw.pi) && isIpv4(raw.pi.ip)) {
    pi = {
      ip: raw.pi.ip,
      label: safeName(raw.pi.label, 64) || 'MyCobot Pi',
      lastSeen: typeof raw.pi.lastSeen === 'string' ? raw.pi.lastSeen : nowIso(),
    };
  }
  return {
    version: 1,
    app: APP_ID,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
    settings: sanitizeSettings(raw.settings),
    forwards: uniqueForwards,
    firewall,
    devices,
    pi,
  };
}

function loadConfig() {
  ensureDataDir();
  const file = paths.configFile();
  try {
    const text = fs.readFileSync(file, 'utf8');
    return sanitizeConfig(JSON.parse(text));
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      try {
        fs.renameSync(file, `${file}.broken-${Date.now()}`);
      } catch {
        /* ignore */
      }
    }
    return defaults();
  }
}

function saveConfig(cfg) {
  ensureDataDir();
  const file = paths.configFile();
  const tmp = `${file}.${process.pid}.tmp`;
  const clean = sanitizeConfig(cfg);
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), 'utf8');
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.writeFileSync(file, JSON.stringify(clean, null, 2), 'utf8');
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }
  return clean;
}

function readToken() {
  const env = String(process.env.PF_TOKEN || '').trim();
  if (env) return env;
  ensureDataDir();
  const file = paths.tokenFile();
  try {
    const token = fs.readFileSync(file, 'utf8').trim();
    if (token) return token;
  } catch {
    /* ignore */
  }
  const token = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file, token, 'utf8');
  return token;
}

function writeDaemonState(state) {
  ensureDataDir();
  try {
    fs.writeFileSync(paths.pidFile(), JSON.stringify(state, null, 2), 'utf8');
  } catch {
    /* ignore */
  }
}

function readDaemonState() {
  try {
    return JSON.parse(fs.readFileSync(paths.pidFile(), 'utf8'));
  } catch {
    return null;
  }
}

function removeDaemonState() {
  try {
    fs.unlinkSync(paths.pidFile());
  } catch {
    /* ignore */
  }
}

function readMcpConfigPath() {
  const home = process.env.USERPROFILE || require('os').homedir();
  return path.join(home, '.config', 'opencode', 'opencode.json');
}

module.exports = {
  APP_ID,
  DEFAULT_PORT,
  defaults,
  ensureDataDir,
  sanitizeSettings,
  sanitizeForward,
  sanitizeFirewall,
  sanitizeConfig,
  loadConfig,
  saveConfig,
  readToken,
  writeDaemonState,
  readDaemonState,
  removeDaemonState,
  readMcpConfigPath,
  deepMerge,
};
