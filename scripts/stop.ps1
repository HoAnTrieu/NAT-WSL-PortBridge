$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$dataDir = if ($env:PF_DATA_DIR) { $env:PF_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'PortBridge' }
$port = 17654
if ($env:PF_PORT) {
  try { $port = [int]$env:PF_PORT } catch { }
} else {
  $cfgPath = Join-Path $dataDir 'config.json'
  if (Test-Path $cfgPath) {
    try {
      $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
      if ($cfg.settings.port) { $port = [int]$cfg.settings.port }
    } catch { }
  }
}

$tokenPath = Join-Path $dataDir 'token'
if (Test-Path $tokenPath) {
  try {
    $token = (Get-Content $tokenPath -Raw).Trim()
    Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/daemon/stop" -Method Post -Headers @{ 'X-PF-Token' = $token } -ContentType 'application/json' -Body '{}' -TimeoutSec 5 | Out-Null
    Start-Sleep -Seconds 1
    Write-Output "PortBridge stopped."
    exit 0
  } catch { }
}

$statePath = Join-Path $dataDir 'daemon.json'
if (Test-Path $statePath) {
  try {
    $state = Get-Content $statePath -Raw | ConvertFrom-Json
    if ($state.pid) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($state.pid)" -ErrorAction SilentlyContinue
      if ($proc -and $proc.CommandLine -match 'portforward-APP|PortBridge') {
        Stop-Process -Id $state.pid -Force -ErrorAction SilentlyContinue
        Write-Output "Stopped process $($state.pid)."
        exit 0
      }
    }
  } catch { }
}

Write-Output "PortBridge is not running (or could not be stopped)."
