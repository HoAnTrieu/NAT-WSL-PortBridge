'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const pkg = require('../../package.json');
const paths = require('./paths.cjs');
const logger = require('./logger.cjs');
const {
  loadConfig,
  saveConfig,
  readToken,
  readDaemonState,
  writeDaemonState,
  removeDaemonState,
  ensureDataDir,
} = require('./config.cjs');
const { SyncManager } = require('./sync.cjs');
const { handleApi, ApiError, json, authorized } = require('./api.cjs');
const { isElevated, openBrowser } = require('./win.cjs');

const HOST = '127.0.0.1';
const cfg = loadConfig();
const PORT = Math.max(1024, Number(process.env.PF_PORT) || cfg.settings.port || 17654);
const TOKEN = readToken();
const UI_DIR = paths.uiDir();
const STARTED_AT = Date.now();

let EMBEDDED_UI = null;
if (paths.IS_COMPILED) {
  try {
    EMBEDDED_UI = require('./embedded-ui.cjs');
    logger.info(`UI: embedded (${Object.keys(EMBEDDED_UI).length} assets)`);
  } catch (error) {
    logger.warn(`UI embedded không khả dụng, thử đọc từ đĩa: ${error.message}`);
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

let server = null;
let shuttingDown = false;
const sseClients = new Set();
let broadcastPending = false;

const sync = new SyncManager({
  cfg,
  logger,
  broadcast: () => broadcast(),
});
sync.setPort(PORT);

function hostAllowed(hostHeader) {
  const value = String(hostHeader || '').toLowerCase();
  return (
    value === `127.0.0.1:${PORT}` ||
    value === `localhost:${PORT}` ||
    value === `[::1]:${PORT}` ||
    value === `127.0.0.1` ||
    value === `localhost` ||
    value === `[::1]`
  );
}

function originAllowed(req) {
  const origin = String(req.headers.origin || '');
  if (!origin) return true;
  return (
    origin === `http://127.0.0.1:${PORT}` ||
    origin === `http://localhost:${PORT}` ||
    origin === `http://[::1]:${PORT}`
  );
}

function csp() {
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "img-src 'self' data:",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
  ].join('; ');
}

function securityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': csp(),
    'Cache-Control': 'no-store',
    ...extra,
  };
}

function sendFile(req, res, filePath, status = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    ...securityHeaders(),
  };
  res.writeHead(status, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function embeddedEntry(relative) {
  if (!EMBEDDED_UI) return null;
  const key = String(relative || '').replace(/^\/+/, '') || 'index.html';
  if (!Object.prototype.hasOwnProperty.call(EMBEDDED_UI, key)) return null;
  return { key, ...EMBEDDED_UI[key] };
}

function serveEmbedded(req, res, relative) {
  const entry = embeddedEntry(relative);
  if (!entry) return false;
  let data;
  if (entry.encoding === 'base64') {
    data = Buffer.from(entry.data, 'base64');
  } else if (entry.key === 'index.html') {
    const html = entry.data.replace(/__PF_TOKEN__/g, TOKEN);
    data = Buffer.from(html, 'utf8');
  } else {
    data = Buffer.from(entry.data, 'utf8');
  }
  res.writeHead(200, {
    'Content-Type': entry.mime || MIME[path.extname(entry.key)] || 'application/octet-stream',
    'Content-Length': data.length,
    ...securityHeaders(),
  });
  if (req.method === 'HEAD') return res.end();
  return res.end(data);
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return json(res, 405, { error: { code: 'method', message: 'Chỉ hỗ trợ GET/HEAD.' } });
  }
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return json(res, 400, { error: { code: 'path', message: 'Đường dẫn không hợp lệ.' } });
  }
  if (relative === '/' || relative === '') relative = '/index.html';

  if (EMBEDDED_UI) {
    if (serveEmbedded(req, res, relative)) return;
    if (relative === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    return json(res, 404, { error: { code: 'not-found', message: 'Không tìm thấy tài nguyên.' } });
  }

  const resolved = path.resolve(UI_DIR, `.${relative}`);
  if (!resolved.startsWith(path.resolve(UI_DIR) + path.sep)) {
    return json(res, 403, { error: { code: 'denied', message: 'Truy cập bị từ chối.' } });
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    if (relative === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    return json(res, 404, { error: { code: 'not-found', message: 'Không tìm thấy tài nguyên.' } });
  }
  if (path.basename(resolved) === 'index.html') {
    try {
      let html = fs.readFileSync(resolved, 'utf8');
      html = html.replace(/__PF_TOKEN__/g, TOKEN);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(html),
        ...securityHeaders(),
      });
      return res.end(html);
    } catch (error) {
      logger.error(`Không đọc được index.html: ${error.message}`);
      return json(res, 500, { error: { code: 'ui', message: 'Không đọc được giao diện.' } });
    }
  }
  return sendFile(req, res, resolved);
}

function broadcast() {
  if (broadcastPending) return;
  broadcastPending = true;
  setTimeout(() => {
    broadcastPending = false;
    if (!sseClients.size) return;
    let payload;
    try {
      payload = `event: state\ndata: ${JSON.stringify(sync.snapshot())}\n\n`;
    } catch (error) {
      logger.error(`Không tạo được snapshot SSE: ${error.message}`);
      return;
    }
    for (const res of [...sseClients]) {
      try {
        // Tránh client chậm làm phình bộ nhớ daemon.
        if (res.writableLength > 2 * 1024 * 1024) {
          sseClients.delete(res);
          res.destroy();
          continue;
        }
        res.write(payload);
      } catch {
        sseClients.delete(res);
        try { res.destroy(); } catch { /* ignore */ }
      }
    }
  }, 120);
}

