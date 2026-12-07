'use strict';

/**
 * PortBridge MCP server (stdio, newline-delimited JSON-RPC 2.0).
 * Tool calls are proxied to the local PortBridge daemon over loopback HTTP.
 * No external dependencies.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');

const pkg = require('../../package.json');
const IS_COMPILED = !/^(bun|node)(\.exe)?$/i.test(path.basename(process.execPath || ''));
const PROJECT_ROOT = IS_COMPILED ? path.dirname(process.execPath) : path.resolve(__dirname, '..', '..');
const DEFAULT_PORT = 17654;

function dataDir() {
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.resolve(process.env.PF_DATA_DIR || path.join(base, 'PortBridge'));
}

function tokenFile() {
  return path.join(dataDir(), 'token');
}

function readToken() {
  if (process.env.PF_TOKEN) return String(process.env.PF_TOKEN).trim();
  try {
    return fs.readFileSync(tokenFile(), 'utf8').trim();
  } catch {
    return '';
  }
}

function baseUrl() {
  if (process.env.MYCOBOT_PF_URL) return process.env.MYCOBOT_PF_URL.replace(/\/$/, '');
  if (process.env.PORTBRIDGE_URL) return process.env.PORTBRIDGE_URL.replace(/\/$/, '');
  try {
    const daemon = JSON.parse(fs.readFileSync(path.join(dataDir(), 'daemon.json'), 'utf8'));
    if (daemon && daemon.port) return `http://127.0.0.1:${daemon.port}`;
  } catch {
    /* ignore */
  }
  return `http://127.0.0.1:${Number(process.env.PF_PORT) || DEFAULT_PORT}`;
}

