# PortBridge — Windows ↔ WSL ↔ LAN

**Tiếng Việt** · [English](README.en.md)

[![Windows](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D4?logo=windows)](https://www.microsoft.com/windows)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> Cầu nối gọn nhẹ giữa **Windows, WSL2 và LAN** — quản lý port forwarding, firewall và thiết bị trong một giao diện local, kèm MCP server cho AI coding agents.

<p align="center">
  <img src="docs/screenshots/overview.png" alt="Tổng quan PortBridge" width="800">
</p>

<p align="center"><a href="docs/screenshots/ports.png">Chuyển tiếp cổng</a> · <a href="docs/screenshots/info.png">Thông tin hệ thống</a> · <a href="HUONG-DAN-SU-DUNG.html">Hướng dẫn có ảnh</a></p>

**PortBridge** là app desktop nhẹ (web UI chạy local) để quản lý **port forwarding**, **firewall** và **khám phá thiết bị** giữa Windows, WSL2 và LAN. App dùng được cho **mọi dự án**, không riêng ROS 2 hay MyCobot — ROS 2 / MyCobot chỉ là một nhóm công thức tích hợp sẵn.

Chạy trên Windows 10, không cần cấu hình mirrored networking. WSL có nhiều distro vẫn dùng chung một IP; PortBridge tự phát hiện và cập nhật lại portproxy khi IP đổi sau mỗi lần khởi động.

> **Repository này phân phối source code, không kèm EXE/ZIP dựng sẵn.** Chạy từ source bằng Node.js 18+ (hoặc Bun), không cần cài dependency; hoặc tự build EXE bằng Bun theo [hướng dẫn](docs/EXE.md). Hướng dẫn thao tác có ảnh: [`HUONG-DAN-SU-DUNG.html`](HUONG-DAN-SU-DUNG.html).

```
Thiết bị LAN ──▶ Windows :2222 ──portproxy──▶ WSL :22
                     │
                     └── firewall inbound (Private/Domain) ──▶ mở đúng cổng
```

## Điểm chính

- **Tự động**: quét WSL distro/IP, portproxy hiện có, listener Windows, thiết bị LAN; tự vá portproxy mỗi 5–120 giây.
- **TCP + UDP**: TCP dùng `netsh interface portproxy` (sống độc lập với app); UDP dùng relay tích hợp (chỉ khi app chạy).
- **Firewall có kiểm soát**: rule do app tạo có tiền tố `PortBridge - `, hỗ trợ profile và `RemoteAddress` (ví dụ chỉ subnet WSL).
- **Hai chiều**: LAN → WSL, WSL → Windows (firewall giới hạn subnet), Windows/WSL → Pi.
- **Nhập rule cũ**: portproxy có sẵn (ví dụ `0.0.0.0:8080 → 172.29.x.x:8080`) có thể “Nhập vào app” để quản lý.
- **MCP server**: 28 tool cho OpenCode/Claude/Cursor: quét môi trường, mở/đóng cổng, firewall, WSL, scan LAN, tạo cấu hình ROS 2, xem log.
- **Khởi động cùng Windows**: Task Scheduler chạy ẩn, quyền cao nhất, có thể bật/tắt trong UI.
- **UI đẹp, offline**: dark/light, PWA cài được như app, không tải CDN, không phụ thuộc mạng ngoài.

## Yêu cầu

- **Chạy EXE:** Windows 10/11 (đã test Windows 10 19044) + quyền Administrator cho portproxy/firewall. **Không cần Node/Bun.**
- WSL2 + ít nhất một distro (nếu dùng tính năng WSL).
- **Build từ source:** Bun (đã xác minh với Bun 1.4.2). Không cần `npm install` — app chỉ dùng thư viện chuẩn.

## Chạy bản EXE

Repo này không kèm binary dựng sẵn. Nếu đã có EXE từ bản phát hành, bạn có thể chạy như dưới đây; nếu chưa, dùng source hoặc tự build theo mục [Build lại EXE](#build-l%E1%BA%A1i-exe).

`PortBridge.exe` (~82 MB) là **một file tự chứa**: UI, icon, daemon, MCP server. Có thể copy EXE ra Desktop/ổ khác, không cần thư mục dự án.

Trên **máy Windows mới**, chạy `install-new-pc.bat` (có trong ZIP): kiểm tra Windows/PowerShell/WSL/Edge/IP Helper/port, tự UAC, hỏi có bật autostart không, cài shortcut rồi mở app.

```powershell
.\install-new-pc.bat --check-only     # chỉ kiểm tra
.\install-new-pc.bat --no-autostart   # chỉ chạy khi mở shortcut
.\install-new-pc.bat --no-start       # cài nhưng không mở app
```

Nếu chọn **không autostart**, app chỉ chạy khi bạn mở shortcut/EXE; mỗi lần khởi động nguội sẽ cần UAC. Có thể bật/tắt lại bất cứ lúc nào trong **Cài đặt & MCP → Khởi động cùng Windows**.

```powershell
# 1) Chạy trực tiếp
.\PortBridge.exe
# → UAC → daemon (Admin) → cửa sổ app Edge/Chrome (không thanh địa chỉ)
#   hoặc browser mặc định nếu không có Edge/Chrome. URL: http://127.0.0.1:17654/

# 2) Cài shortcut Start Menu/Desktop + tự khởi động cùng Windows
.\PortBridge.exe --install
# EXE được copy vào %LOCALAPPDATA%\PortBridge\PortBridge.exe để shortcut ổn định.

# 3) Dừng / gỡ
.\PortBridge.exe --stop
.\PortBridge.exe --uninstall            # giữ dữ liệu
.\PortBridge.exe --uninstall --purge    # xóa cả dữ liệu
```

Bản EXE không cần `install.cmd`/Node. Các file `.cmd` vẫn có để tiện dùng:

| Lệnh | Chức năng |
|---|---|
| `PortBridge.exe` | Mở app; nếu chưa chạy sẽ UAC và bật daemon |
| `PortBridge.exe --install` | Copy EXE vào AppData, tạo shortcut + task `PortBridge`, chạy |
| `PortBridge.exe --install --no-autostart` | Không tạo task (và xóa task cũ nếu có) |
| `PortBridge.exe --install --no-shortcuts` | Không tạo shortcut |
| `PortBridge.exe --install --no-start` | Chỉ cài, không chạy ngay |
| `PortBridge.exe --stop` | Dừng daemon |
| `PortBridge.exe --uninstall [--purge]` | Gỡ task/shortcut/firewall/portproxy; `--purge` xóa dữ liệu |
| `PortBridge.exe --mcp` | MCP stdio server cho agent |
| `PortBridge.exe --port 17655` | Chạy cổng khác |
| `PortBridge.exe --data-dir <path>` | Dùng thư mục dữ liệu khác |
| `PortBridge.exe --no-browser` | Không mở trình duyệt |
| `PortBridge.exe --dry-run --no-elevate` | Demo UI, không sửa netsh/firewall |
| `PortBridge.exe --help` / `--version` | Trợ giúp / phiên bản |

> Windows SmartScreen/antivirus có thể cảnh báo vì EXE chưa ký số. Chọn **More info → Run anyway**, hoặc thêm ngoại lệ. Đây là app local, không gửi dữ liệu ra ngoài.
>
> UI mở bằng cửa sổ app Edge/Chrome (`--app`, không thanh địa chỉ). Nếu muốn browser mặc định, đặt `PORTBRIDGE_BROWSER=default`.
>
> **Đóng cửa sổ UI không tắt daemon** — port forwarding/relay vẫn chạy nền. Tắt hẳn bằng nút nguồn ở sidebar, **Cài đặt → Vùng nguy hiểm → Dừng ứng dụng**, `stop.cmd`, hoặc `PortBridge.exe --stop`. Nếu autostart bật, lần đăng nhập sau app tự chạy lại.

Chạy chế độ demo từ source:

```powershell
node tests\run-dry.cjs
# mở http://127.0.0.1:17655/
```

Chạy từ source (dev, không cần đóng gói):

```powershell
.\start.cmd          # dùng PortBridge.exe nếu có, nếu không dùng PowerShell
.\stop.cmd
```

## Dùng lần đầu

1. **Tổng quan** → kiểm tra pill `Admin` màu xanh. Nếu chưa, bấm `Chạy lại với Admin`.
2. **Chuyển tiếp cổng** → `+ Mở cổng`:
   - Ví dụ web dev: TCP, listen `3000`, target `3000`, kiểu `WSL`, bật firewall.
   - Ví dụ SSH: listen `2222`, target `22`.
   - Ví dụ Pi/MyCobot: kiểu `IP cố định`, nhập IP Pi (có thể lấy từ **Khám phá → Quét LAN**).
3. Bấm `Kiểm tra` trên forward để probe cổng; xem trạng thái `Hoạt động`.
4. **Khám phá** → quét dịch vụ trong WSL hoặc quét LAN để lưu Pi.
5. **Cài đặt & MCP** → `Thêm vào OpenCode` để agent dùng được tool.

## Các kịch bản hay dùng

| Nhu cầu | Cấu hình |
|---|---|
| Điện thoại trong LAN mở web WSL | TCP 3000 → 3000 (WSL), firewall bật |
| SSH vào WSL | TCP 2222 → 22 (WSL) |
| Jupyter / VNC | TCP 8888/5900 → cùng cổng |
| PostgreSQL/MySQL/Redis | TCP 5432/3306/6379 → cùng cổng |
| WSL gọi API trên Windows | Firewall rule TCP, `RemoteAddress` = subnet WSL, profile Public/Private |
| Pi/MyCobot socket 9000 | TCP 9000 → IP Pi :9000 (kiểu IP cố định) |
| rosbridge / web dashboard | Pi chạy rosbridge 9090; Windows/WSL gọi trực tiếp `ws://pi:9090` |
| Rule netsh có sẵn | **Portproxy bên ngoài app** → `Nhập vào app` |

## Cách hoạt động

- **TCP**: tạo rule `netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=<listen> connectaddress=<đích> connectport=<target>`. Daemon định kỳ lấy IP WSL bằng `ip addr`/`hostname -I`, so sánh và cập nhật đích. Rule vẫn hoạt động nếu app tắt (miễn IP WSL không đổi).
- **UDP**: Windows không có portproxy UDP. App mở socket UDP relay trong tiến trình daemon; mỗi client có một socket upstream. Relay chỉ sống khi app chạy và phù hợp luồng do client khởi tạo.
- **Firewall**: chỉ quản lý rule có prefix `PortBridge - `; rule hệ thống khác được giữ nguyên. Có thể giới hạn `RemoteAddress` theo subnet WSL.
- **Đồng bộ**: mỗi chu kỳ (mặc định 8s) đọc distro, IP WSL, portproxy, firewall; áp dụng thay đổi; phát state qua SSE cho UI.
- **Bảo mật**: daemon chỉ bind `127.0.0.1`, mọi API cần token nội bộ; UI kiểm tra Host/Origin; token lưu tại `%LOCALAPPDATA%\PortBridge\token`.

Chi tiết: [docs/KIEN-TRUC.md](docs/KIEN-TRUC.md).

## MCP cho agent

Bản EXE tích hợp sẵn MCP server; agent gọi chính EXE với `--mcp`:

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

Nếu đã chạy `--install`, dùng đường dẫn ổn định:

```
%LOCALAPPDATA%\PortBridge\PortBridge.exe
```

- UI: **Cài đặt & MCP → Thêm vào OpenCode** (tự backup `opencode.json`, tự chọn đúng EXE đang chạy/đã cài).
- Hoặc copy snippet trong UI.
- Khởi động lại OpenCode sau khi thêm.
- Chạy từ source: `command` có thể là `["bun.exe","...\\src\\mcp\\server.cjs"]`; xem [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

Agent có thể gọi: `portbridge_status`, `scan_environment`, `create_port_forward`, `open_firewall_port`, `scan_lan`, `wsl_services`, `generate_ros2_config`, `get_logs`... Danh sách đầy đủ: [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

## ROS 2 / MyCobot

Windows 10 WSL2 dùng NAT: multicast DDS không đi qua LAN. Port forwarding TCP **không đủ** cho DDS. App cung cấp công cụ sinh cấu hình và hướng dẫn:

- Khuyến nghị: **rosbridge TCP 9090** hoặc **Tailscale/ZeroTier**.
- Fast DDS: discovery server UDP 11811 + unicast initial peers hai phía.
- CycloneDDS: `AllowMulticast=false` + `<Peers>`.
- Pi 2GB: chỉ chạy node/rosbridge headless, không cài UI nặng.

Đọc kỹ: [docs/ROS2-WSL-PI.md](docs/ROS2-WSL-PI.md).

## Bảo mật

- Không mở SSH/Redis/DB không mật khẩu ra Internet.
- Ưu tiên bind `127.0.0.1` nếu không cần LAN.
- Dùng `RemoteAddress` cho WSL → Windows thay vì mở mọi nguồn.
- App **không** mở router/NAT; muốn truy cập từ Internet hãy dùng Tailscale hoặc reverse proxy có xác thực.
- Firewall rule của app có thể xóa sạch bằng `PortBridge.exe --uninstall`.

## Cấu trúc dự án

```
portforward-APP/
├─ PortBridge.exe     # ★ bản phát hành một file (UI + daemon + MCP + icon)
├─ src/main.cjs       # entry: UAC, install/uninstall/stop/mcp/daemon
├─ src/daemon/        # HTTP API + sync + netsh/firewall/WSL/scanner/ROS2
├─ src/mcp/           # MCP stdio server (28 tools)
├─ src/ui/            # Giao diện (HTML/CSS/JS + PWA)
├─ scripts/           # build-exe, embed-ui, start/stop/install/uninstall, icon
├─ tests/             # smoke + MCP test + dry-run demo
├─ docs/              # hướng dẫn, MCP, ROS2, kiến trúc, EXE
├─ config/            # ví dụ cấu hình OpenCode
└─ start.cmd / stop.cmd / install.cmd / uninstall.cmd
```

## Build lại EXE

Sau khi sửa UI/daemon/MCP:

```powershell
bun scripts\build-exe.cjs
# hoặc
npm run build:exe
```

Script sẽ:
1. Sinh `src/daemon/embedded-ui.cjs` (nhúng UI vào bundle).
2. `bun build --compile` → `PortBridge.exe`.
3. Nhúng icon, metadata, ẩn console; không cần Node/Bun khi chạy.

Lưu ý: `PortBridge.exe` là file build; UI sửa trong `src/ui` chỉ có hiệu lực sau khi build lại. Bản dev dùng `node tests\run-dry.cjs`.

## Kiểm thử

```powershell
# API/logic (dry-run, tự spawn daemon)
node tests\smoke.cjs

# MCP từ source
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"

# MCP từ EXE (daemon phải chạy)
$env:MCP_EXE="C:\...\PortBridge.exe"
node tests\mcp-test.cjs "$env:TEMP\portbridge-demo" "http://127.0.0.1:17654"
```

## Gỡ cài đặt

```powershell
.\PortBridge.exe --uninstall            # giữ %LOCALAPPDATA%\PortBridge
.\PortBridge.exe --uninstall --purge    # xóa cả dữ liệu
# hoặc
.\uninstall.cmd
```

Sau khi gỡ, nếu từng thêm MCP, xóa key `mcp.servers.portbridge` trong `opencode.json` (app không tự sửa config của agent khi uninstall).

## Tài liệu

- [Hướng dẫn sử dụng (HTML, có ảnh)](HUONG-DAN-SU-DUNG.html)
- [Bản EXE — cài đặt & vận hành](docs/EXE.md)
- [Hướng dẫn sử dụng chi tiết](docs/HUONG-DAN.md)
- [MCP tools cho agent](docs/MCP-TOOLS.md)
- [ROS 2, MyCobot và WSL2 NAT](docs/ROS2-WSL-PI.md)
- [Kiến trúc & API](docs/KIEN-TRUC.md)
- [AGENTS.md](AGENTS.md) — quy tắc cho agent làm việc trong repo
- [llms.txt](llms.txt) — chỉ mục ngắn cho LLM

## License

MIT. Xem [LICENSE](LICENSE).
