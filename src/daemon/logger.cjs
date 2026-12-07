'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const paths = require('./paths.cjs');

const MAX_RING = 600;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

class Logger extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
    this.ring = [];
    this.file = paths.logFile();
    this.stream = null;
    this.fileError = null;
    this._open();
  }

  _open() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      try {
        const stat = fs.statSync(this.file);
        if (stat.size > MAX_FILE_BYTES) fs.renameSync(this.file, `${this.file}.1`);
      } catch {
        /* file chưa tồn tại */
      }
      this.stream = fs.createWriteStream(this.file, { flags: 'a' });
      this.stream.on('error', (error) => {
        this.fileError = error.message;
        this.stream = null;
      });
    } catch (error) {
      this.fileError = error.message;
      this.stream = null;
    }
  }

  log(level, message, meta) {
    const entry = {
      ts: new Date().toISOString(),
      level: String(level || 'info').toLowerCase(),
      message: String(message == null ? '' : message),
      ...(meta && typeof meta === 'object' ? { meta } : {}),
    };
    this.ring.push(entry);
    if (this.ring.length > MAX_RING) this.ring.splice(0, this.ring.length - MAX_RING);

    if (this.stream) {
      try {
        this.stream.write(`${JSON.stringify(entry)}\n`);
      } catch {
        /* ignore */
      }
    }
    if (process.env.PF_QUIET !== '1') {
      const line = `[${entry.ts}] ${entry.level.toUpperCase().padEnd(7)} ${entry.message}`;
      if (entry.level === 'error') console.error(line);
      else console.log(line);
    }
    try {
      this.emit('log', entry);
    } catch {
      /* ignore */
    }
    return entry;
  }

  info(message, meta) {
    return this.log('info', message, meta);
  }

  success(message, meta) {
    return this.log('success', message, meta);
  }

  warn(message, meta) {
    return this.log('warn', message, meta);
  }

  error(message, meta) {
    return this.log('error', message, meta);
  }

  debug(message, meta) {
    if (process.env.PF_DEBUG === '1') return this.log('debug', message, meta);
    return null;
  }

  tail(limit = 120, level = 'all', query = '') {
    const n = Math.min(Math.max(Number(limit) || 120, 1), MAX_RING);
    const q = String(query || '').trim().toLowerCase();
    return this.ring
      .filter((entry) => (level === 'all' ? true : entry.level === level))
      .filter((entry) => (q ? `${entry.message} ${JSON.stringify(entry.meta || {})}`.toLowerCase().includes(q) : true))
      .slice(-n);
  }

  clear() {
    this.ring = [];
    try {
      if (this.stream) this.stream.write(`${JSON.stringify({ ts: new Date().toISOString(), level: 'info', message: '--- log cleared ---' })}\n`);
    } catch {
      /* ignore */
    }
  }

  status() {
    return { file: this.file, fileError: this.fileError, count: this.ring.length };
  }

  close() {
    try {
      if (this.stream) this.stream.end();
    } catch {
      /* ignore */
    }
  }
}

module.exports = new Logger();
