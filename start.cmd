@echo off
if exist "%~dp0PortBridge.exe" (
  start "" "%~dp0PortBridge.exe" %*
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1" %*
)
