# PortBridge MCP — agent documentation

**English** · [Tiếng Việt](MCP-TOOLS.md)

MCP server in the release: `PortBridge.exe --mcp` (built into the EXE).
Source/dev build: `src/mcp/server.cjs` (Node/Bun).
Transport: **stdio**, JSON-RPC 2.0, one message per line (newline-delimited).
Daemon: `http://127.0.0.1:17654` (default), API requires the `X-PF-Token` header.
The server reads the token from `%LOCALAPPDATA%\PortBridge\token` (or `PF_DATA_DIR/token`).

## 1. OpenCode configuration

OpenCode currently uses `mcp.servers`. EXE build (recommended):

```json
{
  "mcp": {
    "servers": {
      "portbridge": {
        "type": "local",
        "command": [
          "C:\\Users\\HAT\\AppData\\Local\\PortBridge\\PortBridge.exe",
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

If you have not run `--install`, point to the EXE you currently have:

```json
"command": ["C:\\Users\\HAT\\Desktop\\MyCobot\\portforward-APP\\PortBridge.exe", "--mcp"]
```

Source/dev build (Node/Bun):

```json
"command": ["C:\\Users\\HAT\\.bun\\bin\\bun.exe", "C:\\...\\src\\mcp\\server.cjs"]
```

How to add it:

1. UI → **Settings & MCP** → **Add to OpenCode** (automatically backs up the config file and selects the installed/running EXE).
2. Or copy the snippet from the UI/`config/opencode.mcp.example.json`.
3. **Restart OpenCode**.
4. If the daemon is not running, the agent calls the `start_daemon` tool (may show UAC).

## 2. Safety principles for agents

- Call `portbridge_status` before doing anything.
- **Read first, change later**: `scan_environment`, `list_*`, `wsl_services` before creating rules.
- Use `create_port_forward` / `open_firewall_port` with `dryRun: true` to preview, then apply.
- `delete_port_forward` and `close_firewall_rule` **require** `confirm: true`. Ask the user first.
- Do not expose management ports (SSH, Redis, DB) to `0.0.0.0`/the Internet unless the user explicitly asks.
- Prefer `remoteAddress` (for example the WSL subnet) over allowing every source.
- After a change, verify with `probe_port` or the status in `list_port_forwards`.
- The app does not manage the router/NAT; never promise to open a port to the Internet.
- Do not modify ROS 2 configuration on the Pi without permission; only generate files/instructions.

## 3. Tool list (28)

### Status & startup

| Tool | Args | Description |
|---|---|---|
| `portbridge_status` | — | Is the daemon running? Compact snapshot: system, WSL, forwards, firewall, interfaces |
| `start_daemon` | `waitMs?` | Start the daemon (may show UAC); wait up to `waitMs` |
| `open_dashboard` | — | Open the UI in a browser (start the daemon if needed) |
| `scan_environment` | — | Re-scan WSL/portproxy/firewall/interfaces and sync |

### Port forward

| Tool | Main args | Description |
|---|---|---|
| `list_port_forwards` | — | All forwards + live status |
| `create_port_forward` | `listenPort`, `targetPort`, `protocol?`, `targetType?`, `distro?`, `targetAddress?`, `listenAddress?`, `autoSync?`, `firewall?`, `profiles?`, `replaceExternal?`, `dryRun?` | Create a TCP/UDP forward |
| `update_port_forward` | `id` + fields to change, `dryRun?` | Update a forward |
| `delete_port_forward` | `id`, `confirm` | Delete + clean up portproxy/firewall |
| `toggle_port_forward` | `id`, `enabled` | Enable/disable without deleting the config |
| `sync_port_forwards` | — | Re-apply immediately (after the WSL IP changes) |
| `list_portproxy` | — | All netsh rules, with `managed` |
| `adopt_portproxy` | `listenPort`, `connectAddress`, `connectPort`, `listenAddress?`, `name?` | Import a rule outside the app |

### Firewall

| Tool | Main args | Description |
|---|---|---|
| `list_firewall_rules` | — | Actual rules + desired rules |
| `open_firewall_port` | `ports`, `protocol?`, `profiles?`, `remoteAddress?`, `name?`, `dryRun?` | Create an inbound allow rule |
| `update_firewall_rule` | `id` + fields, `dryRun?` | Update a manual rule |
| `close_firewall_rule` | `id`, `confirm` | Delete a manual rule |

### WSL

| Tool | Args | Description |
|---|---|---|
| `list_wsl_distros` | — | Distros, status, shared IP |
| `wsl_services` | `distro?` | Scan listening TCP/UDP with `ss`/`netstat` |
| `start_wsl_distro` | `distro` | Start a distro |
| `get_wsl_host_address` | `distro?` | Windows gateway/nameserver IP as seen from WSL |

### Windows & LAN

| Tool | Args | Description |
|---|---|---|
| `list_windows_listeners` | `port?`, `query?`, `limit?` | TCP listeners + process |
| `scan_lan` | `ip?`, `prefix?`, `ports?` | Scan /24, identify Pi/MyCobot/ROS (≤45s) |
| `save_device` | `ip`, `label?`, `kind?`, `ports?`, `banner?`, `setPi?` | Save a device / set the Pi |
| `probe_port` | `port`, `host?`, `timeout?` | TCP probe + SSH banner |

### Integration & diagnostics

| Tool | Args | Description |
|---|---|---|
| `generate_ros2_config` | `piIp`, `windowsIp?`, `domainId?`, `middleware?` | Generate ROS 2 XML/scripts, write files |
| `get_logs` | `limit?`, `level?`, `q?` | Daemon logs |
| `get_settings` | — | Settings + paths + integration/MCP |
| `update_settings` | `autoSync?`, `autoStartWsl?`, `openBrowser?`, `defaultFirewall?`, `syncIntervalSec?`, `defaultProfiles?` | Change safe settings |

## 4. Tool call examples

### Check the environment

```json
{ "name": "portbridge_status", "arguments": {} }
```

Result (abridged):

```json
{
  "running": true,
  "health": { "app": "portbridge", "elevated": true, "port": 17654 },
  "state": {
    "wsl": { "ip": "172.23.125.146", "distro": "Ubuntu-22.04" },
    "forwards": [ ... ],
    "firewall": { "managed": [ ... ], "desired": [ ... ] }
  }
}
```

### Expose a WSL web app to the LAN (dry-run, then apply)

```json
{
  "name": "create_port_forward",
  "arguments": {
    "name": "Web dev",
    "protocol": "tcp",
    "listenPort": 3000,
    "targetType": "wsl",
    "targetPort": 3000,
    "autoSync": true,
    "firewall": true,
    "profiles": ["Private", "Domain"],
    "dryRun": true
  }
}
```

After the user agrees, call again without `dryRun`.

### WSL → Windows (firewall limited to the subnet)

```json
{
  "name": "open_firewall_port",
  "arguments": {
    "name": "WSL to Windows API",
    "ports": "8000",
    "protocol": "tcp",
    "profiles": ["Domain", "Private", "Public"],
    "remoteAddress": "172.23.112.0/20"
  }
}
```

### SSH into WSL

```json
{
  "name": "create_port_forward",
  "arguments": {
    "name": "SSH WSL",
    "protocol": "tcp",
    "listenPort": 2222,
    "targetType": "wsl",
    "targetPort": 22,
    "firewall": true
  }
}
```

### Find the Raspberry Pi

```json
{ "name": "scan_lan", "arguments": {} }
```

Then:

```json
{
  "name": "save_device",
  "arguments": { "ip": "192.168.1.50", "label": "MyCobot Pi", "kind": "pi", "setPi": true }
}
```

### Generate ROS 2 configuration

```json
{
  "name": "generate_ros2_config",
  "arguments": {
    "piIp": "192.168.1.50",
    "windowsIp": "192.168.1.10",
    "domainId": 42,
    "middleware": "fastdds"
  }
}
```

### Delete a forward (requires confirmation)

```json
{ "name": "delete_port_forward", "arguments": { "id": "pf_ab12cd34ef", "confirm": false } }
```

First result:

```json
{
  "requiresConfirmation": true,
  "message": "Call again with confirm:true after the user approves.",
  "forward": { "id": "pf_ab12cd34ef", "name": "Web dev" }
}
```

After the user agrees:

```json
{ "name": "delete_port_forward", "arguments": { "id": "pf_ab12cd34ef", "confirm": true } }
```

## 5. Sample diagnostic flows

### “The phone cannot reach the web app in WSL”

1. `portbridge_status` → is the daemon running? elevated?
2. `list_port_forwards` → does the forward exist, is the status `active`?
3. If `needs-admin` → ask the user to relaunch as Admin.
4. If `waiting` → `list_wsl_distros`, `start_wsl_distro`, then `sync_port_forwards`.
5. `wsl_services` → is the service listening on `0.0.0.0:3000`?
6. `list_firewall_rules` → does the rule have the right port/profile?
7. `probe_port` host `127.0.0.1`, port 3000 → if open, check the LAN IP/firewall profile.
8. `get_logs` level `error`.

### “WSL cannot call a Windows service”

1. `get_wsl_host_address` → gateway.
2. `list_windows_listeners` → is the port listening on `0.0.0.0`/the WSL adapter?
3. `open_firewall_port` with `remoteAddress` = WSL subnet and sufficient profiles.
4. `probe_port` from Windows only checks loopback; ask the user to `curl` inside WSL.

### “The WSL IP changed and the forward died”

1. `sync_port_forwards`.
2. `list_port_forwards` to see the new target.
3. If it is still wrong: `update_settings { autoSync: true }`; check that the app is running/in the background.

## 6. Common errors

| Returned error | Fix |
|---|---|
| `PortBridge daemon is not running...` | `start_daemon` or run `PortBridge.exe`; accept UAC |
| `Missing PortBridge token...` | Open the app once; check `PF_DATA_DIR`/`%LOCALAPPDATA%\PortBridge\token` |
| `Cần quyền Administrator...` | Run the app elevated (UI banner) |
| `409 external-conflict` | Another netsh rule is using the port; ask the user, use `replaceExternal:true` or `adopt_portproxy` |
| `UDP relay chưa bind...` | The UDP port is taken; change the port; check logs |
| `HTTP 401` | Stale token/different data dir; restart MCP/the app |
| `fetch failed` | The daemon is off or on another port; check `MYCOBOT_PF_URL` |

## 7. Environment variables

| Variable | Meaning |
|---|---|
| `MYCOBOT_PF_URL` | Daemon URL (default `http://127.0.0.1:17654`) |
| `PF_TOKEN` | Token override (not recommended) |
| `PF_DATA_DIR` | Alternative data dir (demo/test) |
| `PF_PORT` | Alternative daemon port |

## 8. Prompt suggestions for OpenCode

- “Use PortBridge to check whether the app has Admin rights, scan WSL and tell me the current IP.”
- “Expose TCP 3000 in WSL to the LAN; dry-run first, then apply after I agree.”
- “WSL cannot call the Windows API on port 8000. Find the cause with MCP and suggest the minimal firewall rule.”
- “Scan the LAN for the Pi, save the device, and open a TCP 9000 forward to the Pi.”
- “Generate a ROS 2 Fast DDS config for the Pi at 192.168.1.50 and explain why multicast cannot cross WSL2.”
