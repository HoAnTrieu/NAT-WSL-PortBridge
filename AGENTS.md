# AGENTS.md — PortBridge

**Tiếng Việt** · [English](AGENTS.en.md)

PortBridge là app Windows quản lý port forwarding/firewall/kết nối WSL ↔ LAN. Đây là hướng dẫn cộng tác cho repository PortBridge.

## Đọc gì trước

1. `README.md` — tổng quan, cài đặt, tính năng.
2. `docs/EXE.md` — bản EXE một file, UAC, install/uninstall, MCP.
3. `docs/KIEN-TRUC.md` — kiến trúc, API, dữ liệu, đóng gói EXE.
4. `docs/MCP-TOOLS.md` — 28 tool và quy trình an toàn.
5. `docs/HUONG-DAN.md` — thao tác UI và troubleshooting.
6. `docs/ROS2-WSL-PI.md` — giới hạn WSL2 NAT cho ROS 2.

## Quy tắc khi dùng MCP `portbridge`

- Bắt đầu bằng `portbridge_status`; nếu daemon tắt, gọi `start_daemon` (người dùng phải chấp nhận UAC).
- Đọc trước: `scan_environment`, `list_port_forwards`, `list_firewall_rules`, `wsl_services`, `list_windows_listeners`.
- Thay đổi nên `dryRun: true` trước.
- `delete_port_forward`/`close_firewall_rule` cần `confirm: true`; **luôn hỏi người dùng** trước khi xóa.
- Không mở cổng quản trị ra `0.0.0.0`/Internet nếu không được yêu cầu rõ.
- Ưu tiên `remoteAddress` = subnet WSL cho rule WSL → Windows.
- Kiểm tra sau thay đổi bằng `probe_port` hoặc trạng thái forward.
- Không hứa mở NAT/router; app không làm việc đó.
- Không sửa firewall/ufw trên thiết bị đích qua app; chỉ đề xuất lệnh.

## Quy ước code

- Node.js 18+ hoặc Bun; **không thêm dependency** trừ khi thật cần. Hiện tại chỉ dùng built-ins.
- CommonJS (`require`) để tương thích cả hai runtime.
- Windows: ưu tiên `spawn` với args array (không shell interpolation), PowerShell chỉ với dữ liệu đã validate/escape.
- Tránh `$`/`awk` trong lệnh gửi `wsl.exe` qua Bun trên Windows (có thể bị mở rộng trước khi tới shell Linux). Parse output trong Node.
- Validate mọi input: cổng 1–65535, IPv4/CIDR, protocol tcp/udp, port spec.
- UI: vanilla JS/CSS, escape HTML, không inline script (CSP), giữ phong cách hiện tại.
- Log tiếng Việt không dấu trong daemon để tránh lỗi console codepage; UI tiếng Việt có dấu.
- Dữ liệu người dùng nằm ở `%LOCALAPPDATA%\PortBridge`; không commit dữ liệu/token/log.

## Kiểm thử

```powershell
# Logic/API (dry-run, tự spawn daemon)
node tests\smoke.cjs

# MCP bản source
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# MCP bản EXE (daemon phải chạy)
$env:MCP_EXE="C:\...\PortBridge.exe"
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# UI demo không sửa hệ thống
node tests\run-dry.cjs
```

- `smoke.cjs` dùng dry-run + cổng ngẫu nhiên, tự dọn.
- `mcp-test.cjs` cần daemon thật/dry-run đang chạy.
- `leak-test.cjs` kiểm tra RSS/SSE sau nhiều vòng tạo/xóa forward.
- `install-new-pc.bat --check-only` kiểm tra môi trường mà không cài/UAC.
- Không chạy `--install`/`--uninstall`/`install.ps1`/`uninstall.ps1` khi chưa có sự đồng ý (có UAC, sửa task/shortcut/firewall).
- Không chạy lệnh netsh/firewall thật để test; dùng `PF_DRY_RUN=1`.
- EXE ẩn console: khi test CLI, dùng `Start-Process -Wait -RedirectStandardOutput` hoặc biến `PORTBRIDGE_NO_DIALOG=1` để không chặn bởi MessageBox.

## Build EXE

```powershell
bun scripts\build-exe.cjs
```

- Build sinh `src/daemon/embedded-ui.cjs` từ `src/ui`, rồi compile `src/main.cjs` → `PortBridge.exe`.
- **Không sửa tay** `src/daemon/embedded-ui.cjs` hay `PortBridge.exe`.
- Sửa UI xong phải build lại EXE; bản dev dùng `node tests\run-dry.cjs`.
- EXE dùng cờ Bun: `--windows-hide-console`, `--windows-icon`, metadata. Nếu build lỗi `FailedToCommit`, script đã build ra file tạm rồi rename; thử lại sau khi AV quét xong.

## Biến môi trường hữu ích

| Biến | Ý nghĩa |
|---|---|
| `PF_PORT` | Cổng daemon |
| `PF_DATA_DIR` | Data dir thay thế |
| `PF_DRY_RUN=1` | Giả lập netsh/firewall, không sửa hệ thống |
| `PF_FORCE_ELEVATED=1` | Giả lập đã elevated (chỉ test) |
| `PF_NO_BROWSER=1` | Không tự mở browser |
| `PF_QUIET=1` | Không in log console |
| `PF_DEBUG=1` | Log debug |

## Khi thêm tính năng

1. Cập nhật `api.cjs` + `sync.cjs` nếu đụng trạng thái hệ thống.
2. Cập nhật UI và SSE snapshot.
3. Thêm test vào `tests/smoke.cjs` (dry-run).
4. Cập nhật docs liên quan (MCP tools nếu thêm tool).
5. Kiểm tra `new Function(fs.readFileSync(...))` cho syntax; chạy smoke.
6. Với thay đổi firewall/portproxy: thử dry-run trước, sau đó mới chạy elevated có sự đồng ý.

## Không làm

- Không commit token, log, config người dùng, `node_modules`.
- Không xóa rule hệ thống ngoài prefix `PortBridge - `.
- Không tự ý đổi port proxy của người khác mà không hỏi.
- Không cài đặt hoặc sửa đổi thiết bị đích khi chưa được duyệt.
- Không tuyên bố đã kiểm chứng nếu chưa chạy test thực tế.
