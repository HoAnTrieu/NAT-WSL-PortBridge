# Hướng dẫn sử dụng PortBridge

**Tiếng Việt** · [English](HUONG-DAN-en.md)

Tài liệu này đi từ khái niệm → thao tác UI → các kịch bản thực tế → xử lý lỗi. PortBridge dùng chung cho mọi dự án Windows/WSL/LAN, không chỉ MyCobot.

## 1. Khái niệm

| Khái niệm | Ý nghĩa |
|---|---|
| **Listen (Windows)** | Địa chỉ/cổng trên Windows mà thiết bị khác sẽ kết nối tới, ví dụ `0.0.0.0:3000`. |
| **Target (đích)** | Nơi traffic được chuyển tới: IP WSL + cổng, hoặc IP tĩnh (Pi, máy khác). |
| **TCP forward** | Dùng `netsh interface portproxy`. Rule sống độc lập với app. |
| **UDP relay** | App giữ socket UDP và chuyển tiếp. Chỉ hoạt động khi app mở. |
| **Auto IP** | Tự lấy IP WSL mới mỗi chu kỳ và cập nhật portproxy. |
| **Rule của app** | Firewall rule có tên bắt đầu `PortBridge - `. App không đụng rule khác. |
| **WSL → Windows** | Chiều ngược lại: WSL gọi dịch vụ Windows qua IP gateway; cần firewall inbound giới hạn subnet. |

### Điều quan trọng về WSL2 trên Windows 10

- WSL2 nằm sau NAT của Windows. `localhost` trên Windows thường truy cập được dịch vụ WSL, nhưng **thiết bị khác trong LAN thì không** nếu không có portproxy.
- Windows 10 **không có** chế độ mirrored networking. Mọi distro dùng chung một IP WSL (ví dụ `172.23.125.146`) và IP này có thể đổi sau khi WSL/Windows khởi động lại.
- Firewall Windows áp dụng theo **profile mạng** (Domain/Private/Public). Nếu mạng đang là Public mà rule chỉ mở Private, kết nối sẽ bị chặn dù forward đúng.

## 2. Mở app

- Bản phát hành: chạy **`PortBridge.exe`** (một file, không cần source/Node/Bun). Lần đầu Windows hỏi UAC.
- Sau khi cài: Start Menu/Desktop → **PortBridge**.
- Cài shortcut + autostart: `PortBridge.exe --install` (xem `docs/EXE.md`).
- App yêu cầu UAC vì cần Administrator cho portproxy/firewall. Nếu daemon đã chạy nền, chạy EXE chỉ mở lại UI, không hỏi UAC.
- UI: `http://127.0.0.1:17654/` (có thể cài như PWA bằng nút “Install” của Edge/Chrome).
- Daemon chỉ bind loopback; không lộ API ra LAN.

Nếu pill **Chưa Admin**:

1. Bấm **Chạy lại với Admin** (banner vàng hoặc Cài đặt → Vùng nguy hiểm).
2. Bấm **Yes** ở UAC.
3. Trang tự kết nối lại sau vài giây.

## 3. Các trang

### Tổng quan

- Thẻ thống kê: số forward hoạt động, WSL đang chạy, firewall rule, Pi/thiết bị đã lưu.
- **Chuyển tiếp của bạn**: 5 rule gần nhất, trạng thái, nút bật/tắt nhanh.
- **WSL**: distro, IP, nút khởi động/quét.
- **Thiết bị & Pi**: thiết bị đã lưu hoặc kết quả quét LAN.
- **Hoạt động gần đây**: log mới nhất.
- Nút **Đồng bộ ngay** áp dụng lại toàn bộ rule; **Quét máy & LAN** làm mới dữ liệu hệ thống.

### Chuyển tiếp cổng

- Tìm kiếm/lọc theo TCP/UDP/cần chú ý.
- Mỗi dòng có: protocol, tên, listen → target, trạng thái, công tắc, nút kiểm tra/sửa/xóa.
- **Portproxy bên ngoài app**: rule netsh do công cụ khác tạo. Bấm **Nhập vào app** để quản lý; hoặc xóa (có xác nhận).
- Cuối trang giải thích TCP/UDP/Auto IP.

Trạng thái:

