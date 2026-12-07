# ROS 2, MyCobot và WSL2 trên Windows 10

**Tiếng Việt** · [English](ROS2-WSL-PI-en.md)

Tài liệu này giải thích **giới hạn thật** của mạng WSL2 trên Windows 10 và cách dùng PortBridge để có một cấu hình ROS 2/MyCobot ổn định nhất có thể. PortBridge không phải app ROS 2; phần này chỉ là một nhóm công thức trong app.

## 1. Sự thật về WSL2 NAT trên Windows 10

- WSL2 chạy trong một VM nhỏ, nằm sau NAT của Windows. Mọi distro dùng chung một IP WSL (ví dụ `172.23.125.146`) và IP này thay đổi sau mỗi lần WSL/Windows khởi động lại.
- Windows 10 **không có** chế độ `networkingMode=mirrored` (chỉ có trên Windows 11 22H2+). Vì vậy:
  - **Windows → WSL** qua `localhost` thường hoạt động (WSL localhost forwarding).
  - **LAN → WSL** cần `netsh portproxy` + firewall. PortBridge làm việc này.
  - **WSL → LAN/Pi**: thường hoạt động (NAT outbound).
  - **Pi → WSL**: bị NAT chặn nếu không có port forwarding hoặc VPN.
- **Multicast DDS** (`239.255.0.1`, v.v.) không đi qua NAT. ROS 2 mặc định dựa vào multicast để discovery, nên ROS 2 giữa WSL và Pi thường **không tự thấy nhau**.
- Port forwarding TCP không giải quyết được DDS vì DDS dùng UDP và nhiều cổng động, giao tiếp hai chiều.

## 2. Chọn giải pháp theo nhu cầu

| Nhu cầu | Giải pháp khuyến nghị | Độ ổn định |
|---|---|---|
| Web dashboard, điều khiển, xem dữ liệu ROS 2 | **rosbridge TCP 9090** | ★★★★★ |
| SSH/SCP vào Pi | SSH trực tiếp (không cần forward) | ★★★★★ |
| ROS 2 hai chiều giữa WSL và Pi | **Tailscale/ZeroTier** (VPN layer 2/3) | ★★★★☆ |
| ROS 2 chỉ một chiều, ít node | Fast DDS Discovery Server + unicast peers | ★★★☆☆ |
| ROS 2 đầy đủ qua port forward UDP | Không khả thi ổn định | ★☆☆☆☆ |
| MyCobot socket TCP 9000 | Kết nối trực tiếp hoặc forward TCP | ★★★★★ |

Máy này đã có card **Tailscale** (`100.x`). Nếu Pi cũng cài Tailscale, đây là cách sạch nhất để ROS 2 hai chiều mà không đụng NAT.

## 3. Cách 1 — rosbridge (khuyên dùng)

Chạy trên Pi:

```bash
sudo apt update
sudo apt install ros-humble-rosbridge-suite

# Terminal 1: chạy robot/ROS node của bạn
source /opt/ros/humble/setup.bash
# ros2 launch ... (driver MyCobot, robot_state_publisher, v.v.)

# Terminal 2
source /opt/ros/humble/setup.bash
ros2 launch rosbridge_server rosbridge_websocket_launch.xml
```

Từ Windows/WSL/browser:

```
ws://<IP-Pi>:9090
```

- Dùng roslibjs, Foxglove, web dashboard, hoặc app tự viết.
- Nếu cần mở cổng 9090 trên Pi:
  ```bash
  sudo ufw allow 9090/tcp
  ```
- PortBridge có thể kiểm tra Pi:9090 (Công thức → Kiểm tra Pi :9090).
- rosbridge là TCP nên có thể forward qua Windows nếu muốn, nhưng thường không cần vì Windows truy cập trực tiếp LAN.

## 4. Cách 2 — Tailscale/ZeroTier (ổn định cho DDS)

Trên Pi:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4
```

Trên Windows đã có Tailscale. Sau đó:

- Dùng IP Tailscale của Pi (ví dụ `100.x.y.z`) thay cho IP LAN.
- ROS 2 vẫn có thể cần `ROS_DOMAIN_ID` giống nhau và unicast peer nếu multicast không qua VPN.
- Ưu điểm: không phụ thuộc IP WSL, không cần portproxy, truy cập từ xa.
- Nhược điểm: thêm một lớp mạng; độ trễ tùy tuyến.

## 5. Cách 3 — Fast DDS Discovery Server

### 5.1. Chạy discovery server trên Pi

```bash
source /opt/ros/humble/setup.bash

# Nếu thiếu lệnh fastdds:
sudo apt install ros-humble-fastrtps-tools

fastdds discovery -i 0 -l 0.0.0.0 -p 11811
```

Mở firewall Pi:

```bash
sudo ufw allow 11811/udp
sudo ufw allow 7400:7500/udp
```

### 5.2. Trỏ client về server

Trong WSL:

```bash
source /opt/ros/humble/setup.bash
export ROS_DOMAIN_ID=42
export ROS_LOCALHOST_ONLY=0
export ROS_DISCOVERY_SERVER=<IP-Pi>:11811

ros2 topic list
```

Trên Pi (nếu cần):

```bash
export ROS_DISCOVERY_SERVER=127.0.0.1:11811
```

### 5.3. Unicast peers hai phía

Nếu discovery server vẫn chưa đủ (dữ liệu DDS bị NAT chặn một chiều), cấu hình initial peers:

**File trên Windows/WSL** (`fastdds_wsl.xml`) — peer là Pi:

```xml
<?xml version="1.0" encoding="UTF-8" ?>
<profiles xmlns="http://www.eprosima.com/XMLSchemas/fastRTPS_Profiles">
  <participant profile_name="mycobot_unicast" is_default_profile="true">
    <rtps>
      <builtin>
        <initialPeersList>
          <locator>
            <udpv4><address>192.168.1.50</address></udpv4>
          </locator>
        </initialPeersList>
      </builtin>
    </rtps>
  </participant>
