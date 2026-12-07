'use strict';

const { isIpv4, clampInt } = require('./util.cjs');

function toWslPath(winPath) {
  const text = String(winPath || '');
  const match = text.match(/^([A-Za-z]):[\\/](.*)$/);
  if (!match) return text.replace(/\\/g, '/');
  return `/mnt/${match[1].toLowerCase()}/${match[2].replace(/\\/g, '/')}`;
}

function fastddsXml(peerIp, peerLabel) {
  return `<?xml version="1.0" encoding="UTF-8" ?>
<!--
  ${peerLabel}
  Fast DDS unicast peer cho MyCobot.
  Dùng: export FASTRTPS_DEFAULT_PROFILES_FILE=<duong-dan-file-nay>
-->
<profiles xmlns="http://www.eprosima.com/XMLSchemas/fastRTPS_Profiles">
  <participant profile_name="mycobot_unicast" is_default_profile="true">
    <rtps>
      <builtin>
        <initialPeersList>
          <locator>
            <udpv4>
              <address>${peerIp}</address>
            </udpv4>
          </locator>
        </initialPeersList>
      </builtin>
    </rtps>
  </participant>
</profiles>
`;
}

function cycloneddsXml(peerIp, peerLabel) {
  return `<?xml version="1.0" encoding="UTF-8" ?>
<!--
  ${peerLabel}
  CycloneDDS unicast peer cho MyCobot.
  Dùng: export CYCLONEDDS_URI=file://<duong-dan-file-nay>
-->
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
        <Peer address="${peerIp}"/>
      </Peers>
    </Discovery>
  </Domain>
</CycloneDDS>
`;
}

function wslBash({ piIp, windowsIp, domainId, fastddsPath, cycloneddsPath, mode }) {
  const lines = [
    '# Chạy trong WSL (Ubuntu). Nguồn ROS2 trước khi dùng:',
    '#   source /opt/ros/humble/setup.bash',
    `export ROS_DOMAIN_ID=${domainId}`,
    'export ROS_LOCALHOST_ONLY=0',
  ];
  if (mode === 'cyclonedds') {
    lines.push('export RMW_IMPLEMENTATION=rmw_cyclonedds_cpp');
    lines.push(`export CYCLONEDDS_URI="file://${cycloneddsPath}"`);
  } else {
    lines.push('export RMW_IMPLEMENTATION=rmw_fastrtps_cpp');
    lines.push(`export FASTRTPS_DEFAULT_PROFILES_FILE="${fastddsPath}"`);
  }
  lines.push(
    '# Kiểm tra:',
    '#   ros2 topic list',
    '#   ros2 run demo_nodes_cpp talker',
    '',
    `# Pi: ${piIp} - Windows LAN: ${windowsIp || '(không xác định)'}`,
    '# Lưu ý: WSL2 trên Windows 10 dùng NAT, multicast không qua LAN.'
  );
  return `${lines.join('\n')}\n`;
}

function piBash({ piIp, windowsIp, domainId, mode, wslFastddsPath, wslCycloneddsPath }) {
  const lines = [
    '#!/usr/bin/env bash',
    '# Chạy trên Raspberry Pi (ROS2 Humble, nguồn /opt/ros/humble/setup.bash)',
    `export ROS_DOMAIN_ID=${domainId}`,
    'export ROS_LOCALHOST_ONLY=0',
  ];
  if (mode === 'cyclonedds') {
    lines.push('export RMW_IMPLEMENTATION=rmw_cyclonedds_cpp');
    lines.push('export CYCLONEDDS_URI=file://$HOME/mycobot_cyclonedds.xml');
  } else {
    lines.push('export RMW_IMPLEMENTATION=rmw_fastrtps_cpp');
    lines.push('export FASTRTPS_DEFAULT_PROFILES_FILE=$HOME/mycobot_fastdds.xml');
  }
  lines.push(
    '',
    '# File XML trên Pi phải trỏ initial peer về IP LAN của Windows:',
    `#   ${windowsIp || '<IP-LAN-WINDOWS>'}`,
    `# WSL phía Windows dùng peer ${piIp}; file WSL (nếu cần):`,
    `#   ${wslFastddsPath || ''}`,
    `#   ${wslCycloneddsPath || ''}`,
    '#',
    '# Mở firewall UDP trên Pi cho dải DDS (ví dụ):',
    '#   sudo ufw allow 7400:7500/udp',
    '#   sudo ufw allow 11811/udp'
  );
  return `${lines.join('\n')}\n`;
}

