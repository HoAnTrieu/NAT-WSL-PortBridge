@echo off
if exist "%~dp0PortBridge.exe" (
  start "" "%~dp0PortBridge.exe" --install %*
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install.ps1" %*
)
