# AGENTS.md — PortBridge

**English** · [Tiếng Việt](AGENTS.md)

PortBridge is a Windows app that manages port forwarding, firewall and WSL ↔ LAN connectivity. This file contains contributor guidance for the PortBridge repository.

## What to read first

1. `README.md` — overview, installation, features.
2. `docs/EXE.md` — single-file EXE, UAC, install/uninstall, MCP.
3. `docs/KIEN-TRUC.md` — architecture, API, data, EXE packaging.
4. `docs/MCP-TOOLS.md` — 28 tools and safe workflows.
5. `docs/HUONG-DAN.md` — UI operations and troubleshooting.
6. `docs/ROS2-WSL-PI.md` — WSL2 NAT limitations for ROS 2.

## Rules when using the `portbridge` MCP

- Start with `portbridge_status`; if the daemon is off, call `start_daemon` (the user must accept UAC).
- Read first: `scan_environment`, `list_port_forwards`, `list_firewall_rules`, `wsl_services`, `list_windows_listeners`.
- Changes should use `dryRun: true` first.
- `delete_port_forward`/`close_firewall_rule` require `confirm: true`; **always ask the user** before deleting.
- Do not expose management ports to `0.0.0.0`/the Internet unless explicitly requested.
- Prefer `remoteAddress` = WSL subnet for WSL → Windows rules.
- Verify after changes with `probe_port` or the forward status.
- Do not promise to open NAT/router; the app does not do that.
- Do not modify firewall/ufw on a destination device through the app; only suggest commands.

## Code conventions

- Node.js 18+ or Bun; **do not add dependencies** unless truly necessary. Currently only built-ins are used.
- CommonJS (`require`) for compatibility with both runtimes.
- Windows: prefer `spawn` with an args array (no shell interpolation); PowerShell only with validated/escaped data.
- Avoid `$`/`awk` in commands sent to `wsl.exe` through Bun on Windows (they may be expanded before reaching the Linux shell). Parse output in Node.
- Validate every input: ports 1–65535, IPv4/CIDR, tcp/udp protocol, port spec.
- UI: vanilla JS/CSS, escape HTML, no inline script (CSP), keep the current style.
- Daemon logs use unaccented Vietnamese to avoid console codepage errors; the UI uses accented Vietnamese.
- User data lives in `%LOCALAPPDATA%\PortBridge`; never commit data/tokens/logs.

## Testing

```powershell
# Logic/API (dry-run, spawns its own daemon)
node tests\smoke.cjs

# MCP from source
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# MCP from the EXE (daemon must be running)
$env:MCP_EXE="C:\...\PortBridge.exe"
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# UI demo without changing the system
node tests\run-dry.cjs
```

- `smoke.cjs` uses dry-run + random ports and cleans up after itself.
- `mcp-test.cjs` needs a real/dry-run daemon running.
- `leak-test.cjs` checks RSS/SSE after repeated create/delete forward cycles.
- `install-new-pc.bat --check-only` checks the environment without installing/UAC.
- Do not run `--install`/`--uninstall`/`install.ps1`/`uninstall.ps1` without consent (they trigger UAC and modify tasks/shortcuts/firewall).
- Do not run real netsh/firewall commands for testing; use `PF_DRY_RUN=1`.
- The EXE hides the console: when testing the CLI, use `Start-Process -Wait -RedirectStandardOutput` or `PORTBRIDGE_NO_DIALOG=1` so a MessageBox does not block.

## Build EXE

```powershell
bun scripts\build-exe.cjs
```

- The build generates `src/daemon/embedded-ui.cjs` from `src/ui`, then compiles `src/main.cjs` → `PortBridge.exe`.
- **Do not edit** `src/daemon/embedded-ui.cjs` or `PortBridge.exe` by hand.
- After changing the UI you must rebuild the EXE; for dev use `node tests\run-dry.cjs`.
- The EXE uses Bun flags: `--windows-hide-console`, `--windows-icon`, metadata. If the build fails with `FailedToCommit`, the script already built to a temp file and then renames it; retry after AV scanning finishes.

## Useful environment variables

| Variable | Meaning |
|---|---|
| `PF_PORT` | Daemon port |
| `PF_DATA_DIR` | Alternative data dir |
| `PF_DRY_RUN=1` | Simulate netsh/firewall, do not change the system |
| `PF_FORCE_ELEVATED=1` | Pretend to be elevated (test only) |
| `PF_NO_BROWSER=1` | Do not open a browser automatically |
| `PF_QUIET=1` | Do not print console logs |
| `PF_DEBUG=1` | Debug logs |

## When adding a feature

1. Update `api.cjs` + `sync.cjs` if system state is affected.
2. Update the UI and SSE snapshot.
3. Add tests to `tests/smoke.cjs` (dry-run).
4. Update related docs (MCP tools if a tool is added).
5. Check `new Function(fs.readFileSync(...))` for syntax; run smoke.
6. For firewall/portproxy changes: try dry-run first, then run elevated with consent.

## Don't

- Do not commit tokens, logs, user configs or `node_modules`.
- Do not delete system rules outside the `PortBridge - ` prefix.
- Do not change someone else's port proxy without asking.
- Do not install software on or modify destination devices without approval.
- Do not claim something is verified unless you actually ran the test.