| Trạng thái | Nghĩa |
|---|---|
| **Hoạt động** | Portproxy/relay đã áp dụng, target hợp lệ. |
| **Chờ WSL** | Chưa có distro chạy hoặc chưa lấy được IP. Bật WSL hoặc bật “Tự khởi động WSL”. |
| **Cần Admin** | Chưa chạy quyền cao; rule chưa được áp dụng. |
| **Đang bật** | UDP relay đang bind. |
| **Lỗi** | Cổng bị chiếm, netsh/firewall từ chối, target sai... xem Nhật ký. |
| **Đã tắt** | Forward bị tắt; portproxy đã được dọn. |

### Tường lửa

- Chỉ hiển thị rule do PortBridge quản lý.
- Rule của forward được tạo/xóa tự động theo checkbox firewall.
- Rule thủ công hỗ trợ: cổng đơn, dải `7400-7500`, danh sách `80,443,8000-8010`, protocol, profile, `RemoteAddress`.
- **Rule mồ côi**: rule còn trên Windows nhưng không còn cấu hình; có thể xóa.

### Khám phá

**WSL & dịch vụ**

- Danh sách distro + trạng thái + IP chung.
- **Khởi động/Tắt** distro (không tự bật mặc định để tiết kiệm RAM).
- **Quét dịch vụ**: chạy `ss -H -tuln` trong distro, hiển thị TCP/UDP đang listen; nút **Tạo forward** điền sẵn cổng.
- **WSL → Windows**: hiển thị IP gateway/nameserver mà WSL dùng để gọi Windows. Nút **Cấp quyền WSL → Windows** mở form firewall với `RemoteAddress` = subnet WSL.

**Quét LAN**

- Chọn card mạng (Ethernet/WiFi/hotspot; có thể chọn card ảo).
- Quét /24 quanh IP card mạng (tối đa ~45 giây), các cổng phổ biến + cổng bổ sung.
- Kết quả: IP, loại (Pi/MyCobot/ROS/SSH/Linux), cổng mở, banner SSH.
- **Lưu** thiết bị, **Đặt làm Pi** để điền sẵn công thức.

**Windows & cổng**

- Địa chỉ Windows/WSL adapter/subnet.
- Danh sách TCP listener trên Windows kèm tiến trình/PID.
- Gợi ý bảo mật cho chiều WSL → Windows.

### Công thức

- **Công thức nhanh**: SSH, web 3000, Vite 5173, Jupyter, PostgreSQL, VNC, rosbridge, MyCobot 9000. Bấm để mở form đã điền.
- **Hai hướng kết nối**: giải thích LAN → WSL, WSL → Windows, Windows/WSL → Pi, Internet.
- **ROS 2 / MyCobot**: sinh Fast DDS/CycloneDDS XML, script môi trường, discovery server/rosbridge. File ghi vào `%LOCALAPPDATA%\PortBridge\ros2`.
- Nút kiểm tra Pi:9090 và mở UDP DDS.

### Nhật ký

- Lọc level/tìm kiếm.
- Log lưu ở `%LOCALAPPDATA%\PortBridge\app.log` (xoay vòng 2 MB).
- Nút copy đường dẫn file để gửi khi cần chẩn đoán.

### Cài đặt & MCP

- Bật/tắt **Tự động đồng bộ**, **Tự khởi động WSL**, **Mở trình duyệt**, **Firewall mặc định**, chu kỳ đồng bộ, profile mặc định.
- **Khởi động cùng Windows**: tạo/xóa task `PortBridge` (Task Scheduler, quyền cao nhất).
- **MCP cho agent**: snippet JSON, copy/tải, nút thêm vào OpenCode (tự backup), đường dẫn server/runtime/config.
- **Vị trí & phiên bản**, **Vùng nguy hiểm**: chạy lại Admin, dừng app, copy log.

## 4. Kịch bản chi tiết

### 4.1. Mở web dev trong WSL cho điện thoại/Pi

Giả sử app chạy trong WSL tại `http://localhost:3000`.

1. Windows mở `http://localhost:3000` được (WSL localhost forwarding).
2. PortBridge → **Mở cổng**:
   - Tên: `Web dev`
   - Protocol: TCP
   - Listen: `3000` (hoặc `3001` nếu Windows đã dùng 3000)
   - Target: `3000`
   - Kiểu: WSL
   - Bật **Tự cập nhật IP WSL** và **Firewall**.
