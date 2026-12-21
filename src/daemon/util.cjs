'use strict';

const crypto = require('crypto');

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isPort(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 65535;
}

function isIpv4(value) {
  if (typeof value !== 'string') return false;
  const parts = value.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
}

function isWildcardOrIpv4(value) {
  return value === '0.0.0.0' || value === '127.0.0.1' || isIpv4(value);
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function intToIpv4(int) {
  return [24, 16, 8, 0].map((shift) => (int >>> shift) & 255).join('.');
}

function networkCidr(ip, prefix) {
  if (!isIpv4(ip)) return '';
  let p = Number(prefix);
  if (!Number.isInteger(p) || p < 0 || p > 32) p = 24;
  const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  return `${intToIpv4(ipv4ToInt(ip) & mask)}/${p}`;
}

function hostsInCidr(ip, prefix, limit = 256) {
  if (!isIpv4(ip)) return [];
  let p = Number(prefix);
  if (!Number.isInteger(p) || p < 0 || p > 32) p = 24;
  // Với dải lớn hơn /24, chỉ quét /24 quanh IP hiện tại cho nhanh và an toàn.
  if (p < 24) p = 24;
  const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  const network = ipv4ToInt(ip) & mask;
  const size = Math.pow(2, 32 - p);
  if (size > limit) return [];
  const hosts = [];
  for (let i = 1; i < size - 1; i += 1) hosts.push(intToIpv4(network + i));
  if (size === 2) hosts.push(intToIpv4(network));
  return hosts;
}

function psEscape(value) {
  return String(value == null ? '' : value).replace(/'/g, "''");
}

function psQuote(value) {
  return `'${psEscape(value)}'`;
}

function normalizeProtocol(value) {
  const v = String(value || '').toLowerCase();
  if (v === 'udp') return 'udp';
  if (v === 'tcp') return 'tcp';
  return null;
}

function normalizeProfiles(value, fallback = ['Private', 'Domain']) {
  const allowed = ['Domain', 'Private', 'Public'];
  const input = Array.isArray(value) ? value : String(value || '').split(',');
  const out = [];
  for (const raw of input) {
    const name = String(raw || '').trim().toLowerCase();
    const hit = allowed.find((a) => a.toLowerCase() === name);
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.length ? out : fallback.slice();
}

function isCidr(value) {
  const text = String(value || '').trim();
  if (!text.includes('/')) return false;
  const [ip, prefixRaw] = text.split('/');
  if (!isIpv4(ip)) return false;
  const prefix = Number(prefixRaw);
  return Number.isInteger(prefix) && prefix >= 0 && prefix <= 32;
}

/**
 * Danh sách địa chỉ được phép (IPv4 hoặc CIDR), phân tách bằng dấu phẩy.
 * Rỗng = mọi địa chỉ.
 */
function isAddressSpec(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return true;
  if (text.length > 400) return false;
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return true;
  return parts.every((part) => isIpv4(part) || isCidr(part));
}

function isPortSpec(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  const spec = String(value).trim();
  if (!spec || spec.length > 120) return false;
  if (!/^\d{1,5}(?:-\d{1,5})?(?:,\d{1,5}(?:-\d{1,5})?)*$/.test(spec)) return false;
  return spec.split(',').every((part) => {
    if (part.includes('-')) {
      const [a, b] = part.split('-').map(Number);
      return isPort(a) && isPort(b) && b >= a;
    }
    return isPort(Number(part));
  });
}

function safeText(value, max = 160) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
}

function safeName(value, max = 64) {
  const text = safeText(value, max);
  return text || '';
}

function randomId(prefix = 'pf') {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function nowIso() {
  return new Date().toISOString();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function deepMerge(base, patch) {
  if (!isPlainObject(base)) return patch;
  if (!isPlainObject(patch)) return patch;
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (isPlainObject(value) && isPlainObject(base[key])) out[key] = deepMerge(base[key], value);
    else out[key] = value;
  }
  return out;
}

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (/token|secret|password/i.test(key)) out[key] = '***';
    else out[key] = redact(val);
  }
  return out;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = {
  isPlainObject,
  isPort,
  isIpv4,
  isWildcardOrIpv4,
  isCidr,
  isAddressSpec,
  networkCidr,
  hostsInCidr,
  psEscape,
  psQuote,
  normalizeProtocol,
  normalizeProfiles,
  isPortSpec,
  safeText,
  safeName,
  randomId,
  nowIso,
  sleep,
  clampInt,
  deepMerge,
  redact,
  escapeHtml,
};
