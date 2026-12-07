'use strict';

/**
 * Build một file PortBridge.exe duy nhất:
 *  - embed toàn bộ UI vào bundle
 *  - bundle daemon + MCP server
 *  - nhúng icon, metadata, ẩn console
 *
 * Yêu cầu: Bun trên Windows (bun build --compile).
 * Dùng: bun scripts/build-exe.cjs   hoặc   npm run build:exe
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { build: buildUi } = require('./embed-ui.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'PortBridge.exe');
const ENTRY = path.join(ROOT, 'src', 'main.cjs');
const ICON = path.join(ROOT, 'src', 'ui', 'icon.ico');
const pkg = require('../package.json');

function findBun() {
  const plain = spawnSync('bun.exe', ['--version'], { encoding: 'utf8', windowsHide: true });
  if (plain.status === 0) return 'bun.exe';
  const fallback = path.join(process.env.USERPROFILE || '', '.bun', 'bin', 'bun.exe');
  if (fs.existsSync(fallback)) return fallback;
  throw new Error('Bun not found. Install Bun or run with bun.exe.');
}

function main() {
  if (!fs.existsSync(ENTRY)) throw new Error(`Missing entry: ${ENTRY}`);
  if (!fs.existsSync(ICON)) throw new Error(`Missing icon: ${ICON} (run scripts/make-icons.ps1)`);

  buildUi();

  const bun = findBun();
  // Build ra file tạm để tránh lỗi metadata khi file đích đang bị antivirus/indexer giữ.
  const tmp = path.join(ROOT, `PortBridge.build-${process.pid}.exe`);
  try { fs.rmSync(tmp, { force: true }); } catch { }
  const args = [
    'build',
    '--compile',
    ENTRY,
    '--outfile',
    tmp,
    '--target=bun-windows-x64',
    '--windows-hide-console',
    `--windows-icon=${ICON}`,
    '--windows-title=PortBridge',
    '--windows-publisher=PortBridge',
    '--windows-version=1.0.0.0',
    '--windows-description=PortBridge - Windows WSL LAN port forwarding and firewall',
    '--windows-copyright=MIT',
  ];

  console.log(`Building ${path.relative(ROOT, OUT)} with ${bun} ...`);
  const result = spawnSync(bun, args, { cwd: ROOT, stdio: 'inherit', windowsHide: false });
  if (result.status !== 0 || !fs.existsSync(tmp)) {
    try { fs.rmSync(tmp, { force: true }); } catch { }
    throw new Error(`bun build failed with exit ${result.status}`);
  }
  try { fs.rmSync(OUT, { force: true }); } catch { }
  try {
    fs.renameSync(tmp, OUT);
  } catch {
    fs.copyFileSync(tmp, OUT);
    fs.rmSync(tmp, { force: true });
  }
  if (!fs.existsSync(OUT)) throw new Error('Build finished but PortBridge.exe was not created.');

  const size = fs.statSync(OUT).size;
  console.log('');
  console.log(`DONE: ${OUT}`);
  console.log(`Size: ${(size / (1024 * 1024)).toFixed(1)} MB`);
  console.log('');
  console.log('Chạy:      PortBridge.exe            (tự UAC + mở UI)');
  console.log('Cài đặt:   PortBridge.exe --install  (shortcut + autostart)');
  console.log('MCP:       PortBridge.exe --mcp      (dùng trong opencode.json)');
  console.log('Dừng:      PortBridge.exe --stop');
  console.log('Gỡ:        PortBridge.exe --uninstall');
  console.log('');
  console.log('Ghi chú: EXE chứa UI + icon; không cần thư mục dự án khi chạy.');
}

try {
  main();
} catch (error) {
  console.error(`BUILD FAILED: ${error.stack || error.message}`);
  process.exit(1);
}
