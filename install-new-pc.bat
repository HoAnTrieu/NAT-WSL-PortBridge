@echo off
setlocal EnableExtensions
chcp 65001 >nul
title PortBridge - Kiem tra va cai dat

set "ROOT=%~dp0"
set "EXE=%ROOT%PortBridge.exe"
set "LOG=%ROOT%install-log.txt"
set "CHECKONLY="
set "NOAUTOSTART="
set "AUTOSTART="
set "NOSTART="
set "NOSHORTCUTS="
set "SHOWHELP="
set "ELEVATE_ARGS="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" set "CHECKONLY=1"
if /I "%~1"=="--no-autostart" set "NOAUTOSTART=1"
if /I "%~1"=="--autostart" set "AUTOSTART=1"
if /I "%~1"=="--no-start" set "NOSTART=1"
if /I "%~1"=="--no-shortcuts" set "NOSHORTCUTS=1"
if /I "%~1"=="--help" set "SHOWHELP=1"
if /I "%~1"=="-h" set "SHOWHELP=1"
shift
goto parse_args
:args_done

if defined SHOWHELP (
  echo PortBridge install options:
  echo   --check-only      Chi kiem tra moi truong, khong cai
  echo   --no-autostart    Khong bat khoi dong cung Windows
  echo   --autostart       Bat autostart, khong hoi
  echo   --no-start        Cai nhung khong mo app
  echo   --no-shortcuts    Khong tao shortcut Desktop/Start Menu
  echo   --help            Hien tro giup
  exit /b 0
)

rem Rebuild parsed flags because SHIFT consumes argv before the UAC relaunch.
if defined NOAUTOSTART set "ELEVATE_ARGS=%ELEVATE_ARGS% --no-autostart"
if defined AUTOSTART set "ELEVATE_ARGS=%ELEVATE_ARGS% --autostart"
if defined NOSTART set "ELEVATE_ARGS=%ELEVATE_ARGS% --no-start"
if defined NOSHORTCUTS set "ELEVATE_ARGS=%ELEVATE_ARGS% --no-shortcuts"

echo.
echo ============================================================
echo  PortBridge - kiem tra moi truong va cai dat tren may moi
echo ============================================================
echo  Thu muc: %ROOT%
echo  Log:     %LOG%
echo.

set "ISADMIN_RAW="
for /f "delims=" %%A in ('powershell -NoProfile -ExecutionPolicy Bypass -Command "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"') do set "ISADMIN_RAW=%%A"
if /I "%ISADMIN_RAW%"=="True" (
  set "ISADMIN=1"
) else (
  set "ISADMIN=0"
)

if not defined CHECKONLY if "%ISADMIN%"=="0" (
  echo [UAC] Can quyen Administrator de cai portproxy/firewall va task.
  echo       Dang mo lai voi quyen Admin...
  if defined ELEVATE_ARGS (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%ELEVATE_ARGS%' -WorkingDirectory '%~dp0' -Verb RunAs" >nul 2>&1
  ) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -WorkingDirectory '%~dp0' -Verb RunAs" >nul 2>&1
  )
  if errorlevel 1 (
    echo.
    echo Khong the yeu cau quyen Admin. Hay chuot phai file BAT - Run as administrator.
    pause
  )
  exit /b
)

if not exist "%EXE%" (
  echo [LOI] Khong tim thay PortBridge.exe cung thu muc voi file BAT.
  echo       Hay giai nen ca goi ZIP truoc khi chay.
  pause
  exit /b 1
)

> "%LOG%" echo PortBridge install check - %DATE% %TIME%
>>"%LOG%" echo Root: %ROOT%
>>"%LOG%" echo Admin: %ISADMIN%

