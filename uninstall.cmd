@echo off
if exist "%~dp0PortBridge.exe" (
  start /wait "" "%~dp0PortBridge.exe" --uninstall %*
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\uninstall.ps1" %*
  pause
)