function log(message) {
  try {
    process.stderr.write(`[portbridge-mcp] ${message}\n`);
  } catch {
    /* ignore */
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function httpRequest(pathname, options = {}) {
  const url = `${baseUrl()}${pathname}`;
  const controller = new AbortController();
  const timeout = options.timeout || 25000;
  const timer = setTimeout(() => controller.abort(), timeout);
  const headers = {};
  if (options.auth !== false) headers['X-PF-Token'] = readToken();
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const message = (data && data.error && data.error.message) || (data && data.raw) || `HTTP ${res.status}`;
      const error = new Error(message);
      error.status = res.status;
      error.data = data;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function api(pathname, options = {}) {
  let token = readToken();
  if (!token) {
    throw new Error(`Missing PortBridge token at ${tokenFile()}. Start the PortBridge app once.`);
  }
  try {
    return await httpRequest(pathname, options);
  } catch (error) {
    if (error.status === 401) {
      const fresh = readToken();
      if (fresh && fresh !== token) {
        token = fresh;
        return httpRequest(pathname, options);
      }
    }
    throw error;
  }
}

function daemonError(error) {
  const text = `${error && error.message ? error.message : ''} ${error && error.cause ? `${error.cause.code || ''} ${error.cause.message || ''}` : ''}`;
  if (!error.status && /ECONNREFUSED|ECONNRESET|fetch failed|unable to connect|connection refused|socket hang up/i.test(text)) {
    return new Error(
      `PortBridge daemon is not running at ${baseUrl()}. Use the "start_daemon" tool (may show a Windows UAC prompt) or run scripts\\start.cmd.`
    );
  }
  return error;
}

async function health(timeout = 1200) {
  try {
    return await httpRequest('/api/health', { auth: false, timeout });
  } catch {
    return null;
  }
}

function summarizeState(state) {
  if (!state) return null;
  return {
    system: state.system,
    settings: state.settings,
    distros: state.distros,
    wsl: state.wsl,
    forwards: state.forwards,
    portproxy: state.portproxy,
    firewall: state.firewall,
    relays: state.relays,
    interfaces: (state.interfaces || []).map((i) => ({
      name: i.name,
      ip: i.ip,
      prefix: i.prefix,
      cidr: i.cidr,
      gateway: i.gateway,
      isDefault: i.isDefault,
      isVirtual: i.isVirtual,
    })),
    pi: state.pi,
    devices: state.devices,
    sync: state.sync,
  };
}

function requireConfirm(args, what) {
  if (args && args.confirm === true) return null;
  return {
    requiresConfirmation: true,
    message: `Refusing to ${what} without explicit confirmation. Ask the user, then call again with confirm: true.`,
    preview: args,
  };
}

async function startDaemon(options = {}) {
  const existing = await health(800);
  if (existing) return { running: true, alreadyRunning: true, health: existing, url: baseUrl() };

  log('starting daemon (UAC may be required)');
  if (IS_COMPILED) {
    // EXE tự xin quyền Admin và chạy daemon; --no-browser để không mở UI ngoài ý muốn.
    const env = { ...process.env, PF_NO_BROWSER: '1' };
    try {
      const parsed = new URL(baseUrl());
      if (parsed.port) env.PF_PORT = parsed.port;
    } catch {
      /* ignore */
    }
    if (process.env.PF_DATA_DIR) env.PF_DATA_DIR = process.env.PF_DATA_DIR;
    spawn(process.execPath, ['--no-browser'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      cwd: PROJECT_ROOT,
      env,
    }).unref();
  } else {
    const script = path.join(PROJECT_ROOT, 'scripts', 'start.ps1');
    if (!fs.existsSync(script)) {
      throw new Error(`Missing ${script}. Run install.cmd or start.cmd manually.`);
    }
    spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-NoBrowser'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      cwd: PROJECT_ROOT,
    }).unref();
  }

  const deadline = Date.now() + (options.waitMs || 18000);
  while (Date.now() < deadline) {
    await sleep(700);
    const h = await health(900);
    if (h) return { running: true, started: true, health: h, url: baseUrl(), note: 'UAC may have been required.' };
  }
  return {
    running: false,
    started: false,
    url: baseUrl(),
    note: 'Daemon did not answer yet. Accept the Windows UAC prompt if shown, then retry portbridge_status.',
  };
}

async function openDashboard() {
  if (IS_COMPILED) {
    const env = { ...process.env };
    try {
      const parsed = new URL(baseUrl());
      if (parsed.port) env.PF_PORT = parsed.port;
    } catch {
      /* ignore */
    }
    spawn(process.execPath, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      cwd: PROJECT_ROOT,
      env,
    }).unref();
  } else {
    const script = path.join(PROJECT_ROOT, 'scripts', 'start.ps1');
    spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      cwd: PROJECT_ROOT,
    }).unref();
  }
  return { ok: true, message: 'Opened PortBridge dashboard in the default browser.' };
}

