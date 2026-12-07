'use strict';

const path = require('path');
const os = require('os');

const EXE_BASENAME = path.basename(process.execPath || '').toLowerCase();
const IS_COMPILED = !/^(bun|node)(\.exe)?$/.test(EXE_BASENAME);
const PROJECT_ROOT = IS_COMPILED ? path.dirname(process.execPath) : path.resolve(__dirname, '..', '..');

function defaultDataDir() {
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(base, 'PortBridge');
}

function dataDir() {
  return path.resolve(process.env.PF_DATA_DIR || defaultDataDir());
}

function tokenFile() {
  return path.join(dataDir(), 'token');
}

function configFile() {
  return path.join(dataDir(), 'config.json');
}

function logFile() {
  return path.join(dataDir(), 'app.log');
}

function pidFile() {
  return path.join(dataDir(), 'daemon.json');
}

function projectRoot() {
  return PROJECT_ROOT;
}

function uiDir() {
  return path.join(PROJECT_ROOT, 'src', 'ui');
}

function runtimeName() {
  if (IS_COMPILED && process.versions && process.versions.bun) return `PortBridge EXE · Bun ${process.versions.bun}`;
  if (process.versions && process.versions.bun) return `Bun ${process.versions.bun}`;
  return `Node ${process.version}`;
}

function runtimePath() {
  return process.execPath;
}

module.exports = {
  PROJECT_ROOT,
  IS_COMPILED,
  exePath: process.execPath,
  dataDir,
  tokenFile,
  configFile,
  logFile,
  pidFile,
  projectRoot,
  uiDir,
  runtimeName,
  runtimePath,
};
