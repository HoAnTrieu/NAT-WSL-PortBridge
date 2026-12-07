# PortBridge EXE — một file, chạy là xong

**Tiếng Việt** · [English](EXE-en.md)

## 1. File phát hành

```
.\PortBridge.exe
```

- Kích thước ~82 MB; chứa **UI, icon, daemon, MCP server 28 tool, Bun runtime**.
- Không cần cài Node/Bun, không cần thư mục `src/`, không cần `npm install`.
- Có thể copy EXE sang Desktop, USB, ổ khác và chạy.
- Dữ liệu người dùng nằm riêng tại `%LOCALAPPDATA%\PortBridge` (config, token, log, bản EXE đã cài nếu dùng `--install`).

> Đây vẫn là app local dạng web UI: EXE chạy daemon và mở giao diện trong **cửa sổ app Edge/Chrome** (giai đoạn `--app`, không thanh địa chỉ) hoặc browser mặc định. Đây không phải cửa sổ native nhúng WebView; muốn vậy cần Electron/WebView2 (file lớn hơn). Có thể “Install” thành PWA để có taskbar/shortcut riêng.

## 2. Cách chạy

### Máy Windows mới hoàn toàn

Dùng `install-new-pc.bat` trong gói ZIP. Nó kiểm tra Windows/PowerShell/WSL/Edge/IP Helper/port 17654/quyền ghi, tự xin UAC, cài shortcut + autostart rồi mở app.

```powershell
.\install-new-pc.bat                 # kiểm tra + cài + hỏi autostart
.\install-new-pc.bat --check-only    # chỉ kiểm tra, không sửa hệ thống
.\install-new-pc.bat --no-autostart  # không chạy nền khi đăng nhập
.\install-new-pc.bat --autostart     # bật autostart, không hỏi
.\install-new-pc.bat --no-start      # cài nhưng không mở app
```

Mặc định BAT hỏi **có bật autostart không**. Chọn **N** nếu chỉ dùng khi cần: app chỉ chạy khi mở shortcut/EXE, và mỗi lần khởi động nguội sẽ cần UAC. Có thể bật/tắt lại trong **Cài đặt & MCP → Khởi động cùng Windows**; `--install --no-autostart` cũng xóa task cũ nếu có.

WSL là **tùy chọn**: app vẫn chạy cho LAN/Pi/Windows nếu chưa có WSL. Nếu cần WSL, BAT sẽ gợi ý lệnh `wsl --install -d Ubuntu` và reboot.

### Lần đầu

```powershell
.\PortBridge.exe
```

1. Windows hiện **UAC** (vì cần Administrator cho `netsh portproxy` + firewall).
2. Bấm **Yes**.
3. Daemon chạy ẩn, UI mở trong **cửa sổ app Edge/Chrome** (không thanh địa chỉ) nếu máy có Edge/Chrome; nếu không, mở browser mặc định. URL nội bộ: `http://127.0.0.1:17654/`.
4. Nếu UAC bị hủy, app hiện hộp thoại lỗi.

Muốn luôn dùng browser mặc định thay vì cửa sổ app, đặt biến môi trường `PORTBRIDGE_BROWSER=default`.

Nếu daemon đã chạy (ví dụ task autostart), chạy EXE chỉ mở lại UI, **không hỏi UAC**.

**Đóng cửa sổ UI không tắt daemon**: port forwarding/UDP relay/WSL sync vẫn chạy nền. Tắt hẳn bằng nút nguồn ở sidebar, **Cài đặt → Vùng nguy hiểm → Dừng ứng dụng**, `stop.cmd`, hoặc `PortBridge.exe --stop`. Nếu autostart bật, lần đăng nhập sau daemon chạy lại; `--install --no-autostart` để tắt lâu dài.

### Cài shortcut + tự khởi động

```powershell
.\PortBridge.exe --install
```

Việc installer làm:

1. Copy EXE vào `%LOCALAPPDATA%\PortBridge\PortBridge.exe` (đường dẫn ổn định).
2. Tạo shortcut `PortBridge` ở **Start Menu** và **Desktop**.
3. Tạo task `PortBridge` trong Task Scheduler: chạy khi đăng nhập, quyền cao nhất, ẩn hoàn toàn.
4. Khởi động app và mở UI.

Tùy chọn:

```powershell
.\PortBridge.exe --install --no-autostart   # không tạo task
.\PortBridge.exe --install --no-shortcuts   # không tạo shortcut
.\PortBridge.exe --install --no-start       # chỉ cài
```

Có thể bật/tắt task sau này trong **Cài đặt & MCP → Khởi động cùng Windows**.

### Demo không sửa hệ thống

```powershell
.\PortBridge.exe --dry-run --no-elevate --port 17655
```

- Không gọi netsh/firewall thật; dùng dữ liệu giả cho TCP/firewall.
- Vẫn chạy UI, WSL scan, LAN scan, UDP relay, ROS 2 config.
- Dùng khi chưa muốn cấp quyền Admin.

### Các lệnh khác

| Lệnh | Ý nghĩa |
|---|---|
| `PortBridge.exe` | Mở app (UAC nếu cần) |
| `PortBridge.exe --install` | Cài shortcut + autostart |
| `PortBridge.exe --uninstall` | Gỡ task/shortcut/firewall/portproxy, giữ dữ liệu |
| `PortBridge.exe --uninstall --purge` | Gỡ + xóa `%LOCALAPPDATA%\PortBridge` |
| `PortBridge.exe --stop` | Dừng daemon (API, không cần Admin) |
| `PortBridge.exe --mcp` | MCP stdio server |
| `PortBridge.exe --daemon --no-browser` | Chạy daemon ẩn (nội bộ) |
| `PortBridge.exe --task` | Chế độ Task Scheduler |
| `PortBridge.exe --port 17655` | Đổi cổng |
| `PortBridge.exe --data-dir D:\PB` | Đổi thư mục dữ liệu |
| `PortBridge.exe --no-browser` | Không mở browser |
| `PortBridge.exe --help` / `--version` | Trợ giúp / phiên bản |

