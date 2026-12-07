# PortBridge user guide

**English** · [Tiếng Việt](HUONG-DAN.md)

This guide goes from concepts → UI operations → real scenarios → troubleshooting. PortBridge is reusable for any Windows/WSL/LAN project, not just MyCobot.

## 1. Concepts

| Concept | Meaning |
|---|---|
| **Listen (Windows)** | Address/port on Windows that other devices connect to, for example `0.0.0.0:3000`. |
| **Target** | Where traffic is forwarded: WSL IP + port, or a static IP (Pi, another machine). |
| **TCP forward** | Uses `netsh interface portproxy`. The rule lives independently of the app. |
| **UDP relay** | The app holds UDP sockets and forwards traffic. Only works while the app is open. |
| **Auto IP** | Fetches the current WSL IP every cycle and updates portproxy. |
| **App rule** | A firewall rule whose name starts with `PortBridge - `. The app never touches other rules. |
| **WSL → Windows** | The reverse direction: WSL calls a Windows service through the gateway IP; an inbound firewall rule limited to the subnet is required. |

### Important facts about WSL2 on Windows 10

- WSL2 sits behind Windows NAT. `localhost` on Windows can usually reach WSL services, but **other LAN devices cannot** without portproxy.
- Windows 10 does **not** have mirrored networking. All distros share one WSL IP (for example `172.23.125.146`), and that IP can change after WSL/Windows restarts.
- The Windows firewall applies per **network profile** (Domain/Private/Public). If the network is Public but the rule only opens Private, connections are blocked even when the forward is correct.

## 2. Opening the app

- Release build: run **`PortBridge.exe`** (one file, no source/Node/Bun needed). Windows asks for UAC the first time.
- After installation: Start Menu/Desktop → **PortBridge**.
- Install shortcuts + autostart: `PortBridge.exe --install` (see `docs/EXE-en.md`).
- The app requests UAC because portproxy/firewall need Administrator. If the daemon is already running in the background, running the EXE only reopens the UI and does not ask for UAC.
- UI: `http://127.0.0.1:17654/` (you can install it as a PWA via the Edge/Chrome “Install” button).
- The daemon binds loopback only; the API is never exposed to the LAN.

If the pill says **Not Admin**:

1. Click **Relaunch as Admin** (yellow banner or Settings → Danger zone).
2. Click **Yes** at UAC.
3. The page reconnects automatically after a few seconds.

## 3. Pages

### Overview

- Stat cards: number of active forwards, WSL running, firewall rules, saved Pi/devices.
- **Your forwards**: the 5 most recent rules, status, quick toggle.
- **WSL**: distro, IP, start/scan buttons.
- **Devices & Pi**: saved devices or LAN scan results.
- **Recent activity**: latest logs.
- The **Sync now** button re-applies all rules; **Scan machine & LAN** refreshes system data.

### Port forwarding

- Search/filter by TCP/UDP/needs attention.
- Each row shows: protocol, name, listen → target, status, switch, check/edit/delete buttons.
- **Portproxy outside the app**: netsh rules created by other tools. Click **Import into app** to manage them, or delete (with confirmation).
- The bottom of the page explains TCP/UDP/Auto IP.

Statuses:

| Status | Meaning |
|---|---|
| **Active** | Portproxy/relay applied, target valid. |
| **Waiting for WSL** | No distro running or IP not available yet. Start WSL or enable “Auto-start WSL”. |
| **Needs Admin** | Not running elevated; the rule has not been applied. |
| **Starting** | UDP relay is binding. |
| **Error** | Port in use, netsh/firewall refused, wrong target... see Logs. |
| **Off** | Forward disabled; portproxy cleaned up. |

### Firewall

- Shows only rules managed by PortBridge.
- Forward rules are created/removed automatically according to the firewall checkbox.
- Manual rules support: single port, range `7400-7500`, list `80,443,8000-8010`, protocol, profile, `RemoteAddress`.
- **Orphan rules**: rules still present on Windows but no longer in the config; they can be deleted.

### Discovery

**WSL & services**

- Distro list + status + shared IP.
- **Start/Stop** a distro (does not auto-start by default, to save RAM).
- **Scan services**: runs `ss -H -tuln` inside the distro, shows listening TCP/UDP; the **Create forward** button pre-fills the port.
- **WSL → Windows**: shows the gateway/nameserver IP that WSL uses to reach Windows. The **Grant WSL → Windows** button opens a firewall form with `RemoteAddress` = WSL subnet.

**LAN scan**

- Select a network card (Ethernet/WiFi/hotspot; virtual cards can also be selected).
- Scans /24 around the card IP (up to ~45 seconds), common ports + additional ports.
- Results: IP, kind (Pi/MyCobot/ROS/SSH/Linux), open ports, SSH banner.
- **Save** a device, **Set as Pi** to pre-fill the recipes.