3. Điện thoại/Pi mở `http://<IP-LAN-Windows>:3000`.
4. Nếu không vào được:
   - Kiểm tra pill Admin.
   - Kiểm tra profile firewall (mạng đang Private/Public?).
   - Bấm **Kiểm tra** trên forward.
   - Kiểm tra app trong WSL bind `0.0.0.0`, không chỉ `127.0.0.1`.

### 4.2. SSH vào WSL từ máy khác

- Forward TCP `2222 → 22`, WSL, firewall bật.
- Từ máy khác: `ssh -p 2222 <user>@<IP-Windows>`.
- Nếu SSH trong WSL chỉ bind `127.0.0.1`, sửa `/etc/ssh/sshd_config` thành `ListenAddress 0.0.0.0` rồi restart ssh.

### 4.3. WSL gọi dịch vụ Windows

WSL không dùng `localhost` để gọi Windows (trừ khi bật mirrored networking). Dùng IP gateway:

1. **Khám phá → WSL & dịch vụ** → xem `Windows host` (ví dụ `172.23.112.1`).
2. Trong WSL: `curl http://172.23.112.1:8000`.
3. Nếu bị chặn, tạo firewall rule:
   - **Tường lửa → Rule firewall**.
   - Cổng `8000`, TCP.
   - Profile: chọn cả `Domain`, `Private`, `Public` (subnet WSL có thể được xếp Public).
   - Nguồn: **Chỉ subnet WSL** (ví dụ `172.23.112.0/20`).
4. Dịch vụ Windows phải listen `0.0.0.0` hoặc IP adapter WSL, không chỉ `127.0.0.1`.

### 4.4. Pi / MyCobot

- **Khám phá → Quét LAN** → chọn card mạng LAN/hotspot → quét.
- Máy Pi thường có cổng 22; MyCobot socket thường 9000; ROS 2 có 7400/11811/9090.
- Bấm **Đặt làm Pi**.
- Tạo forward kiểu **IP cố định** nếu muốn truy cập gián tiếp qua Windows:
  - TCP `9000 → <IP-Pi>:9000`.
- Với 2GB RAM: chỉ chạy ROS 2 node/rosbridge headless trên Pi; không cài UI nặng. PortBridge chạy trên Windows.

### 4.5. ROS 2 / rosbridge

Xem [ROS2-WSL-PI.md](ROS2-WSL-PI.md). Tóm tắt:

- Ổn định nhất: Pi chạy `rosbridge_server` cổng 9090, client kết nối `ws://<pi>:9090`.
- Nếu cần DDS: discovery server 11811 + initial peers hai phía; mở UDP trên Pi và Windows.
- Forward TCP đơn thuần không giải quyết multicast/NAT của DDS.

### 4.6. Nhập rule portproxy cũ

Ví dụ máy đang có:

```
0.0.0.0  8080  ->  172.29.34.57  8080
```

1. **Chuyển tiếp cổng** → mục **Portproxy bên ngoài app**.
2. Bấm **Nhập vào app** → app tạo forward kiểu IP cố định.
3. Nếu muốn theo IP WSL mới, sửa forward: đổi kiểu sang **WSL**, bật Auto IP.
4. App sẽ không tự xóa rule ngoài app trừ khi bạn bấm xóa/nhập.

### 4.7. Dùng agent qua MCP

Trong OpenCode, sau khi thêm MCP:

- “Kiểm tra PortBridge đang chạy không, quét WSL và liệt kê forward.”
- “Mở TCP 3000 → WSL 3000, bật firewall, kiểm tra giúp tôi.”
- “WSL không gọi được API Windows cổng 8000, tìm nguyên nhân và mở firewall giới hạn subnet WSL.”
- “Quét LAN tìm Raspberry Pi và lưu thiết bị.”
- “Sinh cấu hình ROS 2 Fast DDS cho Pi 192.168.1.50.”

Agent sẽ hỏi xác nhận trước thao tác xóa/đóng. Xem [MCP-TOOLS.md](MCP-TOOLS.md).

## 5. Tự động hoá

- **Chu kỳ đồng bộ**: mặc định 8 giây; đổi 5–120 giây.
- **Auto IP**: forward WSL tự cập nhật khi IP đổi. Nếu tắt, target được ghim vào IP hiện tại (trường hợp muốn cố định).
- **Auto-start WSL**: nếu chưa có distro chạy, app khởi động distro được forward tham chiếu. Mặc định tắt vì máy 2GB.
- **Khởi động cùng Windows**: task chạy ẩn quyền cao nhất. Nếu di chuyển thư mục app, phải đăng ký lại (Cài đặt → tắt/bật task, hoặc chạy `PortBridge.exe --install`).
- **PortBridge không tự mở router**. Muốn truy cập từ Internet: Tailscale/ZeroTier/reverse proxy.

