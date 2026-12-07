param(
  [string]$ConfigPath,
  [string]$ServerName = 'portbridge'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dataDir = if ($env:PF_DATA_DIR) { $env:PF_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'PortBridge' }
$port = 17654
$cfgPath = Join-Path $dataDir 'config.json'
if (Test-Path $cfgPath) {
  try {
    $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
    if ($cfg.settings.port) { $port = [int]$cfg.settings.port }
  } catch { }
}
if ($env:PF_PORT) {
  try { $port = [int]$env:PF_PORT } catch { }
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
  throw 'Node.js or Bun not found.'
}

$runtime = Find-Runtime
$server = Join-Path $root 'src\mcp\server.cjs'
if (-not (Test-Path $server)) { throw "Missing MCP server: $server" }

if (-not $ConfigPath) {
  $ConfigPath = Join-Path $env:USERPROFILE '.config\opencode\opencode.json'
}
$dir = Split-Path -Parent $ConfigPath
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }

$doc = $null
if (Test-Path $ConfigPath) {
  $raw = Get-Content $ConfigPath -Raw
  if ($raw.Trim()) {
    try { $doc = $raw | ConvertFrom-Json } catch { throw "Cannot parse $ConfigPath : $($_.Exception.Message)" }
  }
}
if (-not $doc) { $doc = [pscustomobject]@{} }
if (-not $doc.mcp) { $doc | Add-Member -NotePropertyName mcp -NotePropertyValue ([pscustomobject]@{}) -Force }
if (-not $doc.mcp.servers) { $doc.mcp | Add-Member -NotePropertyName servers -NotePropertyValue ([pscustomobject]@{}) -Force }

$environment = [ordered]@{ MYCOBOT_PF_URL = "http://127.0.0.1:$port" }
if ($env:PF_DATA_DIR) { $environment['PF_DATA_DIR'] = $env:PF_DATA_DIR }

$entry = [ordered]@{
  type = 'local'
  command = @($runtime, $server)
  environment = $environment
  enabled = $true
}

$doc.mcp.servers | Add-Member -NotePropertyName $ServerName -NotePropertyValue ([pscustomobject]$entry) -Force

$backup = $null
if (Test-Path $ConfigPath) {
  $backup = "$ConfigPath.bak-portbridge-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  Copy-Item $ConfigPath $backup -Force
}
$json = $doc | ConvertTo-Json -Depth 40
[System.IO.File]::WriteAllText($ConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "MCP '$ServerName' registered at $ConfigPath"
if ($backup) { Write-Output "Backup: $backup" }
