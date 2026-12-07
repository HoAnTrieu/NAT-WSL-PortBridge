# Kiến trúc PortBridge

**Tiếng Việt** · [English](KIEN-TRUC-en.md)

## 1. Tổng quan

PortBridge gồm 4 phần, tất cả chạy trên Windows:

```
┌──────────────────────────── Browser (UI) ────────────────────────────┐
│  index.html / styles.css / app.js (vanilla, PWA, SSE)                │
└───────────────▲──────────────────────────────────────────────────────┘
                │ HTTP + SSE (127.0.0.1, token, Host/Origin check)
┌───────────────┴──────────────────────────────────────────────────────┐
│  Daemon (Node/Bun, src/daemon)                                       │
│  - API router          - SyncManager (8s loop)                       │
│  - netsh portproxy     - firewall (PowerShell)                       │
│  - WSL resolver        - scanner (LAN/listeners/interfaces)          │
│  - UDP relay manager   - ROS2 config generator                       │
└───────┬──────────────────────────┬──────────────────────┬────────────┘
        │ spawn                    │ PowerShell           │ netsh
┌───────▼────────┐      ┌──────────▼─────────┐   ┌────────▼──────────┐
│ wsl.exe        │      │ New-NetFirewallRule│   │ interface portproxy│
│ ip/ss/hostname │      │ Get-Net...         │   │ (TCP only)         │
└────────────────┘      └────────────────────┘   └───────────────────┘

┌──────────────── MCP client (OpenCode/Claude/Cursor) ─────────────────┐
│ src/mcp/server.cjs  --stdio JSON-RPC-->  proxy HTTP 127.0.0.1:17654  │
└───────────────────────────────────────────────────────────────────────┘
```

## 2. Vì sao chọn kiến trúc này

- **Không phụ thuộc thư viện ngoài**: dùng Node built-ins; chạy được bằng Node 18+ hoặc Bun. Không `npm install`, không build frontend.
- **Daemon elevated**: portproxy/firewall cần Administrator. UI chỉ là browser nên không cần chạy elevated; daemon bind loopback, bảo vệ bằng token.
- **MCP là proxy**: MCP server có thể chạy non-admin; mọi thao tác hệ thống đi qua daemon elevated. Nếu daemon chưa chạy, tool `start_daemon` gọi launcher (UAC).
- **UI tách khỏi logic**: có thể thay UI mà không đổi API; PWA cho cảm giác app desktop.
- **UDP relay trong daemon**: Windows không có portproxy UDP; relay dùng `dgram` và sống theo daemon.
- **Không đụng rule ngoài app**: firewall có prefix `PortBridge - `; portproxy ngoài app hiển thị để nhập/xóa có ý thức.

## 3. Thành phần

### Daemon (`src/daemon`)

| File | Vai trò |
|---|---|
| `main.cjs` | Entry EXE: parse args, UAC, install/uninstall/stop/mcp/daemon |
| `index.cjs` | HTTP server, static UI (embedded hoặc đĩa), SSE, token/host/origin, vòng đời |
| `embedded-ui.cjs` | Sinh tự động bởi `scripts/embed-ui.cjs`, chỉ dùng trong EXE |
| `api.cjs` | Router REST, validation, mutation, integration/MCP |
| `sync.cjs` | SyncManager: state, resolve target, apply portproxy/firewall/UDP, snapshot |
| `wsl.cjs` | Liệt kê distro (UTF-16), lấy IP, quét service, gateway WSL, start/stop |
| `portproxy.cjs` | Parse netsh (language-agnostic), add/remove/ensure, dry-run |
| `firewall.cjs` | Rule prefix, profiles, RemoteAddress, applyDesired, orphan cleanup |
| `scanner.cjs` | Interfaces, Windows listeners, TCP probe, LAN /24 scan, device kind |
| `udp-relay.cjs` | UDP relay per client, TTL, giới hạn session, retry bind |
| `ros2.cjs` | Sinh Fast DDS/CycloneDDS XML, script bash/PowerShell, khuyến nghị |
| `config.cjs` | Schema, sanitize, atomic save, token, pid/daemon state |
| `logger.cjs` | Ring buffer + file xoay vòng + event |
| `paths.cjs` | Data dir, project root, runtime info |
| `win.cjs` | spawn, decode UTF-16/UTF-8, PowerShell JSON, elevation, open browser |
| `util.cjs` | Validate port/IP/CIDR, merge, random id, escape |

