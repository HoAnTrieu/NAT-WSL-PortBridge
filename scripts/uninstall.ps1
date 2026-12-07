param(
  [switch]$PurgeData,
  [switch]$Elevated
)

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  $argString = '-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $PSCommandPath
  if ($PurgeData) { $argString += ' -PurgeData' }
  $argString += ' -Elevated'
  Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argString
  exit 0
}

Write-Host "Uninstalling PortBridge..." -ForegroundColor Yellow

# Stop daemon
try { & (Join-Path $PSScriptRoot 'stop.ps1') | Out-Null } catch { }

# Remove task
& schtasks.exe /Delete /TN 'PortBridge' /F 2>$null | Out-Null
Write-Host "Removed scheduled task."

# Remove shortcuts
$links = @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'PortBridge.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'PortBridge.lnk')
)
foreach ($lnk in $links) {
  if (Test-Path $lnk) { Remove-Item $lnk -Force -ErrorAction SilentlyContinue; Write-Host "Removed $lnk" }
}

# Remove firewall rules created by the app
try {
  $rules = @(Get-NetFirewallRule -DisplayName 'PortBridge - *' -ErrorAction SilentlyContinue)
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name -ErrorAction SilentlyContinue }
  if ($rules.Count) { Write-Host "Removed $($rules.Count) firewall rule(s)." }
} catch { }

# Remove portproxy rules created for configured forwards
$dataDir = if ($env:PF_DATA_DIR) { $env:PF_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'PortBridge' }
$cfgPath = Join-Path $dataDir 'config.json'
if (Test-Path $cfgPath) {
  try {
    $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
    foreach ($forward in @($cfg.forwards)) {
      if ($forward.protocol -ne 'tcp') { continue }
      $listenAddress = if ($forward.listenAddress) { $forward.listenAddress } else { '0.0.0.0' }
      & netsh.exe interface portproxy delete v4tov4 listenaddress=$listenAddress listenport=$($forward.listenPort) 2>$null | Out-Null
      Write-Host "Removed portproxy $listenAddress`:$($forward.listenPort)."
    }
  } catch { }
}

if ($PurgeData -and (Test-Path $dataDir)) {
  Remove-Item $dataDir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Removed data directory: $dataDir"
} else {
  Write-Host "Kept data directory: $dataDir (use -PurgeData to delete)."
}

Write-Host "Uninstall complete. You may remove the project folder manually." -ForegroundColor Cyan
