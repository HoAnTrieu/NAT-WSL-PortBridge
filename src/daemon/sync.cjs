'use strict';

const os = require('os');
const pkg = require('../../package.json');
const paths = require('./paths.cjs');
const wsl = require('./wsl.cjs');
const portproxy = require('./portproxy.cjs');
const firewall = require('./firewall.cjs');
const scanner = require('./scanner.cjs');
const { UdpRelayManager } = require('./udp-relay.cjs');
const { isElevated } = require('./win.cjs');
const { isIpv4, nowIso, safeName } = require('./util.cjs');

function labelForForward(forward) {
  return `${safeName(forward.name, 60)} [${forward.protocol.toUpperCase()} ${forward.listenPort}]`;
}

function labelForRule(rule) {
  return `${safeName(rule.name, 60)} [${rule.protocol.toUpperCase()} ${rule.ports}]`;
}

class SyncManager {
  constructor({ cfg, logger, broadcast }) {
    this.cfg = cfg;
    this.logger = logger;
    this.broadcast = broadcast || (() => {});
    this.elevated = false;
    this.distros = [];
    this.wslIp = null;
    this.wslDistro = null;
    this.portproxy = [];
    this.portproxyError = null;
    this.firewall = [];
    this.firewallDesired = [];
    this.firewallError = null;
    this.firewallFetchedAt = 0;
    this.firewallSignature = null;
    this.firewallAppliedAt = 0;
    this.interfaces = [];
    this.listeners = [];
    this.auxFetchedAt = { interfaces: 0, listeners: 0 };
    this.relays = [];
    this.lanScan = null;
    this.status = new Map();
    this.lastSync = { at: null, reason: null, error: null, ms: 0 };
    this.timer = null;
    this.busyPromise = null;
    this.queued = false;
    this.udp = new UdpRelayManager(logger);
    this.startedAt = Date.now();
    this.lastAutoStartAttempt = 0;
    this.port = cfg.settings.port;
  }

  setPort(port) {
    this.port = port;
  }

  setCfg(cfg) {
    this.cfg = cfg;
  }

  resolveTarget(rule) {
    if (!rule || !rule.enabled) return null;
    if (rule.targetType === 'static') {
      if (!isIpv4(rule.targetAddress)) return null;
      return { host: rule.targetAddress, port: Number(rule.targetPort) };
    }
    if (!rule.autoSync && isIpv4(rule.targetAddress)) {
      return { host: rule.targetAddress, port: Number(rule.targetPort) };
    }
    if (!this.wslIp) return null;
    return { host: this.wslIp, port: Number(rule.targetPort) };
  }

  setStatus(forward, state, extra = {}) {
    this.status.set(forward.id, {
      state,
      protocol: forward.protocol,
      targetPort: forward.targetPort,
      message: extra.message || '',
      targetAddress: extra.targetAddress || null,
      checkedAt: nowIso(),
      relay: extra.relay || null,
    });
  }

  async refreshCore(force = false) {
    this.distros = await wsl.listDistros(force);
    const running = this.distros.filter((d) => d.running);
    if (running.length) {
      const preferred =
        this.cfg.forwards
          .filter((f) => f.targetType === 'wsl' && f.enabled)
          .map((f) => f.distro)
          .find((name) => running.some((d) => d.name === name)) || running[0].name;
      const info = await wsl.getWslIp(preferred, force);
      this.wslIp = info.ip;
      this.wslDistro = info.distro;
    } else {
      this.wslIp = null;
      this.wslDistro = null;
    }

    const proxy = await portproxy.list();
    if (Array.isArray(proxy)) {
      this.portproxy = proxy;
      this.portproxyError = null;
    } else {
      this.portproxy = [];
      this.portproxyError = proxy && proxy.error ? proxy.error : 'Không đọc được portproxy.';
    }

    await this.refreshFirewall(force);
    this.elevated = await isElevated();
    this.refreshAux();
  }

  async refreshFirewall(force = false) {
    if (!force && this.firewall.length && Date.now() - this.firewallFetchedAt < 12000) return;
    try {
      const list = await firewall.listManaged();
      if (Array.isArray(list)) {
        this.firewall = list;
        this.firewallError = null;
        this.firewallFetchedAt = Date.now();
      } else {
        this.firewall = [];
        this.firewallError = list && list.error ? list.error : 'Không đọc được firewall.';
      }
    } catch (error) {
      this.firewall = [];
      this.firewallError = error.message;
    }
  }

