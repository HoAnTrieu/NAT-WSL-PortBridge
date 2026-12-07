'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const PAIRS = [
  {
    vi: 'README.md',
    en: 'README.en.md',
    sections: ['## Highlights', '## Requirements', '## Run the EXE', '## First use', '## Common scenarios', '## How it works', '## MCP for agents', '## ROS 2 / MyCobot', '## Security', '## Project structure', '## Rebuild the EXE', '## Testing', '## Uninstall', '## Documentation', '## License'],
    tokens: [
      'netsh interface portproxy add v4tov4',
      'PortBridge.exe --install',
      'PortBridge.exe --uninstall --purge',
      'bun scripts\\build-exe.cjs',
      'node tests\\smoke.cjs',
      'MYCOBOT_PF_URL',
    ],
  },
  {
    vi: 'AGENTS.md',
    en: 'AGENTS.en.md',
    sections: ['## What to read first', '## Rules when using the `portbridge` MCP', '## Code conventions', '## Testing', '## Build EXE', '## Useful environment variables', '## When adding a feature', "## Don't"],
    tokens: [
      'portbridge_status',
      'bun scripts\\build-exe.cjs',
      'node tests\\smoke.cjs',
      '%LOCALAPPDATA%\\PortBridge',
      'PF_DRY_RUN=1',
    ],
  },
  {
    vi: 'llms.txt',
    en: 'llms.en.txt',
    sections: ['## Quick facts', '## Docs', '## API highlights', '## MCP quick config (OpenCode)', '## Safety'],
    tokens: [
      '/api/state',
      'PortBridge.exe --mcp',
      'MYCOBOT_PF_URL',
      'bun scripts/build-exe.cjs',
      'GET /api/wsl/services',
    ],
  },
  {
    vi: 'docs/EXE.md',
    en: 'docs/EXE-en.md',
    sections: ['## 1. Release file', '## 2. How to run', '## 3. MCP for agents', '## 4. Data & paths', '## 5. Upgrading', '## 6. Uninstall', '## 7. Security & SmartScreen', '## 8. Rebuild from source', '## 9. EXE limitations', '## 10. EXE troubleshooting'],
    tokens: [
      'PortBridge.exe --dry-run --no-elevate --port 17655',
      'PortBridge.exe --uninstall --purge',
      'PortBridge.exe --mcp',
      'bun scripts\\build-exe.cjs',
      '--windows-hide-console',
    ],
  },
  {
    vi: 'docs/HUONG-DAN.md',
    en: 'docs/HUONG-DAN-en.md',
    sections: ['## 1. Concepts', '## 2. Opening the app', '## 3. Pages', '## 4. Detailed scenarios', '## 5. Automation', '## 6. Backup and cleanup', '## 7. Troubleshooting', '## 8. Known limitations'],
    tokens: [
      'netsh interface portproxy show all',
      "Get-NetFirewallRule -DisplayName 'PortBridge - *'",
      'ssh -p 2222 <user>@<IP-Windows>',
      'Set-Service iphlpsvc -StartupType Automatic',
      'Get-NetTCPConnection -State Listen',
      'wsl -d Ubuntu-22.04 -- hostname -I',
    ],
  },
  {
    vi: 'docs/KIEN-TRUC.md',
    en: 'docs/KIEN-TRUC-en.md',
    sections: ['## 1. Overview', '## 2. Why this architecture', '## 3. Components', '## 4. Data flow', '## 5. Data model', '## 6. API', '## 7. Security', '## 8. Sync & state', '## 9. Lifecycle', '## 10. Design decisions', '## 11. Single-file EXE packaging', '## 12. Limitations & future work'],
    tokens: [
      '/api/forwards',
      '/api/forwards/:id',
      'X-PF-Token',
      '"syncIntervalSec": 8',
      '"remoteAddress": "172.23.112.0/20"',
      'bun build --compile src/main.cjs --outfile PortBridge.exe',
    ],
  },
  {
    vi: 'docs/MCP-TOOLS.md',
    en: 'docs/MCP-TOOLS-en.md',
    sections: ['## 1. OpenCode configuration', '## 2. Safety principles for agents', '## 3. Tool list (28)', '## 4. Tool call examples', '## 5. Sample diagnostic flows', '## 6. Common errors', '## 7. Environment variables', '## 8. Prompt suggestions for OpenCode'],
    tokens: [
      '"name": "portbridge_status"',
      '"name": "delete_port_forward"',
      '"confirm": true',
      '"name": "generate_ros2_config"',
      'MYCOBOT_PF_URL',
      'open_firewall_port',
    ],
  },
  {
    vi: 'docs/ROS2-WSL-PI.md',
    en: 'docs/ROS2-WSL-PI-en.md',
    sections: ['## 1. The truth about WSL2 NAT on Windows 10', '## 2. Choosing a solution by need', '## 3. Option 1 — rosbridge (recommended)', '## 4. Option 2 — Tailscale/ZeroTier (stable for DDS)', '## 5. Option 3 — Fast DDS Discovery Server', '## 6. Option 4 — CycloneDDS', '## 7. MyCobot specifics', '## 8. Testing each direction', '## 9. Quick diagnostics', '## 10. Practical conclusion'],
    tokens: [
      'ros2 launch rosbridge_server rosbridge_websocket_launch.xml',
      'fastdds discovery -i 0 -l 0.0.0.0 -p 11811',
      '<AllowMulticast>false</AllowMulticast>',
      '<Peer address="192.168.1.50"/>',
      'Test-NetConnection <IP-Pi> -Port 9000',
      'ros2 multicast receive',
    ],
  },
];

