'use strict';

// Refresh the checked-in Windows release folder and ZIP from current source.
// This script only copies files and creates an archive; it does not install or
// run PortBridge, and deliberately excludes local notes/logs/config.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const STAGE = path.join(ROOT, 'dist', 'PortBridge-Windows');
const ZIP = path.join(ROOT, 'dist', 'PortBridge-Windows-1.0.0.zip');
const EXE_SOURCE = fs.existsSync(path.join(ROOT, 'PortBridge-bilingual.exe'))
  ? 'PortBridge-bilingual.exe'
  : 'PortBridge.exe';

const ROOT_FILES = [
  'install-new-pc.bat',
  'README.md',
  'README.en.md',
  'AGENTS.md',
  'AGENTS.en.md',
  'llms.txt',
  'llms.en.txt',
  'HUONG-DAN-SU-DUNG.html',
  'HUONG-DAN-SU-DUNG.en.html',
];
const DOC_FILES = [
  'EXE.md', 'EXE-en.md',
  'HUONG-DAN.md', 'HUONG-DAN-en.md',
  'KIEN-TRUC.md', 'KIEN-TRUC-en.md',
  'MCP-TOOLS.md', 'MCP-TOOLS-en.md',
  'ROS2-WSL-PI.md', 'ROS2-WSL-PI-en.md',
];
const OTHER_FILES = ['config/opencode.mcp.example.json'];
const SCREENSHOTS = ['overview.png', 'ports.png', 'info.png'];

function copyRequired(source, target) {
  const from = path.join(ROOT, source);
  if (!fs.existsSync(from)) throw new Error(`Required release file missing: ${source}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(from, target);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
}

function main() {
  fs.mkdirSync(STAGE, { recursive: true });
  copyRequired(EXE_SOURCE, path.join(STAGE, 'PortBridge.exe'));
  for (const name of ROOT_FILES) copyRequired(name, path.join(STAGE, name));
  for (const name of DOC_FILES) copyRequired(path.join('docs', name), path.join(STAGE, 'docs', name));
  for (const name of OTHER_FILES) copyRequired(name, path.join(STAGE, name));
  for (const name of SCREENSHOTS) copyRequired(path.join('docs', 'screenshots', name), path.join(STAGE, 'docs', 'screenshots', name));

  const checksumFiles = ['PortBridge.exe', 'install-new-pc.bat', 'README.md', 'README.en.md', 'HUONG-DAN-SU-DUNG.html', 'HUONG-DAN-SU-DUNG.en.html'];
  const sums = checksumFiles.map((name) => `${sha256(path.join(STAGE, name))}  ${name}`).join('\r\n') + '\r\n';
  fs.writeFileSync(path.join(STAGE, 'checksums.txt'), sums, 'utf8');

  fs.rmSync(ZIP, { force: true });
  const quotePs = (value) => `'${value.replace(/'/g, "''")}'`;
  const command = 'Compress-Archive -Path ' + quotePs(path.join(STAGE, '*'))
    + ' -DestinationPath ' + quotePs(ZIP) + ' -CompressionLevel Optimal';
  const result = spawnSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    command,
  ], { cwd: ROOT, stdio: 'inherit', windowsHide: true });
  if (result.status !== 0 || !fs.existsSync(ZIP)) throw new Error(`Compress-Archive failed (${result.status})`);

  console.log(`Release folder: ${STAGE}`);
  console.log(`Release ZIP: ${ZIP}`);
  console.log(`ZIP SHA256: ${sha256(ZIP)}`);
}

try {
  main();
} catch (error) {
  console.error(`Release packaging failed: ${error.stack || error.message}`);
  process.exit(1);
}
