'use strict';

const dgram = require('dgram');
const { isPort, isWildcardOrIpv4 } = require('./util.cjs');

const MAX_CLIENTS = 256;
const SESSION_IDLE_MS = 60000;
const RETRY_MS = 15000;

class UdpRelayManager {
  constructor(logger) {
    this.logger = logger;
    this.relays = new Map();
    this.packets = 0;
    this.bytes = 0;
  }

  _key(rule) {
    return `relay:${rule.listenAddress || '0.0.0.0'}:${rule.listenPort}`;
  }

  _close(relay) {
    if (!relay) return;
    for (const session of relay.sessions.values()) {
      try {
        session.sock.close();
      } catch {
        /* ignore */
      }
      if (session.timer) clearTimeout(session.timer);
    }
    relay.sessions.clear();
    try {
      relay.server.close();
    } catch {
      /* ignore */
    }
    relay.closed = true;
  }

  _create(rule, resolveTarget) {
    const listenAddress = rule.listenAddress === '127.0.0.1' ? '127.0.0.1' : '0.0.0.0';
    const listenPort = Number(rule.listenPort);
    const relay = {
      id: rule.id,
      rule,
      listenAddress,
      listenPort,
      target: null,
      resolver: resolveTarget,
      server: null,
      bound: false,
      error: null,
      sessions: new Map(),
      packets: 0,
      bytes: 0,
      lastAttempt: 0,
      closed: false,
    };

    const server = dgram.createSocket('udp4');
    relay.server = server;

    server.on('message', (message, rinfo) => {
      const target = relay.resolver ? relay.resolver(relay.rule) : null;
      if (!target || !target.host) return;
      relay.target = target;
      const clientKey = `${rinfo.address}:${rinfo.port}`;
      let session = relay.sessions.get(clientKey);
      if (session && (session.targetHost !== target.host || session.targetPort !== Number(target.port))) {
        try {
          session.sock.close();
        } catch {
          /* ignore */
        }
        if (session.timer) clearTimeout(session.timer);
        relay.sessions.delete(clientKey);
        session = null;
      }

      if (!session) {
        if (relay.sessions.size >= MAX_CLIENTS) {
          const oldest = relay.sessions.keys().next().value;
          const old = relay.sessions.get(oldest);
          if (old) {
            try {
              old.sock.close();
            } catch {
              /* ignore */
            }
            if (old.timer) clearTimeout(old.timer);
            relay.sessions.delete(oldest);
          }
        }
        const upstream = dgram.createSocket('udp4');
        session = {
          sock: upstream,
          targetHost: target.host,
          targetPort: Number(target.port),
          timer: null,
          last: Date.now(),
        };
        upstream.on('message', (reply) => {
          session.last = Date.now();
          try {
            server.send(reply, rinfo.port, rinfo.address);
          } catch {
            /* ignore */
          }
        });
        upstream.on('error', () => {
          try {
            upstream.close();
          } catch {
            /* ignore */
          }
        });
        relay.sessions.set(clientKey, session);
      }

      session.last = Date.now();
      if (session.timer) clearTimeout(session.timer);
      session.timer = setTimeout(() => {
        try {
          session.sock.close();
        } catch {
          /* ignore */
        }
        relay.sessions.delete(clientKey);
      }, SESSION_IDLE_MS);
      if (session.timer.unref) session.timer.unref();

      try {
        session.sock.send(message, session.targetPort, session.targetHost);
        relay.packets += 1;
        relay.bytes += message.length;
        this.packets += 1;
        this.bytes += message.length;
      } catch {
        /* ignore */
      }
    });

    server.on('error', (error) => {
      relay.error = error.code === 'EADDRINUSE' ? `Cổng UDP ${listenPort} đang được dùng.` : error.message;
      relay.bound = false;
      try {
        server.close();
      } catch {
        /* ignore */
      }
      this.logger.warn(`UDP relay ${listenPort}: ${relay.error}`);
    });

    server.bind(listenPort, listenAddress, () => {
      relay.bound = true;
      relay.error = null;
      this.logger.success(`UDP relay đang chạy tại ${listenAddress}:${listenPort}.`);
    });

    return relay;
  }

  sync(rules, resolveTarget) {
    const wanted = new Set();
    const now = Date.now();
    for (const rule of rules) {
      if (!rule || rule.protocol !== 'udp' || !rule.enabled) continue;
      if (!isPort(rule.listenPort) || !isWildcardOrIpv4(rule.listenAddress || '0.0.0.0')) continue;
      const key = this._key(rule);
      wanted.add(key);
      const existing = this.relays.get(key);
      const target = resolveTarget ? resolveTarget(rule) : null;
      const desiredTarget = target && target.host ? `${target.host}:${target.port}` : null;
      // Resolver được gọi lại cho từng packet, nên không cần tạo lại relay khi IP WSL đổi.
      if (existing && !existing.closed) {
        if (!existing.error || now - existing.lastAttempt > RETRY_MS) {
          existing.rule = rule;
          existing.resolver = resolveTarget;
          existing.lastAttempt = now;
          if (target && target.host) existing.target = target;
          continue;
        }
        this._close(existing);
        this.relays.delete(key);
      }
      if (!desiredTarget) continue;
      const relay = this._create(rule, resolveTarget);
      relay.lastAttempt = now;
      relay.target = target;
      this.relays.set(key, relay);
    }

    for (const [key, relay] of this.relays) {
      if (wanted.has(key)) continue;
      this._close(relay);
      this.relays.delete(key);
    }
  }

  status() {
    return [...this.relays.values()].map((relay) => ({
      id: relay.id,
      listenAddress: relay.listenAddress,
      listenPort: relay.listenPort,
      target: relay.target ? `${relay.target.host}:${relay.target.port}` : null,
      bound: relay.bound,
      error: relay.error,
      clients: relay.sessions.size,
      packets: relay.packets,
      bytes: relay.bytes,
    }));
  }

  stopAll() {
    for (const relay of this.relays.values()) this._close(relay);
    this.relays.clear();
  }
}

module.exports = { UdpRelayManager };
