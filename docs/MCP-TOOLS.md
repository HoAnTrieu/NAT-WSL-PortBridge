# PortBridge MCP — tài liệu cho agent

**Tiếng Việt** · [English](MCP-TOOLS-en.md)

MCP server trong bản phát hành: `PortBridge.exe --mcp` (tích hợp sẵn trong EXE).
Bản source/dev: `src/mcp/server.cjs` (Node/Bun).
Transport: **stdio**, JSON-RPC 2.0, mỗi message một dòng (newline-delimited).
Daemon: `http://127.0.0.1:17654` (mặc định), API cần header `X-PF-Token`.
Server đọc token tại `%LOCALAPPDATA%\PortBridge\token` (hoặc `PF_DATA_DIR/token`).

## 1. Cấu hình OpenCode

OpenCode hiện dùng `mcp.servers`. Bản EXE (khuyến nghị):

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

Nếu chưa `--install`, trỏ tới EXE bạn đang giữ:

```json
"command": ["C:\\Users\\HAT\\Desktop\\MyCobot\\portforward-APP\\PortBridge.exe", "--mcp"]
```

Bản source/dev (Node/Bun):

```json
"command": ["C:\\Users\\HAT\\.bun\\bin\\bun.exe", "C:\\...\\src\\mcp\\server.cjs"]
```

Cách thêm:

1. UI → **Cài đặt & MCP** → **Thêm vào OpenCode** (tự backup file config, tự chọn EXE đã cài/đang chạy).
2. Hoặc copy snippet trong UI/`config/opencode.mcp.example.json`.
3. **Khởi động lại OpenCode**.
4. Nếu daemon chưa chạy, agent gọi tool `start_daemon` (có thể hiện UAC).

## 2. Nguyên tắc an toàn cho agent

- Gọi `portbridge_status` trước khi làm bất cứ gì.
- **Đọc trước, sửa sau**: `scan_environment`, `list_*`, `wsl_services` trước khi tạo rule.
- `create_port_forward` / `open_firewall_port` nên dùng `dryRun: true` để xem trước, sau đó mới áp dụng.
- `delete_port_forward` và `close_firewall_rule` **bắt buộc** `confirm: true`. Hỏi người dùng trước.
- Không mở cổng quản trị (SSH, Redis, DB) ra `0.0.0.0`/Internet nếu người dùng không yêu cầu rõ.
- Ưu tiên `remoteAddress` (ví dụ subnet WSL) thay vì mở mọi nguồn.
- Sau khi thay đổi, kiểm tra bằng `probe_port` hoặc trạng thái trong `list_port_forwards`.
- App không quản lý router/NAT; đừng hứa mở port ra Internet.
- Không sửa cấu hình ROS 2 trên Pi nếu chưa được phép; chỉ sinh file/hướng dẫn.

## 3. Danh sách tool (28)

### Trạng thái & khởi động

| Tool | Args | Mô tả |
|---|---|---|
| `portbridge_status` | — | Daemon có chạy? snapshot gọn: system, WSL, forwards, firewall, interfaces |
| `start_daemon` | `waitMs?` | Bật daemon (có thể hiện UAC); chờ tối đa `waitMs` |
| `open_dashboard` | — | Mở UI trong browser (bật daemon nếu cần) |
| `scan_environment` | — | Quét lại WSL/portproxy/firewall/interface và đồng bộ |

### Port forward

| Tool | Args chính | Mô tả |
|---|---|---|
| `list_port_forwards` | — | Tất cả forward + trạng thái sống |
| `create_port_forward` | `listenPort`, `targetPort`, `protocol?`, `targetType?`, `distro?`, `targetAddress?`, `listenAddress?`, `autoSync?`, `firewall?`, `profiles?`, `replaceExternal?`, `dryRun?` | Tạo TCP/UDP forward |
| `update_port_forward` | `id` + field cần đổi, `dryRun?` | Sửa forward |
| `delete_port_forward` | `id`, `confirm` | Xóa + dọn portproxy/firewall |
| `toggle_port_forward` | `id`, `enabled` | Bật/tắt không xóa cấu hình |
| `sync_port_forwards` | — | Áp dụng lại ngay (sau khi WSL đổi IP) |
| `list_portproxy` | — | Toàn bộ rule netsh, kèm `managed` |
| `adopt_portproxy` | `listenPort`, `connectAddress`, `connectPort`, `listenAddress?`, `name?` | Nhập rule ngoài app |

### Firewall

| Tool | Args chính | Mô tả |
|---|---|---|
| `list_firewall_rules` | — | Rule thực tế + rule mong muốn |
| `open_firewall_port` | `ports`, `protocol?`, `profiles?`, `remoteAddress?`, `name?`, `dryRun?` | Tạo inbound allow |
| `update_firewall_rule` | `id` + field, `dryRun?` | Sửa rule thủ công |
| `close_firewall_rule` | `id`, `confirm` | Xóa rule thủ công |

### WSL

| Tool | Args | Mô tả |
|---|---|---|
| `list_wsl_distros` | — | Distro, trạng thái, IP chung |
| `wsl_services` | `distro?` | Quét TCP/UDP đang listen bằng `ss`/`netstat` |
| `start_wsl_distro` | `distro` | Khởi động distro |
| `get_wsl_host_address` | `distro?` | IP gateway/nameserver Windows nhìn từ WSL |

### Windows & LAN