### UI (`src/ui`)

- `index.html`: shell + sprite icon + view + modal root.
- `styles.css`: design tokens dark/light, aurora, glass, responsive, modal, toast.
- `app.js`: state, routing hash, render, SSE, form/modal, action delegation.
- `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`, `icon.ico`.

### MCP (`src/mcp`)

- 28 tool, schema JSON, annotations readOnly/destructive.
- HTTP proxy với retry 401 (token đổi).
- Bản EXE: `start_daemon`/`open_dashboard` gọi chính `PortBridge.exe` (tự UAC); bản source dùng `scripts/start.ps1`.
- Kết quả tool là JSON text; lỗi là `isError:true` (trừ lỗi protocol).

## 4. Luồng dữ liệu

### Tạo forward TCP

```
UI POST /api/forwards
  → validate/sanitize, conflict check (config + netsh ngoài app)
  → lưu config
  → SyncManager.apply()
      → refresh distros/IP/portproxy/firewall
      → resolve target (WSL IP hoặc static)
      → netsh portproxy ensure
      → firewall applyDesired
      → UDP sync (nếu có)
      → broadcast SSE
  → UI nhận state mới
```

### Mỗi chu kỳ 8 giây

```
listDistros()  → running? → getWslIp() (cache 4s)
listPortproxy()
listFirewall() (cache 12s)
for each forward:
   disabled  → remove portproxy (nếu có)
   WSL       → target = WSL IP; TCP → ensure; UDP → relay resolver
   static    → target = IP
firewall.applyDesired(desired từ forwards + custom)
udp.sync()
broadcast SSE
```

### UDP relay

```
client LAN ──▶ relay socket (0.0.0.0:port)
                  │ tạo/lấy socket upstream theo client
                  ▼
             target WSL:port
                  │ phản hồi
                  ▼
             relay socket ──▶ client LAN
```

- Session idle 60s, tối đa 256 client/relay.
- Resolver gọi lại mỗi packet → IP WSL đổi vẫn gửi đúng.
- Nếu `EADDRINUSE`, trạng thái lỗi; retry sau 15s.

## 5. Mô hình dữ liệu

`%LOCALAPPDATA%\PortBridge\config.json`:

```json
{
  "version": 1,
  "app": "portbridge",
  "settings": {
    "port": 17654,
    "syncIntervalSec": 8,
    "autoStartWsl": false,
    "autoSync": true,
    "openBrowser": true,
    "defaultFirewall": true,
    "defaultProfiles": ["Private", "Domain"],
    "theme": "dark"
  },
  "forwards": [
    {
      "id": "pf_ab12cd34ef",
      "name": "Web dev",
      "protocol": "tcp",
      "listenAddress": "0.0.0.0",
      "listenPort": 3000,
      "targetType": "wsl",
      "distro": "Ubuntu-22.04",
      "targetAddress": "",
      "targetPort": 3000,
      "autoSync": true,
      "firewall": true,
      "profiles": ["Private", "Domain"],
      "enabled": true,
      "note": "",
      "createdAt": "...",
      "updatedAt": "..."
    }
  ],
  "firewall": [
    {
      "id": "fw_...",
      "name": "WSL to Windows",
      "ports": "8000",
      "protocol": "tcp",
      "profiles": ["Domain", "Private", "Public"],
      "remoteAddress": "172.23.112.0/20",
      "enabled": true
    }
  ],
  "devices": [],
  "pi": null
}
```

Các file khác:

| File | Nội dung |
|---|---|
| `token` | Token nội bộ 48 hex; UI nhận qua meta, MCP đọc file |
| `daemon.json` | pid, port, host, startedAt, elevated, runtime |
| `app.log` | JSON line log; xoay `.1` khi > 2MB |
| `launcher.log` | Log của PowerShell launcher |
| `ros2/` | File XML/script sinh bởi công thức ROS 2 |

