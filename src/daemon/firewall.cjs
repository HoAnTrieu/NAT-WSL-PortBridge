'use strict';

const { psJson, powershell } = require('./win.cjs');
const { psEscape, normalizeProfiles, normalizeProtocol, isPortSpec, isAddressSpec, safeName } = require('./util.cjs');

const PREFIX = 'PortBridge - ';
const GROUP = 'PortBridge';
const DESCRIPTION = 'Managed by PortBridge. Remove this rule if you uninstall the app.';
const DRY = process.env.PF_DRY_RUN === '1';

let fakeRules = new Map();

function fullName(label) {
  return `${PREFIX}${label}`;
}

function shortName(displayName) {
  return String(displayName || '').startsWith(PREFIX)
    ? String(displayName).slice(PREFIX.length)
    : String(displayName || '');
}

function normalizePorts(value) {
  if (value == null) return '';
  if (Array.isArray(value)) value = value.join(',');
  return String(value)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(',');
}

function parseProfiles(value) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim());
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function sameSet(a, b) {
  const left = [...new Set(a.map((v) => String(v).toLowerCase()))].sort();
  const right = [...new Set(b.map((v) => String(v).toLowerCase()))].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

async function listManaged() {
  if (DRY) return [...fakeRules.values()].map((rule) => ({ ...rule, profiles: rule.profiles.slice() }));
  const script = `
$ErrorActionPreference='SilentlyContinue'
$rules = @(Get-NetFirewallRule -DisplayName '${PREFIX}*' | Where-Object { $_.Direction -eq 'Inbound' })
$out = foreach ($r in $rules) {
  $pf = $r | Get-NetFirewallPortFilter
  $af = $r | Get-NetFirewallAddressFilter
  [pscustomobject]@{
    name = $r.DisplayName
    label = $r.DisplayName -replace '^${PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}', ''
    enabled = [string]$r.Enabled
    action = [string]$r.Action
    profiles = [string]$r.Profile
    protocol = [string]$pf.Protocol
    ports = ($pf.LocalPort -join ',')
    remoteAddress = ($af.RemoteAddress -join ',')
    group = [string]$r.Group
    description = [string]$r.Description
  }
}
@($out) | ConvertTo-Json -Compress -Depth 4
`;
  const data = await psJson(script, { timeout: 20000 });
  const list = data == null ? [] : Array.isArray(data) ? data : [data];
  return list
    .filter((rule) => rule && rule.name)
    .map((rule) => ({
      name: String(rule.name),
      label: shortName(rule.name),
      enabled: /true|1/i.test(String(rule.enabled)),
      action: String(rule.action || 'Allow'),
      profiles: parseProfiles(rule.profiles),
      protocol: String(rule.protocol || '').toUpperCase(),
      ports: normalizePorts(rule.ports),
      remoteAddress: String(rule.remoteAddress || ''),
      group: String(rule.group || ''),
      description: String(rule.description || ''),
      actual: true,
    }));
}

function validateDesired(rule) {
  const label = safeName(rule.label, 80);
  if (!label) throw new Error('Tên rule không hợp lệ.');
  const ports = normalizePorts(rule.ports);
  if (!isPortSpec(ports)) throw new Error(`Cổng firewall không hợp lệ: ${ports}`);
  const protocol = normalizeProtocol(rule.protocol) || 'tcp';
  const profiles = normalizeProfiles(rule.profiles);
  const remoteAddress = String(rule.remoteAddress || '').replace(/\s+/g, '');
  if (!isAddressSpec(remoteAddress)) throw new Error(`Địa chỉ remote không hợp lệ: ${remoteAddress}`);
  return { label, ports, protocol, profiles, remoteAddress };
}

function matches(existing, desired) {
  if (!existing) return false;
  if (!existing.enabled) return false;
  if (String(existing.protocol).toUpperCase() !== desired.protocol.toUpperCase()) return false;
  if (normalizePorts(existing.ports) !== normalizePorts(desired.ports)) return false;
  if (String(existing.remoteAddress || '').replace(/\s+/g, '') !== desired.remoteAddress) return false;
  return sameSet(parseProfiles(existing.profiles), desired.profiles);
}

async function add(rule) {
  const desired = validateDesired(rule);
  const name = fullName(desired.label);

  if (DRY) {
    fakeRules.set(name, {
      name,
      label: desired.label,
      enabled: true,
      action: 'Allow',
      profiles: desired.profiles,
      protocol: desired.protocol.toUpperCase(),
      ports: desired.ports,
      remoteAddress: desired.remoteAddress,
      group: GROUP,
      description: DESCRIPTION,
      actual: true,
    });
    return { ok: true, dryRun: true };
  }

  const script = `
$ErrorActionPreference='Stop'
$name='${psEscape(name)}'
if (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue) {
  Remove-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue
}
New-NetFirewallRule -DisplayName $name -Group '${psEscape(GROUP)}' -Description '${psEscape(DESCRIPTION)}' -Direction Inbound -Action Allow -Protocol ${desired.protocol.toUpperCase()} -LocalPort '${psEscape(desired.ports)}' -Profile '${psEscape(desired.profiles.join(','))}'${desired.remoteAddress ? ` -RemoteAddress '${psEscape(desired.remoteAddress)}'` : ''} | Out-Null
Write-Output 'OK'
`;
  const result = await powershell(script, { timeout: 25000 });
  if (result.code !== 0 || !/OK/i.test(result.stdout)) {
    throw new Error((result.stderr || result.stdout || 'PowerShell không tạo được firewall rule.').trim().slice(0, 600));
  }
  return { ok: true };
}

async function removeByLabel(label) {
  const name = fullName(label);
  if (DRY) {
    fakeRules.delete(name);
    return { ok: true, dryRun: true };
  }
  const script = `
$ErrorActionPreference='SilentlyContinue'
Remove-NetFirewallRule -DisplayName '${psEscape(name)}' -ErrorAction SilentlyContinue
Write-Output 'OK'
`;
  await powershell(script, { timeout: 20000 });
  return { ok: true };
}

async function removeAll() {
  if (DRY) {
    const count = fakeRules.size;
    fakeRules.clear();
    return { ok: true, removed: count, dryRun: true };
  }
  const script = `
$ErrorActionPreference='SilentlyContinue'
$rules = @(Get-NetFirewallRule -DisplayName '${PREFIX}*' -ErrorAction SilentlyContinue)
foreach ($r in $rules) { Remove-NetFirewallRule -Name $r.Name -ErrorAction SilentlyContinue }
Write-Output $rules.Count
`;
  const result = await powershell(script, { timeout: 30000 });
  const count = Number(String(result.stdout || '').trim().split(/\r?\n/).pop());
  return { ok: true, removed: Number.isFinite(count) ? count : 0 };
}

/**
 * Đồng bộ toàn bộ rule do app quản lý: thêm/sửa rule thiếu, xóa rule thừa.
 * desired: [{ label, ports, protocol, profiles }]
 */
async function applyDesired(desiredRules) {
  const desired = [];
  const labels = new Set();
  for (const raw of desiredRules) {
    const rule = validateDesired(raw);
    if (labels.has(rule.label)) continue;
    labels.add(rule.label);
    desired.push(rule);
  }

  const existing = await listManaged();
  if (!Array.isArray(existing)) {
    return { added: [], updated: [], removed: [], errors: [{ message: existing.error || 'Không đọc được firewall.' }] };
  }
  const existingMap = new Map(existing.map((rule) => [rule.name, rule]));
  const added = [];
  const updated = [];
  const removed = [];
  const errors = [];

  for (const rule of desired) {
    const name = fullName(rule.label);
    const current = existingMap.get(name);
    if (matches(current, rule)) continue;
    try {
      await add(rule);
      (current ? updated : added).push(rule.label);
    } catch (error) {
      errors.push({ label: rule.label, message: error.message });
    }
  }

  // Chỉ xóa rule nằm trong prefix của app và không còn nằm trong danh sách mong muốn.
  for (const rule of existing) {
    if (labels.has(rule.label)) continue;
    try {
      await removeByLabel(rule.label);
      removed.push(rule.label);
    } catch (error) {
      errors.push({ label: rule.label, message: error.message });
    }
  }

  return { added, updated, removed, errors };
}

async function status() {
  try {
    const rules = await listManaged();
    if (!Array.isArray(rules)) return { ok: false, count: 0, error: rules.error };
    return { ok: true, count: rules.length, rules };
  } catch (error) {
    return { ok: false, count: 0, error: error.message };
  }
}

module.exports = {
  PREFIX,
  GROUP,
  DESCRIPTION,
  DRY,
  fullName,
  shortName,
  normalizePorts,
  listManaged,
  applyDesired,
  add,
  removeByLabel,
  removeAll,
  status,
};