const HTML_PAIR = {
  vi: 'HUONG-DAN-SU-DUNG.html',
  en: 'HUONG-DAN-SU-DUNG.en.html',
  sections: ['1. Quick start', '2. UI pages', '3. Common scenarios', '4. Small screens / zoom', '5. MCP for agents', '6. Security', '7. Troubleshooting', '8. Files &amp; data'],
  tokens: [
    'install-new-pc.bat --check-only',
    'PortBridge.exe --uninstall',
    'ssh -p 2222 user@IP-Windows',
    'Set-Service iphlpsvc -StartupType Automatic',
    'PortBridge.exe --mcp',
    'MYCOBOT_PF_URL',
    '%LOCALAPPDATA%\\PortBridge\\PortBridge.exe',
    'C:\\\\Users\\\\HAT\\\\AppData\\\\Local\\\\PortBridge\\\\PortBridge.exe',
  ],
};

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function stripFences(markdown) {
  return markdown.replace(/^```[\s\S]*?^```/gm, '');
}

function countFences(markdown) {
  return (markdown.match(/^```/gm) || []).length;
}

function countHeadings(markdown, depth) {
  return (markdown.match(new RegExp(`^${'#'.repeat(depth)} `, 'gm')) || []).length;
}

function localLinks(markdown) {
  const links = [];
  const src = stripFences(markdown).replace(/`[^`\n]*`/g, '');
  const re = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = re.exec(src)) !== null) {
    const target = match[1];
    if (/^(?:https?:|mailto:|#|<)/i.test(target)) continue;
    links.push(target);
  }
  return links;
}

function htmlSectionIds(html) {
  return Array.from(html.matchAll(/<h2 id="([^"]+)"/g), (match) => match[1]);
}

function htmlLocalLinks(html) {
  const links = [];
  const re = /(?:href|src)="([^"]+)"/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    const target = match[1];
    if (/^(?:https?:|mailto:|#|data:|javascript:)/i.test(target)) continue;
    links.push(target);
  }
  return links;
}

const failures = [];
let checkedLinks = 0;

for (const pair of PAIRS) {
  const vi = read(pair.vi);
  const en = read(pair.en);

  assert.ok(vi.trim().length > 0, `${pair.vi} should not be empty`);
  assert.ok(en.trim().length > 0, `${pair.en} should not be empty`);

  // Reciprocal language links, both directions.
  const viTarget = path.posix.basename(pair.en);
  const enTarget = path.posix.basename(pair.vi);
  assert.ok(vi.includes(`](${viTarget})`), `${pair.vi} should link to ${viTarget}`);
  assert.ok(en.includes(`](${enTarget})`), `${pair.en} should link back to ${enTarget}`);

  // Expected sections and matching document scope.
  for (const heading of pair.sections) {
    assert.ok(en.includes(heading), `${pair.en} is missing required section: ${heading}`);
  }
  assert.strictEqual(
    countHeadings(vi, 2),
    countHeadings(en, 2),
    `${pair.en} should have the same number of H2 sections as ${pair.vi}`
  );
  assert.strictEqual(
    countFences(vi),
    countFences(en),
    `${pair.en} should preserve the same number of fenced code blocks as ${pair.vi}`
  );

  // Language-independent commands, API paths and identifiers must survive translation.
  for (const token of pair.tokens) {
    assert.ok(en.includes(token), `${pair.en} is missing preserved token: ${token}`);
  }

  // All relative Markdown links must resolve on disk.
  for (const rel of [pair.vi, pair.en]) {
    const base = path.dirname(path.join(ROOT, rel));
    for (const link of localLinks(read(rel))) {
      checkedLinks += 1;
      const clean = decodeURIComponent(link.split('#')[0].split('?')[0]);
      const resolved = path.resolve(base, clean);
      if (!fs.existsSync(resolved)) {
        failures.push(`${rel} -> ${link}`);
      }
    }
  }
}

// HTML user guide pair (root-level, same scope as the Vietnamese illustrated guide).
{
  const vi = read(HTML_PAIR.vi);
  const en = read(HTML_PAIR.en);

  assert.ok(vi.trim().length > 0, `${HTML_PAIR.vi} should not be empty`);
  assert.ok(en.trim().length > 0, `${HTML_PAIR.en} should not be empty`);
  assert.match(vi, /<html lang="vi">/, `${HTML_PAIR.vi} should declare the Vietnamese locale`);
  assert.match(en, /<html lang="en">/, `${HTML_PAIR.en} should declare the English locale`);

  assert.ok(vi.includes(`href="${path.posix.basename(HTML_PAIR.en)}"`), `${HTML_PAIR.vi} should link to the English guide`);
  assert.ok(en.includes(`href="${path.posix.basename(HTML_PAIR.vi)}"`), `${HTML_PAIR.en} should link back to the Vietnamese guide`);

  assert.deepStrictEqual(
    htmlSectionIds(vi),
    htmlSectionIds(en),
    `${HTML_PAIR.en} should mirror the section anchors of ${HTML_PAIR.vi}`
  );
  for (const section of HTML_PAIR.sections) {
    assert.ok(en.includes(section), `${HTML_PAIR.en} is missing required section: ${section}`);
  }

  const count = (html, re) => (html.match(re) || []).length;
  assert.strictEqual(count(vi, /<pre><code>/g), count(en, /<pre><code>/g), `${HTML_PAIR.en} should preserve the number of code examples`);
  assert.strictEqual(count(vi, /<table>/g), count(en, /<table>/g), `${HTML_PAIR.en} should preserve the number of tables`);
  assert.strictEqual(count(vi, /<img\s/g), count(en, /<img\s/g), `${HTML_PAIR.en} should preserve the number of screenshots`);

  for (const token of HTML_PAIR.tokens) {
    assert.ok(en.includes(token), `${HTML_PAIR.en} is missing preserved token: ${token}`);
  }

  for (const rel of [HTML_PAIR.vi, HTML_PAIR.en]) {
    const base = path.dirname(path.join(ROOT, rel));
    for (const link of htmlLocalLinks(read(rel))) {
      checkedLinks += 1;
      const clean = decodeURIComponent(link.split('#')[0].split('?')[0]);
      const resolved = path.resolve(base, clean);
      if (!fs.existsSync(resolved)) {
        failures.push(`${rel} -> ${link}`);
      }
    }
  }
}

if (failures.length) {
  console.error('Broken local links:');
  for (const item of failures) console.error(`  ${item}`);
  process.exit(1);
}

// The MCP reference must still describe the advertised 28-tool surface.
const mcpEn = read('docs/MCP-TOOLS-en.md');
assert.ok(mcpEn.includes('## 3. Tool list (28)'), 'MCP docs should advertise 28 tools');
for (const name of ['portbridge_status', 'start_daemon', 'create_port_forward', 'delete_port_forward', 'open_firewall_port', 'scan_lan', 'generate_ros2_config', 'get_logs']) {
  assert.ok(mcpEn.includes(`\`${name}\``), `MCP docs should document ${name}`);
}

// PAUSE-NOTES.md is internal working material: it must not get a public counterpart
// or be advertised in the documentation index.
assert.ok(
  !PAIRS.some((pair) => [pair.vi, pair.en].includes('PAUSE-NOTES.md')),
  'PAUSE-NOTES.md must remain internal and excluded from the documentation pairs'
);
assert.ok(!fs.existsSync(path.join(ROOT, 'PAUSE-NOTES.en.md')), 'PAUSE-NOTES should not have an English counterpart');
assert.ok(!read('README.en.md').includes('PAUSE-NOTES'), 'README.en.md should not advertise PAUSE-NOTES');
assert.ok(!read('llms.en.txt').includes('PAUSE-NOTES'), 'llms.en.txt should not advertise PAUSE-NOTES');

console.log(`Docs locale OK: ${PAIRS.length} VI/EN pairs + 1 HTML guide, ${checkedLinks} local links resolved, code examples and required sections preserved.`);