// ------------------------------------------------------------------ tools
const TOOLS = [
  {
    name: 'portbridge_status',
    title: 'PortBridge status',
    description:
      'Check whether the PortBridge daemon is running and return a compact system snapshot (elevation, WSL, forwards, firewall, interfaces). Safe, read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => {
      const h = await health();
      if (!h) {
        return {
          running: false,
          url: baseUrl(),
          tokenFile: tokenFile(),
          projectRoot: PROJECT_ROOT,
          hint: 'Call start_daemon (UAC prompt) or run scripts\\start.cmd.',
        };
      }
      const state = await api('/api/state');
      return { running: true, health: h, url: baseUrl(), state: summarizeState(state) };
    },
  },
  {
    name: 'start_daemon',
    title: 'Start PortBridge daemon',
    description:
      'Start the local PortBridge daemon if it is not running. Starts an elevated helper, so Windows may show a UAC prompt that the user must accept. Use when other tools report the daemon is down.',
    inputSchema: {
      type: 'object',
      properties: { waitMs: { type: 'integer', minimum: 2000, maximum: 60000, default: 18000 } },
      additionalProperties: false,
    },
    handler: async (args) => startDaemon(args),
  },
  {
    name: 'open_dashboard',
    title: 'Open PortBridge dashboard',
    description: 'Open the PortBridge web UI in the default browser. Starts the daemon if needed (may prompt for UAC).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    handler: async () => openDashboard(),
  },
  {
    name: 'scan_environment',
    title: 'Scan Windows + WSL environment',
    description:
      'Re-scan WSL distros/IP, existing netsh portproxy rules, PortBridge firewall rules, interfaces and sync state. Use before proposing changes.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: false, idempotentHint: true },
    handler: async () => {
      const res = await api('/api/scan', { method: 'POST', body: {}, timeout: 45000 });
      return summarizeState(res.state);
    },
  },
  {
    name: 'list_port_forwards',
    title: 'List port forwards',
    description: 'List all PortBridge forward rules with live status, target IP, protocol and relay state.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => (await api('/api/state')).forwards,
  },
  {
    name: 'create_port_forward',
    title: 'Create port forward',
    description:
      'Create a TCP (netsh portproxy) or UDP (PortBridge relay) forward. For targetType=wsl the WSL IP is resolved automatically. Set dryRun:true to preview without changes. Creating a TCP forward on a port that already has an external netsh rule fails with 409 unless replaceExternal:true.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Human friendly name' },
        protocol: { type: 'string', enum: ['tcp', 'udp'], default: 'tcp' },
        listenAddress: { type: 'string', enum: ['0.0.0.0', '127.0.0.1'], default: '0.0.0.0' },
        listenPort: { type: 'integer', minimum: 1, maximum: 65535 },
        targetType: { type: 'string', enum: ['wsl', 'static'], default: 'wsl' },
        targetPort: { type: 'integer', minimum: 1, maximum: 65535 },
        distro: { type: 'string', description: 'Optional WSL distro name (information only; distros share an IP on Win10)' },
        targetAddress: { type: 'string', description: 'Required when targetType=static' },
        autoSync: { type: 'boolean', default: true, description: 'Follow WSL IP changes; false pins targetAddress' },
        firewall: { type: 'boolean', default: true },
        profiles: { type: 'array', items: { type: 'string', enum: ['Domain', 'Private', 'Public'] } },
        replaceExternal: { type: 'boolean', default: false },
        dryRun: { type: 'boolean', default: false },
      },
      required: ['listenPort', 'targetPort'],
      additionalProperties: false,
    },
    annotations: { destructiveHint: false },
    handler: async (args) => {
      const body = {
        name: args.name,
        protocol: args.protocol || 'tcp',
        listenAddress: args.listenAddress || '0.0.0.0',
        listenPort: args.listenPort,
        targetType: args.targetType || 'wsl',
        targetPort: args.targetPort,
        distro: args.distro || '',
        targetAddress: args.targetAddress || '',
        autoSync: args.autoSync !== false,
        firewall: args.firewall !== false,
        profiles: args.profiles,
      };
      if (args.dryRun) return { dryRun: true, wouldCreate: body };
      const res = await api('/api/forwards', { method: 'POST', body: { ...body, replaceExternal: Boolean(args.replaceExternal) } });
      return { created: res.forward, state: summarizeState(res.state) };
    },
  },
  {
    name: 'update_port_forward',
    title: 'Update port forward',
    description: 'Update fields of an existing forward by id. Only provided fields change. Use dryRun to preview.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        protocol: { type: 'string', enum: ['tcp', 'udp'] },
        listenAddress: { type: 'string', enum: ['0.0.0.0', '127.0.0.1'] },
        listenPort: { type: 'integer', minimum: 1, maximum: 65535 },
        targetType: { type: 'string', enum: ['wsl', 'static'] },
        targetPort: { type: 'integer', minimum: 1, maximum: 65535 },
        distro: { type: 'string' },
        targetAddress: { type: 'string' },
        autoSync: { type: 'boolean' },
        firewall: { type: 'boolean' },
        profiles: { type: 'array', items: { type: 'string', enum: ['Domain', 'Private', 'Public'] } },
        replaceExternal: { type: 'boolean' },
        dryRun: { type: 'boolean', default: false },
      },
      required: ['id'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const { id, dryRun, ...patch } = args;
      if (dryRun) return { dryRun: true, id, wouldPatch: patch };
      const res = await api(`/api/forwards/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
      return { updated: res.forward, state: summarizeState(res.state) };
    },
  },
  {
    name: 'delete_port_forward',
    title: 'Delete port forward',
    description:
      'Delete a forward and its managed portproxy/firewall rule. Refuses unless confirm:true is passed. Ask the user first.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, confirm: { type: 'boolean', default: false } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { destructiveHint: true },
    handler: async (args) => {
      if (!args.confirm) {
        const state = await api('/api/state');
        return {
          requiresConfirmation: true,
          message: 'Call again with confirm:true after the user approves.',
          forward: (state.forwards || []).find((f) => f.id === args.id) || null,
        };
      }
      const res = await api(`/api/forwards/${encodeURIComponent(args.id)}`, { method: 'DELETE' });
      return { deleted: args.id, state: summarizeState(res.state) };
    },
  },
  {
    name: 'toggle_port_forward',
    title: 'Enable/disable forward',
    description: 'Turn an existing forward on or off without deleting its configuration.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, enabled: { type: 'boolean' } },
      required: ['id', 'enabled'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api(`/api/forwards/${encodeURIComponent(args.id)}/toggle`, { method: 'POST', body: { enabled: args.enabled } });
      return { ok: true, state: summarizeState(res.state) };
    },
  },
  {
    name: 'sync_port_forwards',
    title: 'Re-apply forwards',
    description: 'Force PortBridge to reconcile portproxy, firewall and UDP relays now (e.g. after WSL restarted or its IP changed).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { idempotentHint: true },
    handler: async () => {
      const res = await api('/api/sync', { method: 'POST', body: {}, timeout: 45000 });
      return summarizeState(res.state);
    },
  },
  {
    name: 'list_portproxy',
    title: 'List Windows portproxy rules',
    description: 'List all netsh portproxy rules, including ones not managed by PortBridge (managed:false).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => (await api('/api/state')).portproxy,
  },
  {
    name: 'adopt_portproxy',
    title: 'Adopt external portproxy',
    description: 'Import an existing netsh portproxy rule into PortBridge as a static forward so it can be managed.',
    inputSchema: {
      type: 'object',
      properties: {
        listenAddress: { type: 'string', default: '0.0.0.0' },
        listenPort: { type: 'integer' },
        connectAddress: { type: 'string' },
        connectPort: { type: 'integer' },
        name: { type: 'string' },
      },
      required: ['listenPort', 'connectAddress', 'connectPort'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/forwards/adopt', {
        method: 'POST',
        body: {
          name: args.name,
          entry: {
            listenAddress: args.listenAddress || '0.0.0.0',
            listenPort: args.listenPort,
            connectAddress: args.connectAddress,
            connectPort: args.connectPort,
          },
        },
      });
      return summarizeState(res.state);
    },
  },
  {
    name: 'list_firewall_rules',
    title: 'List PortBridge firewall rules',
    description: 'List firewall rules managed by PortBridge (prefix "PortBridge - "), desired rules, and whether each exists.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => (await api('/api/state')).firewall,
  },
  {
    name: 'open_firewall_port',
    title: 'Open a firewall port',
    description:
      'Create an inbound allow rule. Optionally restrict RemoteAddress (e.g. WSL subnet 172.x.0.0/20) and choose profiles. Set dryRun:true to preview.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        ports: { type: 'string', description: 'Single port, range, or comma list, e.g. "9090" or "7400-7500,11811"' },
        protocol: { type: 'string', enum: ['tcp', 'udp'], default: 'tcp' },
        profiles: { type: 'array', items: { type: 'string', enum: ['Domain', 'Private', 'Public'] } },
        remoteAddress: { type: 'string', description: 'Optional IPv4/CIDR list to restrict remote hosts' },
        dryRun: { type: 'boolean', default: false },
      },
      required: ['ports'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const body = {
        name: args.name,
        ports: String(args.ports),
        protocol: args.protocol || 'tcp',
        profiles: args.profiles,
        remoteAddress: args.remoteAddress || '',
      };
      if (args.dryRun) return { dryRun: true, wouldCreate: body };
      const res = await api('/api/firewall', { method: 'POST', body });
      return { created: res.rule, state: summarizeState(res.state) };
    },
  },
  {
    name: 'update_firewall_rule',
    title: 'Update firewall rule',
    description: 'Update a custom PortBridge firewall rule by id.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        ports: { type: 'string' },
        protocol: { type: 'string', enum: ['tcp', 'udp'] },
        profiles: { type: 'array', items: { type: 'string', enum: ['Domain', 'Private', 'Public'] } },
        remoteAddress: { type: 'string' },
        enabled: { type: 'boolean' },
        dryRun: { type: 'boolean', default: false },
      },
      required: ['id'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const { id, dryRun, ...patch } = args;
      if (dryRun) return { dryRun: true, id, wouldPatch: patch };
      const res = await api(`/api/firewall/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
      return summarizeState(res.state);
    },
  },
  {
    name: 'close_firewall_rule',
    title: 'Close/delete firewall rule',
    description: 'Delete a custom PortBridge firewall rule. Refuses unless confirm:true is passed.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, confirm: { type: 'boolean', default: false } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { destructiveHint: true },
    handler: async (args) => {
      if (!args.confirm) {
        const state = await api('/api/state');
        return {
          requiresConfirmation: true,
          message: 'Ask the user, then call again with confirm:true.',
          rule: (state.firewall.desired || []).find((r) => r.source && r.source.id === args.id) || null,
        };
      }
      const res = await api(`/api/firewall/${encodeURIComponent(args.id)}`, { method: 'DELETE' });
      return summarizeState(res.state);
    },
  },
  {
    name: 'list_wsl_distros',
    title: 'List WSL distros',
    description: 'List WSL distros with state, version, default marker and the current shared WSL IP.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => {
      const state = await api('/api/state');
      return { distros: state.distros, wsl: state.wsl };
    },
  },
  {
    name: 'wsl_services',
    title: 'Scan WSL listening services',
    description: 'Run ss/netstat inside a running distro and return listening TCP/UDP ports. Use to discover what to expose.',
    inputSchema: {
      type: 'object',
      properties: { distro: { type: 'string', description: 'Distro name; defaults to the active/default distro' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    handler: async (args) => {
      let distro = args.distro;
      if (!distro) {
        const state = await api('/api/state');
        distro = state.wsl.distro || (state.distros.find((d) => d.running) || {}).name;
      }
      if (!distro) throw new Error('No running WSL distro found.');
      const res = await api(`/api/wsl/services?distro=${encodeURIComponent(distro)}`, { timeout: 30000 });
      delete res.raw;
      return res;
    },
  },
  {
    name: 'start_wsl_distro',
    title: 'Start WSL distro',
    description: 'Start a WSL distro (needed before syncing its forwards). May take several seconds on low-RAM machines.',
    inputSchema: {
      type: 'object',
      properties: { distro: { type: 'string' } },
      required: ['distro'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/wsl/start', { method: 'POST', body: { distro: args.distro }, timeout: 90000 });
      return { distro: args.distro, ip: res.ip, state: summarizeState(res.state) };
    },
  },
  {
    name: 'get_wsl_host_address',
    title: 'Get Windows host address from WSL',
    description: 'Return the gateway/nameserver Windows host address as seen from inside WSL, useful for WSL → Windows services.',
    inputSchema: {
      type: 'object',
      properties: { distro: { type: 'string' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    handler: async (args) => {
      const q = args.distro ? `?distro=${encodeURIComponent(args.distro)}` : '';
      return api(`/api/wsl/host${q}`, { timeout: 20000 });
    },
  },
  {
    name: 'list_windows_listeners',
    title: 'List Windows listening ports',
    description: 'List TCP ports listening on Windows with owning process names. Optionally filter.',
    inputSchema: {
      type: 'object',
      properties: {
        port: { type: 'integer' },
        query: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 500, default: 150 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    handler: async (args) => {
      const res = await api('/api/listeners', { timeout: 30000 });
      let list = res.listeners || [];
      if (args.port) list = list.filter((l) => l.port === Number(args.port));
      if (args.query) {
        const q = String(args.query).toLowerCase();
        list = list.filter((l) => `${l.port} ${l.process} ${l.address}`.toLowerCase().includes(q));
      }
      return list.slice(0, args.limit || 150);
    },
  },
  {
    name: 'scan_lan',
    title: 'Scan LAN for devices',
    description:
      'TCP-probe a /24 around an interface IP for common dev/ROS ports and identify Pi/MyCobot/ROS devices. Can take up to 45 seconds. Returns hosts with open ports.',
    inputSchema: {
      type: 'object',
      properties: {
        ip: { type: 'string', description: 'Interface IPv4 to scan around; defaults to the main LAN interface' },
        prefix: { type: 'integer', minimum: 1, maximum: 32 },
        ports: { type: 'array', items: { type: 'integer' } },
      },
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/scan/lan', {
        method: 'POST',
        body: { ip: args.ip, prefix: args.prefix, ports: args.ports },
        timeout: 90000,
      });
      return res.scan;
    },
  },
  {
    name: 'save_device',
    title: 'Save LAN device',
    description: 'Save/update a discovered device; optionally mark it as the Raspberry Pi/MyCobot default.',
    inputSchema: {
      type: 'object',
      properties: {
        ip: { type: 'string' },
        label: { type: 'string' },
        kind: { type: 'string' },
        ports: { type: 'array', items: { type: 'integer' } },
        banner: { type: 'string' },
        setPi: { type: 'boolean', default: false },
      },
      required: ['ip'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/devices', { method: 'POST', body: args });
      return summarizeState(res.state);
    },
  },
  {
    name: 'generate_ros2_config',
    title: 'Generate ROS 2 network config',
    description:
      'Generate Fast DDS/CycloneDDS XML, WSL/Pi env scripts, discovery-server and rosbridge instructions for Windows 10 WSL2 NAT. Writes files under the PortBridge data dir.',
    inputSchema: {
      type: 'object',
      properties: {
        piIp: { type: 'string' },
        windowsIp: { type: 'string', description: 'Windows LAN IP; auto-detected if omitted' },
        domainId: { type: 'integer', minimum: 0, maximum: 232, default: 42 },
        middleware: { type: 'string', enum: ['fastdds', 'cyclonedds'], default: 'fastdds' },
      },
      required: ['piIp'],
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/ros2/generate', { method: 'POST', body: args });
      return res.result;
    },
  },
  {
    name: 'get_logs',
    title: 'Get PortBridge logs',
    description: 'Read recent PortBridge logs, optionally filtered by level (info/success/warn/error) or text. Useful for diagnosing failed firewall/portproxy operations.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 500, default: 80 },
        level: { type: 'string', enum: ['all', 'info', 'success', 'warn', 'error'], default: 'all' },
        q: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    handler: async (args) => {
      const params = new URLSearchParams();
      if (args.limit) params.set('limit', String(args.limit));
      if (args.level) params.set('level', args.level);
      if (args.q) params.set('q', args.q);
      return api(`/api/logs?${params.toString()}`);
    },
  },
  {
    name: 'probe_port',
    title: 'TCP probe a port',
    description: 'Check whether a TCP port is reachable from Windows and capture an SSH banner if present.',
    inputSchema: {
      type: 'object',
      properties: {
        host: { type: 'string', default: '127.0.0.1' },
        port: { type: 'integer', minimum: 1, maximum: 65535 },
        timeout: { type: 'integer', minimum: 100, maximum: 10000, default: 1200 },
      },
      required: ['port'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    handler: async (args) => {
      const res = await api('/api/probe', {
        method: 'POST',
        body: { host: args.host || '127.0.0.1', port: args.port, timeout: args.timeout || 1200 },
        timeout: (args.timeout || 1200) + 8000,
      });
      return res.result;
    },
  },
  {
    name: 'get_settings',
    title: 'Get settings and paths',
    description: 'Return PortBridge settings, system paths, integration status and the MCP snippet.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => {
      const [state, integration] = await Promise.all([api('/api/state'), api('/api/integration')]);
      return { settings: state.settings, system: state.system, integration };
    },
  },
  {
    name: 'update_settings',
    title: 'Update settings',
    description: 'Update safe automatic-sync settings. Cannot change the daemon port here.',
    inputSchema: {
      type: 'object',
      properties: {
        autoSync: { type: 'boolean' },
        autoStartWsl: { type: 'boolean' },
        openBrowser: { type: 'boolean' },
        defaultFirewall: { type: 'boolean' },
        syncIntervalSec: { type: 'integer', minimum: 5, maximum: 120 },
        defaultProfiles: { type: 'array', items: { type: 'string', enum: ['Domain', 'Private', 'Public'] } },
      },
      additionalProperties: false,
    },
    handler: async (args) => {
      const res = await api('/api/settings', { method: 'PATCH', body: args });
      return { settings: res.settings, state: summarizeState(res.state) };
    },
  },
];

const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

// ------------------------------------------------------------------ JSON-RPC
function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function result(id, value) {
  send({ jsonrpc: '2.0', id, result: value });
}

function error(id, code, message, data) {
  send({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } });
}

async function handleToolCall(id, params) {
  const name = params && params.name;
  const tool = TOOL_MAP.get(name);
  if (!tool) return error(id, -32602, `Unknown tool: ${name}`);
  const args = params && params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
  try {
    const output = await tool.handler(args);
    result(id, {
      content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
      isError: false,
    });
  } catch (err) {
    const friendly = daemonError(err);
    log(`tool ${name} failed: ${friendly.message}`);
    result(id, {
      content: [{ type: 'text', text: `Error: ${friendly.message}` }],
      isError: true,
    });
  }
}

let queue = Promise.resolve();

function handleMessage(message) {
  if (!message || typeof message !== 'object') return;
  const id = message.id;
  const method = message.method;
  const isNotification = id === undefined || id === null;

  if (method === 'initialize') {
    const requested = message.params && message.params.protocolVersion;
    result(id, {
      protocolVersion: typeof requested === 'string' && requested ? requested : '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'portbridge', version: pkg.version },
      instructions:
        'PortBridge manages Windows ↔ WSL ↔ LAN networking. Use portbridge_status first. Read-only tools are safe. For delete/close tools, ask the user and pass confirm:true. create_port_forward accepts dryRun. The daemon must be running; start_daemon may show a UAC prompt. Never expose administrative ports to the public internet without the user explicitly asking.',
    });
    return;
  }
  if (isNotification) {
    // notifications/initialized, notifications/cancelled...
    return;
  }
  if (method === 'ping') return result(id, {});
  if (method === 'tools/list') {
    return result(id, {
      tools: TOOLS.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        ...(tool.annotations ? { annotations: tool.annotations } : {}),
      })),
    });
  }
  if (method === 'tools/call') return handleToolCall(id, message.params);
  if (method === 'resources/list') return result(id, { resources: [] });
  if (method === 'resources/templates/list') return result(id, { resourceTemplates: [] });
  if (method === 'prompts/list') return result(id, { prompts: [] });
  if (method === 'logging/setLevel') return result(id, {});
  return error(id, -32601, `Method not found: ${method}`);
}

function start() {
  log(`PortBridge MCP v${pkg.version} | daemon ${baseUrl()} | data ${dataDir()}`);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const text = String(line || '').trim();
    if (!text) return;
    queue = queue.then(async () => {
      let message;
      try {
        message = JSON.parse(text);
      } catch (err) {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } });
        return;
      }
      try {
        await handleMessage(message);
      } catch (err) {
        log(`handler error: ${err.stack || err.message}`);
        if (message && message.id !== undefined) error(message.id, -32603, err.message);
      }
    });
  });
  rl.on('close', () => {
    queue.finally(() => process.exit(0));
  });
}

start();
