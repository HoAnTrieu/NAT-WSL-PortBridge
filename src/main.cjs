'use strict';

/**
 * PortBridge.exe entry point.
 *
 * Một file EXE duy nhất:
 *   PortBridge.exe                 -> UAC (nếu cần) + daemon + mở UI
 *   PortBridge.exe --install       -> shortcut + autostart + chạy
 *   PortBridge.exe --uninstall     -> dọn task/shortcut/firewall/portproxy
 *   PortBridge.exe --stop          -> dừng daemon
 *   PortBridge.exe --mcp           -> MCP stdio server (cho agent)
 *   PortBridge.exe --daemon --no-browser
 *
 * Dev (Bun/Node): node src/main.cjs --no-elevate --dry-run ...
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');
const pkg = require('../package.json');

const OPTS = parseArgs(process.argv.slice(2));
const IS_COMPILED = (() => {
  const base = path.basename(process.execPath || '').toLowerCase();
  return !/^(bun|node)(\.exe)?$/.test(base);
})();

function parseArgs(argv) {
  const opts = { mode: 'launch' };
  const takeValue = (index) => (index + 1 < argv.length ? argv[index + 1] : undefined);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mcp') opts.mode = 'mcp';
    else if (arg === '--install') opts.mode = 'install';
    else if (arg === '--uninstall') opts.mode = 'uninstall';
    else if (arg === '--stop') opts.mode = 'stop';
    else if (arg === '--daemon') opts.daemon = true;
    else if (arg === '--task') { opts.daemon = true; opts.task = true; opts.noBrowser = true; }
    else if (arg === '--elevated') opts.elevated = true;
    else if (arg === '--no-elevate') opts.noElevate = true;
    else if (arg === '--no-browser') opts.noBrowser = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--force-elevated') opts.forceElevated = true;
    else if (arg === '--quiet') opts.quiet = true;
    else if (arg === '--debug') opts.debug = true;
    else if (arg === '--no-autostart') opts.noAutostart = true;
    else if (arg === '--no-shortcuts') opts.noShortcuts = true;
    else if (arg === '--no-start') opts.noStart = true;
    else if (arg === '--purge') opts.purge = true;
    else if (arg === '--port') { opts.port = Number(takeValue(i)); i += 1; }
    else if (arg.startsWith('--port=')) opts.port = Number(arg.slice(7));
    else if (arg === '--data-dir') { opts.dataDir = takeValue(i); i += 1; }
    else if (arg.startsWith('--data-dir=')) opts.dataDir = arg.slice(11);
    else if (arg === '--version' || arg === '-v') opts.mode = 'version';
    else if (arg === '--help' || arg === '-h' || arg === '/?') opts.mode = 'help';
    else if (arg.startsWith('-')) {
      // bỏ qua cờ lạ để EXE không chết khi Windows/task thêm tham số
    }
  }
  if (opts.daemon && opts.mode === 'launch') opts.mode = 'daemon';
  return opts;
}

function applyEnv() {
  if (OPTS.port && Number.isFinite(OPTS.port)) process.env.PF_PORT = String(OPTS.port);
  if (OPTS.dataDir) process.env.PF_DATA_DIR = OPTS.dataDir;
  if (OPTS.dryRun) process.env.PF_DRY_RUN = '1';
  if (OPTS.forceElevated) process.env.PF_FORCE_ELEVATED = '1';
  if (OPTS.quiet) process.env.PF_QUIET = '1';
  if (OPTS.debug) process.env.PF_DEBUG = '1';
  if (OPTS.noBrowser || OPTS.daemon || OPTS.task) process.env.PF_NO_BROWSER = '1';
}

function psQuote(value) {
  return `'${String(value == null ? '' : value).replace(/'/g, "''")}'`;
}

function messageBox(text, title = 'PortBridge', kind = 'Error') {
  const safe = String(text == null ? '' : text);
  if (!IS_COMPILED) {
    console.error(`${title}: ${safe}`);
    return;
  }
  try {
    const script =
      "Add-Type -AssemblyName PresentationFramework;" +
      `[System.Windows.MessageBox]::Show(${psQuote(safe)}, ${psQuote(title)}, 'OK', '${kind}') | Out-Null`;
    spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      timeout: 30000,
    });
  } catch {
    /* ignore */
  }
}

function getPaths() {
  return require('./daemon/paths.cjs');
}

function getConfig() {
  return require('./daemon/config.cjs');
}

function loadSettings() {
  try {
    return getConfig().loadConfig().settings;
  } catch {
    return { port: 17654 };
  }
}

function currentPort() {
  if (OPTS.port && Number.isFinite(OPTS.port)) return OPTS.port;
  return Number(loadSettings().port) || 17654;
}