  refreshAux() {
    const now = Date.now();
    if (now - this.auxFetchedAt.interfaces > 60000) {
      this.auxFetchedAt.interfaces = now;
      scanner
        .listInterfaces(true)
        .then((list) => {
          this.interfaces = list;
        })
        .catch(() => {});
    }
    if (now - this.auxFetchedAt.listeners > 20000) {
      this.auxFetchedAt.listeners = now;
      scanner
        .windowsListeners(true)
        .then((list) => {
          this.listeners = list;
        })
        .catch(() => {});
    }
  }

  buildDesiredFirewall() {
    const desired = [];
    const used = new Set();
    for (const forward of this.cfg.forwards) {
      if (!forward.enabled || !forward.firewall) continue;
      if (forward.listenAddress === '127.0.0.1') continue;
      const label = labelForForward(forward);
      if (used.has(label)) continue;
      used.add(label);
      desired.push({
        label,
        ports: String(forward.listenPort),
        protocol: forward.protocol,
        profiles: forward.profiles,
        source: { type: 'forward', id: forward.id, name: forward.name },
      });
    }
    for (const rule of this.cfg.firewall) {
      if (!rule.enabled) continue;
      const label = labelForRule(rule);
      if (used.has(label)) continue;
      used.add(label);
      desired.push({
        label,
        ports: rule.ports,
        protocol: rule.protocol,
        profiles: rule.profiles,
        remoteAddress: rule.remoteAddress || '',
        source: { type: 'custom', id: rule.id, name: rule.name },
      });
    }
    return desired;
  }

  async removePortproxyFor(forward) {
    if (!forward || forward.protocol !== 'tcp') return { removed: false };
    try {
      let entries = Array.isArray(this.portproxy) ? this.portproxy : [];
      const cachedHit = entries.find(
        (entry) =>
          entry.listenAddress === (forward.listenAddress || '0.0.0.0') &&
          Number(entry.listenPort) === Number(forward.listenPort)
      );
      if (!cachedHit) {
        const fresh = await portproxy.list();
        if (Array.isArray(fresh)) entries = fresh;
      }
      if (Array.isArray(entries)) {
        const hit = entries.find(
          (entry) =>
            entry.listenAddress === (forward.listenAddress || '0.0.0.0') &&
            Number(entry.listenPort) === Number(forward.listenPort)
        );
        if (hit) {
          await portproxy.remove({ listenAddress: hit.listenAddress, listenPort: hit.listenPort });
          this.logger.info(`Đã xóa portproxy ${hit.listenAddress}:${hit.listenPort}`);
          return { removed: true, entry: hit };
        }
      }
    } catch (error) {
      this.logger.warn(`Không xóa được portproxy: ${error.message}`);
      return { removed: false, error: error.message };
    }
    return { removed: false };
  }

  async removeForwardArtifacts(forward) {
    if (!forward) return;
    await this.removePortproxyFor(forward);
    this.status.delete(forward.id);
  }