**Windows & ports**

- Windows/WSL adapter/subnet addresses.
- List of TCP listeners on Windows with process/PID.
- Security recommendations for the WSL → Windows direction.

### Recipes

- **Quick recipes**: SSH, web 3000, Vite 5173, Jupyter, PostgreSQL, VNC, rosbridge, MyCobot 9000. Click to open a pre-filled form.
- **Two connection directions**: explains LAN → WSL, WSL → Windows, Windows/WSL → Pi, Internet.
- **ROS 2 / MyCobot**: generates Fast DDS/CycloneDDS XML, environment scripts, discovery server/rosbridge. Files are written to `%LOCALAPPDATA%\PortBridge\ros2`.
- Button to test Pi:9090 and open UDP DDS.

### Logs

- Filter by level/search.
- Logs are stored at `%LOCALAPPDATA%\PortBridge\app.log` (rotates at 2 MB).
- Button to copy the file path for diagnostics.

### Settings & MCP

- Toggle **Auto sync**, **Auto-start WSL**, **Open browser**, **Default firewall**, sync interval and default profiles.
- **Start with Windows**: create/remove the `PortBridge` task (Task Scheduler, highest privileges).
- **MCP for agents**: JSON snippet, copy/download, add-to-OpenCode button (automatic backup), server/runtime/config paths.
- **Location & version**, **Danger zone**: relaunch as Admin, stop the app, copy logs.

## 4. Detailed scenarios

### 4.1. Expose a WSL web dev server to a phone/Pi

Assume the app runs in WSL at `http://localhost:3000`.

1. Windows can open `http://localhost:3000` (WSL localhost forwarding).
2. PortBridge → **Open port**:
   - Name: `Web dev`
   - Protocol: TCP
   - Listen: `3000` (or `3001` if Windows already uses 3000)
   - Target: `3000`
   - Type: WSL
   - Enable **Auto-update WSL IP** and **Firewall**.
3. The phone/Pi opens `http://<IP-LAN-Windows>:3000`.
4. If it does not work:
   - Check the Admin pill.
   - Check the firewall profile (is the network Private/Public?).
   - Click **Check** on the forward.
   - Make sure the app in WSL binds `0.0.0.0`, not only `127.0.0.1`.

### 4.2. SSH into WSL from another machine

- TCP forward `2222 → 22`, WSL, firewall enabled.
- From another machine: `ssh -p 2222 <user>@<IP-Windows>`.
- If SSH in WSL binds only `127.0.0.1`, change `/etc/ssh/sshd_config` to `ListenAddress 0.0.0.0` and restart ssh.

### 4.3. WSL calls a Windows service

WSL does not use `localhost` to reach Windows (unless mirrored networking is enabled). Use the gateway IP:

1. **Discovery → WSL & services** → look at `Windows host` (for example `172.23.112.1`).
2. In WSL: `curl http://172.23.112.1:8000`.
3. If blocked, create a firewall rule:
   - **Firewall → Firewall rule**.
   - Port `8000`, TCP.
   - Profile: select `Domain`, `Private` and `Public` (the WSL subnet may be classified as Public).
   - Source: **WSL subnet only** (for example `172.23.112.0/20`).
4. The Windows service must listen on `0.0.0.0` or the WSL adapter IP, not only `127.0.0.1`.

### 4.4. Pi / MyCobot

- **Discovery → Scan LAN** → select the LAN/hotspot card → scan.
- The Pi usually has port 22; MyCobot sockets usually use 9000; ROS 2 uses 7400/11811/9090.
- Click **Set as Pi**.
- Create a forward of type **Static IP** if you want indirect access through Windows:
  - TCP `9000 → <IP-Pi>:9000`.
- With 2GB RAM: run only ROS 2 nodes/rosbridge headless on the Pi; do not install a heavy UI. PortBridge runs on Windows.

### 4.5. ROS 2 / rosbridge

See [ROS2-WSL-PI-en.md](ROS2-WSL-PI-en.md). Summary:

- Most stable: the Pi runs `rosbridge_server` on port 9090; clients connect to `ws://<pi>:9090`.
- If DDS is required: discovery server 11811 + initial peers on both sides; open UDP on the Pi and Windows.
- Plain TCP forwarding does not solve DDS multicast/NAT.

### 4.6. Import an old portproxy rule

For example, the machine already has:

```
0.0.0.0  8080  ->  172.29.34.57  8080
```

1. **Port forwarding** → **Portproxy outside the app**.
2. Click **Import into app** → the app creates a forward of type Static IP.
3. To follow the current WSL IP instead, edit the forward: change the type to **WSL** and enable Auto IP.
4. The app will not delete external rules unless you click delete/import.

