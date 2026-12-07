param(
  [switch]$NoAutoStart,
  [switch]$NoDesktopShortcut,
  [switch]$NoStart,
  [switch]$RegisterMcp,
  [switch]$Elevated
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
  $argString = '-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $PSCommandPath
  if ($NoAutoStart) { $argString += ' -NoAutoStart' }
  if ($NoDesktopShortcut) { $argString += ' -NoDesktopShortcut' }
  if ($NoStart) { $argString += ' -NoStart' }
  if ($RegisterMcp) { $argString += ' -RegisterMcp' }
  $argString += ' -Elevated'
  Write-Host "Requesting Administrator rights..." -ForegroundColor Yellow
  Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argString
  exit 0
}

function Find-Runtime {
  $bun = Get-Command bun.exe -ErrorAction SilentlyContinue
  if ($bun) { return $bun.Source }
  $bunPath = Join-Path $env:USERPROFILE '.bun\bin\bun.exe'
  if (Test-Path $bunPath) { return $bunPath }
  $node = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($node) { return $node.Source }
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd) { return $nodeCmd.Source }
  return $null
}

$runtime = Find-Runtime
if (-not $runtime) {
  Write-Error "Node.js 18+ or Bun is required. Install it and run install.cmd again."
  exit 1
}

Write-Host "PortBridge installer" -ForegroundColor Cyan
Write-Host "Project: $root"
Write-Host "Runtime: $runtime"

$dataDir = if ($env:PF_DATA_DIR) { $env:PF_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'PortBridge' }
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

# 1) Icons
try { & (Join-Path $PSScriptRoot 'make-icons.ps1') | Out-Null } catch { Write-Warning "Icon generation failed: $($_.Exception.Message)" }

# 2) Shortcuts
$wscript = Join-Path $env:WINDIR 'System32\wscript.exe'
$launcher = Join-Path $PSScriptRoot 'launch.vbs'
$icon = Join-Path $root 'src\ui\icon.ico'
$shell = New-Object -ComObject WScript.Shell
$targets = @()
$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'PortBridge.lnk'
$targets += $startMenu
if (-not $NoDesktopShortcut) {
  $desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'PortBridge.lnk'
  $targets += $desktop
}
foreach ($lnkPath in $targets) {
  try {
    $shortcut = $shell.CreateShortcut($lnkPath)
    $shortcut.TargetPath = $wscript
    $shortcut.Arguments = "`"$launcher`""
    $shortcut.WorkingDirectory = $root
    if (Test-Path $icon) { $shortcut.IconLocation = "$icon,0" }
    $shortcut.Description = 'PortBridge - Windows / WSL / LAN port forwarding'
    $shortcut.Save()
    Write-Host "Shortcut: $lnkPath" -ForegroundColor Green
  } catch { Write-Warning "Could not create shortcut ${lnkPath}: $($_.Exception.Message)" }
}

# 3) Scheduled task (run elevated at logon, hidden)
if (-not $NoAutoStart) {
  $startScript = Join-Path $PSScriptRoot 'start.ps1'
  $tr = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $startScript + '" -Task'
  & schtasks.exe /Create /TN 'PortBridge' /TR $tr /SC ONLOGON /RL HIGHEST /F | Out-Null
  if ($LASTEXITCODE -eq 0) {
    Write-Host "Autostart task installed: PortBridge" -ForegroundColor Green
  } else {
    Write-Warning "Could not create scheduled task (exit $LASTEXITCODE)."
  }
}

# 4) Optional MCP registration
if ($RegisterMcp) {
  try {
    & (Join-Path $PSScriptRoot 'register-mcp.ps1')
    Write-Host "MCP registered in OpenCode config." -ForegroundColor Green
  } catch { Write-Warning "MCP registration failed: $($_.Exception.Message)" }
}

# 5) Start now
if (-not $NoStart) {
  try {
    & (Join-Path $PSScriptRoot 'start.ps1') | Out-Null
  } catch { Write-Warning "Could not start the app: $($_.Exception.Message)" }
}

Write-Host ""
Write-Host "Done. Open PortBridge from Start Menu or Desktop." -ForegroundColor Cyan
Write-Host "MCP server: $(Join-Path $root 'src\mcp\server.cjs')"
Write-Host "Docs: $(Join-Path $root 'README.md')"