function handleSse(req, res) {
  if (!authorized(req, TOKEN)) {
    return json(res, 401, { error: { code: 'unauthorized', message: 'Thiếu token SSE.' } });
  }
  if (sseClients.size >= 64) {
    return json(res, 429, { error: { code: 'too-many-sse', message: 'Quá nhiều kết nối SSE.' } });
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    ...securityHeaders(),
  });
  res.write('retry: 2000\n\n');
  try {
    res.write(`event: state\ndata: ${JSON.stringify(sync.snapshot())}\n\n`);
  } catch {
    /* ignore */
  }
  sseClients.add(res);
  res.on('error', () => sseClients.delete(res));
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 15000);
  if (heartbeat.unref) heartbeat.unref();
  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}

const ctx = {
  cfg,
  sync,
  logger,
  token: TOKEN,
  port: PORT,
  broadcast,
  sseCount: () => sseClients.size,
  save: () => {
    const saved = saveConfig(cfg);
    sync.setCfg(cfg);
    return saved;
  },
  shutdown: (reason) => shutdown(reason || 'api'),
};

async function requestHandler(req, res) {
  try {
    if (!hostAllowed(req.headers.host)) {
      return json(res, 403, { error: { code: 'host', message: 'Host không được phép.' } });
    }
    if (!originAllowed(req)) {
      return json(res, 403, { error: { code: 'origin', message: 'Origin không được phép.' } });
    }
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname === '/api/events') return handleSse(req, res);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, ctx);
    return serveStatic(req, res, url.pathname);
  } catch (error) {
    if (error instanceof ApiError) {
      return json(res, error.status, {
        error: { code: error.extra && error.extra.code ? error.extra.code : 'api', message: error.message, ...error.extra },
      });
    }
    logger.error(`Lỗi xử lý ${req.method} ${req.url}: ${error.message}`);
    if (!res.headersSent) {
      return json(res, 500, { error: { code: 'internal', message: error.message } });
    }
    try {
      res.end();
    } catch {
      /* ignore */
    }
  }
}

function healthCheck(port, timeout = 900) {
  return new Promise((resolve) => {
    const req = http.get(
      { host: HOST, port, path: '/api/health', timeout },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            resolve(res.statusCode === 200 && parsed && parsed.app === 'portbridge' ? parsed : null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function openUi() {
  const url = `http://127.0.0.1:${PORT}/`;
  openBrowser(url).then((ok) => {
    if (ok) logger.info(`Đã mở giao diện: ${url}`);
  });
}

async function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Đang dừng PortBridge (${reason})...`);
  sync.stop();
  for (const res of sseClients) {
    try {
      res.end();
    } catch {
      /* ignore */
    }
  }
  sseClients.clear();
  if (server) {
    if (typeof server.closeAllConnections === 'function') {
      try {
        setTimeout(() => server.closeAllConnections(), 100);
      } catch {
        /* ignore */
      }
    }
    server.close(() => {
      removeDaemonState();
      logger.close();
      process.exit(0);
    });
    setTimeout(() => {
      removeDaemonState();
      process.exit(0);
    }, 1500).unref();
  } else {
    removeDaemonState();
    process.exit(0);
  }
}

async function main() {
  ensureDataDir();
  if (process.env.PF_ALLOW_MULTI !== '1') {
    const existing = await healthCheck(PORT);
    if (existing) {
      logger.info(`PortBridge đã chạy (pid ${existing.pid}) tại cổng ${PORT}.`);
      if (process.env.PF_NO_BROWSER !== '1') openUi();
      setTimeout(() => process.exit(0), 400);
      return;
    }
  }

  server = http.createServer(requestHandler);
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      healthCheck(PORT).then((existing) => {
        if (existing) {
          logger.info(`Cổng ${PORT} đang do PortBridge pid ${existing.pid} dùng. Mở giao diện...`);
          if (process.env.PF_NO_BROWSER !== '1') openUi();
          setTimeout(() => process.exit(0), 400);
        } else {
          logger.error(`Cổng ${PORT} đang bị chương trình khác chiếm. Đổi cổng bằng biến môi trường PF_PORT.`);
          process.exit(2);
        }
      });
    } else {
      logger.error(`Lỗi HTTP server: ${error.message}`);
      process.exit(1);
    }
  });

  server.listen(PORT, HOST, async () => {
    const elevated = await isElevated();
    writeDaemonState({
      app: 'portbridge',
      pid: process.pid,
      port: PORT,
      host: HOST,
      startedAt: new Date().toISOString(),
      elevated,
      runtime: process.versions.bun ? `bun ${process.versions.bun}` : process.version,
      projectRoot: paths.projectRoot(),
    });
    logger.info(`PortBridge v${pkg.version} đang chạy tại http://${HOST}:${PORT}`);
    logger.info(`Quyền Administrator: ${elevated ? 'CÓ' : 'KHÔNG'} | Dữ liệu: ${paths.dataDir()}`);
    logger.info(`MCP: ${path.join(paths.projectRoot(), 'src', 'mcp', 'server.cjs')}`);
    sync.start();
    if (process.env.PF_NO_BROWSER !== '1') setTimeout(openUi, 700);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (error) => {
  logger.error(`uncaughtException: ${error && error.stack ? error.stack : error}`);
});
process.on('unhandledRejection', (error) => {
  logger.error(`unhandledRejection: ${error && error.stack ? error.stack : error}`);
});

main().catch((error) => {
  logger.error(`Không khởi động được: ${error.stack || error.message}`);
  process.exit(1);
});
