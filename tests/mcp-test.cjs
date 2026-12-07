'use strict';

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.PF_DATA_DIR || process.argv[2];
const URL = process.env.MYCOBOT_PF_URL || process.argv[3];
if (!DATA_DIR || !URL) {
  console.error('Usage: node tests/mcp-test.cjs <data-dir> <daemon-url>');
  process.exit(2);
}

const MCP_EXE = process.env.MCP_EXE || '';
const command = MCP_EXE || process.execPath;
const commandArgs = MCP_EXE ? ['--mcp'] : [path.join(ROOT, 'src', 'mcp', 'server.cjs')];
const child = spawn(command, commandArgs, {
  cwd: ROOT,
  env: { ...process.env, PF_DATA_DIR: DATA_DIR, MYCOBOT_PF_URL: URL },
  stdio: ['pipe', 'pipe', 'pipe'],
  windowsHide: true,
});

let buffer = '';
const pending = new Map();
let nextId = 1;
let stderr = '';

child.stderr.on('data', (data) => {
  stderr += String(data);
});

child.stdout.on('data', (data) => {
  buffer += String(data);
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      console.error('Non-JSON output from MCP:', line);
      continue;
    }
    if (message.id != null && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
  }
});

function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error(`Timeout MCP ${method}`));
      }
    }, 20000);
  });
}

function notify(method, params) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
}

function parseTool(result) {
  assert(result && Array.isArray(result.content), 'tool result phải có content');
  const text = result.content[0].text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function main() {
  const init = await rpc('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'smoke', version: '1.0.0' },
  });
  assert.strictEqual(init.serverInfo.name, 'portbridge');
  assert(init.capabilities.tools);
  notify('notifications/initialized', {});

  const tools = await rpc('tools/list', {});
  assert(Array.isArray(tools.tools));
  assert(tools.tools.length >= 20, `expected >=20 tools, got ${tools.tools.length}`);
  const names = new Set(tools.tools.map((t) => t.name));
  for (const required of ['portbridge_status', 'create_port_forward', 'open_firewall_port', 'scan_environment', 'generate_ros2_config', 'start_daemon']) {
    assert(names.has(required), `missing tool ${required}`);
  }

  const status = parseTool(await rpc('tools/call', { name: 'portbridge_status', arguments: {} }));
  assert.strictEqual(status.running, true, 'daemon phải đang chạy');
  assert(status.state && status.state.system && status.state.system.app === 'portbridge');

  const dry = parseTool(
    await rpc('tools/call', {
      name: 'create_port_forward',
      arguments: { listenPort: 18090, targetPort: 18090, targetType: 'static', targetAddress: '127.0.0.1', dryRun: true },
    })
  );
  assert.strictEqual(dry.dryRun, true);
  assert.strictEqual(dry.wouldCreate.listenPort, 18090);

  const decline = parseTool(
    await rpc('tools/call', {
      name: 'delete_port_forward',
      arguments: { id: 'pf_doesnotexist' },
    })
  );
  assert.strictEqual(decline.requiresConfirmation, true);

  let unknownError = null;
  try {
    await rpc('tools/call', { name: 'nope_tool', arguments: {} });
  } catch (error) {
    unknownError = error;
  }
  assert(unknownError && /Unknown tool/i.test(unknownError.message), 'unknown tool phải trả JSON-RPC error');

  const forwards = parseTool(await rpc('tools/call', { name: 'list_port_forwards', arguments: {} }));
  assert(Array.isArray(forwards));

  const logs = parseTool(await rpc('tools/call', { name: 'get_logs', arguments: { limit: 5 } }));
  assert(Array.isArray(logs.logs));

  child.stdin.end();
  console.log(`MCP OK: ${tools.tools.length} tools, status/dry-run/confirm tools hoạt động.`);
}

main()
  .then(() => {
    setTimeout(() => process.exit(0), 200);
  })
  .catch((error) => {
    console.error('MCP FAILED:', error.stack || error.message);
    if (stderr) console.error('mcp stderr:', stderr.slice(0, 3000));
    child.kill();
    process.exit(1);
  });