## 6. Sao lưu và dọn dẹp

- **Tải cấu hình**: Cài đặt → Vị trí & phiên bản → Tải cấu hình (JSON).
- Dữ liệu: `%LOCALAPPDATA%\PortBridge\config.json`, `token`, `app.log`, `ros2\`.
- Gỡ: `PortBridge.exe --uninstall` (giữ data) hoặc `PortBridge.exe --uninstall --purge`; wrapper `uninstall.cmd`.
- Gỡ sẽ xóa task, shortcut, firewall rule prefix `PortBridge - `, portproxy của các forward trong config.

## 7. Xử lý lỗi

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Forward “Cần Admin” | Daemon chạy không elevated | Chạy lại với Admin (UAC) |
| Forward “Chờ WSL” | Không có distro chạy / không lấy được IP | Bật WSL; bật Auto-start; quét lại |
| Portproxy tạo lỗi “The specified port already exists” | Cổng đã có rule khác | Nhập/xóa rule ngoài app hoặc đổi cổng |
| LAN không vào được dù forward Hoạt động | Firewall profile / app bind loopback | Kiểm tra rule profile; bind `0.0.0.0` |
| WSL → Windows bị chặn | Rule thiếu Public hoặc RemoteAddress sai | Tạo rule subnet WSL, chọn cả 3 profile |
| `netsh` lỗi “The service cannot be started” | `iphlpsvc`/`IP Helper` bị tắt | `Set-Service iphlpsvc -StartupType Automatic; Start-Service iphlpsvc` |
| UDP không phản hồi | Relay chỉ chạy khi app mở; gói không mời bị NAT chặn | Giữ app chạy; dùng TCP/rosbridge nếu có thể |
| UI mở nhưng API 401 | Token cũ sau khi đổi data dir | Đóng tab, mở lại từ shortcut; kiểm tra `%LOCALAPPDATA%\PortBridge\token` |
| Cổng 17654 bị chiếm | App khác dùng cổng | Đặt `PF_PORT=xxxxx` trong config/khởi chạy, hoặc tắt app kia |
| MCP báo daemon không chạy | Chưa bật app / UAC bị từ chối | Gọi tool `start_daemon`, chấp nhận UAC, hoặc chạy `PortBridge.exe` |
| MCP không thấy tool mới | OpenCode chưa reload config | Khởi động lại OpenCode |
| Task autostart không chạy | Di chuyển thư mục / task bị xóa | Chạy lại `PortBridge.exe --install` |
| SmartScreen chặn EXE | EXE chưa ký số | More info → Run anyway; thêm ngoại lệ AV |
| EXE không mở UI | UAC bị hủy / daemon đã tắt | Chạy lại, bấm Yes; kiểm tra `--stop`/`--help` |
| WSL IP đổi, forward chết | Auto IP bị tắt / app không chạy | Bật Auto IP; bật task; bấm Đồng bộ |

### Kiểm tra nhanh bằng lệnh

```powershell
# Portproxy hiện tại
netsh interface portproxy show all

# Firewall rule của app
Get-NetFirewallRule -DisplayName 'PortBridge - *' |
  Select DisplayName,Enabled,Direction,Action,Profile

# Dịch vụ IP Helper
Get-Service iphlpsvc

# Listener trên Windows
Get-NetTCPConnection -State Listen | Where LocalPort -in 2222,3000,8080 |
  Select LocalAddress,LocalPort,OwningProcess

# WSL IP
wsl -d Ubuntu-22.04 -- hostname -I
```

## 8. Giới hạn đã biết

- Portproxy chỉ TCP. UDP relay phụ thuộc app và không xử lý gói không mời.
- WSL2 NAT: DDS multicast và một số giao thức P2P cần cấu hình unicast/VPN.
- Windows 10 không hỗ trợ mirrored networking.
- Không quản lý router/NAT công cộng.
- Không sửa firewall bên trong Pi; dùng `ufw`/`iptables` trên Pi.
- App không chạy trên Pi; chỉ chạy trên Windows.