## 6. API

Tất cả trả JSON; lỗi:

```json
{ "error": { "code": "external-conflict", "message": "...", "conflict": { ... } } }
```

Auth: `X-PF-Token` (hoặc `?token=` cho SSE). Health không cần token.

| Method | Path | Chức năng |
|---|---|---|
| GET | `/api/health` | {ok, app, version, pid, elevated, uptime, port} |
| GET | `/api/state` | Snapshot đầy đủ cho UI |
| GET | `/api/events?token=` | SSE state |
| POST | `/api/scan` | Refresh mạnh + sync |
| POST | `/api/sync` | Apply lại |
| POST | `/api/forwards` | Tạo forward |
| PATCH | `/api/forwards/:id` | Sửa |
| DELETE | `/api/forwards/:id` | Xóa + dọn |
| POST | `/api/forwards/:id/toggle` | Bật/tắt |
| POST | `/api/forwards/adopt` | Nhập portproxy |
| POST | `/api/portproxy/delete` | Xóa rule ngoài app |
| GET | `/api/wsl/services?distro=` | Quét service |
| POST | `/api/wsl/start` / `terminate` | Bật/tắt distro |
| GET | `/api/wsl/host?distro=` | Gateway/nameserver từ WSL |
| GET | `/api/interfaces` / `/api/listeners` | Card mạng / listener Windows |
| GET | `/api/network` | IP + subnet WSL adapter |
| POST | `/api/scan/lan` | Quét LAN |
| POST/DELETE | `/api/devices`, `/api/devices/:ip` | Thiết bị |
| POST | `/api/pi` | Đặt Pi |
| POST | `/api/firewall` | Rule thủ công |
| PATCH/DELETE | `/api/firewall/:id` | Sửa/xóa |
| POST | `/api/firewall/orphan/delete` | Xóa rule mồ côi |
| POST | `/api/ros2/generate` | Sinh config ROS 2 + ghi file |
| GET/DELETE | `/api/logs` | Log / xóa buffer |
| POST | `/api/probe` | TCP probe |
| PATCH | `/api/settings` | Settings an toàn |
| GET | `/api/integration` | Task/MCP/docs/paths |
| POST | `/api/integration/task` | Bật/tắt autostart |
| POST | `/api/integration/register-mcp` | Merge OpenCode config |
| GET | `/api/config/export` | Tải config |
| POST | `/api/daemon/stop` | Dừng |
| POST | `/api/daemon/relaunch-admin` | Dừng + UAC relaunch |

## 7. Bảo mật

- Bind `127.0.0.1`; Host phải là `127.0.0.1:<port>`, `localhost:<port>`, `[::1]:<port>` → chống DNS rebinding.
- Origin (nếu có) phải cùng origin.
- Mọi API (trừ health) cần token so sánh timing-safe.
- Token lưu file user-only; MCP cùng user đọc được.
- CSP: `default-src 'self'`, script self, style inline (do UI dùng style động), frame-ancestors none.
- Không có CORS; không phục vụ file ngoài `src/ui`.
- Firewall chỉ quản lý prefix; xóa theo prefix khi uninstall.
- Không log token; snapshot không chứa token.
- MCP không tự chạy shell tùy ý từ client; chỉ gọi API đã validate.

## 8. Đồng bộ & trạng thái

`SyncManager` giữ:

- `distros`, `wslIp`, `wslDistro`
- `portproxy`, `firewall`, `firewallDesired`
- `interfaces`, `listeners`, `lanScan`
- `relays`, `status` (per forward)
- `lastSync` (at, reason, error, ms)

Trạng thái forward: `active`, `waiting`, `starting`, `needs-admin`, `error`, `off`, `unknown`.

Mutex: một lần apply tại một thời điểm; nếu có yêu cầu mới trong lúc chạy, chạy lại sau 250ms.

Firewall tối ưu: chỉ apply khi signature danh sách rule thay đổi hoặc quá 30s.

## 9. Vòng đời