</profiles>
```

```bash
export FASTRTPS_DEFAULT_PROFILES_FILE=/mnt/c/.../fastdds_wsl.xml
```

**File trên Pi** (`fastdds_pi.xml`) — peer là IP LAN của Windows:

```bash
scp fastdds_pi.xml pi@<IP-Pi>:~/mycobot_fastdds.xml
export FASTRTPS_DEFAULT_PROFILES_FILE=$HOME/mycobot_fastdds.xml
```

App sinh sẵn 2 file này trong `%LOCALAPPDATA%\PortBridge\ros2\` (nút **Tạo cấu hình**).

### 5.4. Vì sao vẫn có thể thất bại

- Pi chủ động gửi UDP tới WSL sau NAT → bị chặn. Cần port forward UDP (không có native trên Windows) hoặc VPN.
- Relay UDP của PortBridge chỉ chuyển tiếp luồng **do client khởi tạo**, không giải quyết gói không mời.
- Vì vậy DDS hai chiều qua WSL2 NAT là bài toán khó; đừng dựa vào port forward đơn thuần.

## 6. Cách 4 — CycloneDDS

File mẫu (app sinh tự động):

```xml
<CycloneDDS xmlns="https://cdds.io/config">
  <Domain Id="any">
    <General>
      <Interfaces>
        <NetworkInterface autodetermine="true" multicast="false"/>
      </Interfaces>
      <AllowMulticast>false</AllowMulticast>
    </General>
    <Discovery>
      <ParticipantIndex>auto</ParticipantIndex>
      <MaxAutoParticipantIndex>120</MaxAutoParticipantIndex>
      <Peers>
        <Peer address="192.168.1.50"/>
      </Peers>
    </Discovery>
  </Domain>
</CycloneDDS>
```

```bash
export RMW_IMPLEMENTATION=rmw_cyclonedds_cpp
export CYCLONEDDS_URI=file:///mnt/c/.../cyclonedds_wsl.xml
```

CycloneDDS hỗ trợ unicast tốt nhưng vẫn chịu giới hạn NAT hai chiều.

## 7. MyCobot cụ thể

- MyCobot 280 Pi thường mở **socket TCP 9000** (pymycobot `MyCobot280Socket(ip, 9000)`).
- Có thể:
  - Kết nối trực tiếp từ Windows: `MyCobot280Socket("<IP-Pi>", 9000)`.
  - Hoặc tạo forward TCP 9000 → Pi:9000 nếu muốn đi qua Windows.
- Kiểm tra nhanh:
  ```powershell
  Test-NetConnection <IP-Pi> -Port 9000
  ```
  hoặc PortBridge → Tổng quan → forward → Kiểm tra.
- Không cần cài PortBridge trên Pi. Pi 2GB chỉ nên chạy driver/ROS node headless.
- Nếu dùng ROS 2 trên Pi, hạn chế node đồ hoạ (RViz) trên Pi; dùng rosbridge để xem trên Windows.
- Firmware/ATOM/UART: không thay đổi nếu chưa được duyệt (theo quy tắc dự án MyCobot).

## 8. Kiểm thử theo từng chiều

| Test | Lệnh | Kỳ vọng |
|---|---|---|
| Windows → Pi TCP | `Test-NetConnection <pi> -Port 22` | TcpTestSucceeded: True |
| Windows → Pi 9090 | `Test-NetConnection <pi> -Port 9090` | True nếu rosbridge chạy |
| Pi → Windows | Từ Pi: `curl http://<gateway-Windows>:8000` | Trả dữ liệu nếu firewall mở đúng |
| WSL → Pi | `curl http://<pi>:9090` hoặc `ros2 topic list` | Phụ thuộc cấu hình DDS |
| LAN → WSL | `http://<IP-Windows>:3000` | Forward Hoạt động + firewall đúng |
| Multicast | `ros2 multicast receive` / `send` | Thường fail qua WSL2 NAT |

## 9. Chẩn đoán nhanh

Trong WSL:

```bash
ip -4 addr show eth0
ip route show default
ss -tuln
ros2 daemon stop; ros2 daemon start
ros2 topic list
```

Trên Pi:

```bash
hostname -I
ss -tuln
sudo ufw status verbose
ros2 topic list
```

PortBridge:

- **Khám phá → WSL & dịch vụ → Quét dịch vụ**.
- **Nhật ký** xem lỗi portproxy/firewall.
- **Công thức → ROS 2** sinh file cấu hình theo IP hiện tại.
- **Cài đặt → Tự động đồng bộ/Auto-start WSL**.

## 10. Kết luận thực dụng

1. Nếu mục tiêu là **điều khiển/xem MyCobot**, dùng **rosbridge + web dashboard** hoặc **SSH**, không cố DDS xuyên NAT.
2. Nếu mục tiêu là **phát triển ROS 2 phân tán**, dùng **Tailscale** hoặc chạy node trên Pi, điều khiển qua rosbridge/SSH.
3. Nếu vẫn muốn thử DDS, dùng **Discovery Server + initial peers** và chấp nhận có thể chỉ một chiều.
4. PortBridge lo phần TCP/firewall/IP WSL; DDS vẫn cần hiểu đúng giới hạn mạng.
