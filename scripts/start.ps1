param(
  [switch]$NoBrowser,
  [switch]$Task,
  [switch]$Elevated
)

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$dataDir = if ($env:PF_DATA_DIR) { $env:PF_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'PortBridge' }
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Force -Path $dataDir | Out-Null }
$launcherLog = Join-Path $dataDir 'launcher.log'

function Write-LauncherLog([string]$Message) {
  try {
    $line = "[{0}] {1}" -f (Get-Date).ToString('s'), $Message
    Add-Content -Path $launcherLog -Value $line -Encoding UTF8
  } catch { }
}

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
$url = "http://127.0.0.1:$port/"

function Test-PortBridge {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 2 -UseBasicParsing
    return ($r -and $r.app -eq 'portbridge')
  } catch { return $false }
}

function Open-PortBridgeUi {
  try { Start-Process -FilePath 'explorer.exe' -ArgumentList "`"$url`"" | Out-Null } catch { }
}

if (Test-PortBridge) {
  Write-LauncherLog "Already running on port $port."
  if (-not $NoBrowser -and -not $Task) { Open-PortBridgeUi }
  exit 0
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin -and -not $Task) {
  $argString = '-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $PSCommandPath
  if ($NoBrowser) { $argString += ' -NoBrowser' }
  $argString += ' -Elevated'
  Write-LauncherLog "Requesting elevation..."
  try {
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argString -WindowStyle Hidden | Out-Null
    exit 0
  } catch {
    Write-LauncherLog "Elevation cancelled/failed: $($_.Exception.Message)"
    Write-Error "PortBridge needs Administrator rights. Run start.cmd and accept the UAC prompt."
    exit 1
  }
}

if ($Task -and -not $isAdmin) {
  Write-LauncherLog "Task started without Administrator rights; portproxy/firewall may fail."
}

$daemon = Join-Path $root 'src\daemon\index.cjs'
if (-not (Test-Path $daemon)) {
  Write-LauncherLog "Missing daemon: $daemon"
  Write-Error "Missing daemon file: $daemon"
  exit 1
}

$bun = Get-Command bun.exe -ErrorAction SilentlyContinue
if (-not $bun) {
  $bunPath = Join-Path $env:USERPROFILE '.bun\bin\bun.exe'
  if (Test-Path $bunPath) { $bun = [pscustomobject]@{ Source = $bunPath } }
}
$nodeExe = Get-Command node.exe -ErrorAction SilentlyContinue
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue

$exe = $null
$exeArgs = @()
if ($bun) {
  $exe = $bun.Source
  $exeArgs = @($daemon)
} elseif ($nodeExe) {
  $exe = $nodeExe.Source
  $exeArgs = @($daemon)
} elseif ($nodeCmd) {
  $exe = 'cmd.exe'
  $exeArgs = @('/c', "`"$($nodeCmd.Source)`" `"$daemon`"")
} else {
  Write-LauncherLog "Node/Bun runtime not found."
  Write-Error "Node.js or Bun is required. Install Node.js 18+ and try again."
  exit 1
}

$env:PF_NO_BROWSER = '1'
if ($Task) { $env:PF_NO_BROWSER = '1' }
Write-LauncherLog "Starting daemon: $exe $($exeArgs -join ' ')"
try {
  $proc = Start-Process -FilePath $exe -ArgumentList $exeArgs -WorkingDirectory $root -WindowStyle Hidden -PassThru
  Write-LauncherLog "Launcher pid=$($proc.Id)"
} catch {
  Write-LauncherLog "Failed to start: $($_.Exception.Message)"
  Write-Error "Failed to start PortBridge: $($_.Exception.Message)"
  exit 1
}

for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 400
  if (Test-PortBridge) {
    Write-LauncherLog "Daemon healthy on port $port."
    if (-not $NoBrowser -and -not $Task) { Open-PortBridgeUi }
    exit 0
  }
}

Write-LauncherLog "Daemon did not become healthy. See app.log in $dataDir"
if (-not $Task) {
  Write-Error "PortBridge did not start. Check log: $dataDir\app.log"
  try {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show("PortBridge did not start.`nCheck log: $dataDir\app.log", 'PortBridge', 'OK', 'Error') | Out-Null
  } catch { }
}
exit 1
