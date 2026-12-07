'use strict';

/**
 * Chạy PortBridge ở chế độ demo (dry-run): không sửa netsh/firewall thật,
 * dùng data dir riêng và cổng 17655. Hữu ích để xem UI khi chưa chạy Admin.
 */
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PF_PORT) || 17655;
const DATA = process.env.PF_DATA_DIR || path.join(os.tmpdir(), 'portbridge-demo');
fs.mkdirSync(DATA, { recursive: true });

const child = spawn(process.execPath, [path.join(ROOT, 'src', 'daemon', 'index.cjs')], {
  cwd: ROOT,
  env: {
    ...process.env,
    PF_PORT: String(PORT),
    PF_DATA_DIR: DATA,
    PF_DRY_RUN: '1',
    PF_FORCE_ELEVATED: '1',
    PF_NO_BROWSER: '1',
    PF_QUIET: '0',
  },
  stdio: 'inherit',
  windowsHide: false,
});

function health() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/health', timeout: 800 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

(async () => {
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 300));
    if (await health()) {
      const url = `http://127.0.0.1:${PORT}/`;
      console.log(`\nPortBridge DEMO: ${url}\nData: ${DATA}\nDry-run: netsh/firewall không bị thay đổi.\n`);
      try { spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref(); } catch { }
      return;
    }
  }
  console.error('Demo daemon did not start. Check logs.');
  process.exitCode = 1;
})();

process.on('SIGINT', () => child.kill('SIGINT'));
