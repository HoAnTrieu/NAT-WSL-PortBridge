# ROS 2, MyCobot and WSL2 on Windows 10

**English** · [Tiếng Việt](ROS2-WSL-PI.md)

This document explains the **real limitations** of WSL2 networking on Windows 10 and how to use PortBridge for the most stable possible ROS 2/MyCobot setup. PortBridge is not a ROS 2 app; this section is just one group of recipes in the app.

## 1. The truth about WSL2 NAT on Windows 10

- WSL2 runs in a small VM behind Windows NAT. All distros share one WSL IP (for example `172.23.125.146`), and that IP changes after every WSL/Windows restart.
- Windows 10 **does not have** `networkingMode=mirrored` (Windows 11 22H2+ only). Therefore:
  - **Windows → WSL** through `localhost` usually works (WSL localhost forwarding).
  - **LAN → WSL** needs `netsh portproxy` + firewall. PortBridge handles this.
  - **WSL → LAN/Pi**: usually works (NAT outbound).
  - **Pi → WSL**: blocked by NAT unless port forwarding or a VPN is used.
- **Multicast DDS** (`239.255.0.1`, etc.) does not cross NAT. ROS 2 relies on multicast for discovery by default, so ROS 2 between WSL and the Pi usually **cannot see each other automatically**.
- TCP port forwarding cannot solve DDS because DDS uses UDP, many dynamic ports and bidirectional communication.

## 2. Choosing a solution by need

| Need | Recommended solution | Stability |
|---|---|---|
| Web dashboard, control, view ROS 2 data | **rosbridge TCP 9090** | ★★★★★ |
| SSH/SCP to the Pi | Direct SSH (no forward needed) | ★★★★★ |
| Bidirectional ROS 2 between WSL and the Pi | **Tailscale/ZeroTier** (layer 2/3 VPN) | ★★★★☆ |
| One-way ROS 2, few nodes | Fast DDS Discovery Server + unicast peers | ★★★☆☆ |
| Full ROS 2 over UDP port forwarding | Not reliably feasible | ★☆☆☆☆ |
| MyCobot TCP socket 9000 | Direct connection or TCP forward | ★★★★★ |

This machine already has a **Tailscale** adapter (`100.x`). If the Pi also runs Tailscale, this is the cleanest way to get bidirectional ROS 2 without fighting NAT.

## 3. Option 1 — rosbridge (recommended)

Run on the Pi:

```bash
sudo apt update
sudo apt install ros-humble-rosbridge-suite

# Terminal 1: run your robot/ROS nodes
source /opt/ros/humble/setup.bash
# ros2 launch ... (MyCobot driver, robot_state_publisher, etc.)

# Terminal 2
source /opt/ros/humble/setup.bash
ros2 launch rosbridge_server rosbridge_websocket_launch.xml
```

From Windows/WSL/browser:

```
ws://<IP-Pi>:9090
```

- Use roslibjs, Foxglove, a web dashboard or a custom app.
- If you need to open port 9090 on the Pi:
  ```bash
  sudo ufw allow 9090/tcp
  ```
- PortBridge can test Pi:9090 (Recipes → Test Pi :9090).
- rosbridge is TCP, so it can be forwarded through Windows if desired, but usually that is unnecessary because Windows can reach the LAN directly.

## 4. Option 2 — Tailscale/ZeroTier (stable for DDS)

On the Pi:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4
```

Windows already has Tailscale. Then:

- Use the Pi's Tailscale IP (for example `100.x.y.z`) instead of the LAN IP.
- ROS 2 may still need the same `ROS_DOMAIN_ID` and a unicast peer if multicast does not cross the VPN.
- Advantages: independent of the WSL IP, no portproxy, remote access.
- Disadvantage: an extra network layer; latency depends on the route.

## 5. Option 3 — Fast DDS Discovery Server

### 5.1. Run the discovery server on the Pi

```bash
source /opt/ros/humble/setup.bash

# If the fastdds command is missing:
sudo apt install ros-humble-fastrtps-tools