### 4.7. Use an agent through MCP

In OpenCode, after adding MCP:

- “Check whether PortBridge is running, scan WSL and list the forwards.”
- “Open TCP 3000 → WSL 3000, enable firewall and verify it for me.”
- “WSL cannot call the Windows API on port 8000; find the cause and open a firewall rule limited to the WSL subnet.”
- “Scan the LAN for a Raspberry Pi and save the device.”
- “Generate a ROS 2 Fast DDS config for the Pi at 192.168.1.50.”

The agent asks for confirmation before delete/close operations. See [MCP-TOOLS-en.md](MCP-TOOLS-en.md).

## 5. Automation

- **Sync interval**: default 8 seconds; adjustable from 5–120 seconds.
- **Auto IP**: WSL forwards update automatically when the IP changes. If disabled, the target is pinned to the current IP (useful when you want a fixed address).
- **Auto-start WSL**: if no distro is running, the app starts the distro referenced by the forward. Off by default because of 2GB machines.
- **Start with Windows**: a hidden task with highest privileges. If you move the app folder, re-register it (Settings → toggle the task, or run `PortBridge.exe --install`).
- **PortBridge does not open the router automatically**. For Internet access: Tailscale/ZeroTier/reverse proxy.

## 6. Backup and cleanup

- **Download config**: Settings → Location & version → Download config (JSON).
- Data: `%LOCALAPPDATA%\PortBridge\config.json`, `token`, `app.log`, `ros2\`.
- Uninstall: `PortBridge.exe --uninstall` (keeps data) or `PortBridge.exe --uninstall --purge`; wrapper `uninstall.cmd`.
- Uninstalling removes the task, shortcuts, firewall rules with the `PortBridge - ` prefix and portproxy entries for forwards in the config.

## 7. Troubleshooting

| Symptom | Common cause | Fix |
|---|---|---|
| Forward “Needs Admin” | Daemon not elevated | Relaunch as Admin (UAC) |
| Forward “Waiting for WSL” | No distro running / IP unavailable | Start WSL; enable Auto-start; scan again |
| Portproxy error “The specified port already exists” | Port already used by another rule | Import/delete the external rule or change the port |
| LAN cannot connect although the forward is Active | Firewall profile / app binds loopback | Check the rule profile; bind `0.0.0.0` |
| WSL → Windows blocked | Rule missing Public or wrong RemoteAddress | Create a WSL-subnet rule, select all 3 profiles |
| `netsh` error “The service cannot be started” | `iphlpsvc`/`IP Helper` disabled | `Set-Service iphlpsvc -StartupType Automatic; Start-Service iphlpsvc` |
| UDP does not respond | Relay only runs while the app is open; unsolicited packets are blocked by NAT | Keep the app running; use TCP/rosbridge when possible |
| UI opens but API returns 401 | Stale token after changing the data dir | Close the tab and reopen from the shortcut; check `%LOCALAPPDATA%\PortBridge\token` |
| Port 17654 is taken | Another app uses the port | Set `PF_PORT=xxxxx` in config/launch, or close the other app |
| MCP reports the daemon is not running | App not started / UAC declined | Call the `start_daemon` tool, accept UAC, or run `PortBridge.exe` |
| MCP does not see new tools | OpenCode did not reload the config | Restart OpenCode |
| Autostart task does not run | Folder moved / task deleted | Run `PortBridge.exe --install` again |
| SmartScreen blocks the EXE | EXE is unsigned | More info → Run anyway; add an AV exception |
| EXE does not open the UI | UAC cancelled / daemon stopped | Run again, click Yes; check `--stop`/`--help` |
| WSL IP changed, forward died | Auto IP disabled / app not running | Enable Auto IP; enable the task; click Sync |

### Quick command checks

```powershell
# Current portproxy
netsh interface portproxy show all

# App firewall rules
Get-NetFirewallRule -DisplayName 'PortBridge - *' |
  Select DisplayName,Enabled,Direction,Action,Profile

# IP Helper service
Get-Service iphlpsvc

# Windows listeners
Get-NetTCPConnection -State Listen | Where LocalPort -in 2222,3000,8080 |
  Select LocalAddress,LocalPort,OwningProcess

# WSL IP
wsl -d Ubuntu-22.04 -- hostname -I
```

## 8. Known limitations

- Portproxy is TCP only. UDP relay depends on the app and does not handle unsolicited packets.
- WSL2 NAT: DDS multicast and some P2P protocols need unicast/VPN configuration.
- Windows 10 does not support mirrored networking.
- It does not manage the router/public NAT.
- It does not modify the firewall inside the Pi; use `ufw`/`iptables` on the Pi.
- The app does not run on the Pi; it runs on Windows only.