echo [1/8] Windows / kien truc
powershell -NoProfile -Command "'Windows ' + [Environment]::OSVersion.Version.ToString() + ' | ' + $env:PROCESSOR_ARCHITECTURE; $v=[Environment]::OSVersion.Version; if ($v.Major -lt 10) { 'CANH BAO: PortBridge can Windows 10/11' } else { 'Windows OK' }" 2>&1
powershell -NoProfile -Command "'Windows ' + [Environment]::OSVersion.Version.ToString() + ' | ' + $env:PROCESSOR_ARCHITECTURE" >>"%LOG%" 2>&1
if /I not "%PROCESSOR_ARCHITECTURE%"=="AMD64" echo CANH BAO: ban EXE la x64, Windows ARM64 se chay qua emulation.

echo.
echo [2/8] Quyen Admin / PowerShell
if "%ISADMIN%"=="1" (echo Admin: YES) else (echo Admin: NO - chi kiem tra, khong cai)
powershell -NoProfile -Command "'PowerShell ' + $PSVersionTable.PSVersion.ToString()" 2>&1
powershell -NoProfile -Command "'PowerShell ' + $PSVersionTable.PSVersion.ToString()" >>"%LOG%" 2>&1

echo.
echo [3/8] WSL2 / Ubuntu [tuy chon, can cho tinh nang WSL]
where.exe wsl.exe >nul 2>&1
if errorlevel 1 goto wsl_missing
wsl.exe --status >nul 2>&1
if errorlevel 1 goto wsl_notready
echo WSL: san sang. Xem distro bang: wsl -l -v
goto wsl_done
:wsl_missing
echo WSL: CHUA CAI
echo   - App van chay duoc cho LAN/Windows/Pi.
echo   - Muon dung WSL: mo PowerShell Admin va chay: wsl --install -d Ubuntu
echo   - Sau do khoi dong lai Windows, dat WSL2: wsl --set-default-version 2
goto wsl_done
:wsl_notready
echo WSL: co wsl.exe nhung chua san sang / chua co distro.
echo   - Chay: wsl --install -d Ubuntu
echo   - Sau reboot: wsl --set-default-version 2
:wsl_done

echo.
echo [4/8] Trinh duyet app [Edge/Chrome]
set "APPBROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "APPBROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined APPBROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "APPBROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined APPBROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "APPBROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined APPBROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "APPBROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if defined APPBROWSER goto browser_found
echo Khong thay Edge/Chrome - se dung browser mac dinh.
goto browser_done
:browser_found
echo Browser app: %APPBROWSER%
:browser_done

echo.
echo [5/8] Dich vu IP Helper / Firewall
powershell -NoProfile -Command "Get-Service iphlpsvc,mpssvc -ErrorAction SilentlyContinue | ForEach-Object { $_.Name + ': ' + $_.Status }" 2>&1
if "%ISADMIN%"=="1" (
  powershell -NoProfile -Command "$s=Get-Service iphlpsvc -ErrorAction SilentlyContinue; if ($s -and $s.Status -ne 'Running') { Set-Service iphlpsvc -StartupType Automatic; Start-Service iphlpsvc; 'Da bat iphlpsvc' }" 2>&1
)

echo.
echo [6/8] Cong 17654
powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 17654 -State Listen -ErrorAction SilentlyContinue; if ($c) { $h=$null; try { $h=Invoke-RestMethod 'http://127.0.0.1:17654/api/health' -TimeoutSec 1 } catch { }; if ($h -and $h.app -eq 'portbridge') { 'PortBridge dang chay tren 17654 (pid ' + $h.pid + ')' } else { 'CANH BAO: co ung dung khac dang dung 17654' } } else { 'Cong 17654 trong' }" 2>&1

echo.
echo [7/8] Quyen ghi du lieu
powershell -NoProfile -Command "$d=Join-Path $env:LOCALAPPDATA 'PortBridge'; New-Item -ItemType Directory -Force -Path $d | Out-Null; $f=Join-Path $d '.write-test'; Set-Content -Path $f -Value 'ok'; if ((Get-Content $f) -eq 'ok') { 'Ghi duoc: ' + $d } else { 'KHONG ghi duoc: ' + $d }; Remove-Item $f -Force -ErrorAction SilentlyContinue" 2>&1