## 3. MCP cho agent

Snippet do UI sinh sẽ trỏ tới EXE:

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

- UI: **Cài đặt & MCP → Thêm vào OpenCode** (tự backup).
- Khởi động lại OpenCode.
- Nếu daemon chưa chạy, tool `portbridge_status` báo; gọi `start_daemon` (có thể UAC).
- `--mcp` không mở console, không mở browser; stdout chỉ dành cho JSON-RPC.

## 4. Dữ liệu & đường dẫn

| Mục | Đường dẫn |
|---|---|
| Config/token/log | `%LOCALAPPDATA%\PortBridge` |
| Bản EXE đã cài | `%LOCALAPPDATA%\PortBridge\PortBridge.exe` |
| Task | Task Scheduler → `PortBridge` |
| Shortcut | Start Menu + Desktop |
| UI | `http://127.0.0.1:17654/` |
| Log | `%LOCALAPPDATA%\PortBridge\app.log` |

Nếu chạy `--data-dir` khác, UI/MCP snippet sẽ dùng data dir đó; task autostart không tự biết biến này (nên dùng data dir mặc định cho cài đặt).

## 5. Nâng cấp

1. Build EXE mới (hoặc nhận file mới).
2. Chạy `PortBridge.exe --install`.
3. Installer dừng daemon cũ, copy đè bản mới vào AppData, cập nhật shortcut/task và khởi động lại.

Không cần gỡ trước; config/token được giữ.

## 6. Gỡ

```powershell
.\PortBridge.exe --uninstall
```

Xóa:

- Task `PortBridge`.
- Shortcut Start Menu/Desktop.
- Firewall rule prefix `PortBridge - `.
- Portproxy của các forward trong config.
- Bản EXE trong AppData.

Giữ lại config/log/token. Thêm `--purge` để xóa toàn bộ data dir (sau khi tiến trình thoát).

Nếu đã thêm MCP vào `opencode.json`, xóa key `mcp.servers.portbridge` sau khi gỡ (PortBridge không tự sửa config OpenCode khi uninstall).

## 7. Bảo mật & SmartScreen

- EXE chưa ký số → SmartScreen/AV có thể cảnh báo. Chọn **More info → Run anyway**.
- App không gửi dữ liệu ra ngoài; chỉ gọi `netsh`, PowerShell, `wsl.exe`, Task Scheduler trên máy.
- Daemon chỉ bind `127.0.0.1`; API cần token nội bộ; UI kiểm tra Host/Origin.
- Không mở router/NAT; dùng Tailscale/reverse proxy nếu cần Internet.

## 8. Build lại từ source

Yêu cầu Bun trên Windows:

```powershell
bun scripts\build-exe.cjs
```

Script:

1. `scripts/embed-ui.cjs` → sinh `src/daemon/embedded-ui.cjs` (UI nhúng).
2. `bun build --compile src/main.cjs --outfile PortBridge.exe`.
3. Nhúng `icon.ico`, metadata (`FileVersion 1.0.0.0`), bật `--windows-hide-console`.

Sau khi sửa `src/ui/*`, **phải build lại** EXE; bản dev dùng `node tests\run-dry.cjs` để xem UI trực tiếp.

## 9. Giới hạn của bản EXE

- Vẫn cần **PowerShell**, `netsh`, `wsl.exe` của Windows; đây là thành phần hệ điều hành, không đóng gói kèm.
- Docs (`README`, `docs/`) **không nhúng** vào EXE; UI sẽ báo “Không kèm trong EXE” nếu chạy EXE ở thư mục không có docs. MCP vẫn hoạt động.
- Không có tray icon native; task chạy ẩn + shortcut/PWA.
- UAC vẫn xuất hiện ở lần đầu hoặc khi task autostart chưa bật.
- Windows 10 không có mirrored networking; DDS vẫn chịu giới hạn NAT (xem `ROS2-WSL-PI.md`).

## 10. Troubleshooting EXE

| Hiện tượng | Xử lý |
|---|---|
| Double-click không thấy gì | Chờ UAC; nếu UAC bị hủy sẽ có hộp thoại lỗi. Chạy từ PowerShell để xem thêm. |
| UAC hiện mỗi lần | Bật task autostart (`--install` hoặc UI). |
| Browser không mở | Mở thủ công `http://127.0.0.1:17654/`; kiểm tra `--no-browser`. |
| MCP báo không kết nối | Chạy EXE một lần; kiểm tra daemon; gọi tool `start_daemon`. |
| MCP không thấy tool | Khởi động lại OpenCode sau khi sửa `opencode.json`. |
| Shortcut trỏ sai | Chạy lại `--install`; shortcut nên trỏ `%LOCALAPPDATA%\PortBridge\PortBridge.exe`. |
| EXE bị SmartScreen | More info → Run anyway; thêm ngoại lệ AV nếu cần. |
| Cổng 17654 bị chiếm | `--port 17655` hoặc tắt app khác. |
| Đã cài nhưng task không chạy | Kiểm tra Task Scheduler → `PortBridge`; chạy lại `--install` sau khi di chuyển thư mục. |
