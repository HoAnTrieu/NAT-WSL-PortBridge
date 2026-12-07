# PortBridge — Windows ↔ WSL ↔ LAN

**English** · [Tiếng Việt](README.md)

[![Windows](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D4?logo=windows)](https://www.microsoft.com/windows)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> A lightweight bridge for **Windows, WSL2 and your LAN** — manage port forwarding, firewall rules and devices from a local UI, with a built-in MCP server for AI coding agents.

<p align="center">
  <img src="docs/screenshots/overview.png" alt="PortBridge overview" width="800">
</p>

<p align="center"><a href="docs/screenshots/ports.png">Port forwarding</a> · <a href="docs/screenshots/info.png">System information</a> · <a href="HUONG-DAN-SU-DUNG.en.html">Illustrated guide</a></p>

**PortBridge** is a lightweight desktop app (local web UI) for managing **port forwarding**, **firewall** rules and **device discovery** between Windows, WSL2 and the LAN. The app works for **any project**, not just ROS 2 or MyCobot — ROS 2 / MyCobot is only one group of built-in recipes.

Runs on Windows 10 without mirrored networking. Multiple WSL distros still share one IP; PortBridge detects it automatically and updates the portproxy again whenever the IP changes after a reboot.

> **This repository distributes source code, not a prebuilt EXE/ZIP.** Run from source with Node.js 18+ (or Bun); no dependencies need to be installed. You can also build a self-contained EXE with Bun using the [build guide](docs/EXE-en.md). Illustrated user guide: [`HUONG-DAN-SU-DUNG.en.html`](HUONG-DAN-SU-DUNG.en.html).

```
LAN device ──▶ Windows :2222 ──portproxy──▶ WSL :22
                    │
                    └── firewall inbound (Private/Domain) ──▶ open the right port
```

## Highlights

- **Automatic**: scans WSL distros/IP, existing portproxy rules, Windows listeners and LAN devices; patches portproxy every 5–120 seconds.
- **TCP + UDP**: TCP uses `netsh interface portproxy` (survives independently of the app); UDP uses a built-in relay (only while the app runs).
- **Controlled firewall**: rules created by the app are prefixed `PortBridge - ` and support profiles and `RemoteAddress` (for example the WSL subnet only).
- **Bidirectional**: LAN → WSL, WSL → Windows (firewall limited to the subnet), Windows/WSL → Pi.
- **Import existing rules**: existing portproxy entries (for example `0.0.0.0:8080 → 172.29.x.x:8080`) can be “imported into the app” for management.
- **MCP server**: 28 tools for OpenCode/Claude/Cursor: scan the environment, open/close ports, firewall, WSL, LAN scan, generate ROS 2 config, view logs.
- **Start with Windows**: Task Scheduler runs hidden with highest privileges; can be toggled in the UI.
- **Polished, offline UI**: dark/light, installable as a PWA, no CDN, no external network dependency.

## Requirements

- **Running the EXE:** Windows 10/11 (tested on Windows 10 19044) + Administrator rights for portproxy/firewall. **No Node/Bun required.**
- WSL2 + at least one distro (if using WSL features).
- **Building from source:** Bun (verified with Bun 1.4.2). No `npm install` needed — the app only uses standard libraries.

## Run the EXE

This repository does not include a prebuilt binary. If you already have an EXE from a release, run it as shown below; otherwise, use the source or build it yourself using [Rebuild the EXE](#rebuild-the-exe).

`PortBridge.exe` (~82 MB) is **one self-contained file**: UI, icon, daemon, MCP server. You can copy the EXE to the Desktop or another drive; the project folder is not needed.

On a **new Windows machine**, run `install-new-pc.bat` (included in the ZIP): it checks Windows/PowerShell/WSL/Edge/IP Helper/ports, requests UAC, asks whether to enable autostart, installs shortcuts and then opens the app.

```powershell
.\install-new-pc.bat --check-only     # check only
.\install-new-pc.bat --no-autostart   # only run when the shortcut is opened
.\install-new-pc.bat --no-start       # install but do not open the app
```

If you choose **no autostart**, the app only runs when you open the shortcut/EXE; every cold boot will need UAC. You can turn it back on or off at any time in **Settings & MCP → Start with Windows**.

```powershell
# 1) Run directly
.\PortBridge.exe
# → UAC → daemon (Admin) → app window Edge/Chrome (no address bar)
#   or the default browser if Edge/Chrome is unavailable. URL: http://127.0.0.1:17654/

# 2) Install Start Menu/Desktop shortcuts + start with Windows
.\PortBridge.exe --install
# The EXE is copied to %LOCALAPPDATA%\PortBridge\PortBridge.exe so shortcuts stay stable.

# 3) Stop / uninstall
.\PortBridge.exe --stop
.\PortBridge.exe --uninstall            # keep data
.\PortBridge.exe --uninstall --purge    # delete data too
```

The EXE does not need `install.cmd`/Node. The `.cmd` files remain for convenience:

| Command | Purpose |
|---|---|
| `PortBridge.exe` | Open the app; if it is not running, request UAC and start the daemon |
| `PortBridge.exe --install` | Copy the EXE to AppData, create shortcuts + the `PortBridge` task, and run |
| `PortBridge.exe --install --no-autostart` | Do not create the task (and remove an existing one) |
| `PortBridge.exe --install --no-shortcuts` | Do not create shortcuts |
| `PortBridge.exe --install --no-start` | Install only, do not run now |
| `PortBridge.exe --stop` | Stop the daemon |
| `PortBridge.exe --uninstall [--purge]` | Remove task/shortcuts/firewall/portproxy; `--purge` deletes data |
| `PortBridge.exe --mcp` | MCP stdio server for agents |
| `PortBridge.exe --port 17655` | Run on another port |
| `PortBridge.exe --data-dir <path>` | Use another data directory |
| `PortBridge.exe --no-browser` | Do not open a browser |
| `PortBridge.exe --dry-run --no-elevate` | UI demo, no netsh/firewall changes |
| `PortBridge.exe --help` / `--version` | Help / version |

> Windows SmartScreen/antivirus may warn because the EXE is unsigned. Choose **More info → Run anyway**, or add an exception. This is a local app; it does not send data out.
>
> The UI opens in an Edge/Chrome app window (`--app`, no address bar). To use the default browser instead, set `PORTBRIDGE_BROWSER=default`.
>
> **Closing the UI window does not stop the daemon** — port forwarding/relay keeps running in the background. Shut it down with the power button in the sidebar, **Settings → Danger zone → Stop application**, `stop.cmd`, or `PortBridge.exe --stop`. If autostart is enabled, the app starts again at the next sign-in.

Run demo mode from source:

```powershell
node tests\run-dry.cjs
# open http://127.0.0.1:17655/
```

Run from source (dev, no packaging):

```powershell
.\start.cmd          # uses PortBridge.exe if present, otherwise PowerShell
.\stop.cmd
```

## First use

1. **Overview** → check that the `Admin` pill is green. If not, click `Relaunch as Admin`.
2. **Port forwarding** → `+ Open port`:
   - Web dev example: TCP, listen `3000`, target `3000`, type `WSL`, enable firewall.
   - SSH example: listen `2222`, target `22`.
   - Pi/MyCobot example: type `Static IP`, enter the Pi IP (you can get it from **Discovery → Scan LAN**).
3. Click `Check` on the forward to probe the port; confirm the status is `Active`.
4. **Discovery** → scan services in WSL or scan the LAN to save the Pi.
5. **Settings & MCP** → `Add to OpenCode` so agents can use the tools.

## Common scenarios

| Need | Configuration |
|---|---|
| Phone on the LAN opens a WSL web app | TCP 3000 → 3000 (WSL), firewall enabled |
| SSH into WSL | TCP 2222 → 22 (WSL) |
| Jupyter / VNC | TCP 8888/5900 → same port |
| PostgreSQL/MySQL/Redis | TCP 5432/3306/6379 → same port |
| WSL calls an API on Windows | Firewall rule TCP, `RemoteAddress` = WSL subnet, Public/Private profiles |
| Pi/MyCobot socket 9000 | TCP 9000 → Pi IP :9000 (Static IP type) |
| rosbridge / web dashboard | Pi runs rosbridge on 9090; Windows/WSL connects directly to `ws://pi:9090` |
| Existing netsh rule | **Portproxy outside the app** → `Import into app` |

## How it works

- **TCP**: creates the rule `netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=<listen> connectaddress=<target> connectport=<target>`. The daemon periodically reads the WSL IP via `ip addr`/`hostname -I`, compares it and updates the target. The rule keeps working if the app is closed (as long as the WSL IP does not change).
- **UDP**: Windows has no UDP portproxy. The app opens UDP relay sockets inside the daemon process; each client gets an upstream socket. The relay only lives while the app runs and suits client-initiated flows.
- **Firewall**: only manages rules with the `PortBridge - ` prefix; other system rules are left alone. `RemoteAddress` can be limited to the WSL subnet.
- **Sync**: every cycle (default 8s) reads distros, WSL IP, portproxy and firewall; applies changes; publishes state to the UI over SSE.
- **Security**: the daemon binds `127.0.0.1` only, every API requires an internal token; the UI checks Host/Origin; the token is stored at `%LOCALAPPDATA%\PortBridge\token`.

Details: [docs/KIEN-TRUC-en.md](docs/KIEN-TRUC-en.md).

## MCP for agents

The EXE has a built-in MCP server; agents invoke the EXE itself with `--mcp`:

```json
{
  "mcp": {
    "servers": {
      "portbridge": {
        "type": "local",
        "command": [
           "C:\\Path\\To\\PortBridge.exe",
          "--mcp"
        ],
        "environment": {
          "MYCOBOT_PF_URL": "http://127.0.0.1:17654"
        },
        "enabled": true
      }
    }
  }
}
```

If you already ran `--install`, use the stable path:

```
%LOCALAPPDATA%\PortBridge\PortBridge.exe
```

- UI: **Settings & MCP → Add to OpenCode** (backs up `opencode.json` automatically, picks the running/installed EXE).
- Or copy the snippet from the UI.
- Restart OpenCode after adding it.
- Running from source: `command` can be `["bun.exe","...\\src\\mcp\\server.cjs"]`; see [docs/MCP-TOOLS-en.md](docs/MCP-TOOLS-en.md).

Agents can call: `portbridge_status`, `scan_environment`, `create_port_forward`, `open_firewall_port`, `scan_lan`, `wsl_services`, `generate_ros2_config`, `get_logs`... Full list: [docs/MCP-TOOLS-en.md](docs/MCP-TOOLS-en.md).

## ROS 2 / MyCobot

Windows 10 WSL2 uses NAT: multicast DDS does not cross the LAN. TCP port forwarding **is not enough** for DDS. The app provides config generators and guidance:

- Recommended: **rosbridge TCP 9090** or **Tailscale/ZeroTier**.
- Fast DDS: discovery server UDP 11811 + unicast initial peers on both sides.
- CycloneDDS: `AllowMulticast=false` + `<Peers>`.
- Pi 2GB: run node/rosbridge headless only; do not install a heavy UI.

Read carefully: [docs/ROS2-WSL-PI-en.md](docs/ROS2-WSL-PI-en.md).

## Security

- Do not expose passwordless SSH/Redis/DB to the Internet.
- Prefer binding `127.0.0.1` when LAN access is not needed.
- Use `RemoteAddress` for WSL → Windows instead of allowing every source.
- The app does **not** open router/NAT; for Internet access use Tailscale or an authenticated reverse proxy.
- App firewall rules can be fully removed with `PortBridge.exe --uninstall`.

## Project structure

```
portforward-APP/
├─ PortBridge.exe     # ★ single-file release (UI + daemon + MCP + icon)
├─ src/main.cjs       # entry: UAC, install/uninstall/stop/mcp/daemon
├─ src/daemon/        # HTTP API + sync + netsh/firewall/WSL/scanner/ROS2
├─ src/mcp/           # MCP stdio server (28 tools)
├─ src/ui/            # Interface (HTML/CSS/JS + PWA)
├─ scripts/           # build-exe, embed-ui, start/stop/install/uninstall, icon
├─ tests/             # smoke + MCP test + dry-run demo
├─ docs/              # guides, MCP, ROS2, architecture, EXE
├─ config/            # OpenCode config examples
└─ start.cmd / stop.cmd / install.cmd / uninstall.cmd
```

## Rebuild the EXE

After changing UI/daemon/MCP:

```powershell
bun scripts\build-exe.cjs
# or
npm run build:exe
```

The script will:
1. Generate `src/daemon/embedded-ui.cjs` (embed the UI into the bundle).
2. `bun build --compile` → `PortBridge.exe`.
3. Embed the icon, metadata, hide the console; no Node/Bun needed at runtime.

Note: `PortBridge.exe` is a build artifact; UI changes in `src/ui` only take effect after a rebuild. For dev use `node tests\run-dry.cjs`.

## Testing

```powershell
# API/logic (dry-run, spawns its own daemon)
node tests\smoke.cjs

# MCP from source
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# MCP from the EXE (daemon must be running)
$env:MCP_EXE="C:\...\PortBridge.exe"
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"
```

## Uninstall

```powershell
.\PortBridge.exe --uninstall            # keep %LOCALAPPDATA%\PortBridge
.\PortBridge.exe --uninstall --purge    # delete data too
# or
.\uninstall.cmd
```

After uninstalling, if you previously added MCP, remove the `mcp.servers.portbridge` key from `opencode.json` (the app does not edit agent configs during uninstall).

## Documentation

- [User guide (HTML, illustrated)](HUONG-DAN-SU-DUNG.en.html)
- [EXE — installation & operation](docs/EXE-en.md)
- [Detailed user guide](docs/HUONG-DAN-en.md)
- [MCP tools for agents](docs/MCP-TOOLS-en.md)
- [ROS 2, MyCobot and WSL2 NAT](docs/ROS2-WSL-PI-en.md)
- [Architecture & API](docs/KIEN-TRUC-en.md)
- [AGENTS.en.md](AGENTS.en.md) — rules for agents working in this repo
- [llms.en.txt](llms.en.txt) — short index for LLMs

## License

MIT. See [LICENSE](LICENSE).