echo.
echo [8/8] Phien ban EXE
echo Runtime: Bun dong goi san trong EXE - khong can Node/npm.
powershell -NoProfile -Command "(Get-Item '%EXE%').VersionInfo.FileVersion" 2>&1
"%EXE%" --version 2>nul

if defined CHECKONLY (
  echo.
  echo ============================================================
  echo  KIEM TRA XONG - che do --check-only, khong cai dat.
  echo  Chay lai BAT khong co tham so de cai va khoi dong.
  echo ============================================================
  exit /b 0
)

if "%ISADMIN%"=="0" (
  echo.
  echo [LOI] Can Admin de cai dat. Hay chuot phai BAT - Run as administrator.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo  Cai dat PortBridge
echo ============================================================
echo  - Copy EXE vao %%LOCALAPPDATA%%\PortBridge
echo  - Tao shortcut Start Menu/Desktop
if defined NOAUTOSTART goto autostart_ready
if defined AUTOSTART goto autostart_ready
echo.
choice /C YN /N /M "Bat PortBridge cung Windows moi lan dang nhap? [Y/N] "
if errorlevel 2 set "NOAUTOSTART=1"
:autostart_ready

set "INSTALL_ARGS=--no-start"
if defined NOAUTOSTART set "INSTALL_ARGS=%INSTALL_ARGS% --no-autostart"
if defined NOSHORTCUTS set "INSTALL_ARGS=%INSTALL_ARGS% --no-shortcuts"

echo.
if defined NOAUTOSTART goto show_autostart_off
echo  Autostart: BAT - app chay nen moi lan dang nhap
goto show_autostart_done
:show_autostart_off
echo  Autostart: TAT - chi chay khi mo shortcut hoac khi can
:show_autostart_done
if defined NOSHORTCUTS echo  Shortcut:  TAT
if not defined NOSHORTCUTS echo  Shortcut:  Start Menu + Desktop
echo.

set "PORTBRIDGE_NO_DIALOG=1"
"%EXE%" --install %INSTALL_ARGS%
if errorlevel 1 (
  echo.
  echo [LOI] Cai dat that bai. Xem log: %LOG%
  pause
  exit /b 1
)

if defined NOSTART goto installed_no_start

start "" "%LOCALAPPDATA%\PortBridge\PortBridge.exe"
if errorlevel 1 start "" "%EXE%"

echo.
echo Doi daemon khoi dong...
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-RestMethod 'http://127.0.0.1:17654/api/health' -TimeoutSec 1; if ($r.ok) { $ok=$true; break } } catch { }; Start-Sleep -Milliseconds 500 }; if ($ok) { Write-Host 'PortBridge OK - http://127.0.0.1:17654/'; exit 0 } else { Write-Host 'Khong ket noi duoc daemon. Xem %LOCALAPPDATA%\PortBridge\app.log'; exit 1 }"
if errorlevel 1 (
  echo.
  echo [CANH BAO] Da cai nhung daemon chua phan hoi.
  echo   - Thu mo lai shortcut PortBridge.
  echo   - Kiem tra log: %LOCALAPPDATA%\PortBridge\app.log
  pause
  exit /b 1
)

:installed_no_start
echo.
echo ============================================================
echo  HOAN TAT
echo ============================================================
echo  UI:      http://127.0.0.1:17654/
echo  Huong dan: %ROOT%HUONG-DAN-SU-DUNG.html
echo  Docs:      %ROOT%docs\
echo  MCP:       UI - Cai dat va MCP - Them vao OpenCode
if defined NOAUTOSTART echo  Autostart: TAT - mo shortcut khi can
if not defined NOAUTOSTART echo  Autostart: BAT - co the tat trong Cai dat
if defined NOSTART echo  App chua chay - mo shortcut PortBridge khi can.
echo  Go cai:    "%LOCALAPPDATA%\PortBridge\PortBridge.exe" --uninstall
echo ============================================================
pause
exit /b 0