| Tool | Args | Mô tả |
|---|---|---|
| `list_windows_listeners` | `port?`, `query?`, `limit?` | TCP listener + process |
| `scan_lan` | `ip?`, `prefix?`, `ports?` | Quét /24, nhận diện Pi/MyCobot/ROS (≤45s) |
| `save_device` | `ip`, `label?`, `kind?`, `ports?`, `banner?`, `setPi?` | Lưu thiết bị / đặt Pi |
| `probe_port` | `port`, `host?`, `timeout?` | TCP probe + banner SSH |

### Tích hợp & chẩn đoán

| Tool | Args | Mô tả |
|---|---|---|
| `generate_ros2_config` | `piIp`, `windowsIp?`, `domainId?`, `middleware?` | Sinh XML/script ROS 2, ghi file |
| `get_logs` | `limit?`, `level?`, `q?` | Log daemon |
| `get_settings` | — | Settings + paths + integration/MCP |
| `update_settings` | `autoSync?`, `autoStartWsl?`, `openBrowser?`, `defaultFirewall?`, `syncIntervalSec?`, `defaultProfiles?` | Đổi cấu hình an toàn |

## 4. Ví dụ tool call

### Kiểm tra môi trường

```json
{ "name": "portbridge_status", "arguments": {} }
```

Kết quả (rút gọn):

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

### Mở web WSL ra LAN (dry-run rồi áp dụng)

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

Sau khi người dùng đồng ý, gọi lại không có `dryRun`.

### WSL → Windows (firewall giới hạn subnet)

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

### SSH vào WSL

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

### Tìm Raspberry Pi

```json
{ "name": "scan_lan", "arguments": {} }
```

Sau đó:

```json
{
  "name": "save_device",
  "arguments": { "ip": "192.168.1.50", "label": "MyCobot Pi", "kind": "pi", "setPi": true }
}
```

### Sinh cấu hình ROS 2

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

### Xóa forward (cần xác nhận)

```json
{ "name": "delete_port_forward", "arguments": { "id": "pf_ab12cd34ef", "confirm": false } }
```

Kết quả đầu tiên:

```json
{
  "requiresConfirmation": true,
  "message": "Call again with confirm:true after the user approves.",
  "forward": { "id": "pf_ab12cd34ef", "name": "Web dev" }
}
```

Sau khi người dùng đồng ý:

```json
{ "name": "delete_port_forward", "arguments": { "id": "pf_ab12cd34ef", "confirm": true } }
```

## 5. Luồng chẩn đoán mẫu

### “Không truy cập được web trong WSL từ điện thoại”

1. `portbridge_status` → daemon chạy? elevated?
2. `list_port_forwards` → forward có tồn tại, trạng thái `active`?
3. Nếu `needs-admin` → bảo người dùng chạy lại Admin.
4. Nếu `waiting` → `list_wsl_distros`, `start_wsl_distro`, rồi `sync_port_forwards`.
5. `wsl_services` → service có listen `0.0.0.0:3000` không?
6. `list_firewall_rules` → rule có đúng port/profile?
7. `probe_port` host `127.0.0.1`, port 3000 → nếu mở, kiểm tra IP LAN/profile firewall.
8. `get_logs` level `error`.

### “WSL không gọi được service Windows”

1. `get_wsl_host_address` → gateway.
2. `list_windows_listeners` → cổng có listen trên `0.0.0.0`/adapter WSL?
3. `open_firewall_port` với `remoteAddress` = subnet WSL, profiles đủ.
4. `probe_port` từ Windows chỉ kiểm tra loopback; yêu cầu người dùng `curl` trong WSL.

### “IP WSL đổi, forward chết”

1. `sync_port_forwards`.
2. `list_port_forwards` xem target mới.
3. Nếu vẫn sai: `update_settings { autoSync: true }`; kiểm tra app đang chạy/nền.

## 6. Lỗi thường gặp

| Lỗi trả về | Xử lý |
|---|---|
| `PortBridge daemon is not running...` | `start_daemon` hoặc chạy `PortBridge.exe`; chấp nhận UAC |
| `Missing PortBridge token...` | Mở app một lần; kiểm tra `PF_DATA_DIR`/`%LOCALAPPDATA%\PortBridge\token` |
| `Cần quyền Administrator...` | Chạy app elevated (UI banner) |
| `409 external-conflict` | Rule netsh khác đang dùng cổng; hỏi người dùng, dùng `replaceExternal:true` hoặc `adopt_portproxy` |
| `UDP relay chưa bind...` | Cổng UDP bị chiếm; đổi cổng; xem log |
| `HTTP 401` | Token cũ/khác data dir; khởi động lại MCP/app |
| `fetch failed` | Daemon tắt hoặc cổng khác; kiểm tra `MYCOBOT_PF_URL` |

## 7. Biến môi trường

| Biến | Ý nghĩa |
|---|---|
| `MYCOBOT_PF_URL` | URL daemon (mặc định `http://127.0.0.1:17654`) |
| `PF_TOKEN` | Token ghi đè (không khuyến nghị) |
| `PF_DATA_DIR` | Data dir khác (demo/test) |
| `PF_PORT` | Cổng daemon khác |

## 8. Gợi ý prompt cho OpenCode

- “Dùng PortBridge kiểm tra xem app có quyền Admin chưa, quét WSL và cho tôi biết IP hiện tại.”
- “Mở TCP 3000 trong WSL ra LAN, dry-run trước rồi áp dụng sau khi tôi đồng ý.”
- “WSL không gọi được API Windows cổng 8000. Tìm nguyên nhân bằng MCP và đề xuất rule firewall tối thiểu.”
- “Quét LAN tìm Pi, lưu thiết bị, mở forward TCP 9000 tới Pi.”
- “Sinh cấu hình ROS 2 Fast DDS cho Pi 192.168.1.50 và giải thích vì sao multicast không qua được WSL2.”