function healthCheck(port, timeout = 900) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(res.statusCode === 200 && parsed && parsed.app === 'portbridge' ? parsed : null);
        } catch {
          resolve(null);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

async function isElevated() {
  if (OPTS.forceElevated) return true;
  try {
    return await require('./daemon/win.cjs').isElevated();
  } catch {
    return false;
  }
}

function relaunchArgs(extra = []) {
  const args = ['--elevated', ...extra];
  if (OPTS.port && Number.isFinite(OPTS.port)) args.push('--port', String(OPTS.port));
  if (OPTS.dataDir) args.push('--data-dir', OPTS.dataDir);
  if (OPTS.noBrowser) args.push('--no-browser');
  if (OPTS.dryRun) args.push('--dry-run');
  if (OPTS.forceElevated) args.push('--force-elevated');
  if (OPTS.quiet) args.push('--quiet');
  if (OPTS.debug) args.push('--debug');
  if (OPTS.mode === 'install') {
    if (OPTS.noAutostart) args.push('--no-autostart');
    if (OPTS.noShortcuts) args.push('--no-shortcuts');
    if (OPTS.noStart) args.push('--no-start');
  }
  if (OPTS.mode === 'uninstall' && OPTS.purge) args.push('--purge');
  return args;
}

async function relaunchElevated(extra = []) {
  const args = relaunchArgs(extra);
  const argString = args
    .map((value) => (/[\s"]/.test(value) ? `"${String(value).replace(/"/g, '\\"')}"` : value))
    .join(' ');
  const script =
    `try { Start-Process -FilePath ${psQuote(process.execPath)} -Verb RunAs ` +
    `-ArgumentList ${psQuote(argString)} -ErrorAction Stop | Out-Null; exit 0 } ` +
    'catch { Write-Output $_.Exception.Message; exit 1 }';
  let result;
  try {
    result = await require('./daemon/win.cjs').run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 120000,
    });
  } catch (error) {
    messageBox(`Không thể yêu cầu quyền Admin:\n${error.message}`);
    return false;
  }
  if (result.code !== 0) {
    messageBox(
      `Không thể chạy PortBridge với quyền Admin.\n\n${(result.stdout || result.stderr || '').trim()}\n\n` +
        'Hãy bấm Yes ở hộp thoại UAC, hoặc chuột phải EXE → Run as administrator.'
    );
    return false;
  }
  return true;
}

async function waitForStopped(port, timeout = 7000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const h = await healthCheck(port, 500);
    if (!h) return true;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

async function stopDaemon(port) {
  const config = getConfig();
  const token = config.readToken();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`http://127.0.0.1:${port}/api/daemon/stop`, {
      method: 'POST',
      headers: { 'X-PF-Token': token, 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) return { stopped: true, method: 'api' };
  } catch {
    /* fallback pid */
  }
  try {
    const state = config.readDaemonState();
    if (state && state.pid) {
      const script =
        `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${Number(state.pid)}" -ErrorAction SilentlyContinue; ` +
        "if ($p -and $p.CommandLine -match 'PortBridge|portforward-APP') { Stop-Process -Id " +
        `${Number(state.pid)} -Force -ErrorAction SilentlyContinue; Write-Output 'OK' } else { Write-Output 'SKIP' }`;
      const check = await require('./daemon/win.cjs').run(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { timeout: 12000 }
      );
      if (/OK/i.test(check.stdout)) return { stopped: true, method: 'pid' };
    }
  } catch {
    /* ignore */
  }
  return { stopped: false };
}

function shortcutScript(target) {
  const programs = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'PortBridge.lnk');
  const desktop = path.join(os.homedir(), 'Desktop', 'PortBridge.lnk');
  const lines = [
    '$shell = New-Object -ComObject WScript.Shell',
    `$targets = @(${psQuote(programs)}, ${psQuote(desktop)})`,
    'foreach ($lnk in $targets) {',
    '  $shortcut = $shell.CreateShortcut($lnk)',
    `  $shortcut.TargetPath = ${psQuote(target)}`,
    `  $shortcut.WorkingDirectory = ${psQuote(path.dirname(target))}`,
    `  $shortcut.IconLocation = ${psQuote(`${target},0`)}`,
    '  $shortcut.Description = "PortBridge - Windows / WSL / LAN port forwarding"',
    '  $shortcut.Save()',
    '}',
    'Write-Output "OK"',
  ];
  return lines.join('\r\n');
}

async function install() {
  const win = require('./daemon/win.cjs');
  const elevated = await isElevated();
  if (!elevated && !OPTS.noElevate) {
    if (await relaunchElevated(['--install'])) return 0;
    return 1;
  }

  const paths = getPaths();
  const dataDir = paths.dataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  const target = path.join(dataDir, 'PortBridge.exe');
  let installedPath = target;

  // Dừng daemon cũ (nếu có) trước khi ghi đè EXE đang bị khóa.
  const stopPort = currentPort();
  await stopDaemon(stopPort);
  await waitForStopped(stopPort);

  if (path.resolve(process.execPath).toLowerCase() !== path.resolve(target).toLowerCase()) {
    try {
      fs.copyFileSync(process.execPath, target);
    } catch (error) {
      if (!fs.existsSync(target)) throw new Error(`Không copy được EXE vào ${target}: ${error.message}`);
      console.warn(`Không ghi đè EXE đang chạy, dùng bản có sẵn: ${target}`);
    }
  } else {
    installedPath = process.execPath;
  }

  if (!OPTS.noShortcuts) {
    const result = await win.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', shortcutScript(installedPath)], {
      timeout: 30000,
    });
    if (result.code !== 0) {
      messageBox(`Không tạo được shortcut.\n${(result.stderr || result.stdout || '').trim()}`);
    }
  }

  let taskOk = false;
  if (!OPTS.noAutostart) {
    const tr = `"${installedPath}" --task`;
    const result = await win.run(
      'schtasks.exe',
      ['/Create', '/TN', 'PortBridge', '/TR', tr, '/SC', 'ONLOGON', '/RL', 'HIGHEST', '/F'],
      { timeout: 20000 }
    );
    taskOk = result.code === 0;
    if (!taskOk) {
      messageBox(`Không tạo được tác vụ khởi động cùng Windows.\n${(result.stderr || result.stdout || '').trim()}`);
    }
  } else {
    // --no-autostart: xóa task cũ (nếu có) để chắc chắn không chạy nền khi đăng nhập.
    await win.run('schtasks.exe', ['/Delete', '/TN', 'PortBridge', '/F'], { timeout: 15000 });
    console.log('Autostart đã tắt (đã xóa task cũ nếu có).');
  }

  if (!OPTS.noStart && !OPTS.task) {
    try {
      const child = spawn(installedPath, [], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
    } catch (error) {
      messageBox(`Đã cài nhưng không tự chạy được:\n${error.message}\n\nHãy mở shortcut PortBridge.`);
    }
  }

  const summary = [
    'PortBridge đã được cài.',
    '',
    `EXE: ${installedPath}`,
    `Shortcut: ${OPTS.noShortcuts ? 'bỏ qua' : 'Start Menu + Desktop'}`,
    `Autostart: ${OPTS.noAutostart ? 'đã tắt' : taskOk ? 'đã bật' : 'LỖI'}`,
    '',
    'Mở PortBridge từ Start Menu/Desktop. Lần đầu có thể UAC.',
  ].join('\n');
  console.log(summary);
  if (IS_COMPILED && process.env.PORTBRIDGE_NO_DIALOG !== '1') messageBox(summary, 'PortBridge', 'Information');
  return 0;
}

async function uninstall() {
  const win = require('./daemon/win.cjs');
  const elevated = await isElevated();
  if (!elevated && !OPTS.noElevate) {
    if (await relaunchElevated(['--uninstall'])) return 0;
    return 1;
  }

  const port = currentPort();
  await stopDaemon(port);
  await waitForStopped(port);

  await win.run('schtasks.exe', ['/Delete', '/TN', 'PortBridge', '/F'], { timeout: 15000 });

  const programs = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'PortBridge.lnk');
  const desktop = path.join(os.homedir(), 'Desktop', 'PortBridge.lnk');
  const removeLinks = `Remove-Item -LiteralPath ${psQuote(programs)}, ${psQuote(desktop)} -Force -ErrorAction SilentlyContinue; Write-Output OK`;
  await win.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', removeLinks], { timeout: 20000 });

  await win.run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$rules = @(Get-NetFirewallRule -DisplayName 'PortBridge - *' -ErrorAction SilentlyContinue); foreach ($r in $rules) { Remove-NetFirewallRule -Name $r.Name -ErrorAction SilentlyContinue }; Write-Output $rules.Count",
    ],
    { timeout: 30000 }
  );

  let removedProxy = 0;
  try {
    const cfg = getConfig().loadConfig();
    for (const forward of cfg.forwards || []) {
      if (forward.protocol !== 'tcp') continue;
      const listen = forward.listenAddress || '0.0.0.0';
      const result = await win.run(
        'netsh.exe',
        ['interface', 'portproxy', 'delete', 'v4tov4', `listenaddress=${listen}`, `listenport=${forward.listenPort}`],
        { timeout: 15000 }
      );
      if (result.code === 0) removedProxy += 1;
    }
  } catch {
    /* ignore */
  }

  const paths = getPaths();
  const target = path.join(paths.dataDir(), 'PortBridge.exe');
  const current = path.resolve(process.execPath).toLowerCase();
  const installed = path.resolve(target).toLowerCase();
  if (fs.existsSync(target)) {
    if (current !== installed) {
      try { fs.unlinkSync(target); } catch { /* ignore */ }
    } else {
      try {
        spawn('cmd.exe', ['/c', `ping -n 3 127.0.0.1 >nul & del /f /q "${target}"`], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        }).unref();
      } catch {
        /* ignore */
      }
    }
  }

  if (OPTS.purge) {
    const dataDir = paths.dataDir();
    try {
      spawn('cmd.exe', ['/c', `ping -n 4 127.0.0.1 >nul & rmdir /s /q "${dataDir}"`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } catch {
      /* ignore */
    }
  }

  const summary = [
    'Đã gỡ PortBridge.',
    'Đã xóa: task autostart, shortcut, firewall rule của app.',
    `Portproxy đã xóa: ${removedProxy}.`,
    OPTS.purge ? 'Dữ liệu sẽ được xóa sau khi tiến trình thoát.' : `Dữ liệu giữ tại: ${paths.dataDir()}`,
  ].join('\n');
  console.log(summary);
  if (IS_COMPILED && process.env.PORTBRIDGE_NO_DIALOG !== '1') messageBox(summary, 'PortBridge', 'Information');
  return 0;
}

async function launch() {
  const port = currentPort();
  const running = await healthCheck(port);
  if (running) {
    if (!OPTS.noBrowser) {
      await require('./daemon/win.cjs').openBrowser(`http://127.0.0.1:${port}/`);
    }
    return 0;
  }

  if (OPTS.daemon || OPTS.task) {
    require('./daemon/index.cjs');
    return 0;
  }

  const elevated = await isElevated();
  if (!elevated && !OPTS.noElevate) {
    if (await relaunchElevated()) return 0;
    return 1;
  }

  require('./daemon/index.cjs');
  return 0;
}

function printHelp() {
  const text = [
    `PortBridge v${pkg.version}`,
    '',
    'Cách dùng:',
    '  PortBridge.exe                 Mở app (tự UAC, chạy daemon, mở UI)',
    '  PortBridge.exe --install       Cài shortcut + autostart + chạy',
    '  PortBridge.exe --uninstall     Gỡ task/shortcut/firewall/portproxy',
    '  PortBridge.exe --stop          Dừng daemon',
    '  PortBridge.exe --mcp           MCP stdio server (cho OpenCode/agent)',
    '',
    'Tuỳ chọn:',
    '  --port <n>          Cổng daemon (mặc định 17654)',
    '  --data-dir <path>   Thư mục dữ liệu',
    '  --no-browser        Không mở trình duyệt',
    '  --dry-run           Không sửa netsh/firewall (demo/test)',
    '  --no-elevate        Không tự xin quyền Admin',
    '  --no-autostart      Khi --install: không tạo task',
    '  --no-shortcuts      Khi --install: không tạo shortcut',
    '  --no-start          Khi --install: không tự chạy',
    '  --purge             Khi --uninstall: xóa dữ liệu',
    '  --version, --help',
    '',
    'MCP config: command = ["<đường dẫn PortBridge.exe>", "--mcp"]',
  ].join('\n');
  console.log(text);
}

async function main() {
  applyEnv();
  if (OPTS.mode === 'version') {
    console.log(`PortBridge v${pkg.version}`);
    return 0;
  }
  if (OPTS.mode === 'help') {
    printHelp();
    return 0;
  }
  if (OPTS.mode === 'mcp') {
    process.env.PF_NO_BROWSER = '1';
    require('./mcp/server.cjs');
    return 0;
  }
  if (OPTS.mode === 'stop') {
    const port = currentPort();
    const result = await stopDaemon(port);
    const text = result.stopped ? 'PortBridge đã dừng.' : 'PortBridge không chạy hoặc không dừng được.';
    console.log(text);
    return result.stopped ? 0 : 1;
  }
  if (OPTS.mode === 'install') return install();
  if (OPTS.mode === 'uninstall') return uninstall();
  return launch();
}

main()
  .then((code) => {
    if (OPTS.mode !== 'mcp' && OPTS.mode !== 'daemon' && OPTS.mode !== 'launch') {
      // CLI modes: thoát ngay; EXE ẩn console nhưng stdout vẫn hoạt động khi chạy từ shell.
      setTimeout(() => process.exit(Number(code) || 0), 50);
    }
  })
  .catch((error) => {
    console.error(`PortBridge fatal: ${error.stack || error.message}`);
    messageBox(`PortBridge lỗi:\n${error.message}`);
    process.exit(1);
  });
