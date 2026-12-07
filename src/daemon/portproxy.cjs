'use strict';

const { run } = require('./win.cjs');
const { isPort, isIpv4 } = require('./util.cjs');

const DRY = process.env.PF_DRY_RUN === '1';
let fakeEntries = [];

function normalizeAddress(value) {
  const text = String(value || '').trim();
  if (text === '*' || text === '') return '0.0.0.0';
  return text;
}

function parse(text) {
  const entries = [];
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(
      /^\s*(\*|(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]+)\s+(\d{1,5})\s+(\*|(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]+)\s+(\d{1,5})\s*$/i
    );
    if (!match) continue;
    const listenPort = Number(match[2]);
    const connectPort = Number(match[4]);
    if (!isPort(listenPort) || !isPort(connectPort)) continue;
    if (!/[:.]/.test(match[1]) || !/[:.]/.test(match[3])) continue;
    entries.push({
      listenAddress: normalizeAddress(match[1]),
      listenPort,
      connectAddress: normalizeAddress(match[3]),
      connectPort,
      family: match[1].includes(':') || match[3].includes(':') ? 'v6' : 'v4',
    });
  }
  return entries;
}

async function list() {
  if (DRY) return fakeEntries.map((entry) => ({ ...entry }));
  const result = await run('netsh.exe', ['interface', 'portproxy', 'show', 'all'], { timeout: 15000 });
  if (result.code !== 0) {
    const detail = `${result.stderr || result.stdout || ''}`.trim();
    // Một số bản Windows trả mã lỗi khi chưa có rule nào.
    if (/0\s+rules|no rules|không có/i.test(detail)) return [];
    return { error: detail || `netsh thoát mã ${result.code}` };
  }
  return parse(result.stdout);
}

async function add(entry) {
  const listenAddress = normalizeAddress(entry.listenAddress || '0.0.0.0');
  const connectAddress = String(entry.connectAddress || '').trim();
  const listenPort = Number(entry.listenPort);
  const connectPort = Number(entry.connectPort);
  if (!isPort(listenPort) || !isPort(connectPort)) throw new Error('Cổng không hợp lệ.');
  if (!isIpv4(connectAddress) && connectAddress !== 'localhost') throw new Error('Địa chỉ đích không hợp lệ.');
  if (!isIpv4(listenAddress)) throw new Error('Địa chỉ lắng nghe không hợp lệ.');

  if (DRY) {
    fakeEntries = fakeEntries.filter(
      (item) => !(item.listenAddress === listenAddress && item.listenPort === listenPort)
    );
    fakeEntries.push({ listenAddress, listenPort, connectAddress, connectPort, family: 'v4' });
    return { ok: true, dryRun: true };
  }

  const result = await run(
    'netsh.exe',
    [
      'interface',
      'portproxy',
      'add',
      'v4tov4',
      `listenaddress=${listenAddress}`,
      `listenport=${listenPort}`,
      `connectaddress=${connectAddress}`,
      `connectport=${connectPort}`,
    ],
    { timeout: 15000 }
  );
  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout || '').trim() || `netsh thoát mã ${result.code}`);
  }
  return { ok: true };
}

async function remove(entry) {
  const listenAddress = normalizeAddress(entry.listenAddress || '0.0.0.0');
  const listenPort = Number(entry.listenPort);
  if (!isPort(listenPort)) throw new Error('Cổng không hợp lệ.');

  if (DRY) {
    fakeEntries = fakeEntries.filter(
      (item) => !(item.listenAddress === listenAddress && item.listenPort === listenPort)
    );
    return { ok: true, dryRun: true };
  }

  const result = await run(
    'netsh.exe',
    [
      'interface',
      'portproxy',
      'delete',
      'v4tov4',
      `listenaddress=${listenAddress}`,
      `listenport=${listenPort}`,
    ],
    { timeout: 15000 }
  );
  if (result.code !== 0) {
    const detail = (result.stderr || result.stdout || '').trim();
    if (/not found|không tìm thấy|no such/i.test(detail)) return { ok: true, missing: true };
    throw new Error(detail || `netsh thoát mã ${result.code}`);
  }
  return { ok: true };
}

async function ensure(entry, targetAddress) {
  const desired = {
    listenAddress: normalizeAddress(entry.listenAddress || '0.0.0.0'),
    listenPort: Number(entry.listenPort),
    connectAddress: String(targetAddress || '').trim(),
    connectPort: Number(entry.targetPort),
  };
  const current = await list();
  if (!Array.isArray(current)) throw new Error(current.error || 'Không đọc được portproxy.');
  const existing = current.find(
    (item) =>
      normalizeAddress(item.listenAddress) === desired.listenAddress &&
      Number(item.listenPort) === desired.listenPort &&
      item.family !== 'v6'
  );
  if (
    existing &&
    existing.connectAddress === desired.connectAddress &&
    Number(existing.connectPort) === desired.connectPort
  ) {
    return { changed: false, entry: existing };
  }
  if (existing) await remove({ listenAddress: desired.listenAddress, listenPort: desired.listenPort });
  await add(desired);
  return { changed: true, entry: desired };
}

async function clearDryRun() {
  fakeEntries = [];
}

module.exports = {
  DRY,
  parse,
  list,
  add,
  remove,
  ensure,
  clearDryRun,
  normalizeAddress,
};