function windowsPs({ domainId, mode, fastddsWinPath, cycloneddsWinPath }) {
  const lines = [
    '# Chạy trong PowerShell trên Windows (nếu có ROS2 native)',
    `$env:ROS_DOMAIN_ID = '${domainId}'`,
    "$env:ROS_LOCALHOST_ONLY = '0'",
  ];
  if (mode === 'cyclonedds') {
    lines.push("$env:RMW_IMPLEMENTATION = 'rmw_cyclonedds_cpp'");
    lines.push(`$env:CYCLONEDDS_URI = 'file:///${String(cycloneddsWinPath || '').replace(/\\/g, '/')}'`);
  } else {
    lines.push("$env:RMW_IMPLEMENTATION = 'rmw_fastrtps_cpp'");
    lines.push(`$env:FASTRTPS_DEFAULT_PROFILES_FILE = '${String(fastddsWinPath || '').replace(/'/g, "''")}'`);
  }
  lines.push('# Kiểm tra: ros2 topic list');
  return `${lines.join('\n')}\n`;
}

function discoveryServer({ piIp, domainId, windowsIp }) {
  return `# === CÁCH KHUYÊN DÙNG KHI QUA WSL2 NAT ===
# 1) Trên Raspberry Pi: chạy Fast DDS Discovery Server (giữ terminal mở)
fastdds discovery -i 0 -l 0.0.0.0 -p 11811

# Nếu chưa có lệnh fastdds:
#   sudo apt install ros-humble-fastrtps-tools

# 2) Trên WSL/Windows: trỏ client về discovery server
export ROS_DOMAIN_ID=${domainId}
export ROS_DISCOVERY_SERVER=${piIp}:11811
export ROS_LOCALHOST_ONLY=0

# 3) Kiểm tra
ros2 topic list

# 4) Firewall Pi (nếu bật ufw)
sudo ufw allow 11811/udp
sudo ufw allow 7400:7500/udp

# Ghi chú:
# - Discovery Server chỉ hỗ trợ tìm nhau; dữ liệu DDS vẫn đi unicast UDP hai chiều.
# - WSL2 NAT trên Windows 10 chặn gói từ Pi chủ động vào WSL. Vì vậy nếu
#   subscriber nằm trong WSL và publisher trên Pi, hãy thử thêm initial peers
#   hai phía, hoặc dùng rosbridge/Tailscale (ổn định nhất).
# - Windows LAN IP hiện tại: ${windowsIp || '(chưa xác định)'}
`;
}

function rosbridge({ piIp }) {
  return `# === ROSBRIDGE - CÁCH ỔN ĐỊNH NHẤT QUA LAN ===
# Trên Pi:
sudo apt install ros-humble-rosbridge-suite
ros2 launch rosbridge_server rosbridge_websocket_launch.xml

# Từ Windows/WSL/browser:
#   ws://${piIp}:9090
# Ví dụ roslib/roslibjs, Foxglove, web dashboard của bạn.
# Cổng 9090 là TCP nên có thể mở bằng PortBridge nếu cần.

# Kiểm tra nhanh từ Windows:
Test-NetConnection ${piIp} -Port 9090
`;
}

