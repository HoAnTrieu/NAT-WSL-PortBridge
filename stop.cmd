@echo off
if exist "%~dp0PortBridge.exe" (
  start /wait "" "%~dp0PortBridge.exe" --stop %*
  echo PortBridge stop requested.
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop.ps1" %*
)