```
start.ps1
  ├─ đã chạy? → mở browser, exit
  ├─ chưa Admin? → Start-Process -Verb RunAs (UAC)
  └─ tìm Bun/Node → Start-Process ẩn → chờ /api/health → mở browser
index.cjs
  ├─ đã có instance? → mở browser, exit
  ├─ listen 127.0.0.1
  ├─ ghi daemon.json
  ├─ sync.start() (apply + interval)
  └─ mở browser (nếu không PF_NO_BROWSER)
```

Dừng: API → `shutdown()` → stop relays, đóng SSE/server, xóa pid, exit.

## 10. Quyết định thiết kế

- **Dùng netsh thay vì proxy TCP tự viết**: rule tồn tại ngoài app, không tốn RAM, ổn định.
- **UDP relay thay vì bỏ UDP**: Windows không hỗ trợ; relay là lựa chọn thực dụng, có giới hạn được ghi rõ.
- **Không tự sửa firewall Pi**: ngoài phạm vi và nguy hiểm; chỉ hướng dẫn.
- **Không auto mở port ra Internet**: app không đụng router; khuyến nghị Tailscale/reverse proxy.
- **Không dùng framework UI**: offline, nhẹ, dễ sửa; CSS thuần cho kiểm soát thẩm mỹ.
- **MCP proxy qua daemon**: tránh cấp quyền admin cho agent; vẫn có tool khởi động.

## 11. Đóng gói một file EXE

```
src/main.cjs
  ├─ --mcp           → require src/mcp/server.cjs (stdio)
  ├─ --stop          → API /api/daemon/stop, fallback pid
  ├─ --install       → copy EXE → %LOCALAPPDATA%\PortBridge\PortBridge.exe
  │                    shortcut Start Menu/Desktop + task PortBridge
  ├─ --uninstall     → remove task/shortcut/firewall/portproxy (+ --purge)
  ├─ default         → health check; nếu chạy: mở UI
  │                    nếu chưa: UAC self-relaunch (--elevated) rồi require daemon
  └─ --daemon/--task → require daemon trực tiếp, không browser
```

- `scripts/embed-ui.cjs` đọc 8 file UI (HTML/CSS/JS/manifest/SVG/PNG/ICO), sinh `src/daemon/embedded-ui.cjs` dạng module CJS (text + base64).
- `index.cjs` phát hiện `paths.IS_COMPILED`; nếu compiled thì phục vụ asset từ `embedded-ui.cjs`, ngược lại đọc `src/ui` (dev).
- `scripts/build-exe.cjs`:
  ```
  bun build --compile src/main.cjs --outfile PortBridge.exe \
    --target=bun-windows-x64 --windows-hide-console \
    --windows-icon=src/ui/icon.ico --windows-version=1.0.0.0 ...
  ```
  Build ra file tạm rồi rename để tránh lỗi metadata/lock của antivirus.
- EXE ~82 MB, gồm Bun runtime. Không cần Node/Bun/`src/` khi chạy.
- MCP config của bản EXE: `command = [PortBridge.exe, --mcp]`.
- Autostart task: `"<exe>" --task` (Task Scheduler, RunLevel Highest, ẩn console).
- `--install` copy EXE vào `%LOCALAPPDATA%\PortBridge\PortBridge.exe`; API `buildMcpEntry`/`setTask` ưu tiên bản đã cài để đường dẫn ổn định.
- Docs không nhúng vào EXE; UI báo `docsAvailable=false` khi thiếu file.

## 12. Hạn chế & hướng phát triển

- UDP relay không nhận gói không mời; không thay thế VPN.
- Chưa hỗ trợ IPv6 portproxy (chỉ v4tov4).
- Chưa có tray icon native; dùng PWA/shortcut.
- Chưa lưu lịch sử traffic; log là đủ cho debug.
- Có thể thêm: profile rule templates, import/export rules, health history, auto-detect service và đề xuất forward, hỗ trợ Tailscale status.
- Có thể đóng gói bằng Electron/Tauri nếu cần app native; hiện tại PWA + shortcut đủ nhẹ cho máy 2GB (app chạy trên Windows).