function generate(input = {}) {
  const piIp = String(input.piIp || '').trim();
  if (!isIpv4(piIp)) throw new Error('IP Raspberry Pi không hợp lệ.');
  const windowsIp = isIpv4(input.windowsIp) ? String(input.windowsIp) : '';
  const domainId = clampInt(input.domainId, 0, 232, 42);
  const middleware = input.middleware === 'cyclonedds' ? 'cyclonedds' : 'fastdds';
  const mode = middleware;
  const dataRoot = String(input.dataDir || '').trim();
  const generatedDir = dataRoot ? `${dataRoot}\\ros2` : '<data-dir>\\ros2';
  const fastddsWinPath = `${generatedDir}\\fastdds_wsl.xml`;
  const cycloneddsWinPath = `${generatedDir}\\cyclonedds_wsl.xml`;
  const fastddsWslPath = toWslPath(fastddsWinPath);
  const cycloneddsWslPath = toWslPath(cycloneddsWinPath);

  const files = [
    {
      name: 'fastdds_wsl.xml',
      label: 'Fast DDS - WSL trỏ về Pi',
      language: 'xml',
      content: fastddsXml(piIp, 'Đặt file này trên Windows/WSL, peer là Raspberry Pi.'),
    },
    {
      name: 'fastdds_pi.xml',
      label: 'Fast DDS - Pi trỏ về Windows',
      language: 'xml',
      content: fastddsXml(windowsIp || '<IP-LAN-WINDOWS>', 'Đặt file này trên Pi, peer là IP LAN của Windows.'),
    },
    {
      name: 'cyclonedds_wsl.xml',
      label: 'CycloneDDS - WSL trỏ về Pi',
      language: 'xml',
      content: cycloneddsXml(piIp, 'Đặt file này trên Windows/WSL, peer là Raspberry Pi.'),
    },
    {
      name: 'cyclonedds_pi.xml',
      label: 'CycloneDDS - Pi trỏ về Windows',
      language: 'xml',
      content: cycloneddsXml(windowsIp || '<IP-LAN-WINDOWS>', 'Đặt file này trên Pi, peer là IP LAN của Windows.'),
    },
    {
      name: 'wsl_env.sh',
      label: 'Biến môi trường WSL',
      language: 'bash',
      content: wslBash({ piIp, windowsIp, domainId, fastddsPath: fastddsWslPath, cycloneddsPath: cycloneddsWslPath, mode }),
    },
    {
      name: 'pi_env.sh',
      label: 'Biến môi trường Pi',
      language: 'bash',
      content: piBash({ piIp, windowsIp, domainId, mode, wslFastddsPath: fastddsWslPath, wslCycloneddsPath: cycloneddsWslPath }),
    },
    {
      name: 'windows_env.ps1',
      label: 'PowerShell (Windows ROS2)',
      language: 'powershell',
      content: windowsPs({ domainId, mode, fastddsWinPath, cycloneddsWinPath }),
    },
    {
      name: 'discovery_server.sh',
      label: 'Discovery Server',
      language: 'bash',
      content: discoveryServer({ piIp, domainId, windowsIp }),
    },
    {
      name: 'rosbridge.sh',
      label: 'rosbridge (khuyên dùng)',
      language: 'bash',
      content: rosbridge({ piIp }),
    },
  ];

  return {
    piIp,
    windowsIp,
    domainId,
    middleware,
    generatedDir,
    files,
    recommendations: [
      {
        title: 'rosbridge qua TCP 9090',
        level: 'best',
        text: 'Ổn định nhất khi WSL2 NAT: Pi chạy rosbridge_server, client kết nối ws://' + piIp + ':9090. Không phụ thuộc multicast/DDS.',
      },
      {
        title: 'Fast DDS Discovery Server',
        level: 'good',
        text: 'Giảm phụ thuộc multicast. Chạy discovery server trên Pi cổng 11811 và cấu hình unicast peers hai phía.',
      },
      {
        title: 'WSL2 Windows 10 không có mirrored networking',
        level: 'warn',
        text: 'Multicast DDS không đi qua NAT. Nếu cần ROS2 hai chiều ổn định, dùng Tailscale/ZeroTier hoặc chạy node trên Pi rồi điều khiển qua rosbridge/SSH.',
      },
    ],
    notes: [
      'File XML pi_* dùng để copy sang Pi; peer là IP LAN của Windows (có thể đổi nếu IP thay đổi).',
      'PortBridge không tự sửa firewall trên Pi. Mở UDP 7400-7500 và 11811 bằng ufw nếu cần.',
      'Với DDS, chỉ port forward TCP không đủ. UDP relay của app chỉ hoạt động với luồng do phía client khởi tạo.',
    ],
  };
}

module.exports = { generate, toWslPath, fastddsXml, cycloneddsXml };