fastdds discovery -i 0 -l 0.0.0.0 -p 11811
```

Open the Pi firewall:

```bash
sudo ufw allow 11811/udp
sudo ufw allow 7400:7500/udp
```

### 5.2. Point clients at the server

In WSL:

```bash
source /opt/ros/humble/setup.bash
export ROS_DOMAIN_ID=42
export ROS_LOCALHOST_ONLY=0
export ROS_DISCOVERY_SERVER=<IP-Pi>:11811

ros2 topic list
```

On the Pi (if needed):

```bash
export ROS_DISCOVERY_SERVER=127.0.0.1:11811
```

### 5.3. Unicast peers on both sides

If the discovery server is still not enough (DDS data is blocked by NAT in one direction), configure initial peers:

**File on Windows/WSL** (`fastdds_wsl.xml`) — the peer is the Pi:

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

**File on the Pi** (`fastdds_pi.xml`) — the peer is the Windows LAN IP:

```bash
scp fastdds_pi.xml pi@<Pi-IP>:~/mycobot_fastdds.xml
export FASTRTPS_DEFAULT_PROFILES_FILE=$HOME/mycobot_fastdds.xml
```

The app generates both files in `%LOCALAPPDATA%\PortBridge\ros2\` (the **Create config** button).

### 5.4. Why it can still fail

- The Pi sends UDP to WSL behind NAT → blocked. This needs UDP port forwarding (no native Windows support) or a VPN.
- PortBridge's UDP relay only forwards **client-initiated** flows; it does not solve unsolicited packets.
- Bidirectional DDS across WSL2 NAT is therefore a hard problem; do not rely on plain port forwarding.

## 6. Option 4 — CycloneDDS

Sample file (generated by the app):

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

CycloneDDS handles unicast well but still faces bidirectional NAT limits.

## 7. MyCobot specifics

- MyCobot 280 Pi usually exposes a **TCP socket on 9000** (pymycobot `MyCobot280Socket(ip, 9000)`).
- You can:
  - Connect directly from Windows: `MyCobot280Socket("<Pi-IP>", 9000)`.
  - Or create a TCP 9000 → Pi:9000 forward if you want to go through Windows.
- Quick check:
  ```powershell
  Test-NetConnection <IP-Pi> -Port 9000
  ```
  or PortBridge → Overview → forward → Check.
- PortBridge does not need to be installed on the Pi. A 2GB Pi should only run the driver/ROS nodes headless.
- If you use ROS 2 on the Pi, avoid graphical nodes (RViz) on the Pi; use rosbridge to view data on Windows.
- Firmware/ATOM/UART: do not change without approval (per the MyCobot project rules).

## 8. Testing each direction

| Test | Command | Expectation |
|---|---|---|
| Windows → Pi TCP | `Test-NetConnection <pi> -Port 22` | TcpTestSucceeded: True |
| Windows → Pi 9090 | `Test-NetConnection <pi> -Port 9090` | True if rosbridge is running |
| Pi → Windows | From the Pi: `curl http://<gateway-Windows>:8000` | Returns data if the firewall is open correctly |
| WSL → Pi | `curl http://<pi>:9090` or `ros2 topic list` | Depends on the DDS configuration |
| LAN → WSL | `http://<IP-Windows>:3000` | Forward Active + correct firewall |
| Multicast | `ros2 multicast receive` / `send` | Usually fails across WSL2 NAT |

## 9. Quick diagnostics

In WSL:

```bash
ip -4 addr show eth0
ip route show default
ss -tuln
ros2 daemon stop; ros2 daemon start
ros2 topic list
```

On the Pi:

```bash
hostname -I
ss -tuln
sudo ufw status verbose
ros2 topic list
```

PortBridge:

- **Discovery → WSL & services → Scan services**.
- **Logs** for portproxy/firewall errors.
- **Recipes → ROS 2** generates config files for the current IP.
- **Settings → Auto sync/Auto-start WSL**.

## 10. Practical conclusion

1. If the goal is **controlling/viewing MyCobot**, use **rosbridge + a web dashboard** or **SSH**; do not force DDS across NAT.
2. If the goal is **distributed ROS 2 development**, use **Tailscale** or run nodes on the Pi and control them over rosbridge/SSH.
3. If you still want to try DDS, use **Discovery Server + initial peers** and accept that it may only work in one direction.
4. PortBridge handles TCP/firewall/WSL IP; DDS still requires understanding the real network limits.