  async syncOnce(reason) {
    const started = Date.now();
    try {
      this.elevated = await isElevated();
      await this.refreshCore(reason === 'startup');

      if (
        this.cfg.settings.autoStartWsl &&
        !this.distros.some((d) => d.running) &&
        this.cfg.forwards.some((f) => f.targetType === 'wsl' && f.enabled) &&
        Date.now() - this.lastAutoStartAttempt > 60000
      ) {
        this.lastAutoStartAttempt = Date.now();
        const targetDistro =
          this.cfg.forwards.find((f) => f.targetType === 'wsl' && f.enabled && f.distro)?.distro ||
          this.cfg.forwards.find((f) => f.targetType === 'wsl' && f.enabled)?.distro ||
          this.distros[0]?.name;
        if (targetDistro) {
          try {
            this.logger.info(`Tự khởi động WSL distro ${targetDistro}...`);
            await wsl.startDistro(targetDistro);
            await this.refreshCore(true);
          } catch (error) {
            this.logger.warn(`Không tự khởi động được WSL: ${error.message}`);
          }
        }
      }

      const appliedErrors = [];
      for (const forward of this.cfg.forwards) {
        if (!forward.enabled) {
          this.setStatus(forward, 'off', { message: 'Đã tắt' });
          if (this.elevated) await this.removePortproxyFor(forward);
          continue;
        }
        const target = this.resolveTarget(forward);
        if (!target) {
          this.setStatus(forward, 'waiting', {
            message:
              forward.targetType === 'wsl'
                ? 'Chưa có WSL đang chạy hoặc chưa lấy được IP WSL.'
                : 'Chưa cấu hình IP đích hợp lệ.',
          });
          continue;
        }
        if (forward.protocol === 'udp') {
          this.setStatus(forward, 'starting', {
            targetAddress: target.host,
            message: 'UDP relay đang khởi động...',
          });
          continue;
        }
        if (!this.elevated) {
          this.setStatus(forward, 'needs-admin', {
            targetAddress: target.host,
            message: 'Cần chạy ứng dụng với quyền Administrator để áp dụng portproxy.',
          });
          continue;
        }
        try {
          const result = await portproxy.ensure(forward, target.host);
          this.setStatus(forward, 'active', {
            targetAddress: target.host,
            message: result.changed ? 'Đã cập nhật portproxy.' : 'Đang hoạt động.',
          });
        } catch (error) {
          this.setStatus(forward, 'error', {
            targetAddress: target.host,
            message: error.message,
          });
          appliedErrors.push({ type: 'portproxy', id: forward.id, message: error.message });
          this.logger.error(`Portproxy ${forward.listenPort}: ${error.message}`);
        }
      }

      this.firewallDesired = this.buildDesiredFirewall();
      const signature = JSON.stringify(this.firewallDesired);
      const firewallDirty =
        signature !== this.firewallSignature || Date.now() - this.firewallAppliedAt > 30000;
      if (this.elevated && firewallDirty) {
        const result = await firewall.applyDesired(this.firewallDesired);
        if (result.added.length) this.logger.success(`Firewall: thêm ${result.added.join(', ')}`);
        if (result.updated.length) this.logger.info(`Firewall: cập nhật ${result.updated.join(', ')}`);
        if (result.removed.length) this.logger.info(`Firewall: xóa ${result.removed.join(', ')}`);
        for (const error of result.errors || []) {
          this.logger.error(`Firewall ${error.label || ''}: ${error.message}`);
          appliedErrors.push({ type: 'firewall', message: error.message });
        }
        this.firewallSignature = signature;
        this.firewallAppliedAt = Date.now();
        await this.refreshFirewall(true);
      }

      const udpForwards = this.cfg.forwards.filter((f) => f.enabled && f.protocol === 'udp');
      this.udp.sync(udpForwards, (rule) => this.resolveTarget(rule));
      if (udpForwards.length) {
        // Cho các socket UDP kịp bind trước khi chụp trạng thái.
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
      this.relays = this.udp.status();
      for (const forward of udpForwards) {
        const relay = this.relays.find(
          (item) =>
            item.id === forward.id ||
            (item.listenAddress === (forward.listenAddress || '0.0.0.0') &&
              Number(item.listenPort) === Number(forward.listenPort))
        );
        const target = this.resolveTarget(forward);
        if (!relay) {
          this.setStatus(forward, 'waiting', {
            targetAddress: target ? target.host : null,
            message: target ? 'UDP relay chưa sẵn sàng.' : 'Chưa có đích UDP.',
          });
        } else if (relay.bound) {
          this.setStatus(forward, 'active', {
            targetAddress: relay.target ? relay.target.split(':')[0] : target && target.host,
            message: 'UDP relay đang chạy (chỉ hoạt động khi app mở).',
            relay,
          });
        } else if (relay.error) {
          this.setStatus(forward, 'error', {
            targetAddress: target && target.host,
            message: relay.error,
            relay,
          });
        } else {
          this.setStatus(forward, 'starting', {
            targetAddress: target && target.host,
            message: 'UDP relay đang bind cổng...',
            relay,
          });
        }
      }

      // Dọn status của forward đã bị xóa khỏi config.
      for (const key of [...this.status.keys()]) {
        if (!this.cfg.forwards.some((f) => f.id === key)) this.status.delete(key);
      }

      this.lastSync = {
        at: nowIso(),
        reason: reason || 'auto',
        error: appliedErrors.length ? `${appliedErrors.length} lỗi khi áp dụng` : null,
        errors: appliedErrors,
        ms: Date.now() - started,
      };
      this.broadcast();
      return this.snapshot();
    } catch (error) {
      this.lastSync = {
        at: nowIso(),
        reason: reason || 'auto',
        error: error.message,
        ms: Date.now() - started,
      };
      this.logger.error(`Đồng bộ thất bại: ${error.message}`);
      this.broadcast();
      return this.snapshot();
    }
  }

  apply(reason = 'manual') {
    if (this.busyPromise) {
      this.queued = true;
      return this.busyPromise;
    }
    this.busyPromise = this.syncOnce(reason).finally(() => {
      this.busyPromise = null;
      if (this.queued) {
        this.queued = false;
        setTimeout(() => {
          this.apply('queued');
        }, 250);
      }
    });
    return this.busyPromise;
  }

  start() {
    this.refreshAux();
    this.apply('startup');
    this.startTimer();
  }

  startTimer() {
    if (this.timer) clearInterval(this.timer);
    const seconds = Math.max(5, Number(this.cfg.settings.syncIntervalSec) || 8);
    this.timer = setInterval(() => {
      if (!this.cfg.settings.autoSync) return;
      this.apply('auto').catch(() => {});
    }, seconds * 1000);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.udp.stopAll();
  }

  snapshot() {
    const managedListen = new Map();
    for (const forward of this.cfg.forwards) {
      managedListen.set(`${forward.listenAddress || '0.0.0.0'}:${forward.listenPort}`, forward);
    }
    const proxyEntries = (this.portproxy || []).map((entry) => {
      const forward = managedListen.get(`${entry.listenAddress}:${entry.listenPort}`);
      return {
        ...entry,
        managed: Boolean(forward),
        forwardId: forward ? forward.id : null,
        forwardName: forward ? forward.name : null,
      };
    });
    const desiredLabels = new Set(this.firewallDesired.map((rule) => firewall.fullName(rule.label)));
    const firewallRules = (this.firewall || []).map((rule) => ({
      ...rule,
      desired: desiredLabels.has(rule.name),
    }));
    return {
      system: {
        app: pkg.name,
        version: pkg.version,
        pid: process.pid,
        hostname: os.hostname(),
        platform: process.platform,
        release: os.release(),
        uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
        elevated: this.elevated,
        port: this.port,
        runtime: paths.runtimeName(),
        projectRoot: paths.projectRoot(),
        dataDir: paths.dataDir(),
        logFile: paths.logFile(),
        tokenFile: paths.tokenFile(),
        rssMb: Math.round(process.memoryUsage().rss / 1048576),
      },
      settings: { ...this.cfg.settings },
      distros: this.distros,
      wsl: {
        ip: this.wslIp,
        distro: this.wslDistro,
        running: this.distros.filter((d) => d.running).length,
      },
      forwards: this.cfg.forwards.map((forward) => {
        const target = this.resolveTarget(forward);
        return {
          ...forward,
          status: this.status.get(forward.id) || {
            state: forward.enabled ? 'unknown' : 'off',
            targetAddress: target ? target.host : null,
            targetPort: forward.targetPort,
            message: '',
          },
        };
      }),
      portproxy: proxyEntries,
      portproxyError: this.portproxyError,
      firewall: {
        managed: firewallRules,
        desired: this.firewallDesired,
        configured: (this.cfg.firewall || []).map((rule) => ({ ...rule })),
        error: this.firewallError,
      },
      relays: this.relays,
      devices: this.cfg.devices,
      pi: this.cfg.pi,
      interfaces: this.interfaces,
      listeners: this.listeners,
      lanScan: this.lanScan,
      logs: this.logger.tail(120),
      sync: {
        ...this.lastSync,
        autoSync: this.cfg.settings.autoSync,
        intervalSec: this.cfg.settings.syncIntervalSec,
        needsAdmin: !this.elevated,
        inProgress: Boolean(this.busyPromise),
      },
    };
  }
}

module.exports = { SyncManager, labelForForward, labelForRule };
