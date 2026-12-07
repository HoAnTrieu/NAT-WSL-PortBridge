'use strict';

const { spawn } = require('child_process');
const fs = require('fs');

const IS_WINDOWS = process.platform === 'win32';
const PS_BIN = process.env.PF_POWERSHELL || 'powershell.exe';
const PS_PREFIX =
  "$ProgressPreference='SilentlyContinue';" +
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;" +
  "$OutputEncoding=[System.Text.Encoding]::UTF8;";

function decodeOutput(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(String(buffer || ''), 'utf8');
  if (!buf.length) return '';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xfe) return buf.slice(2).toString('utf16le');
  if (buf.length > 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.slice(3).toString('utf8');
  }
  // wsl.exe phát UTF-16LE khi redirect; phát hiện bằng mật độ byte NUL.
  const probe = buf.slice(0, Math.min(buf.length, 400));
  let nul = 0;
  for (const byte of probe) if (byte === 0) nul += 1;
  if (nul > probe.length / 4) return buf.toString('utf16le');
  return buf.toString('utf8');
}

function run(file, args = [], options = {}) {
  const timeout = options.timeout == null ? 20000 : options.timeout;
  return new Promise((resolve) => {
    let child;
    let stdout = [];
    let stderr = [];
    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    try {
      child = spawn(file, args, {
        cwd: options.cwd,
        windowsHide: options.windowsHide !== false,
        env: { ...process.env, ...(options.env || {}) },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({ code: -1, stdout: '', stderr: '', error, timedOut: false });
      return;
    }

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', (error) => finish({ code: -1, stdout: '', stderr: '', error, timedOut: false }));

    if (timeout > 0) {
      timer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          /* ignore */
        }
        finish({
          code: -1,
          stdout: decodeOutput(Buffer.concat(stdout)),
          stderr: decodeOutput(Buffer.concat(stderr)),
          error: new Error(`Timeout sau ${timeout}ms: ${file} ${args.join(' ')}`),
          timedOut: true,
        });
      }, timeout);
      if (timer.unref) timer.unref();
    }

    child.on('close', (code) => {
      finish({
        code: code == null ? -1 : code,
        stdout: decodeOutput(Buffer.concat(stdout)),
        stderr: decodeOutput(Buffer.concat(stderr)),
        error: null,
        timedOut: false,
      });
    });

    if (options.input != null) {
      try {
        child.stdin.write(options.input);
      } catch {
        /* ignore */
      }
    }
    try {
      child.stdin.end();
    } catch {
      /* ignore */
    }
  });
}

function powershell(script, options = {}) {
  return run(PS_BIN, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_PREFIX + script], {
    timeout: 25000,
    ...options,
  });
}

function extractJson(text) {
  if (!text) return null;
  const trimmed = String(text).replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  let start = -1;
  if (firstBrace === -1) start = firstBracket;
  else if (firstBracket === -1) start = firstBrace;
  else start = Math.min(firstBrace, firstBracket);
  if (start === -1) return null;
  const chunk = trimmed.slice(start);
  try {
    return JSON.parse(chunk);
  } catch {
    const lastBrace = chunk.lastIndexOf('}');
    const lastBracket = chunk.lastIndexOf(']');
    const end = Math.max(lastBrace, lastBracket);
    if (end > 0) {
      try {
        return JSON.parse(chunk.slice(0, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function psJson(script, options = {}) {
  const result = await powershell(script, options);
  const data = extractJson(result.stdout);
  if (data == null && result.code !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().slice(0, 600);
    throw new Error(detail || `PowerShell thoát với mã ${result.code}`);
  }
  return data;
}

let elevatedCache = null;

async function isElevated(force = false) {
  if (process.env.PF_FORCE_ELEVATED === '1') return true;
  if (process.env.PF_FORCE_ELEVATED === '0') return false;
  if (!force && elevatedCache != null) return elevatedCache;
  if (!IS_WINDOWS) {
    elevatedCache = typeof process.getuid === 'function' && process.getuid() === 0;
    return elevatedCache;
  }
  try {
    const result = await powershell(
      "[Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent() | ForEach-Object { $_.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) }",
      { timeout: 8000 }
    );
    elevatedCache = /true/i.test(result.stdout);
  } catch {
    elevatedCache = false;
  }
  return elevatedCache;
}

function findAppBrowser() {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    `${programFilesX86}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${programFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${localAppData}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${programFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${programFilesX86}\\Google\\Chrome\\Application\\chrome.exe`,
  ];
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function openBrowser(url) {
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(String(url))) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    // Mở cửa sổ app (không thanh địa chỉ) bằng Edge/Chrome nếu có; nếu không, dùng browser mặc định.
    if (process.env.PORTBRIDGE_BROWSER !== 'default') {
      const appBrowser = findAppBrowser();
      if (appBrowser) {
        try {
          const child = spawn(appBrowser, [`--app=${url}`, '--window-size=1280,900'], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          });
          child.on('error', () => {
            try {
              spawn('explorer.exe', [url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
            } catch {
              /* ignore */
            }
            resolve(true);
          });
          child.unref();
          setTimeout(() => resolve(true), 250);
          return;
        } catch {
          /* fallback below */
        }
      }
    }
    try {
      const child = spawn('explorer.exe', [url], { detached: true, stdio: 'ignore', windowsHide: true });
      child.on('error', () => resolve(false));
      child.unref();
      setTimeout(() => resolve(true), 250);
    } catch {
      resolve(false);
    }
  });
}

function spawnDetached(file, args, options = {}) {
  const child = spawn(file, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    cwd: options.cwd,
    env: { ...process.env, ...(options.env || {}) },
  });
  child.unref();
  return child;
}

module.exports = {
  IS_WINDOWS,
  PS_BIN,
  run,
  powershell,
  psJson,
  extractJson,
  decodeOutput,
  isElevated,
  openBrowser,
  spawnDetached,
};
