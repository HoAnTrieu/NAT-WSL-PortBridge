'use strict';

(() => {
  const TOKEN = document.querySelector('meta[name="pf-token"]').getAttribute('content');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const byId = (id) => document.getElementById(id);

  let DATA = null;
  const UI = {
    view: 'overview',
    modalOpen: false,
    confirmResolve: null,
    sse: null,
    live: false,
    liveText: 'Đang kết nối',
    busy: new Set(),
    filters: { pf: 'all', pfQuery: '', fwQuery: '', winQuery: '', logLevel: 'all', logQuery: '' },
    discTab: 'wsl',
    lanIface: null,
    lanPorts: '',
    scanning: false,
    services: null,
    servicesLoading: false,
    servicesDistro: '',
    wslHost: null,
    wslHostFor: '',
    wslHostLoading: false,
    ros2: null,
    ros2Tab: 0,
    ros2Written: [],
    integration: null,
    integrationLoading: false,
    prefilled: false,
    zoom: 1,
    zoomMode: 'manual',
    hostAttemptAt: 0,
  };

  // ---------------------------------------------------------------- i18n
  const LOCALE_KEY = 'portbridge.locale';
  const SUPPORTED_LOCALES = ['vi', 'en'];

  // Vietnamese is the source language. English is looked up by the exact
  // Vietnamese string (with optional {placeholders}); this keeps call sites
  // readable and makes DOM fallback translation possible without rewriting
  // the static HTML.
  const EN = {
    // shell / navigation
    'Bảng điều khiển': 'Dashboard',
    'Tổng quan': 'Overview',
    'Kết nối': 'Network',
    'Chuyển tiếp cổng': 'Port forwarding',
    'Bảo mật': 'Security',
    'Tường lửa': 'Firewall',
    'Mạng': 'Network',
    'Khám phá': 'Discovery',
    'Công thức': 'Recipes',
    'Tích hợp': 'Integrations',
    'Chẩn đoán': 'Diagnostics',
    'Nhật ký': 'Logs',
    'Trợ giúp': 'Help',
    'Thông tin': 'Info',
    'Hệ thống': 'System',
    'Cài đặt & MCP': 'Settings & MCP',
    'Không gian làm việc': 'Workspace',
    'Mở menu': 'Open menu',
    'Đổi giao diện sáng/tối': 'Toggle light/dark theme',
    'Cài đặt': 'Settings',
    'Dừng daemon (thoát hẳn)': 'Stop daemon (quit)',
    'Thu phóng giao diện': 'Interface zoom',
    'Thu nhỏ (Ctrl -)': 'Zoom out (Ctrl -)',
    'Về 100%': 'Back to 100%',
    'Phóng to (Ctrl +)': 'Zoom in (Ctrl +)',
    'Fit theo màn hình': 'Fit to screen',
    'Quét lại toàn bộ': 'Rescan everything',
    'Mở cổng': 'Open port',
    'Mở cổng mới': 'Open new port',
    'Chuyển tiếp của bạn': 'Your forwards',
    'Tự động cập nhật theo IP WSL': 'Automatically follows the WSL IP',
    'Xem tất cả': 'View all',
    'Thiết bị & Pi': 'Devices & Pi',
    'Thiết bị tìm thấy trong LAN': 'Devices found on the LAN',
    'Hoạt động gần đây': 'Recent activity',
    'Nhật ký ứng dụng': 'App log',
    'Tìm theo tên, cổng, distro...': 'Search by name, port, distro...',
    'Tất cả': 'All',
    'Cần chú ý': 'Needs attention',
    'Đồng bộ': 'Sync',
    'Thêm cổng': 'Add port',
    'Portproxy bên ngoài app': 'Portproxy outside the app',
    'Rule có sẵn trên Windows (netsh) — có thể nhập vào app để quản lý': 'Existing Windows rules (netsh) — import them into the app to manage',
    'Tìm rule, cổng, profile...': 'Search rule, port, profile...',
    'Rule firewall': 'Firewall rule',
    'Rule do PortBridge quản lý': 'Rules managed by PortBridge',
    'Rule của forward được tạo/xóa tự động theo cấu hình': 'Forward rules are created/deleted automatically from config',
    'Rule mồ côi': 'Orphan rules',
    'Rule có tiền tố của app nhưng không còn cấu hình tương ứng': 'App-prefixed rules with no matching config',
    'WSL & dịch vụ': 'WSL & services',
    'Quét LAN': 'Scan LAN',
    'Windows & cổng': 'Windows & ports',
    'Distro WSL': 'WSL distro',
    'WSL → Windows': 'WSL → Windows',
    'Địa chỉ Windows nhìn thấy từ trong WSL': 'Windows address as seen from WSL',
    'Dịch vụ đang lắng nghe trong WSL': 'Services listening in WSL',
    'Chọn một distro đang chạy để quét': 'Select a running distro to scan',
    'Quét': 'Scan',
    'Quét thiết bị trong LAN': 'Scan devices on the LAN',
    'Tìm Pi, máy chủ, thiết bị ROS và dịch vụ đang mở': 'Find Pi, hosts, ROS devices, and open services',
    'Card mạng / dải quét': 'Network adapter / scan range',
    'Cổng bổ sung (tuỳ chọn)': 'Extra ports (optional)',
    'Bắt đầu quét': 'Start scan',
    'Quét /24 quanh IP card mạng, tối đa ~45 giây.': 'Scan /24 around the adapter IP, up to ~45 seconds.',
    'Thiết bị tìm thấy': 'Devices found',
    'Thiết bị đã lưu': 'Saved devices',
    'Đặt một thiết bị làm Pi để điền sẵn công thức': 'Set a device as Pi to prefill recipes',
    'Địa chỉ mạng': 'Network addresses',
    'Windows, WSL và card mạng': 'Windows, WSL, and network adapters',
    'Gợi ý bảo mật': 'Security tips',
    'Mở firewall có kiểm soát': 'Open the firewall with limits',
    'Cổng đang mở trên Windows': 'Open ports on Windows',
    'Dịch vụ lắng nghe trên máy Windows': 'Services listening on this Windows machine',
    'Lọc tiến trình/cổng': 'Filter process/port',
    'Công thức chỉ là điểm bắt đầu — mọi cổng TCP/UDP đều dùng được cho bất kỳ dự án nào.': 'Recipes are just a starting point — any TCP/UDP port works for any project.',
    'Giải thích & bảo mật': 'Help & security',
    'Công thức nhanh': 'Quick recipes',
    'Bấm để mở form đã điền sẵn': 'Click to open a prefilled form',
    'ROS 2 / MyCobot qua WSL2 NAT': 'ROS 2 / MyCobot over WSL2 NAT',
    'Sinh cấu hình Fast DDS / CycloneDDS, discovery server và rosbridge': 'Generate Fast DDS / CycloneDDS config, discovery server, and rosbridge',
    'IP Raspberry Pi': 'Raspberry Pi IP',
    'IP LAN của Windows': 'Windows LAN IP',
    'Tự phát hiện': 'Auto-detect',
    'Middleware': 'Middleware',
    'Fast DDS (mặc định)': 'Fast DDS (default)',
    'Tạo cấu hình': 'Generate config',
    'Kiểm tra Pi :9090': 'Check Pi :9090',
    'Mở UDP DDS': 'Open UDP DDS',
    'File được ghi vào thư mục dữ liệu của app.': 'Files are written to the app data folder.',
    'TRỢ GIÚP & THÔNG TIN': 'HELP & INFO',
    'Mọi thứ về PortBridge': 'Everything about PortBridge',
    'Giải thích tính năng, giới hạn WSL2, bảo mật và cách xử lý nhanh — gom một chỗ để các trang chính gọn hơn.': 'Features, WSL2 limits, security, and quick fixes — collected in one place.',
    'Bắt đầu nhanh': 'Quick start',
    'TCP, UDP và portproxy': 'TCP, UDP, and portproxy',
    'Tự động theo WSL và trạng thái': 'Automation with WSL and status',
    'Đóng app / tắt daemon': 'Closing the app / stopping the daemon',
    'Firewall, profile và RemoteAddress': 'Firewall, profiles, and RemoteAddress',
    'WSL2 NAT, ROS 2 và MyCobot': 'WSL2 NAT, ROS 2, and MyCobot',
    'Bảo mật': 'Security',
    'MCP cho agent': 'MCP for agents',
    'Tài liệu & dữ liệu': 'Docs & data',
    'Hành vi tự động': 'Automatic behavior',
    'Áp dụng cho mọi dự án': 'Applies to every project',
    'Cho OpenCode/Claude/Cursor điều khiển app bằng tool': 'Let OpenCode/Claude/Cursor control the app with tools',
    'Khởi động cùng Windows': 'Start with Windows',
    'Task Scheduler, chạy quyền cao nhất': 'Task Scheduler, elevated',
    'Vị trí & phiên bản': 'Paths & version',
    'Vùng nguy hiểm': 'Danger zone',
    'Thao tác ảnh hưởng hệ thống': 'Actions that affect the system',

    // presets / status / kinds
    'SSH vào WSL': 'SSH to WSL',
    'TCP tới Pi': 'TCP to Pi',
    'Hoạt động': 'Active',
    'Chờ WSL': 'Waiting for WSL',
    'Đang bật': 'Enabled',
    'Cần Admin': 'Needs Admin',
    'Lỗi': 'Error',
    'Đã tắt': 'Off',
    'Chưa rõ': 'Unknown',
    'Đang chạy': 'Running',
    'Đã dừng': 'Stopped',
    'Đang cài': 'Installing',
    'Đang gỡ': 'Uninstalling',
    'Đang chuyển': 'Converting',
    'Đang khởi động': 'Starting',
    'Không rõ': 'Unknown',
    'Thiết bị': 'Device',
    'mặc định': 'default',
    'đang chạy': 'running',
    'chưa rõ': 'unknown',

    // time / live / toast / theme
    'vừa xong': 'just now',
    '{s}s trước': '{s}s ago',
    '{m} phút trước': '{m} min ago',
    '{h} giờ trước': '{h} h ago',
    '{n} ngày trước': '{n} d ago',
    'Đang kết nối': 'Connecting',
    'Đã kết nối': 'Connected',
    'Mất kết nối': 'Disconnected',
    'Đang kết nối lại...': 'Reconnecting...',
    'Đang chờ Admin...': 'Waiting for Admin...',
    'Xác nhận': 'Confirm',
    'Hủy': 'Cancel',
    'Tối': 'Dark',
    'Sáng': 'Light',
    'Đã copy vào clipboard': 'Copied to clipboard',
    'Không copy được': 'Copy failed',
    'Đang quét...': 'Scanning...',
    'Đang quét': 'Scanning',
    '{on} đang bật / {total} cấu hình': '{on} enabled / {total} configured',
    'Chưa chạy': 'Not running',
    '{n} mong muốn': '{n} desired',
    '{n} thiết bị': '{n} devices',
    'Chưa đặt Pi': 'No Pi set',
    'Chưa Admin': 'Not admin',
    'Quyền Administrator': 'Administrator rights',
    'Chưa có quyền Admin': 'No admin rights',
    'Có lỗi': 'Error',
    'Đã đồng bộ': 'Synced',
    'Đang đồng bộ': 'Syncing',
    'Đang đồng bộ...': 'Syncing...',
    'Chưa có quyền Administrator — portproxy và firewall sẽ không được áp dụng.': 'Administrator rights are missing — portproxy and firewall will not be applied.',
    'Chạy lại với Admin': 'Relaunch as Admin',
    'Đồng bộ gần nhất có lỗi: {error}': 'Last sync failed: {error}',
    'Thử lại': 'Retry',
    'Bật/tắt forward': 'Enable/disable forward',
    'Kiểm tra kết nối': 'Check connection',
    'Sửa': 'Edit',
    'Xóa': 'Delete',

    // overview / ports / firewall
    'Chưa có cổng nào': 'No ports yet',
    'Mở dịch vụ trong WSL ra LAN hoặc chuyển tiếp tới một thiết bị khác.': 'Expose a WSL service to the LAN or forward to another device.',
    'Mở cổng đầu tiên': 'Open first port',
    'IP WSL {ip} · {n} đang chạy': 'WSL IP {ip} · {n} running',
    'Chưa có distro nào chạy': 'No running distro',
    'Chưa thấy WSL': 'WSL not found',
    'Cài WSL và ít nhất một distro Ubuntu, sau đó quét lại.': 'Install WSL and at least one Ubuntu distro, then rescan.',
    'Quét lại': 'Rescan',
    'chưa có IP': 'no IP',
    'Quét dịch vụ': 'Scan services',
    'Tắt': 'Stop',
    'Khởi động': 'Start',
    'Chưa có thiết bị': 'No devices yet',
    'Quét LAN để tìm Raspberry Pi và các máy chủ khác.': 'Scan the LAN to find Raspberry Pi and other hosts.',
    'Chưa có hoạt động.': 'No activity yet.',
    'Chưa có chuyển tiếp': 'No forwards yet',
    'Bắt đầu với SSH, web dev hoặc một cổng bất kỳ.': 'Start with SSH, web dev, or any port.',
    '{n} hoạt động': '{n} active',
    '{n} đang chờ': '{n} waiting',
    '{n} lỗi': '{n} errors',
    '{n} cấu hình': '{n} configured',
    'Đồng bộ {time}': 'Synced {time}',
    'Không có kết quả': 'No results',
    'Thử đổi bộ lọc hoặc từ khóa tìm kiếm.': 'Try changing the filter or search term.',
    'Lắng nghe': 'Listen',
    'Đích': 'Target',
    'Nhập vào app': 'Import to app',
    'Chưa hỗ trợ quản lý IPv6': 'IPv6 is not manageable',
    'Không có rule portproxy nào ngoài app.': 'No portproxy rules outside the app.',
    '{applied}/{total} đã áp dụng': '{applied}/{total} applied',
    '{n} rule thực tế': '{n} actual rules',
    'Cần Admin để tạo/sửa': 'Needs Admin to create/edit',
    'Chưa có rule nào': 'No rules yet',
    'Rule sẽ xuất hiện khi bạn bật firewall cho một forward hoặc thêm rule thủ công.': 'Rules appear when you enable firewall for a forward or add one manually.',
    'Thêm rule': 'Add rule',
    'Rule': 'Rule',
    'Giao thức / cổng': 'Protocol / port',
    'Profile': 'Profile',
    'Nguồn': 'Source',
    'Trạng thái': 'Status',
    'Thủ công': 'Manual',
    'Đã áp dụng': 'Applied',
    'Thiếu': 'Missing',
    'đã tắt trong cấu hình': 'disabled in config',
    'địa chỉ hiện tại': 'current address',
    'Firewall inbound không cần khi chỉ lắng nghe trên máy này (127.0.0.1).': 'Inbound firewall is not needed when listening only on this machine (127.0.0.1).',
    'Bỏ lưu thiết bị?': 'Remove saved device?',
    'Thiết bị {ip} sẽ bị xóa khỏi danh sách đã lưu.': '{ip} will be removed from saved devices.',
    'Không có cổng đang mở': 'No open ports',
    'Không thấy tiến trình nào đang lắng nghe TCP trên Windows.': 'No process is listening for TCP on Windows.',
    'sẽ được tạo ở lần đồng bộ tới': 'will be created on the next sync',
    'Bật/tắt rule': 'Toggle rule',
    'Cổng': 'Port',
    'Không có rule mồ côi.': 'No orphan rules.',
    'Cần Admin để dọn rule.': 'Needs Admin to clean up rules.',

    // discovery
    '{name} · IP {ip} · {running}/{total} đang chạy': '{name} · IP {ip} · {running}/{total} running',
    '{n} distro · chưa có distro chạy': '{n} distros · no running distro',
    'Chưa thấy distro WSL': 'No WSL distro found',
    'Cài WSL và một distro Ubuntu rồi bấm quét lại.': 'Install WSL and an Ubuntu distro, then rescan.',
    'Windows host': 'Windows host',
    'Chưa xác định': 'Unknown',
    'Dịch vụ trên Windows truy cập từ WSL qua {url}. Firewall Windows vẫn có thể chặn — hãy tạo rule giới hạn trong subnet WSL.': 'Windows services are reachable from WSL via {url}. Windows Firewall may still block it — create a rule limited to the WSL subnet.',
    'Cấp quyền WSL → Windows': 'Grant WSL → Windows',
    'Kiểm tra lại': 'Check again',
    'Copy IP': 'Copy IP',
    'Nếu WSL truy cập được LAN trực tiếp, không cần port forward cho chiều WSL → LAN. Chỉ cần mở firewall trên máy đích.': 'If WSL can reach the LAN directly, no port forward is needed for WSL → LAN. Just open the firewall on the target machine.',
    ' (đã tắt)': ' (stopped)',
    '{n} dịch vụ · {distro} · quét lúc {time}': '{n} services · {distro} · scanned at {time}',
    'Giao thức': 'Protocol',
    'Địa chỉ': 'Address',
    'Tên gợi ý': 'Suggested name',
    'Tạo forward': 'Create forward',
    'Dịch vụ': 'Service',
    'Không thấy dịch vụ': 'No services found',
    'Distro đang chạy nhưng chưa có tiến trình nào lắng nghe, hoặc thiếu ss/netstat.': 'The distro is running but nothing is listening, or ss/netstat is missing.',
    'Chưa quét dịch vụ': 'Services not scanned',
    'Chọn distro và bấm Quét để xem các cổng đang mở bên trong WSL.': 'Select a distro and press Scan to see open ports inside WSL.',
    'Sẽ quét {cidr} trên {name}. Tối đa ~45 giây.': 'Will scan {cidr} on {name}. Up to ~45 seconds.',
    'Chưa có card mạng.': 'No network adapter.',
    '{n} thiết bị · {s}s · {cidr}': '{n} devices · {s}s · {cidr}',
    'Chưa quét': 'Not scanned',
    'Loại': 'Type',
    'Cổng mở': 'Open ports',
    'Banner': 'Banner',
    'Lưu': 'Save',
    'Đặt làm Pi': 'Set as Pi',
    'Không tìm thấy thiết bị': 'No devices found',
    'Thử chọn card mạng khác hoặc kiểm tra kết nối LAN.': 'Try another network adapter or check the LAN connection.',
    'Chưa quét LAN': 'LAN not scanned',
    'Chọn card mạng và bấm Bắt đầu quét để tìm Pi, máy chủ và cổng đang mở.': 'Choose a network adapter and press Start scan to find Pi, hosts, and open ports.',
    'Lưu {time}': 'Saved {time}',
    'Bỏ lưu': 'Unsave',
    'Chưa lưu thiết bị nào.': 'No saved devices.',
    'WSL distro': 'WSL distro',
    'WSL IP': 'WSL IP',
    'WSL gateway': 'WSL gateway',
    'WSL adapter': 'WSL adapter',
    'WSL subnet': 'WSL subnet',
    'Mở firewall WSL → Windows': 'Open WSL → Windows firewall',
    'Rule WSL → Windows nên đặt RemoteAddress = subnet WSL (ví dụ {cidr}).': 'The WSL → Windows rule should set RemoteAddress to the WSL subnet (for example {cidr}).',
    'Không cần mở portproxy cho chiều WSL → Windows; chỉ cần firewall.': 'No portproxy is needed for WSL → Windows; only a firewall rule.',
    'Bind dịch vụ Windows vào 0.0.0.0 hoặc IP WSL adapter nếu cần WSL gọi tới.': 'Bind the Windows service to 0.0.0.0 or the WSL adapter IP if WSL needs to call it.',
    'Kiểm tra bằng curl http://{host}:&lt;port&gt; từ WSL.': 'Test with curl http://{host}:&lt;port&gt; from WSL.',
    'Không có cổng phù hợp': 'No matching ports',
    'Thử từ khóa khác.': 'Try another keyword.',
    'Tiến trình': 'Process',
    'Hiển thị 250 cổng đầu tiên.': 'Showing the first 250 ports.',

    // info / integrations / logs
    'Phiên bản': 'Version',
    'Runtime': 'Runtime',
    'Dữ liệu': 'Data',
    'Log': 'Log',
    'Có': 'Yes',
    'Chưa': 'No',
    'Điền IP Pi và bấm Tạo cấu hình. App sẽ sinh file Fast DDS/CycloneDDS, script môi trường và hướng dẫn discovery server/rosbridge.': 'Enter the Pi IP and press Generate config. The app will produce Fast DDS/CycloneDDS files, environment scripts, and discovery server/rosbridge instructions.',
    'Đã ghi {n} file vào {dir}': 'Wrote {n} files to {dir}',
    'Copy': 'Copy',
    'Download': 'Download',
    'rosbridge qua TCP 9090': 'rosbridge over TCP 9090',
    'Ổn định nhất khi WSL2 NAT: Pi chạy rosbridge_server, client kết nối ws://{ip}:9090. Không phụ thuộc multicast/DDS.': 'Most stable with WSL2 NAT: Pi runs rosbridge_server, clients connect to ws://{ip}:9090. No multicast/DDS dependency.',
    'Fast DDS Discovery Server': 'Fast DDS Discovery Server',
    'Giảm phụ thuộc multicast. Chạy discovery server trên Pi cổng 11811 và cấu hình unicast peers hai phía.': 'Reduces multicast dependency. Run the discovery server on the Pi at port 11811 and configure unicast peers on both sides.',
    'WSL2 Windows 10 không có mirrored networking': 'WSL2 on Windows 10 has no mirrored networking',
    'Multicast DDS không đi qua NAT. Nếu cần ROS2 hai chiều ổn định, dùng Tailscale/ZeroTier hoặc chạy node trên Pi rồi điều khiển qua rosbridge/SSH.': 'Multicast DDS does not cross NAT. For stable two-way ROS2, use Tailscale/ZeroTier or run nodes on the Pi and control them via rosbridge/SSH.',
    'Fast DDS - WSL trỏ về Pi': 'Fast DDS - WSL points to Pi',
    'Fast DDS - Pi trỏ về Windows': 'Fast DDS - Pi points to Windows',
    'CycloneDDS - WSL trỏ về Pi': 'CycloneDDS - WSL points to Pi',
    'CycloneDDS - Pi trỏ về Windows': 'CycloneDDS - Pi points to Windows',
    'Biến môi trường WSL': 'WSL environment variables',
    'Biến môi trường Pi': 'Pi environment variables',
    'rosbridge (khuyên dùng)': 'rosbridge (recommended)',
    'File XML pi_* dùng để copy sang Pi; peer là IP LAN của Windows (có thể đổi nếu IP thay đổi).': 'The pi_* XML files are copied to the Pi; the peer is the Windows LAN IP (it can change).',
    'PortBridge không tự sửa firewall trên Pi. Mở UDP 7400-7500 và 11811 bằng ufw nếu cần.': 'PortBridge does not modify the Pi firewall. Open UDP 7400-7500 and 11811 with ufw if needed.',
    'Với DDS, chỉ port forward TCP không đủ. UDP relay của app chỉ hoạt động với luồng do phía client khởi tạo.': 'For DDS, TCP port forwarding alone is not enough. The app UDP relay only works with client-initiated flows.',
    'Không có log phù hợp': 'No matching logs',
    'Thử đổi bộ lọc hoặc thao tác một hành động.': 'Try changing the filter or performing an action.',
    '{n} dòng · file: ': '{n} lines · file: ',
    '{n} log trong bộ đệm': '{n} logs in buffer',

    // settings
    'Ngôn ngữ': 'Language',
    'Chọn ngôn ngữ hiển thị của giao diện.': 'Choose the interface display language.',
    'Tự động đồng bộ': 'Auto sync',
    'Cập nhật portproxy/firewall khi IP WSL đổi hoặc distro khởi động lại.': 'Update portproxy/firewall when the WSL IP changes or the distro restarts.',
    'Tự khởi động WSL khi cần': 'Auto-start WSL when needed',
    'Nếu chưa có distro chạy, tự bật distro được forward tham chiếu. Có thể tốn RAM trên máy 2 GB.': 'If no distro is running, start the one referenced by a forward. May use extra RAM on 2 GB machines.',
    'Mở trình duyệt khi khởi động': 'Open browser on startup',
    'Khi chạy thủ công; tác vụ nền sẽ không mở.': 'When run manually; background tasks will not open it.',
    'Bật firewall mặc định': 'Enable firewall by default',
    'Forward mới sẽ tự tạo rule inbound cho cổng lắng nghe.': 'New forwards automatically create an inbound rule for the listening port.',
    'Chu kỳ đồng bộ': 'Sync interval',
    '5–120 giây. WSL IP thay đổi sẽ được phát hiện trong chu kỳ này.': '5–120 seconds. WSL IP changes are detected within this interval.',
    'Profile firewall mặc định': 'Default firewall profile',
    'Private/Domain an toàn hơn Public.': 'Private/Domain is safer than Public.',
    'Giao diện': 'Appearance',
    'Sáng/tối, lưu theo trình duyệt.': 'Light/dark, saved in the browser.',
    'Đổi giao diện': 'Change theme',
    'Lưu cài đặt': 'Save settings',
    'Đang tắt': 'Off',
    'Tác vụ PortBridge chạy ẩn khi đăng nhập Windows với quyền cao nhất, để portproxy/firewall luôn sẵn sàng.': 'The PortBridge task runs hidden at Windows logon with elevated rights so portproxy/firewall are always ready.',
    'Tắt khởi động cùng Windows': 'Disable start with Windows',
    'Bật khởi động cùng Windows': 'Enable start with Windows',
    'Cần chạy app bằng Admin.': 'Run the app as Admin.',
    'Đã đăng ký Task Scheduler. Nếu bạn di chuyển thư mục app, hãy đăng ký lại.': 'Registered with Task Scheduler. Re-register if you move the app folder.',
    'Không kèm trong EXE — xem docs cạnh file gốc hoặc README.': 'Not bundled in the EXE — see docs next to the original file or README.',
    'Bản EXE: agent chạy PortBridge.exe --mcp. Không cần thư mục dự án hay Node/Bun bên cạnh.': 'EXE build: the agent runs PortBridge.exe --mcp. No project folder or Node/Bun needed alongside.',
    'Agent (OpenCode/Claude/Cursor) dùng MCP này để quét máy, mở cổng, cấp firewall và kiểm tra kết nối. Key: portbridge.': 'Agents (OpenCode/Claude/Cursor) use this MCP to scan the machine, open ports, grant firewall access, and test connections. Key: portbridge.',
    'Thêm vào OpenCode': 'Add to OpenCode',
    'Tải JSON': 'Download JSON',
    'Copy server path': 'Copy server path',
    'Config': 'Config',
    'Server': 'Server',
    'Tài liệu': 'Docs',
    'Uptime': 'Uptime',
    '{n} phút': '{n} min',
    'Dự án': 'Project',
    'Tải cấu hình': 'Download config',
    'Windows sẽ hỏi UAC.': 'Windows will ask for UAC.',
    'Dừng ứng dụng': 'Stop app',
    'Tắt daemon, giữ cấu hình.': 'Stop the daemon, keep the config.',
    'Copy log path': 'Copy log path',
    'Gửi log khi cần chẩn đoán.': 'Send logs when you need diagnostics.',

    // forward modal
    'Sửa chuyển tiếp': 'Edit forward',
    'LAN → WSL hoặc tới một IP cố định': 'LAN → WSL or a fixed IP',
    'Tên gợi nhớ': 'Display name',
    'Ví dụ: Web app WSL, SSH, Jupyter...': 'Example: WSL web app, SSH, Jupyter...',
    'TCP dùng netsh portproxy. UDP dùng relay của app.': 'TCP uses netsh portproxy. UDP uses the app relay.',
    'Địa chỉ lắng nghe': 'Listen address',
    '0.0.0.0 — mọi card mạng (LAN)': '0.0.0.0 — all adapters (LAN)',
    '127.0.0.1 — chỉ máy này': '127.0.0.1 — this machine only',
    'Cổng lắng nghe (Windows)': 'Listen port (Windows)',
    'Cổng đích': 'Target port',
    'Kiểu đích': 'Target type',
    'WSL (IP tự động)': 'WSL (auto IP)',
    'IP cố định (Pi, máy khác...)': 'Fixed IP (Pi, other machine...)',
    'Tự động (distro đang chạy)': 'Automatic (running distro)',
    'Trên Windows 10 các distro dùng chung một IP WSL.': 'On Windows 10 all distros share one WSL IP.',
    'IP đích': 'Target IP',
    'Forward tĩnh vẫn cần firewall nếu muốn thiết bị khác truy cập. Đích không cần là WSL.': 'Static forwards still need a firewall rule if other devices should access them. The target does not need to be WSL.',
    'Tự cập nhật IP WSL': 'Auto-update WSL IP',
    'Tạo firewall rule inbound': 'Create inbound firewall rule',
    'Profile firewall': 'Firewall profile',
    'Chỉ mở cổng cần thiết. Với UDP, relay chỉ hoạt động khi PortBridge đang chạy; gói do phía client khởi tạo.': 'Only open the ports you need. For UDP, the relay only runs while PortBridge is running; packets must be client-initiated.',
    'Lưu thay đổi': 'Save changes',
    'Cổng {port}': 'Port {port}',
    'Cổng phải nằm trong 1–65535.': 'Ports must be within 1–65535.',
    'Cần nhập IP đích cho forward tĩnh.': 'Enter a target IP for a static forward.',
    'Chọn ít nhất một profile firewall.': 'Select at least one firewall profile.',
    'Đã lưu thay đổi.': 'Changes saved.',
    'Đã tạo forward.': 'Forward created.',
    'Ghi đè portproxy bên ngoài?': 'Overwrite external portproxy?',
    'Cổng {port} đang có portproxy do công cụ khác tạo. Tiếp tục sẽ thay thế rule đó.': 'Port {port} has a portproxy created by another tool. Continuing will replace that rule.',
    'Ghi đè': 'Overwrite',

    // firewall / device modals
    'Sửa rule firewall': 'Edit firewall rule',
    'Tạo rule firewall': 'Create firewall rule',
    'Inbound allow — do PortBridge quản lý': 'Inbound allow — managed by PortBridge',
    'Tên rule': 'Rule name',
    'Ví dụ: WSL → Windows API': 'Example: WSL → Windows API',
    'Hỗ trợ số, dải, danh sách phân tách bằng dấu phẩy.': 'Supports numbers, ranges, and comma-separated lists.',
    'Nguồn được phép': 'Allowed source',
    'Mọi địa chỉ (LAN)': 'Any address (LAN)',
    'Chỉ subnet WSL': 'WSL subnet only',
    'Tùy chỉnh': 'Custom',
    'Giới hạn RemoteAddress giúp giảm rủi ro khi mở cổng.': 'Limiting RemoteAddress reduces risk when opening ports.',
    'Địa chỉ / CIDR': 'Address / CIDR',
    'Rule giới hạn ở subnet WSL hiện tại: {cidr}': 'Rule limited to the current WSL subnet: {cidr}',
    'Rule giới hạn ở subnet WSL hiện tại. Chưa phát hiện adapter WSL — hãy khởi động WSL trước.': 'Rule limited to the current WSL subnet. No WSL adapter detected — start WSL first.',
    'Rule này chỉ dành cho lưu lượng vào Windows. Không thay thế firewall trên Pi/thiết bị khác.': 'This rule only covers traffic into Windows. It does not replace the firewall on the Pi/other devices.',
    'Tạo rule': 'Create rule',
    'Cần nhập cổng.': 'Enter a port.',
    'Đã lưu rule firewall.': 'Firewall rule saved.',
    'Đã tạo rule firewall.': 'Firewall rule created.',
    'Lưu thiết bị': 'Save device',
    'Đặt làm Raspberry Pi / MyCobot': 'Set as Raspberry Pi / MyCobot',
    'Cổng mở: {ports}': 'Open ports: {ports}',
    'Đã lưu thiết bị.': 'Device saved.',

    // actions / dialogs / toasts
    'Đã quét lại hệ thống.': 'System rescan complete.',
    'Đã đồng bộ portproxy và firewall.': 'Portproxy and firewall synced.',
    'Xóa chuyển tiếp?': 'Delete forward?',
    'Forward {name} ({protocol} {port}) sẽ bị xóa cùng portproxy và firewall rule do app tạo.': 'Forward {name} ({protocol} {port}) will be deleted along with the portproxy and firewall rule created by the app.',
    'Đã xóa forward.': 'Forward deleted.',
    'Ghi đè rule bên ngoài?': 'Overwrite external rule?',
    'Cổng này đang có portproxy do công cụ khác tạo. Ghi đè sẽ thay thế rule đó.': 'This port has a portproxy created by another tool. Overwriting will replace that rule.',
    'Distro đang tắt. Hãy khởi động distro trước.': 'The distro is stopped. Start it first.',
    'Tìm thấy {n} dịch vụ trong {name}.': 'Found {n} services in {name}.',
    'Không tìm thấy card mạng để quét.': 'No network adapter found to scan.',
    'Quét xong: {n} thiết bị.': 'Scan complete: {n} devices.',
    'Cần nhập IP Raspberry Pi.': 'Enter the Raspberry Pi IP.',
    'Đã tạo cấu hình ROS 2.': 'ROS 2 config generated.',
    'Đã lưu cài đặt.': 'Settings saved.',
    'Tắt khởi động cùng Windows?': 'Disable start with Windows?',
    'Bật khởi động cùng Windows?': 'Enable start with Windows?',
    'PortBridge sẽ không tự chạy khi đăng nhập nữa. Cấu hình vẫn được giữ.': 'PortBridge will no longer start at logon. The configuration is kept.',
    'Tạo tác vụ Task Scheduler chạy ẩn với quyền cao nhất mỗi khi đăng nhập. Cần quyền Administrator.': 'Create a hidden Task Scheduler task with elevated rights at each logon. Administrator rights are required.',
    'Bật': 'Enable',
    'Đã bật khởi động cùng Windows.': 'Start with Windows enabled.',
    'Đã tắt khởi động cùng Windows.': 'Start with Windows disabled.',
    'Thêm MCP vào OpenCode?': 'Add MCP to OpenCode?',
    'PortBridge sẽ thêm key portbridge vào opencode.json và tạo file backup trước khi sửa.': 'PortBridge will add the portbridge key to opencode.json and create a backup before editing.',
    'Thêm MCP': 'Add MCP',
    'Đã thêm MCP. Backup: {path}': 'MCP added. Backup: {path}',
    'không có (file mới)': 'none (new file)',
    'Ứng dụng đã chạy với quyền Administrator.': 'The app is already running as Administrator.',
    'Chạy lại với quyền Admin?': 'Relaunch as Admin?',
    'Ứng dụng sẽ dừng, Windows hiện hộp thoại UAC và khởi động lại. Trang sẽ tự kết nối lại.': 'The app will stop, Windows will show a UAC prompt, and it will restart. The page reconnects automatically.',
    'Khởi động lại': 'Restart',
    'Đang khởi động lại...': 'Restarting...',
    'Không kết nối lại được. Hãy mở lại app từ Start Menu.': 'Could not reconnect. Open the app again from the Start Menu.',
    'Dừng PortBridge?': 'Stop PortBridge?',
    'Daemon sẽ dừng. Các portproxy đã tạo vẫn còn trên Windows; UDP relay sẽ tắt. Bạn có thể mở lại từ Start Menu.': 'The daemon will stop. Created portproxies remain on Windows; the UDP relay stops. You can reopen it from the Start Menu.',
    'Dừng': 'Stop',
    'Đã dừng ứng dụng.': 'App stopped.',
    'PortBridge đã dừng. Mở lại bằng shortcut ngoài Desktop hoặc Start Menu.': 'PortBridge stopped. Reopen it from the Desktop shortcut or Start Menu.',
    'Không tải được cấu hình.': 'Could not download the config.',
    'UDP relay không kiểm tra bằng TCP probe. Xem trạng thái relay trong danh sách.': 'UDP relay is not checked by TCP probe. See the relay status in the list.',
    'Cổng {port} phản hồi ({ms}ms).': 'Port {port} responded ({ms}ms).',
    'Cổng {port} không phản hồi. Kiểm tra service/target.': 'Port {port} did not respond. Check the service/target.',
    'Đã nhập portproxy vào app.': 'Portproxy imported into the app.',
    'Xóa portproxy ngoài app?': 'Delete external portproxy?',
    'Rule tại cổng {port} sẽ bị xóa khỏi Windows. Thao tác này không thể hoàn tác.': 'The rule at port {port} will be deleted from Windows. This cannot be undone.',
    'Xóa rule': 'Delete rule',
    'Đã xóa portproxy.': 'Portproxy deleted.',
    'Xóa rule firewall?': 'Delete firewall rule?',
    'Rule sẽ bị xóa khỏi Windows và khỏi cấu hình PortBridge.': 'The rule will be deleted from Windows and from the PortBridge config.',
    'Đã xóa rule firewall.': 'Firewall rule deleted.',
    'Xóa rule mồ côi?': 'Delete orphan rule?',
    'Rule {name} sẽ bị xóa khỏi Windows.': 'Rule {name} will be deleted from Windows.',
    'Đã xóa rule mồ côi.': 'Orphan rule deleted.',
    'Đã khởi động {name}{ip}.': 'Started {name}{ip}.',
    'Tắt WSL?': 'Stop WSL?',
    'Distro {name} sẽ dừng. Các forward WSL sẽ chuyển sang trạng thái chờ.': 'Distro {name} will stop. WSL forwards will move to waiting.',
    'Đã tắt WSL.': 'WSL stopped.',
    'Đã đặt {ip} làm Pi.': 'Set {ip} as Pi.',
    'Đã bỏ lưu thiết bị.': 'Device unsaved.',
    'Nhập IP Pi trước.': 'Enter the Pi IP first.',
    'Pi {ip}:9090 đang mở rosbridge.': 'Pi {ip}:9090 is serving rosbridge.',
    'Pi {ip}:9090 không phản hồi. Kiểm tra rosbridge/ufw.': 'Pi {ip}:9090 did not respond. Check rosbridge/ufw.',
    'Đã có rule UDP DDS.': 'UDP DDS rule already exists.',
    'Mở UDP cho DDS?': 'Open UDP for DDS?',
    'Tạo rule inbound UDP 7400-7500,11811 trên các profile mặc định. Chỉ dùng khi bạn thật sự chạy DDS trên Windows/WSL.': 'Create an inbound UDP rule for 7400-7500,11811 on the default profiles. Only use this if you actually run DDS on Windows/WSL.',
    'Đã tạo rule UDP DDS.': 'UDP DDS rule created.',
    'DDS unicast': 'DDS unicast',
    'Xóa log?': 'Clear logs?',
    'Chỉ xóa bộ đệm log trong bộ nhớ, file log trên đĩa được giữ.': 'Only the in-memory log buffer is cleared; the log file on disk is kept.',
    'Xóa log': 'Clear logs',
    'Đã xóa bộ đệm log.': 'Log buffer cleared.',
    'Đã fit giao diện: {n}%': 'Interface fit: {n}%',
    'Chưa kết nối được daemon. Đang thử lại...': 'Could not connect to the daemon yet. Retrying...',
    'Đã bật forward.': 'Forward enabled.',
    'Đã tắt forward.': 'Forward disabled.',
    'Đã bật rule.': 'Rule enabled.',
    'Đã tắt rule.': 'Rule disabled.',

    // common server responses (api.cjs / sync.cjs / scanner / firewall / wsl)
    'Chỉ hỗ trợ GET/HEAD.': 'Only GET/HEAD is supported.',
    'Đường dẫn không hợp lệ.': 'Invalid path.',
    'Không tìm thấy tài nguyên.': 'Resource not found.',
    'Truy cập bị từ chối.': 'Access denied.',
    'Không đọc được giao diện.': 'Could not read the UI.',
    'Thiếu token SSE.': 'Missing SSE token.',
    'Quá nhiều kết nối SSE.': 'Too many SSE connections.',
    'Host không được phép.': 'Host not allowed.',
    'Origin không được phép.': 'Origin not allowed.',
    'Đang có một lượt quét LAN khác chạy.': 'Another LAN scan is already running.',
    'Không tìm thấy card mạng IPv4 phù hợp.': 'No suitable IPv4 network adapter found.',
    'Không tạo được danh sách IP để quét.': 'Could not build the IP list to scan.',
    'Cổng không hợp lệ.': 'Invalid port.',
    'Thiếu địa chỉ.': 'Missing address.',
    'Tên rule không hợp lệ.': 'Invalid rule name.',
    'PowerShell không tạo được firewall rule.': 'PowerShell could not create the firewall rule.',
    'IP Raspberry Pi không hợp lệ.': 'Invalid Raspberry Pi IP.',
    'JSON phải là object.': 'JSON must be an object.',
    'Cần quyền Administrator để thay đổi tác vụ khởi động cùng Windows.': 'Administrator rights are required to change the startup task.',
    'Không tạo được tác vụ.': 'Could not create the task.',
    'Không xóa được tác vụ.': 'Could not delete the task.',
    'Thiếu hoặc sai token nội bộ.': 'Missing or invalid internal token.',
    'Thông tin forward không hợp lệ (kiểm tra cổng, giao thức).': 'Invalid forward information (check port and protocol).',
    'Forward kiểu static cần IP đích IPv4 hợp lệ.': 'Static forwards require a valid target IPv4 address.',
    'Đã có forward dùng cùng giao thức và cổng lắng nghe.': 'A forward already uses the same protocol and listen port.',
    'Không tìm thấy forward.': 'Forward not found.',
    'Thông tin forward không hợp lệ.': 'Invalid forward information.',
    'Đã có forward khác dùng cùng giao thức và cổng lắng nghe.': 'Another forward uses the same protocol and listen port.',
    'Rule portproxy không hợp lệ.': 'Invalid portproxy rule.',
    'Cổng này đã nằm trong danh sách forward.': 'This port is already in the forward list.',
    'Cần quyền Administrator để xóa portproxy.': 'Administrator rights are required to delete a portproxy.',
    'IP không hợp lệ.': 'Invalid IP.',
    'IP Pi không hợp lệ.': 'Invalid Pi IP.',
    'Rule firewall không hợp lệ (cổng phải là số, dải hoặc danh sách).': 'Invalid firewall rule (ports must be a number, range, or list).',
    'Không tìm thấy rule firewall.': 'Firewall rule not found.',
    'Rule firewall không hợp lệ.': 'Invalid firewall rule.',
    'Cần quyền Administrator để xóa firewall rule.': 'Administrator rights are required to delete a firewall rule.',
    'Chỉ được xóa rule do PortBridge tạo.': 'Only rules created by PortBridge can be deleted.',
    'Daemon đang dừng.': 'Daemon is stopping.',
    'Ứng dụng đã chạy với quyền Administrator.': 'The app is already running as Administrator.',
    'Ứng dụng sẽ khởi động lại. Hãy bấm "Yes" ở hộp thoại UAC của Windows.': 'The app will restart. Press "Yes" in the Windows UAC prompt.',
    'Cần quyền Administrator để dọn rule.': 'Administrator rights are required to clean up rules.',
    'Không đọc được portproxy.': 'Could not read portproxy.',
    'Địa chỉ đích không hợp lệ.': 'Invalid target address.',
    'Địa chỉ lắng nghe không hợp lệ.': 'Invalid listen address.',
    'UDP relay đang khởi động...': 'Starting UDP relay...',
    'Cần chạy ứng dụng với quyền Administrator để áp dụng portproxy.': 'Run the app as Administrator to apply portproxy.',
    'Đã cập nhật portproxy.': 'Portproxy updated.',
    'Đang hoạt động.': 'Running.',
    'UDP relay chưa sẵn sàng.': 'UDP relay is not ready.',
    'Chưa có đích UDP.': 'No UDP target.',
    'UDP relay đang chạy (chỉ hoạt động khi app mở).': 'UDP relay is running (only while the app is open).',
    'UDP relay đang bind cổng...': 'UDP relay is binding the port...',
  };

  const SERVER_RULES = [
    [/^Không tìm thấy distro "(.+)"\.$/i, 'Distro "$1" not found.'],
    [/^Không khởi động được (.+)\.$/i, 'Could not start $1.'],
    [/^Không tắt được (.+)\.$/i, 'Could not stop $1.'],
    [/^Cổng (.+) đã được forward "(.+)" dùng\.$/i, 'Port $1 is already used by forward "$2".'],
    [/^Cổng này thuộc forward "(.+)"\. Hãy xóa hoặc sửa forward thay vì xóa rule rời\.$/i, 'This port belongs to forward "$1". Delete or edit the forward instead of deleting the standalone rule.'],
    [/^Cổng firewall không hợp lệ: (.+)$/i, 'Invalid firewall port: $1'],
    [/^Địa chỉ remote không hợp lệ: (.+)$/i, 'Invalid remote address: $1'],
    [/^Không có API (\w+) (.+)\.$/i, 'No API $1 $2.'],
    [/^Không quét được dịch vụ trong WSL\.$/i, 'Could not scan services in WSL.'],
    [/^Thiếu tên distro\.$/i, 'Missing distro name.'],
    [/^netsh thoát mã (\d+)$/i, 'netsh exited with code $1'],
    [/^PowerShell thoát với mã (\d+)$/i, 'PowerShell exited with code $1'],
    [/^Timeout sau (\d+)ms: (.*)$/i, 'Timeout after $1ms: $2'],
  ];

  const SERVER_FRAGMENTS = [
    [/Đã tạo forward /g, 'Created forward '],
    [/Đã cập nhật forward /g, 'Updated forward '],
    [/Đã xóa forward /g, 'Deleted forward '],
    [/Bật forward /g, 'Enabled forward '],
    [/Tắt forward /g, 'Disabled forward '],
    [/Đã nhập rule portproxy /g, 'Imported portproxy rule '],
    [/Đã xóa portproxy ngoài app tại cổng /g, 'Deleted external portproxy at port '],
    [/Đã khởi động WSL /g, 'Started WSL '],
    [/Đã tắt WSL /g, 'Stopped WSL '],
    [/Quét LAN xong: /g, 'LAN scan complete: '],
    [/Đã lưu thiết bị /g, 'Saved device '],
    [/Đã tạo rule firewall /g, 'Created firewall rule '],
    [/Đã xóa rule firewall mồ côi /g, 'Deleted orphan firewall rule '],
    [/Đã xóa rule firewall /g, 'Deleted firewall rule '],
    [/Đã tạo cấu hình ROS2 cho Pi /g, 'Generated ROS2 config for Pi '],
    [/Đang dừng PortBridge /g, 'Stopping PortBridge '],
    [/PortBridge đã chạy /g, 'PortBridge is running '],
    [/PortBridge v(\d[^ ]*) đang chạy tại /g, 'PortBridge v$1 running at '],
    [/Quyền Administrator: CÓ/g, 'Administrator: YES'],
    [/Quyền Administrator: KHÔNG/g, 'Administrator: NO'],
    [/Đã mở giao diện: /g, 'Opened UI: '],
    [/Không đọc được index\.html: /g, 'Could not read index.html: '],
    [/Không tạo được snapshot SSE: /g, 'Could not create SSE snapshot: '],
    [/Lỗi xử lý /g, 'Error handling '],
    [/Đồng bộ thất bại: /g, 'Sync failed: '],
    [/Tự khởi động WSL distro /g, 'Auto-starting WSL distro '],
    [/Không tự khởi động được WSL: /g, 'Could not auto-start WSL: '],
    [/Đã xóa portproxy /g, 'Deleted portproxy '],
    [/Không xóa được portproxy: /g, 'Could not delete portproxy: '],
    [/Firewall: thêm /g, 'Firewall: added '],
    [/Firewall: cập nhật /g, 'Firewall: updated '],
    [/Firewall: xóa /g, 'Firewall: removed '],
    [/Portproxy (\d+): /g, 'Portproxy $1: '],
  ];

  let LOCALE = readLocale();

  function normalizeLocale(value) {
    const raw = String(value == null ? '' : value).toLowerCase();
    if (raw.startsWith('en')) return 'en';
    return 'vi';
  }

  function readLocale() {
    try {
      return normalizeLocale(localStorage.getItem(LOCALE_KEY));
    } catch {
      return 'vi';
    }
  }

  function interpolate(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, (match, key) => (
      vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
    ));
  }

  function lookupEn(text) {
    if (text == null) return null;
    const key = String(text).trim();
    if (!key) return null;
    const table = typeof window !== 'undefined' ? window.PortBridgeLocales : null;
    if (table && typeof table.resolve === 'function') {
      const value = table.resolve('en', key);
      if (value != null) return value;
    }
    if (table && table.enBySource && Object.prototype.hasOwnProperty.call(table.enBySource, key)) {
      const sourceValue = table.enBySource[key];
      if (sourceValue != null) return sourceValue;
    }
    return Object.prototype.hasOwnProperty.call(EN, key) ? EN[key] : null;
  }

  function resolveLocaleValue(locale, key) {
    const table = typeof window !== 'undefined' ? window.PortBridgeLocales : null;
    if (table && typeof table.resolve === 'function') {
      const value = table.resolve(locale, key);
      if (value != null) return value;
    }
    return locale === 'en' ? lookupEn(key) : null;
  }

  function getLocale() {
    return LOCALE;
  }

  function setLocale(value) {
    const next = normalizeLocale(value);
    LOCALE = next;
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      /* ignore */
    }
    applyLocaleToDom();
    if (DATA) {
      renderShell();
      // Keep an open modal and focused form controls intact; route stays in UI.view.
      if (!UI.modalOpen && !isEditing()) renderView();
    }
    return next;
  }

  function t(text, vars) {
    const source = String(text == null ? '' : text);
    const keyValue = resolveLocaleValue(LOCALE, source);
    const translated = keyValue != null ? keyValue : (LOCALE === 'en' ? (lookupEn(source) || source) : source);
    return interpolate(translated, vars);
  }

  function localizeServerText(value) {
    if (value == null) return '';
    const text = String(value);
    if (!text || LOCALE !== 'en') return text;
    const exact = lookupEn(text);
    if (exact != null) return exact;
    let out = text;
    for (const [pattern, replacement] of SERVER_RULES) {
      if (pattern.test(out)) {
        out = out.replace(pattern, replacement);
        break;
      }
    }
    for (const [pattern, replacement] of SERVER_FRAGMENTS) out = out.replace(pattern, replacement);
    return out;
  }

  const TEXT_NODE_ORIGINALS = new WeakMap();
  const ATTR_ORIGINALS = new WeakMap();
  const HTML_ORIGINALS = new WeakMap();

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const raw = node.nodeValue;
    if (!raw || !raw.trim()) return;
    if (!TEXT_NODE_ORIGINALS.has(node)) TEXT_NODE_ORIGINALS.set(node, raw);
    const original = TEXT_NODE_ORIGINALS.get(node);
    const translated = LOCALE === 'en' ? lookupEn(original) : null;
    if (translated != null) {
      const lead = (original.match(/^\s*/) || [''])[0];
      const trail = (original.match(/\s*$/) || [''])[0];
      node.nodeValue = lead + translated + trail;
    } else if (LOCALE === 'vi' && node.nodeValue !== original) {
      node.nodeValue = original;
    }
  }

  function shouldSkipTextNode(node) {
    const parent = node.parentElement;
    if (!parent) return true;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'PRE', 'CODE'].includes(parent.tagName)) return true;
    return false;
  }

  function translateDomText() {
    if (typeof document === 'undefined' || !document.body) return;
    const walker = document.createTreeWalker(document.body, 4, {
      acceptNode(node) {
        return node.nodeValue && node.nodeValue.trim() && !shouldSkipTextNode(node) ? 1 : 2;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(translateTextNode);
  }

  function applyTextI18n(el, key) {
    if (!el) return;
    const value = resolveLocaleValue(LOCALE, key);
    if (value == null) return;
    const hasElementChildren = [...el.childNodes].some((node) => node.nodeType === 1);
    if (!hasElementChildren) {
      el.textContent = value;
      return;
    }
    const textNode = [...el.childNodes].find((node) => node.nodeType === 3 && node.nodeValue.trim());
    if (textNode) textNode.nodeValue = value;
  }

  function applyAttrI18n(el, attr, dataAttr) {
    if (!el) return;
    let cache = ATTR_ORIGINALS.get(el);
    if (!cache) {
      cache = {};
      ATTR_ORIGINALS.set(el, cache);
    }
    if (!Object.prototype.hasOwnProperty.call(cache, attr)) cache[attr] = el.getAttribute(attr) || '';
    const key = el.getAttribute(dataAttr) || '';
    const keyValue = resolveLocaleValue(LOCALE, key);
    const value = keyValue != null ? keyValue : (LOCALE === 'en' ? lookupEn(cache[attr]) : null);
    if (value != null) el.setAttribute(attr, value);
    else if (LOCALE === 'vi' && cache[attr]) el.setAttribute(attr, cache[attr]);
  }

  function updateDocumentTitle() {
    const value = resolveLocaleValue(LOCALE, 'app.title');
    document.title = value != null ? value : 'PortBridge — Windows ↔ WSL ↔ LAN';
  }

  function applyLocaleToDom() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = LOCALE;
    document.documentElement.setAttribute('data-locale', LOCALE);
    const meta = TITLES[UI.view] || TITLES.overview;
    const eyebrow = byId('page-eyebrow');
    if (eyebrow) eyebrow.textContent = t(meta[0]);
    const pageTitle = byId('page-title');
    if (pageTitle) pageTitle.textContent = t(meta[1]);
    updateDocumentTitle();
    const themeLabel = byId('theme-label');
    if (themeLabel) themeLabel.textContent = document.documentElement.dataset.theme === 'dark' ? t('Tối') : t('Sáng');
    const liveLabel = byId('live-text');
    if (liveLabel) liveLabel.textContent = t(UI.liveText || (UI.live ? 'Đã kết nối' : 'Mất kết nối'));
    translateDomText();
    $$('[data-i18n]').forEach((el) => applyTextI18n(el, el.getAttribute('data-i18n')));
    $$('[data-i18n-html]').forEach((el) => {
      if (!HTML_ORIGINALS.has(el)) HTML_ORIGINALS.set(el, el.innerHTML);
      const value = resolveLocaleValue(LOCALE, el.getAttribute('data-i18n-html'));
      if (value != null) el.innerHTML = value;
      else if (LOCALE === 'vi') el.innerHTML = HTML_ORIGINALS.get(el);
    });
    $$('[data-i18n-placeholder]').forEach((el) => applyAttrI18n(el, 'placeholder', 'data-i18n-placeholder'));
    $$('[data-i18n-title]').forEach((el) => applyAttrI18n(el, 'title', 'data-i18n-title'));
    $$('[data-i18n-aria-label]').forEach((el) => applyAttrI18n(el, 'aria-label', 'data-i18n-aria-label'));
    $$('[data-i18n-value]').forEach((el) => applyAttrI18n(el, 'value', 'data-i18n-value'));
    $$('[data-action="set-locale"], select[name="locale"], [data-locale-select]').forEach((control) => {
      if (control.tagName === 'SELECT' || control.tagName === 'INPUT') control.value = LOCALE;
      if (control.hasAttribute('data-locale')) control.setAttribute('data-locale', LOCALE);
    });
  }

  try {
    window.PortBridgeI18n = { getLocale, setLocale, t, applyLocaleToDom, localizeServerText, SUPPORTED_LOCALES };
  } catch {
    /* ignore */
  }

  const TITLES = {
    overview: ['Bảng điều khiển', 'Tổng quan'],
    ports: ['Kết nối', 'Chuyển tiếp cổng'],
    firewall: ['Bảo mật', 'Tường lửa'],
    discovery: ['Mạng', 'Khám phá'],
    integrations: ['Công thức', 'Công thức'],
    logs: ['Chẩn đoán', 'Nhật ký'],
    info: ['Trợ giúp', 'Thông tin'],
    settings: ['Hệ thống', 'Cài đặt & MCP'],
  };

  const PRESETS = [
    { id: 'ssh', name: 'SSH vào WSL', icon: 'terminal', desc: '2222 → 22', protocol: 'tcp', listenPort: 2222, targetPort: 22, targetType: 'wsl' },
    { id: 'web3000', name: 'Web dev 3000', icon: 'globe', desc: '3000 → 3000', protocol: 'tcp', listenPort: 3000, targetPort: 3000, targetType: 'wsl' },
    { id: 'vite', name: 'Vite / Nuxt 5173', icon: 'code', desc: '5173 → 5173', protocol: 'tcp', listenPort: 5173, targetPort: 5173, targetType: 'wsl' },
    { id: 'jupyter', name: 'Jupyter 8888', icon: 'activity', desc: '8888 → 8888', protocol: 'tcp', listenPort: 8888, targetPort: 8888, targetType: 'wsl' },
    { id: 'postgres', name: 'PostgreSQL 5432', icon: 'server', desc: '5432 → 5432', protocol: 'tcp', listenPort: 5432, targetPort: 5432, targetType: 'wsl' },
    { id: 'vnc', name: 'VNC 5900', icon: 'cpu', desc: '5900 → 5900', protocol: 'tcp', listenPort: 5900, targetPort: 5900, targetType: 'wsl' },
    { id: 'rosbridge', name: 'rosbridge 9090', icon: 'broadcast', desc: 'LAN → rosbridge', protocol: 'tcp', listenPort: 9090, targetPort: 9090, targetType: 'static' },
    { id: 'mycobot', name: 'MyCobot socket 9000', icon: 'robot', desc: 'TCP tới Pi', protocol: 'tcp', listenPort: 9000, targetPort: 9000, targetType: 'static' },
  ];

  const STATUS = {
    active: { label: 'Hoạt động' },
    waiting: { label: 'Chờ WSL' },
    starting: { label: 'Đang bật' },
    'needs-admin': { label: 'Cần Admin' },
    error: { label: 'Lỗi' },
    off: { label: 'Đã tắt' },
    unknown: { label: 'Chưa rõ' },
  };

  function distroState(state) {
    const labels = {
      running: 'Đang chạy',
      stopped: 'Đã dừng',
      installing: 'Đang cài',
      uninstalling: 'Đang gỡ',
      converting: 'Đang chuyển',
      starting: 'Đang khởi động',
    };
    const key = String(state || '').toLowerCase();
    return t(labels[key] || state || 'Không rõ');
  }

  const KIND_LABEL = {
    pi: 'Raspberry Pi',
    mycobot: 'MyCobot',
    ros1: 'ROS 1',
    ros2: 'ROS 2',
    rosbridge: 'rosbridge',
    linux: 'Linux',
    ssh: 'SSH',
    unknown: 'Thiết bị',
  };

  // ---------------------------------------------------------------- utils
  function ic(name, cls = '') {
    return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleTimeString(LOCALE === 'en' ? 'en-US' : 'vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function relTime(iso) {
    if (!iso) return '—';
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const s = Math.round(diff / 1000);
    if (s < 15) return t('vừa xong');
    if (s < 60) return t('{s}s trước', { s });
    const m = Math.round(s / 60);
    if (m < 60) return t('{m} phút trước', { m });
    const h = Math.round(m / 60);
    if (h < 24) return t('{h} giờ trước', { h });
    return t('{n} ngày trước', { n: Math.round(h / 24) });
  }

  function networkCidr(ip, prefix) {
    const parts = String(ip || '').split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return '';
    const p = Number(prefix);
    if (!Number.isInteger(p) || p < 0 || p > 32) return '';
    const value = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
    const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
    const net = (value & mask) >>> 0;
    return `${[(net >>> 24) & 255, (net >>> 16) & 255, (net >>> 8) & 255, net & 255].join('.')}/${p}`;
  }

  function scanCidrForInterface(iface) {
    if (!iface || !iface.ip) return '';
    const prefix = Number(iface.prefix);
    const p = Number.isInteger(prefix) && prefix >= 0 && prefix <= 32 ? prefix : 24;
    return networkCidr(iface.ip, p < 24 ? 24 : p);
  }

  function customFirewallLabel(rule) {
    return `${rule.name} [${String(rule.protocol || 'tcp').toUpperCase()} ${rule.ports}]`;
  }

  function wslAdapter() {
    if (!DATA) return null;
    return (DATA.interfaces || []).find((i) => /vEthernet.*WSL|WSL/i.test(i.name)) || null;
  }

  function defaultInterface() {
    if (!DATA) return null;
    const list = DATA.interfaces || [];
    return list.find((i) => i.isDefault && !i.isVirtual) || list.find((i) => i.isDefault) || list[0] || null;
  }

  function emptyState(iconName, title, text, action = '') {
    return `<div class="empty">${ic(iconName)}<strong>${esc(title)}</strong><p>${esc(text)}</p>${action}</div>`;
  }

  function skeletonRows(n = 3) {
    return `<div style="padding:14px 18px">${Array.from({ length: n }, () => '<div class="skeleton skel-line" style="height:38px;margin:8px 0;border-radius:10px"></div>').join('')}</div>`;
  }

  function normalizeLevel(level) {
    return ['info', 'success', 'warn', 'error'].includes(level) ? level : 'info';
  }

  // ---------------------------------------------------------------- api
  async function api(path, options = {}) {
    const init = { method: options.method || 'GET', headers: { 'X-PF-Token': TOKEN } };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    const res = await fetch(path, init);
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const message = (data && data.error && data.error.message) || `HTTP ${res.status}`;
      const error = new Error(localizeServerText(message));
      error.status = res.status;
      error.data = data;
      error.rawMessage = message;
      throw error;
    }
    return data;
  }

  async function mutate(path, method, body, successMessage) {
    const res = await api(path, { method, body });
    if (res && res.state) applyState(res.state);
    else await refreshState();
    if (successMessage) toast(successMessage, 'ok');
    return res;
  }

  // ---------------------------------------------------------------- toast / modal
  function toast(message, type = 'info', ms = 4200) {
    const root = byId('toast-root');
    if (!root) return;
    const text = localizeServerText(message);
    const iconName = type === 'ok' ? 'check' : type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'bolt';
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.innerHTML = `${ic(iconName)}<div>${esc(text)}</div>`;
    root.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(6px)';
      setTimeout(() => node.remove(), 220);
    }, ms);
  }

  function setLive(ok, text) {
    UI.live = ok;
    UI.liveText = text || (ok ? 'Đã kết nối' : 'Mất kết nối');
    const pill = byId('live-pill');
    const label = byId('live-text');
    if (!pill || !label) return;
    pill.classList.toggle('ok', ok);
    pill.classList.toggle('bad', !ok);
    label.textContent = t(UI.liveText);
  }

  function showModal(html, width = 680) {
    const root = byId('modal-root');
    root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" style="max-width:${width}px">${html}</div></div>`;
    UI.modalOpen = true;
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      const first = root.querySelector('input:not([type=hidden]), select, textarea') || root.querySelector('.modal button');
      if (first) first.focus();
    }, 40);
  }

  function closeModal() {
    const root = byId('modal-root');
    root.innerHTML = '';
    UI.modalOpen = false;
    document.body.style.overflow = '';
    if (UI.confirmResolve) {
      const resolve = UI.confirmResolve;
      UI.confirmResolve = null;
      resolve(false);
    }
    renderView();
  }

  function confirmDialog(options) {
    const title = options.title || t('Xác nhận');
    const message = options.message || '';
    const confirmText = options.confirmText || t('Xác nhận');
    const danger = Boolean(options.danger);
    return new Promise((resolve) => {
      UI.confirmResolve = resolve;
      showModal(
        `<div class="modal-head"><div><div class="modal-title">${esc(title)}</div>${options.subtitle ? `<div class="modal-sub">${esc(options.subtitle)}</div>` : ''}</div><button class="modal-close" data-action="close-modal" type="button">${ic('x')}</button></div>
         <div class="modal-body"><div class="callout ${danger ? 'warn' : ''}">${ic(danger ? 'alert' : 'bolt')}<div>${message}</div></div></div>
         <div class="modal-foot"><button class="btn" data-action="close-modal" type="button">${t('Hủy')}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm-yes type="button">${esc(confirmText)}</button></div>`,
        520
      );
      const yes = $('[data-confirm-yes]', byId('modal-root'));
      if (yes) {
        yes.addEventListener('click', () => {
          UI.confirmResolve = null;
          closeModal();
          resolve(true);
        });
      }
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast(t('Đã copy vào clipboard'), 'ok', 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        toast(t('Đã copy vào clipboard'), 'ok', 1800);
      } catch {
        toast(t('Không copy được'), 'error');
      }
      ta.remove();
    }
  }

  function downloadText(filename, content, type = 'text/plain') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ---------------------------------------------------------------- theme / nav
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('pb-theme', theme);
    const use = byId('theme-icon-use');
    if (use) use.setAttribute('href', theme === 'dark' ? '#i-moon' : '#i-sun');
    const label = byId('theme-label');
    if (label) label.textContent = theme === 'dark' ? t('Tối') : t('Sáng');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#060910' : '#f1f4fb');
  }

  function applyZoom(value, options = {}) {
    const z = Math.round(Math.min(1.25, Math.max(0.5, Number(value) || 1)) * 100) / 100;
    UI.zoom = z;
    UI.zoomMode = options.mode || 'manual';
    document.body.style.zoom = String(z);
    const label = byId('zoom-value');
    if (label) label.textContent = `${Math.round(z * 100)}%`;
    if (options.persist !== false) {
      try {
        localStorage.setItem('pb-zoom', String(z));
        localStorage.setItem('pb-zoom-mode', UI.zoomMode);
      } catch {
        /* ignore */
      }
    }
  }

  function fitZoom(options = {}) {
    // Chỉ fit theo chiều rộng; chiều cao vẫn cuộn để không làm chữ quá nhỏ.
    const width = Math.max(320, window.innerWidth);
    const z = Math.min(1.1, Math.max(0.6, (width - 20) / 1240));
    applyZoom(z, { mode: 'fit', ...options });
  }

  function initZoom() {
    let saved = null;
    let mode = 'manual';
    try {
      saved = Number(localStorage.getItem('pb-zoom'));
      mode = localStorage.getItem('pb-zoom-mode') || 'manual';
    } catch {
      /* ignore */
    }
    if (Number.isFinite(saved) && saved > 0) {
      applyZoom(saved, { mode, persist: false });
      return;
    }
    if (window.innerWidth < 1240) fitZoom();
    else applyZoom(1, { persist: false });
  }

  function navigate(view, options = {}) {
    if (!TITLES[view]) view = 'overview';
    UI.view = view;
    if (options.tab) UI.discTab = options.tab;
    document.body.classList.remove('nav-open');
    if (location.hash !== `#/${view}`) {
      history.replaceState(null, '', `#/${view}`);
    }
    if (view === 'settings') ensureIntegration();
    renderView();
  }

  function renderShell() {
    if (!DATA) return;
    const forwards = DATA.forwards || [];
    const active = forwards.filter((f) => f.enabled && f.status && f.status.state === 'active').length;
    const running = (DATA.distros || []).filter((d) => d.running).length;
    const totalDistros = (DATA.distros || []).length;
    const fwCount = firewallData().total;
    const navPorts = byId('nav-count-ports');
    if (navPorts) navPorts.textContent = String(forwards.length);
    const navFw = byId('nav-count-fw');
    if (navFw) navFw.textContent = String(fwCount);

    const fwdValue = byId('stat-forwards');
    if (fwdValue) fwdValue.textContent = String(active);
    const fwdDelta = byId('stat-fwd-delta');
    if (fwdDelta) fwdDelta.textContent = t('{on} đang bật / {total} cấu hình', { on: forwards.filter((f) => f.enabled).length, total: forwards.length });
    const wslValue = byId('stat-wsl');
    if (wslValue) wslValue.innerHTML = `${running}<small> / ${totalDistros}</small>`;
    const wslState = byId('stat-wsl-state');
    if (wslState) wslState.textContent = DATA.wsl && DATA.wsl.ip ? DATA.wsl.ip : running ? t('Đang chạy') : t('Chưa chạy');
    const fwValue = byId('stat-firewall');
    if (fwValue) fwValue.textContent = String(fwCount);
    const fwState = byId('stat-fw-state');
    if (fwState) fwState.textContent = DATA.system.elevated ? t('{n} mong muốn', { n: fwCount }) : t('Cần Admin');
    const piValue = byId('stat-pi');
    if (piValue) {
      if (DATA.pi) {
        piValue.textContent = DATA.pi.ip;
        piValue.style.fontSize = '20px';
      } else if ((DATA.devices || []).length) {
        piValue.textContent = t('{n} thiết bị', { n: DATA.devices.length });
        piValue.style.fontSize = '20px';
      } else {
        piValue.textContent = '—';
        piValue.style.fontSize = '20px';
      }
    }
    const piState = byId('stat-pi-state');
    if (piState) piState.textContent = DATA.pi ? DATA.pi.label : t('Chưa đặt Pi');

    const adminPill = byId('admin-pill');
    if (adminPill) {
      adminPill.className = `pill ${DATA.system.elevated ? 'ok' : 'warn'}`;
      adminPill.innerHTML = `<span class="dot"></span>${DATA.system.elevated ? 'Admin' : t('Chưa Admin')}`;
    }
    const sideAdmin = byId('side-admin');
    if (sideAdmin) sideAdmin.textContent = DATA.system.elevated ? t('Quyền Administrator') : t('Chưa có quyền Admin');
    const sideRuntime = byId('side-runtime');
    if (sideRuntime) sideRuntime.textContent = `${DATA.system.runtime} · v${DATA.system.version}`;
    const sideSync = byId('side-sync');
    if (sideSync) {
      sideSync.textContent = DATA.sync && DATA.sync.at
        ? `${DATA.sync.error ? t('Có lỗi') : t('Đã đồng bộ')} · ${relTime(DATA.sync.at)}`
        : t('Đang đồng bộ...');
    }
    const sideData = byId('side-data');
    if (sideData) {
      sideData.textContent = DATA.system.dataDir;
      sideData.title = DATA.system.dataDir;
    }

    const banner = byId('admin-banner');
    if (banner) {
      const parts = [];
      if (!DATA.system.elevated) {
        parts.push(`<div class="banner">${ic('alert')}<span>${t('Chưa có quyền Administrator — portproxy và firewall sẽ không được áp dụng.')}</span><button class="btn btn-sm" data-action="relaunch-admin">${t('Chạy lại với Admin')}</button></div>`);
      }
      if (DATA.sync && DATA.sync.error) {
        parts.push(`<div class="banner danger">${ic('alert')}<span>${t('Đồng bộ gần nhất có lỗi: {error}', { error: esc(localizeServerText(DATA.sync.error)) })}</span><button class="btn btn-sm" data-action="sync">${t('Thử lại')}</button></div>`);
      }
      banner.innerHTML = parts.join('');
    }
  }

  // ---------------------------------------------------------------- overview
  function statusPill(state, message) {
    const meta = STATUS[state] || STATUS.unknown;
    return `<span class="status ${esc(state)}" title="${esc(localizeServerText(message || ''))}"><span class="s-dot"></span>${esc(t(meta.label))}</span>`;
  }

  function forwardRow(forward) {
    const st = forward.status || {};
    const targetIp = st.targetAddress || forward.targetAddress || (forward.targetType === 'wsl' ? (DATA.wsl && DATA.wsl.ip) : '') || '';
    const route = `${forward.listenAddress || '0.0.0.0'}:${forward.listenPort}`;
    const tags = [];
    if (forward.targetType === 'wsl') tags.push('<span class="tag accent">WSL</span>');
    if (forward.autoSync && forward.targetType === 'wsl') tags.push('<span class="tag">Auto IP</span>');
    if (forward.firewall) tags.push('<span class="tag ok">Firewall</span>');
    return `<div class="fwd-row">
      <span class="proto ${esc(forward.protocol)}">${esc(forward.protocol.toUpperCase())}</span>
      <div class="grow" style="min-width:0">
        <div class="fwd-name">${esc(forward.name)} ${tags.join(' ')}</div>
        <div class="fwd-route"><b>${esc(route)}</b><span class="arrow">→</span><span>${targetIp ? `${esc(targetIp)}:` : '…:'}${forward.targetPort}</span>${st.message ? `<span class="faint">· ${esc(localizeServerText(st.message))}</span>` : ''}</div>
      </div>
      <div class="row" style="gap:10px">
        ${statusPill(st.state || 'unknown', st.message)}
        <label class="switch" title="${t('Bật/tắt forward')}"><input type="checkbox" data-toggle-forward="${esc(forward.id)}" ${forward.enabled ? 'checked' : ''}><span></span></label>
      </div>
      <div class="fwd-actions">
        <button class="btn btn-icon btn-sm btn-ghost" data-action="probe-forward" data-id="${esc(forward.id)}" title="${t('Kiểm tra kết nối')}">${ic('activity')}</button>
        <button class="btn btn-icon btn-sm btn-ghost" data-action="edit-forward" data-id="${esc(forward.id)}" title="${t('Sửa')}">${ic('edit')}</button>
        <button class="btn btn-icon btn-sm btn-ghost" data-action="delete-forward" data-id="${esc(forward.id)}" title="${t('Xóa')}">${ic('trash')}</button>
      </div>
    </div>`;
  }

  function renderOverview() {
    if (!DATA) return;
    const forwards = DATA.forwards || [];
    const fwdHost = byId('ov-forwards');
    if (fwdHost) {
      if (!forwards.length) {
        fwdHost.innerHTML = emptyState('arrows', t('Chưa có cổng nào'), t('Mở dịch vụ trong WSL ra LAN hoặc chuyển tiếp tới một thiết bị khác.'), '<button class="btn btn-primary btn-sm" data-action="add-forward">' + ic('plus') + t('Mở cổng đầu tiên') + '</button>');
      } else {
        fwdHost.innerHTML = forwards.slice(0, 5).map(forwardRow).join('');
      }
    }
    const wslHost = byId('ov-wsl');
    const distros = DATA.distros || [];
    const wslSub = byId('ov-wsl-sub');
    if (wslSub) {
      wslSub.textContent = DATA.wsl && DATA.wsl.ip
        ? t('IP WSL {ip} · {n} đang chạy', { ip: DATA.wsl.ip, n: distros.filter((d) => d.running).length })
        : t('Chưa có distro nào chạy');
    }
    if (wslHost) {
      if (!distros.length) {
        wslHost.innerHTML = emptyState('terminal', t('Chưa thấy WSL'), t('Cài WSL và ít nhất một distro Ubuntu, sau đó quét lại.'), '<button class="btn btn-sm" data-action="refresh">' + ic('refresh') + t('Quét lại') + '</button>');
      } else {
        wslHost.innerHTML = distros.slice(0, 4).map((d) => `<div class="distro-card">
          <div class="distro-top">
            <div class="distro-name">${ic('terminal')}<span>${esc(d.name)}</span>${d.default ? `<span class="tag accent">${t('mặc định')}</span>` : ''}</div>
            <span class="tag ${d.running ? 'ok' : ''}">${esc(d.running ? t('Đang chạy') : distroState(d.state))}</span>
          </div>
          <div class="distro-meta"><span>v${esc(String(d.version))}</span><span>${d.running && DATA.wsl && DATA.wsl.ip ? esc(DATA.wsl.ip) : t('chưa có IP')}</span></div>
          <div class="distro-actions">
            ${d.running
              ? `<button class="btn btn-sm" data-action="scan-services" data-distro="${esc(d.name)}">${ic('radar')}${t('Quét dịch vụ')}</button><button class="btn btn-sm btn-ghost" data-action="stop-wsl" data-distro="${esc(d.name)}">${ic('stop')}${t('Tắt')}</button>`
              : `<button class="btn btn-sm" data-action="start-wsl" data-distro="${esc(d.name)}">${ic('play')}${t('Khởi động')}</button>`}
          </div>
        </div>`).join('');
      }
    }

    const devicesHost = byId('ov-devices');
    if (devicesHost) {
      const devices = DATA.devices || [];
      const scanHosts = (DATA.lanScan && DATA.lanScan.hosts) || [];
      const cards = [];
      if (DATA.pi) {
        cards.push(`<div class="device-card">
          <div class="distro-top"><div class="distro-name">${ic('robot')}<span>${esc(DATA.pi.label || 'MyCobot Pi')}</span><span class="tag ok">Pi</span></div><span class="mono small">${esc(DATA.pi.ip)}</span></div>
          <div class="row wrap">${DATA.pi.lastSeen ? `<span class="tag">${relTime(DATA.pi.lastSeen)}</span>` : ''}<button class="btn btn-sm btn-ghost right" data-action="goto-lan">${t('Quét lại')}</button></div>
        </div>`);
      }
      for (const d of devices.filter((x) => !DATA.pi || x.ip !== DATA.pi.ip).slice(0, 3)) {
        cards.push(`<div class="device-card"><div class="distro-top"><div class="distro-name">${ic('server')}<span>${esc(d.label || d.ip)}</span></div><span class="mono small">${esc(d.ip)}</span></div><div class="port-list">${(d.ports || []).slice(0, 6).map((p) => `<span class="chip port">${p}</span>`).join('')}</div></div>`);
      }
      if (!cards.length && scanHosts.length) {
        for (const h of scanHosts.slice(0, 3)) {
          cards.push(`<div class="device-card"><div class="distro-top"><div class="distro-name">${ic('server')}<span>${esc(t(KIND_LABEL[h.kind] || h.kind))}</span></div><span class="mono small">${esc(h.ip)}</span></div><div class="port-list">${(h.ports || []).slice(0, 7).map((p) => `<span class="chip port">${p}</span>`).join('')}</div></div>`);
        }
      }
      devicesHost.innerHTML = cards.length ? cards.join('') : emptyState('wifi', t('Chưa có thiết bị'), t('Quét LAN để tìm Raspberry Pi và các máy chủ khác.'), '<button class="btn btn-sm" data-action="goto-lan">' + ic('radar') + t('Quét LAN') + '</button>');
    }

    const logsHost = byId('ov-logs');
    if (logsHost) {
      const logs = (DATA.logs || []).slice(-6).reverse();
      logsHost.innerHTML = logs.length
        ? logs.map((log) => `<div class="fwd-row" style="grid-template-columns:auto 1fr auto;padding:10px 18px">
            <span class="log-level ${normalizeLevel(log.level)}" style="width:52px">${esc(log.level.toUpperCase())}</span>
            <div class="small" style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(localizeServerText(log.message))}</div>
            <span class="small faint nowrap">${relTime(log.ts)}</span>
          </div>`).join('')
        : `<div style="padding:16px 18px" class="small muted">${t('Chưa có hoạt động.')}</div>`;
    }
  }

  // ---------------------------------------------------------------- ports
  function renderPorts() {
    if (!DATA) return;
    const forwards = DATA.forwards || [];
    const q = UI.filters.pfQuery.trim().toLowerCase();
    const filtered = forwards.filter((f) => {
      if (UI.filters.pf === 'tcp' && f.protocol !== 'tcp') return false;
      if (UI.filters.pf === 'udp' && f.protocol !== 'udp') return false;
      if (UI.filters.pf === 'issues') {
        if (!f.enabled) return false;
        const st = f.status && f.status.state;
        if (['active', 'off'].includes(st)) return false;
      }
      if (!q) return true;
      const hay = `${f.name} ${f.listenPort} ${f.targetPort} ${f.distro} ${f.targetAddress} ${f.protocol} ${f.status ? f.status.state : ''}`.toLowerCase();
      return hay.includes(q);
    });
    const active = forwards.filter((f) => f.enabled && f.status && f.status.state === 'active').length;
    const waiting = forwards.filter((f) => f.enabled && f.status && ['waiting', 'starting', 'needs-admin'].includes(f.status.state)).length;
    const errors = forwards.filter((f) => f.enabled && f.status && f.status.state === 'error').length;
    const summary = byId('pf-summary');
    if (summary) {
      summary.innerHTML = `<div class="row wrap" style="margin-bottom:12px">
        <span class="tag ok">${t('{n} hoạt động', { n: active })}</span>
        <span class="tag warn">${t('{n} đang chờ', { n: waiting })}</span>
        <span class="tag ${errors ? 'bad' : ''}">${t('{n} lỗi', { n: errors })}</span>
        <span class="tag">${t('{n} cấu hình', { n: forwards.length })}</span>
        <span class="small muted right">${DATA.sync && DATA.sync.at ? t('Đồng bộ {time}', { time: relTime(DATA.sync.at) }) : ''}</span>
      </div>`;
    }
    const list = byId('pf-list');
    if (list) {
      if (!filtered.length) {
        list.innerHTML = forwards.length
          ? emptyState('search', t('Không có kết quả'), t('Thử đổi bộ lọc hoặc từ khóa tìm kiếm.'))
          : emptyState('arrows', t('Chưa có chuyển tiếp'), t('Bắt đầu với SSH, web dev hoặc một cổng bất kỳ.'), '<button class="btn btn-primary btn-sm" data-action="add-forward">' + ic('plus') + t('Mở cổng') + '</button>');
      } else {
        list.innerHTML = `<div class="panel"><div class="panel-body flush">${filtered.map(forwardRow).join('')}</div></div>`;
      }
    }
    const external = (DATA.portproxy || []).filter((p) => !p.managed);
    const extCount = byId('pf-external-count');
    if (extCount) extCount.textContent = String(external.length);
    const extHost = byId('pf-external');
    if (extHost) {
      extHost.innerHTML = external.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Lắng nghe')}</th><th>${t('Đích')}</th><th></th></tr></thead><tbody>${external.map((p) => {
            const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(p.connectAddress || '') && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(p.listenAddress || '');
            return `<tr>
            <td class="mono">${esc(p.listenAddress)}:${p.listenPort} ${p.family === 'v6' ? '<span class="tag warn">IPv6</span>' : ''}</td>
            <td class="mono muted">${esc(p.connectAddress)}:${p.connectPort}</td>
            <td class="right nowrap">${ipv4 ? `<button class="btn btn-sm" data-action="adopt-proxy" data-listen="${esc(p.listenAddress)}" data-port="${p.listenPort}" data-connect="${esc(p.connectAddress)}" data-connect-port="${p.connectPort}">${ic('download')}${t('Nhập vào app')}</button>
            <button class="btn btn-sm btn-danger" data-action="delete-proxy" data-listen="${esc(p.listenAddress)}" data-port="${p.listenPort}">${ic('trash')}</button>` : `<span class="small faint">${t('Chưa hỗ trợ quản lý IPv6')}</span>`}</td>
          </tr>`;
          }).join('')}</tbody></table></div>`
        : `<div class="panel-body small muted">${t('Không có rule portproxy nào ngoài app.')} ${DATA.portproxyError ? `<span class="tag bad">${esc(localizeServerText(DATA.portproxyError))}</span>` : ''}</div>`;
    }
  }

  // ---------------------------------------------------------------- firewall
  function firewallData() {
    if (!DATA) return { rows: [], orphans: [], total: 0 };
    const desired = (DATA.firewall && DATA.firewall.desired) || [];
    const managed = (DATA.firewall && DATA.firewall.managed) || [];
    const configured = (DATA.firewall && DATA.firewall.configured) || [];
    const byLabel = new Map(managed.map((r) => [r.label, r]));
    const desiredLabels = new Set(desired.map((d) => d.label));
    const configuredById = new Map(configured.map((r) => [r.id, r]));
    const q = UI.filters.fwQuery.trim().toLowerCase();
    const rows = desired.map((d) => {
      const actual = byLabel.get(d.label);
      const source = d.source || {};
      const cfgRule = source.type === 'custom' ? configuredById.get(source.id) : null;
      const configEnabled = cfgRule ? cfgRule.enabled !== false : true;
      let status = 'ok';
      if (!configEnabled) status = 'disabled';
      else if (!actual) status = 'missing';
      else if (!actual.enabled) status = 'disabled';
      return { desired: d, actual, status, configEnabled };
    });
    for (const rule of configured) {
      if (rule.enabled !== false) continue;
      const label = customFirewallLabel(rule);
      if (desiredLabels.has(label)) continue;
      const desiredRow = {
        label,
        ports: rule.ports,
        protocol: rule.protocol,
        profiles: rule.profiles,
        remoteAddress: rule.remoteAddress || '',
        source: { type: 'custom', id: rule.id, name: rule.name },
      };
      rows.push({
        desired: desiredRow,
        actual: byLabel.get(label),
        status: 'disabled',
        configEnabled: false,
      });
    }
    const orphans = managed.filter((r) => !desiredLabels.has(r.label));
    const filterFn = (row) => {
      if (!q) return true;
      const text = `${row.desired ? row.desired.label : ''} ${row.actual ? row.actual.label : ''} ${row.desired ? row.desired.ports : ''} ${row.actual ? row.actual.ports : ''}`.toLowerCase();
      return text.includes(q);
    };
    return {
      rows: rows.filter(filterFn),
      orphans: orphans.filter((r) => !q || `${r.label} ${r.ports}`.toLowerCase().includes(q)),
      total: rows.length,
    };
  }

  function renderFirewall() {
    if (!DATA) return;
    const { rows, orphans, total } = firewallData();
    const applied = rows.filter((r) => r.status === 'ok').length;
    const managed = (DATA.firewall && DATA.firewall.managed) || [];
    const summary = byId('fw-summary');
    if (summary) {
      summary.innerHTML = `<div class="row wrap" style="margin-bottom:12px">
        <span class="tag ok">${t('{applied}/{total} đã áp dụng', { applied, total: rows.length })}</span>
        <span class="tag">${t('{n} rule thực tế', { n: managed.length })}</span>
        ${DATA.system.elevated ? '' : `<span class="tag warn">${t('Cần Admin để tạo/sửa')}</span>`}
        ${DATA.firewall && DATA.firewall.error ? `<span class="tag bad">${esc(localizeServerText(DATA.firewall.error))}</span>` : ''}
      </div>`;
    }
    const count = byId('fw-count');
    if (count) count.textContent = String(total);
    const list = byId('fw-list');
    if (list) {
      if (!rows.length) {
        list.innerHTML = `<div class="panel-body">${total
          ? emptyState('search', t('Không có kết quả'), t('Thử đổi bộ lọc hoặc từ khóa tìm kiếm.'))
          : emptyState('shield', t('Chưa có rule nào'), t('Rule sẽ xuất hiện khi bạn bật firewall cho một forward hoặc thêm rule thủ công.'), '<button class="btn btn-sm" data-action="add-firewall">' + ic('plus') + t('Thêm rule') + '</button>')}</div>`;
      } else {
        list.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Rule')}</th><th>${t('Giao thức / cổng')}</th><th>${t('Profile')}</th><th>${t('Nguồn')}</th><th>${t('Trạng thái')}</th><th></th></tr></thead><tbody>${rows.map(({ desired, actual, status, configEnabled }) => {
          const source = desired.source || {};
          const isForward = source.type === 'forward';
          const sourceTag = isForward ? '<span class="tag accent">Forward</span>' : `<span class="tag">${t('Thủ công')}</span>`;
          const statusTag = status === 'ok' ? `<span class="status active"><span class="s-dot"></span>${t('Đã áp dụng')}</span>` : status === 'missing' ? `<span class="status waiting"><span class="s-dot"></span>${t('Thiếu')}</span>` : `<span class="status off"><span class="s-dot"></span>${t('Tắt')}</span>`;
          const profiles = (desired.profiles || []).join(', ');
          const remote = desired.remoteAddress ? `<div class="mono small muted">remote: ${esc(desired.remoteAddress)}</div>` : '';
          const pendingNote = !actual && status === 'missing' ? `<div class="small faint">${t('sẽ được tạo ở lần đồng bộ tới')}</div>` : (!configEnabled ? `<div class="small faint">${t('đã tắt trong cấu hình')}</div>` : '');
          return `<tr>
            <td><div class="strong">${esc(desired.label)}</div>${pendingNote}</td>
            <td><span class="tag info">${esc(desired.protocol.toUpperCase())}</span> <span class="mono">${esc(desired.ports)}</span>${remote}</td>
            <td class="small muted">${esc(profiles || '—')}</td>
            <td>${sourceTag}<div class="small muted">${esc(source.name || '')}</div></td>
            <td>${statusTag}</td>
            <td class="right nowrap">
              ${isForward ? `<button class="btn btn-sm" data-action="edit-forward" data-id="${esc(source.id)}">${ic('edit')}${t('Sửa')}</button>` : `
                <label class="switch" title="${t('Bật/tắt rule')}"><input type="checkbox" data-toggle-firewall="${esc(source.id)}" ${configEnabled ? 'checked' : ''}><span></span></label>
                <button class="btn btn-sm btn-ghost" data-action="edit-firewall" data-id="${esc(source.id)}" title="${t('Sửa')}">${ic('edit')}</button>
                <button class="btn btn-sm btn-danger" data-action="delete-firewall" data-id="${esc(source.id)}">${ic('trash')}</button>`}
            </td>
          </tr>`;
        }).join('')}</tbody></table></div>`;
      }
    }
    const orphHost = byId('fw-orphans');
    if (orphHost) {
      orphHost.innerHTML = orphans.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Rule')}</th><th>${t('Cổng')}</th><th></th></tr></thead><tbody>${orphans.map((r) => `<tr><td class="strong">${esc(r.label)}</td><td><span class="mono">${esc(r.protocol.toUpperCase())} ${esc(r.ports)}</span></td><td class="right"><button class="btn btn-sm btn-danger" data-action="delete-orphan" data-name="${esc(r.name)}">${ic('trash')}${t('Xóa')}</button></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="panel-body small muted">${t('Không có rule mồ côi.')} ${DATA.system.elevated ? '' : t('Cần Admin để dọn rule.')}</div>`;
    }
  }

  // ---------------------------------------------------------------- discovery
  function activeDistro() {
    if (!DATA) return null;
    return (DATA.distros || []).find((d) => d.running && DATA.wsl && d.name === DATA.wsl.distro) || (DATA.distros || []).find((d) => d.running) || null;
  }

  function selectedServiceDistro() {
    const select = byId('wsl-service-distro');
    if (select && select.value) return select.value;
    const active = activeDistro();
    if (active) return active.name;
    return (DATA && DATA.distros && DATA.distros[0] && DATA.distros[0].name) || '';
  }

  function ensureWslHost() {
    if (!DATA) return;
    const distro = activeDistro();
    if (!distro) return;
    if (UI.wslHost && UI.wslHostFor === distro.name) return;
    if (UI.wslHostLoading) return;
    if (Date.now() - UI.hostAttemptAt < 15000) return;
    UI.hostAttemptAt = Date.now();
    UI.wslHostLoading = true;
    api(`/api/wsl/host?distro=${encodeURIComponent(distro.name)}`)
      .then((res) => {
        UI.wslHost = res;
        UI.wslHostFor = distro.name;
      })
      .catch(() => {})
      .finally(() => {
        UI.wslHostLoading = false;
        if (UI.view === 'discovery') renderDiscovery();
      });
  }

  function renderDiscovery() {
    if (!DATA) return;
    const tabs = $$('#disc-tabs .tab');
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === UI.discTab));
    ['wsl', 'lan', 'windows'].forEach((tab) => {
      const node = byId(`disc-${tab}`);
      if (node) node.hidden = tab !== UI.discTab;
    });

    const distros = DATA.distros || [];
    const active = activeDistro();
    const summary = byId('wsl-summary');
    if (summary) {
      summary.textContent = active
        ? t('{name} · IP {ip} · {running}/{total} đang chạy', { name: active.name, ip: DATA.wsl.ip || t('chưa rõ'), running: distros.filter((d) => d.running).length, total: distros.length })
        : t('{n} distro · chưa có distro chạy', { n: distros.length });
    }
    const distroHost = byId('wsl-distros');
    if (distroHost) {
      distroHost.innerHTML = distros.length
        ? distros.map((d) => `<div class="distro-card">
            <div class="distro-top"><div class="distro-name">${ic('terminal')}<span>${esc(d.name)}</span>${d.default ? `<span class="tag accent">${t('mặc định')}</span>` : ''}</div><span class="tag ${d.running ? 'ok' : ''}">${esc(d.running ? t('Đang chạy') : distroState(d.state))}</span></div>
            <div class="distro-meta"><span>WSL v${esc(String(d.version))}</span><span>${d.running && DATA.wsl && DATA.wsl.ip ? esc(DATA.wsl.ip) : t('chưa có IP')}</span></div>
            <div class="distro-actions">
              ${d.running
                ? `<button class="btn btn-sm" data-action="scan-services" data-distro="${esc(d.name)}">${ic('radar')}${t('Quét dịch vụ')}</button><button class="btn btn-sm btn-ghost" data-action="stop-wsl" data-distro="${esc(d.name)}">${ic('stop')}${t('Tắt')}</button>`
                : `<button class="btn btn-sm" data-action="start-wsl" data-distro="${esc(d.name)}">${ic('play')}${t('Khởi động')}</button>`}
            </div>
          </div>`).join('')
        : emptyState('terminal', t('Chưa thấy distro WSL'), t('Cài WSL và một distro Ubuntu rồi bấm quét lại.'), '<button class="btn btn-sm" data-action="refresh">' + ic('refresh') + t('Quét lại') + '</button>');
    }

    const hostCard = byId('wsl-host-card');
    if (hostCard) {
      const adapter = wslAdapter();
      const subnet = adapter ? networkCidr(adapter.ip, adapter.prefix) : '';
      const hostIp = (UI.wslHost && (UI.wslHost.gateway || UI.wslHost.nameserver)) || (adapter ? adapter.ip : '');
      hostCard.innerHTML = `
        <div class="stack" style="gap:11px">
          <div class="row"><span class="tag ${hostIp ? 'ok' : 'warn'}">${hostIp ? t('Windows host') : t('Chưa xác định')}</span>${hostIp ? `<span class="mono strong">${esc(hostIp)}</span>` : ''}${subnet ? `<span class="tag">${esc(subnet)}</span>` : ''}</div>
          <p class="small muted">${t('Dịch vụ trên Windows truy cập từ WSL qua {url}. Firewall Windows vẫn có thể chặn — hãy tạo rule giới hạn trong subnet WSL.', { url: `<span class="mono">http://${esc(hostIp || '172.x.x.1')}:&lt;port&gt;</span>` })}</p>
          <div class="row wrap">
            <button class="btn btn-sm btn-primary" data-action="wsl-to-windows">${ic('shield')}${t('Cấp quyền WSL → Windows')}</button>
            <button class="btn btn-sm" data-action="refresh-wsl-host">${ic('refresh')}${t('Kiểm tra lại')}</button>
            ${hostIp ? `<button class="btn btn-sm btn-ghost" data-action="copy" data-copy="${esc(hostIp)}">${ic('copy')}${t('Copy IP')}</button>` : ''}
          </div>
          <div class="callout">${ic('bulb')}<div>${t('Nếu WSL truy cập được LAN trực tiếp, không cần port forward cho chiều WSL → LAN. Chỉ cần mở firewall trên máy đích.')}</div></div>
        </div>`;
    }

    const selectHost = byId('wsl-service-distro');
    if (selectHost) {
      const selected = UI.servicesDistro || selectedServiceDistro();
      selectHost.innerHTML = distros.map((d) => `<option value="${esc(d.name)}" ${d.name === selected ? 'selected' : ''}>${esc(d.name)}${d.running ? '' : t(' (đã tắt)')}</option>`).join('');
      if (!UI.servicesDistro && selected) UI.servicesDistro = selected;
    }
    const servicesSub = byId('wsl-services-sub');
    if (servicesSub) {
      servicesSub.textContent = UI.services
        ? t('{n} dịch vụ · {distro} · quét lúc {time}', { n: UI.services.services.length, distro: UI.services.distro, time: fmtTime(UI.services.scannedAt) })
        : t('Chọn một distro đang chạy để quét');
    }
    const servicesHost = byId('wsl-services');
    if (servicesHost) {
      if (UI.servicesLoading) {
        servicesHost.innerHTML = skeletonRows(3);
      } else if (UI.services) {
        servicesHost.innerHTML = UI.services.services.length
          ? `<div class="table-wrap"><table class="table"><thead><tr><th>Port</th><th>${t('Giao thức')}</th><th>${t('Địa chỉ')}</th><th>${t('Tên gợi ý')}</th><th></th></tr></thead><tbody>${UI.services.services.map((s) => `<tr>
              <td><span class="chip port">${s.port}</span></td>
              <td><span class="tag ${s.protocol === 'udp' ? 'warn' : 'info'}">${esc(s.protocol.toUpperCase())}</span></td>
              <td class="mono muted">${esc(s.address)}</td>
              <td>${esc(s.name || '')}</td>
              <td class="right"><button class="btn btn-sm" data-action="forward-service" data-port="${s.port}" data-proto="${esc(s.protocol)}" data-name="${esc(s.name || t('Dịch vụ'))}" data-distro="${esc(UI.services.distro)}">${ic('plus')}${t('Tạo forward')}</button></td>
            </tr>`).join('')}</tbody></table></div>`
          : `<div class="panel-body">${emptyState('search', t('Không thấy dịch vụ'), t('Distro đang chạy nhưng chưa có tiến trình nào lắng nghe, hoặc thiếu ss/netstat.'))}</div>`;
      } else {
        servicesHost.innerHTML = `<div class="panel-body">${emptyState('activity', t('Chưa quét dịch vụ'), t('Chọn distro và bấm Quét để xem các cổng đang mở bên trong WSL.'))}</div>`;
      }
    }
    ensureWslHost();

    // LAN
    const ifaceHost = byId('lan-interfaces');
    if (ifaceHost) {
      const interfaces = DATA.interfaces || [];
      if (!UI.lanIface || !interfaces.some((i) => i.ip === UI.lanIface)) {
        const def = defaultInterface();
        UI.lanIface = def ? def.ip : null;
      }
      ifaceHost.innerHTML = interfaces.map((i) => `<button class="chip ${UI.lanIface === i.ip ? 'tag accent' : ''}" data-lan-iface="${esc(i.ip)}" title="${esc(i.name)}">${ic(i.isVirtual ? 'network' : 'wifi')} ${esc(i.name)} · ${esc(i.ip)}/${i.prefix}${i.gateway ? ' · GW ' + esc(i.gateway) : ''}</button>`).join('');
    }
    const iface = (DATA.interfaces || []).find((i) => i.ip === UI.lanIface) || defaultInterface();
    const scanNote = byId('lan-scan-note');
    if (scanNote) {
      scanNote.textContent = iface ? t('Sẽ quét {cidr} trên {name}. Tối đa ~45 giây.', { cidr: scanCidrForInterface(iface), name: iface.name }) : t('Chưa có card mạng.');
    }
    const progress = byId('lan-progress');
    if (progress) progress.hidden = !UI.scanning;
    const scanBtn = byId('lan-scan-btn');
    if (scanBtn) scanBtn.disabled = UI.scanning || !iface;

    const resultsHost = byId('lan-results');
    const resultSub = byId('lan-result-sub');
    const scan = DATA.lanScan;
    if (resultSub) {
      resultSub.textContent = scan ? t('{n} thiết bị · {s}s · {cidr}', { n: scan.hosts.length, s: Math.round(scan.durationMs / 1000), cidr: scan.cidr }) : t('Chưa quét');
    }
    if (resultsHost) {
      if (UI.scanning) {
        resultsHost.innerHTML = skeletonRows(4);
      } else if (scan && scan.hosts.length) {
        resultsHost.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Thiết bị')}</th><th>${t('Loại')}</th><th>${t('Cổng mở')}</th><th>Banner</th><th></th></tr></thead><tbody>${scan.hosts.map((h) => `<tr>
          <td><div class="strong mono">${esc(h.ip)}</div></td>
          <td><span class="tag ${h.kind === 'pi' ? 'ok' : h.kind === 'mycobot' ? 'accent' : ''}">${esc(t(KIND_LABEL[h.kind] || h.kind))}</span></td>
          <td><div class="port-list">${(h.ports || []).map((p) => `<span class="chip port">${p}</span>`).join('')}</div></td>
          <td class="small muted" style="max-width:240px">${esc((h.banner || '').slice(0, 90))}</td>
          <td class="right nowrap">
            <button class="btn btn-sm" data-action="save-device" data-ip="${esc(h.ip)}" data-kind="${esc(h.kind)}" data-ports="${esc((h.ports || []).join(','))}" data-banner="${esc((h.banner || '').slice(0, 180))}">${ic('download')}${t('Lưu')}</button>
            <button class="btn btn-sm btn-ghost" data-action="set-pi" data-ip="${esc(h.ip)}">${ic('robot')}${t('Đặt làm Pi')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>`;
      } else if (scan) {
        resultsHost.innerHTML = `<div class="panel-body">${emptyState('wifi', t('Không tìm thấy thiết bị'), t('Thử chọn card mạng khác hoặc kiểm tra kết nối LAN.'))}</div>`;
      } else {
        resultsHost.innerHTML = `<div class="panel-body">${emptyState('radar', t('Chưa quét LAN'), t('Chọn card mạng và bấm Bắt đầu quét để tìm Pi, máy chủ và cổng đang mở.'))}</div>`;
      }
    }
    const saved = byId('lan-saved');
    if (saved) {
      const devices = DATA.devices || [];
      saved.innerHTML = devices.length
        ? devices.map((d) => `<div class="device-card"><div class="distro-top"><div class="distro-name">${ic(DATA.pi && DATA.pi.ip === d.ip ? 'robot' : 'server')}<span>${esc(d.label)}</span>${DATA.pi && DATA.pi.ip === d.ip ? '<span class="tag ok">Pi</span>' : ''}</div><span class="mono small">${esc(d.ip)}</span></div><div class="port-list">${(d.ports || []).map((p) => `<span class="chip port">${p}</span>`).join('')}</div><div class="row wrap"><span class="small faint">${t('Lưu {time}', { time: relTime(d.savedAt) })}</span><button class="btn btn-sm btn-ghost right" data-action="delete-device" data-ip="${esc(d.ip)}">${ic('trash')}${t('Bỏ lưu')}</button></div></div>`).join('')
        : `<div class="small muted">${t('Chưa lưu thiết bị nào.')}</div>`;
    }

    // Windows
    const netInfo = byId('wsl-net-info');
    if (netInfo) {
      const adapter = wslAdapter();
      const hostIp = UI.wslHost && (UI.wslHost.gateway || UI.wslHost.nameserver);
      netInfo.innerHTML = `<div class="kv">
        <dt>${t('Windows host')}</dt><dd>${esc(osName())}</dd>
        <dt>${t('WSL distro')}</dt><dd>${esc((active && active.name) || '—')}</dd>
        <dt>${t('WSL IP')}</dt><dd>${esc((DATA.wsl && DATA.wsl.ip) || '—')}</dd>
        <dt>${t('WSL gateway')}</dt><dd>${esc(hostIp || '—')}</dd>
        <dt>${t('WSL adapter')}</dt><dd>${esc(adapter ? `${adapter.ip}/${adapter.prefix}` : '—')}</dd>
        <dt>${t('WSL subnet')}</dt><dd>${esc(adapter ? networkCidr(adapter.ip, adapter.prefix) : '—')}</dd>
      </div>
      <div class="row wrap" style="margin-top:10px"><button class="btn btn-sm" data-action="wsl-to-windows">${ic('shield')}${t('Mở firewall WSL → Windows')}</button></div>`;
    }
    const tips = byId('win-security-tips');
    if (tips) {
      const cidr = wslAdapter() ? networkCidr(wslAdapter().ip, wslAdapter().prefix) : '172.16.0.0/20';
      tips.innerHTML = `<ul class="note-list">
        <li>${t('Rule WSL → Windows nên đặt RemoteAddress = subnet WSL (ví dụ {cidr}).', { cidr: `<span class="mono">${esc(cidr)}</span>` })}</li>
        <li>${t('Không cần mở portproxy cho chiều WSL → Windows; chỉ cần firewall.')}</li>
        <li>${t('Bind dịch vụ Windows vào 0.0.0.0 hoặc IP WSL adapter nếu cần WSL gọi tới.')}</li>
        <li>${t('Kiểm tra bằng curl http://{host}:&lt;port&gt; từ WSL.', { host: esc((UI.wslHost && UI.wslHost.gateway) || '172.x.x.1') })}</li>
      </ul>`;
    }
    renderWindowsListeners();
  }

  function osName() {
    if (!DATA) return '—';
    return `${DATA.system.hostname} · Windows ${DATA.system.release}`;
  }

  function renderWindowsListeners() {
    const host = byId('win-listeners');
    if (!host || !DATA) return;
    const q = UI.filters.winQuery.trim().toLowerCase();
    const listeners = (DATA.listeners || []).filter((l) => {
      if (!q) return true;
      return `${l.port} ${l.process} ${l.address}`.toLowerCase().includes(q);
    });
    if (!listeners.length) {
      const empty = q
        ? emptyState('server', t('Không có cổng phù hợp'), t('Thử từ khóa khác.'))
        : emptyState('server', t('Không có cổng đang mở'), t('Không thấy tiến trình nào đang lắng nghe TCP trên Windows.'));
      host.innerHTML = `<div class="panel-body">${empty}</div>`;
      return;
    }
    host.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Cổng')}</th><th>${t('Địa chỉ')}</th><th>${t('Tiến trình')}</th><th>PID</th></tr></thead><tbody>${listeners.slice(0, 250).map((l) => `<tr>
      <td><span class="chip port">${l.port}</span></td>
      <td class="mono muted">${esc(l.address)}</td>
      <td>${esc(l.process || '—')}</td>
      <td class="mono faint">${l.pid || '—'}</td>
    </tr>`).join('')}</tbody></table></div>${listeners.length > 250 ? `<div class="panel-body small faint">${t('Hiển thị 250 cổng đầu tiên.')}</div>` : ''}`;
  }

  // ---------------------------------------------------------------- integrations
  function renderInfo() {
    if (!DATA) return;
    const meta = byId('info-meta');
    if (meta) {
      meta.innerHTML = `
        <span>${t('Phiên bản')}</span><b>v${esc(DATA.system.version)}</b>
        <span>${t('Runtime')}</span><b>${esc(DATA.system.runtime)}</b>
        <span>${t('Cổng')}</span><b class="mono">${DATA.system.port}</b>
        <span>Admin</span><b>${DATA.system.elevated ? t('Có') : t('Chưa')}</b>
        <span>${t('Dữ liệu')}</span><span class="mono" title="${esc(DATA.system.dataDir)}">${esc(DATA.system.dataDir)}</span>
        <span>Log</span><span class="mono" title="${esc(DATA.system.logFile)}">${esc(DATA.system.logFile)}</span>`;
    }
    const dataLine = byId('info-data');
    if (dataLine) dataLine.textContent = DATA.system.dataDir;
  }

  function renderIntegrations() {
    if (!DATA) return;
    const host = byId('int-presets');
    if (host) {
      host.innerHTML = PRESETS.map((p) => `<button class="preset" data-preset="${p.id}">
        <span class="preset-icon">${ic(p.icon)}</span>
        <span><span class="preset-name">${esc(t(p.name))}</span><span class="preset-desc">${esc(t(p.desc))} · ${p.protocol.toUpperCase()}</span></span>
      </button>`).join('');
    }
    if (!UI.prefilled) {
      const pi = byId('ros2-pi');
      const win = byId('ros2-windows');
      const iface = defaultInterface();
      if (pi && DATA.pi) pi.value = DATA.pi.ip;
      if (win && iface) win.value = iface.ip;
      UI.prefilled = true;
    }
    renderRos2Result();
  }

  function renderRos2Result() {
    const host = byId('ros2-result');
    if (!host) return;
    if (!UI.ros2) {
      host.innerHTML = `<div class="callout">${ic('bulb')}<div>${t('Điền IP Pi và bấm Tạo cấu hình. App sẽ sinh file Fast DDS/CycloneDDS, script môi trường và hướng dẫn discovery server/rosbridge.')}</div></div>`;
      return;
    }
    const result = UI.ros2;
    const files = result.files || [];
    const active = files[UI.ros2Tab] || files[0];
    const tabs = files.map((f, index) => `<button class="code-tab ${index === UI.ros2Tab ? 'active' : ''}" data-ros2-tab="${index}">${esc(localizeServerText(f.name))}</button>`).join('');
    const written = (UI.ros2Written || []).length ? `<div class="small faint" style="margin-top:8px">${t('Đã ghi {n} file vào {dir}', { n: UI.ros2Written.length, dir: `<span class="mono">${esc(result.generatedDir || '')}</span>` })}</div>` : '';
    host.innerHTML = `
      <div class="row wrap" style="margin-bottom:10px">
        <span class="tag accent">Pi ${esc(result.piIp)}</span>
        <span class="tag">Windows ${esc(result.windowsIp || '—')}</span>
        <span class="tag">Domain ${esc(String(result.domainId))}</span>
        <span class="tag info">${esc(result.middleware === 'cyclonedds' ? 'CycloneDDS' : 'Fast DDS')}</span>
      </div>
      <div class="code-tabs">${tabs}</div>
      <div class="code-box">
        <div class="code-head"><span class="name">${esc(localizeServerText(active ? active.label : ''))}</span>
          <button class="btn btn-sm" data-action="copy-ros2" data-index="${UI.ros2Tab}">${ic('copy')}${t('Copy')}</button>
          <button class="btn btn-sm" data-action="download-ros2" data-index="${UI.ros2Tab}">${ic('download')}</button>
        </div>
        <pre class="code">${esc(active ? active.content : '')}</pre>
      </div>
      ${written}
      <div class="recipe-grid" style="margin-top:14px">${(result.recommendations || []).map((r) => `<div class="recipe"><h4>${ic(r.level === 'best' ? 'check' : r.level === 'warn' ? 'alert' : 'bolt')} ${esc(localizeServerText(r.title))}</h4><p>${esc(localizeServerText(r.text))}</p></div>`).join('')}</div>
      <ul class="note-list">${(result.notes || []).map((n) => `<li>${esc(localizeServerText(n))}</li>`).join('')}</ul>`;
  }

  // ---------------------------------------------------------------- logs
  function renderLogs() {
    if (!DATA) return;
    const host = byId('log-list');
    if (!host) return;
    const q = UI.filters.logQuery.trim().toLowerCase();
    const logs = (DATA.logs || []).filter((log) => {
      if (UI.filters.logLevel !== 'all' && log.level !== UI.filters.logLevel) return false;
      if (!q) return true;
      return `${log.message} ${JSON.stringify(log.meta || {})}`.toLowerCase().includes(q);
    });
    if (!logs.length) {
      host.innerHTML = emptyState('terminal', t('Không có log phù hợp'), t('Thử đổi bộ lọc hoặc thao tác một hành động.'));
      return;
    }
    host.innerHTML = `<div class="row between" style="margin-bottom:10px"><span class="small muted">${t('{n} dòng · file: ', { n: logs.length })}<span class="mono">${esc(DATA.system.logFile)}</span></span><span class="small faint">${t('{n} log trong bộ đệm', { n: DATA.logs.length })}</span></div>
      <div class="log-list">${logs.slice(-160).map((log) => `<div class="log-row">
        <span class="log-time">${fmtTime(log.ts)}</span>
        <span class="log-level ${normalizeLevel(log.level)}">${esc(log.level.toUpperCase())}</span>
        <span class="log-msg">${esc(localizeServerText(log.message))}${log.meta && Object.keys(log.meta).length ? ` <span class="log-meta">${esc(JSON.stringify(log.meta).slice(0, 220))}</span>` : ''}</span>
      </div>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- settings
  function ensureIntegration(force = false) {
    if (!force && (UI.integration || UI.integrationLoading)) return;
    UI.integrationLoading = true;
    api('/api/integration')
      .then((res) => {
        UI.integration = res;
      })
      .catch((error) => toast(error.message, 'error'))
      .finally(() => {
        UI.integrationLoading = false;
        if (UI.view === 'settings') renderSettings();
      });
  }

  function profileChecks(selected, prefix) {
    return ['Domain', 'Private', 'Public']
      .map((p) => `<label class="check-line"><input type="checkbox" name="${prefix}" value="${p}" ${selected.includes(p) ? 'checked' : ''}> ${p}</label>`)
      .join('');
  }

  function renderSettings() {
    if (!DATA) return;
    const host = byId('settings-panel');
    if (host) {
      const s = DATA.settings;
      host.innerHTML = `<form id="settings-form" class="stack" style="gap:0">
        <div class="setting-row" data-generated-locale>
          <div class="setting-copy"><div class="setting-title">${t('Ngôn ngữ')}</div><div class="setting-desc">${t('Chọn ngôn ngữ hiển thị của giao diện.')}</div></div>
          <select class="select" data-locale-select data-allow-rerender="1" name="locale" data-action="set-locale" aria-label="${t('Ngôn ngữ')}">
            <option value="vi" ${LOCALE === 'vi' ? 'selected' : ''}>Tiếng Việt</option>
            <option value="en" ${LOCALE === 'en' ? 'selected' : ''}>English</option>
          </select>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Tự động đồng bộ')}</div><div class="setting-desc">${t('Cập nhật portproxy/firewall khi IP WSL đổi hoặc distro khởi động lại.')}</div></div>
          <label class="switch"><input type="checkbox" name="autoSync" ${s.autoSync ? 'checked' : ''}><span></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Tự khởi động WSL khi cần')}</div><div class="setting-desc">${t('Nếu chưa có distro chạy, tự bật distro được forward tham chiếu. Có thể tốn RAM trên máy 2 GB.')}</div></div>
          <label class="switch"><input type="checkbox" name="autoStartWsl" ${s.autoStartWsl ? 'checked' : ''}><span></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Mở trình duyệt khi khởi động')}</div><div class="setting-desc">${t('Khi chạy thủ công; tác vụ nền sẽ không mở.')}</div></div>
          <label class="switch"><input type="checkbox" name="openBrowser" ${s.openBrowser ? 'checked' : ''}><span></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Bật firewall mặc định')}</div><div class="setting-desc">${t('Forward mới sẽ tự tạo rule inbound cho cổng lắng nghe.')}</div></div>
          <label class="switch"><input type="checkbox" name="defaultFirewall" ${s.defaultFirewall ? 'checked' : ''}><span></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Chu kỳ đồng bộ')}</div><div class="setting-desc">${t('5–120 giây. WSL IP thay đổi sẽ được phát hiện trong chu kỳ này.')}</div></div>
          <input class="input" name="syncIntervalSec" type="number" min="5" max="120" value="${s.syncIntervalSec}" style="width:88px">
        </div>
        <div class="setting-row" style="align-items:flex-start">
          <div class="setting-copy"><div class="setting-title">${t('Profile firewall mặc định')}</div><div class="setting-desc">${t('Private/Domain an toàn hơn Public.')}</div><div class="inline-options">${profileChecks(s.defaultProfiles, 'defaultProfile')}</div></div>
        </div>
        <div class="setting-row">
          <div class="setting-copy"><div class="setting-title">${t('Giao diện')}</div><div class="setting-desc">${t('Sáng/tối, lưu theo trình duyệt.')}</div></div>
          <button class="btn btn-sm" type="button" data-action="toggle-theme">${ic('sun')}${t('Đổi giao diện')}</button>
        </div>
        <div class="row" style="padding-top:14px"><button class="btn btn-primary" type="submit" form="settings-form">${ic('check')}${t('Lưu cài đặt')}</button></div>
      </form>`;
      const generatedLocale = host.querySelector('[data-generated-locale]');
      if (generatedLocale && document.querySelector('[data-action="set-locale"]:not([data-generated-locale])')) generatedLocale.remove();
    }
    const taskTag = byId('task-status');
    if (taskTag) {
      taskTag.className = `tag ${UI.integration && UI.integration.task && UI.integration.task.installed ? 'ok' : ''}`;
      taskTag.textContent = UI.integration && UI.integration.task ? (UI.integration.task.installed ? t('Đang bật') : t('Đang tắt')) : '...';
    }
    const startup = byId('startup-panel');
    if (startup) {
      if (!UI.integration) {
        startup.innerHTML = skeletonRows(1);
      } else {
        const installed = UI.integration.task.installed;
        startup.innerHTML = `<p class="small muted">${t('Tác vụ PortBridge chạy ẩn khi đăng nhập Windows với quyền cao nhất, để portproxy/firewall luôn sẵn sàng.')}</p>
          <div class="row wrap" style="margin-top:10px">
            <button class="btn ${installed ? 'btn-danger' : 'btn-primary'} btn-sm" data-action="toggle-task">${ic('power')}${installed ? t('Tắt khởi động cùng Windows') : t('Bật khởi động cùng Windows')}</button>
            <span class="small faint">${DATA.system.elevated ? '' : t('Cần chạy app bằng Admin.')}</span>
          </div>
          ${installed ? '<div class="callout" style="margin-top:10px">' + ic('check') + `<div>${t('Đã đăng ký Task Scheduler. Nếu bạn di chuyển thư mục app, hãy đăng ký lại.')}</div></div>` : ''}`;
      }
    }
    const mcp = byId('mcp-panel');
    if (mcp) {
      if (!UI.integration) {
        mcp.innerHTML = skeletonRows(3);
      } else {
        const snippet = JSON.stringify(UI.integration.mcp.snippet, null, 2);
        const docsLine = UI.integration.docsAvailable
          ? esc(UI.integration.docs.mcpTools)
          : t('Không kèm trong EXE — xem docs cạnh file gốc hoặc README.');
        const modeNote = UI.integration.isCompiled
          ? `<div class="callout" style="margin:10px 0 0">${ic('bolt')}<div>${t('Bản EXE: agent chạy PortBridge.exe --mcp. Không cần thư mục dự án hay Node/Bun bên cạnh.')}</div></div>`
          : '';
        mcp.innerHTML = `<p class="small muted">${t('Agent (OpenCode/Claude/Cursor) dùng MCP này để quét máy, mở cổng, cấp firewall và kiểm tra kết nối. Key: portbridge.')}</p>
          ${modeNote}
          <div class="code-box" style="margin-top:10px">
            <div class="code-head"><span class="name">opencode.json → mcp.servers.portbridge</span><button class="btn btn-sm" data-action="copy-target" data-target="#mcp-snippet">${ic('copy')}${t('Copy')}</button></div>
            <pre class="code" id="mcp-snippet">${esc(snippet)}</pre>
          </div>
          <div class="row wrap" style="margin-top:10px">
            <button class="btn btn-primary btn-sm" data-action="register-mcp">${ic('plus')}${t('Thêm vào OpenCode')}</button>
            <button class="btn btn-sm" data-action="download-mcp">${ic('download')}${t('Tải JSON')}</button>
            <button class="btn btn-sm" data-action="copy" data-copy="${esc(UI.integration.mcp.serverPath)}">${ic('copy')}${t('Copy server path')}</button>
          </div>
          <div class="kv" style="margin-top:12px">
            <dt>${t('Config')}</dt><dd>${esc(UI.integration.mcp.configPath)}</dd>
            <dt>${t('Server')}</dt><dd>${esc(UI.integration.mcp.serverPath)}</dd>
            <dt>${t('Runtime')}</dt><dd>${esc(UI.integration.mcp.runtimeLabel)}</dd>
            <dt>${t('Tài liệu')}</dt><dd>${docsLine}</dd>
          </div>`;
      }
    }
    const paths = byId('paths-panel');
    if (paths) {
      const pathRow = (label, value) => `<div class="path-row"><span class="path-label">${esc(label)}</span><span class="path-value mono" title="${esc(value)}">${esc(value)}</span><button class="path-copy" data-action="copy" data-copy="${esc(value)}" title="${t('Copy')} ${esc(label)}">${ic('copy')}</button></div>`;
      paths.innerHTML = `<div class="kv" style="margin-bottom:6px">
        <dt>${t('Phiên bản')}</dt><dd>v${esc(DATA.system.version)} · ${esc(DATA.system.runtime)}</dd>
        <dt>URL</dt><dd>http://127.0.0.1:${DATA.system.port}/</dd>
        <dt>${t('Uptime')}</dt><dd>${t('{n} phút', { n: Math.floor(DATA.system.uptimeSec / 60) })}</dd>
      </div>
      ${pathRow(t('Dữ liệu'), DATA.system.dataDir)}
      ${pathRow(t('Log'), DATA.system.logFile)}
      ${pathRow('Token', DATA.system.tokenFile)}
      ${pathRow(t('Dự án'), DATA.system.projectRoot)}
      <div class="row wrap" style="margin-top:12px">
        <button class="btn btn-sm" data-action="export-config">${ic('download')}${t('Tải cấu hình')}</button>
      </div>`;
    }
    const danger = byId('danger-panel');
    if (danger) {
      danger.innerHTML = `<div class="stack" style="gap:9px">
        <div class="row wrap"><button class="btn btn-sm" data-action="relaunch-admin">${ic('shield')}${t('Chạy lại với Admin')}</button><span class="small faint">${t('Windows sẽ hỏi UAC.')}</span></div>
        <div class="row wrap"><button class="btn btn-sm btn-danger" data-action="stop-daemon">${ic('power')}${t('Dừng ứng dụng')}</button><span class="small faint">${t('Tắt daemon, giữ cấu hình.')}</span></div>
        <div class="row wrap"><button class="btn btn-sm" data-action="copy" data-copy="${esc(DATA.system.logFile)}">${ic('folder')}${t('Copy log path')}</button><span class="small faint">${t('Gửi log khi cần chẩn đoán.')}</span></div>
      </div>`;
    }
  }

  // ---------------------------------------------------------------- rendering orchestration
  function renderView() {
    if (!DATA) return;
    const meta = TITLES[UI.view] || TITLES.overview;
    const eyebrow = byId('page-eyebrow');
    const title = byId('page-title');
    if (eyebrow) eyebrow.textContent = t(meta[0]);
    if (title) title.textContent = t(meta[1]);
    updateDocumentTitle();
    $$('.nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.nav === UI.view));
    for (const key of Object.keys(TITLES)) {
      const section = byId(`view-${key}`);
      if (section) section.hidden = key !== UI.view;
    }
    if (UI.view === 'overview') renderOverview();
    if (UI.view === 'ports') renderPorts();
    if (UI.view === 'firewall') renderFirewall();
    if (UI.view === 'discovery') renderDiscovery();
    if (UI.view === 'integrations') renderIntegrations();
    if (UI.view === 'logs') renderLogs();
    if (UI.view === 'info') renderInfo();
    if (UI.view === 'settings') {
      renderSettings();
      ensureIntegration();
    }
  }

  function isEditing() {
    if (UI.modalOpen) return true;
    const el = document.activeElement;
    if (!el) return false;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.dataset.allowRerender;
  }

  function applyState(data, options = {}) {
    if (!data || !data.system) return;
    DATA = data;
    renderShell();
    if (!isEditing() || options.force) renderView();
  }

  async function refreshState(options = {}) {
    try {
      const data = await api('/api/state');
      applyState(data, options);
      return data;
    } catch (error) {
      if (options.silent !== true) toast(error.message, 'error');
      return null;
    }
  }

  function renderSkeleton() {
    const targets = ['ov-forwards', 'ov-wsl', 'ov-devices', 'ov-logs'];
    for (const id of targets) {
      const node = byId(id);
      if (node) node.innerHTML = skeletonRows(id === 'ov-logs' ? 4 : 2);
    }
    const pf = byId('pf-list');
    if (pf) pf.innerHTML = skeletonRows(5);
    const fw = byId('fw-list');
    if (fw) fw.innerHTML = skeletonRows(5);
  }

  // ---------------------------------------------------------------- modals: forward
  function openForwardModal(existing = null, preset = null) {
    if (!DATA) return;
    const s = DATA.settings;
    let value;
    if (existing) {
      value = { ...existing };
    } else {
      const base = {
        name: '',
        protocol: 'tcp',
        listenAddress: '0.0.0.0',
        listenPort: 0,
        targetType: 'wsl',
        distro: (activeDistro() && activeDistro().name) || '',
        targetAddress: '',
        targetPort: 0,
        autoSync: true,
        firewall: s.defaultFirewall,
        profiles: s.defaultProfiles.slice(),
        enabled: true,
      };
      if (preset) {
        Object.assign(base, preset, { name: t(preset.name) });
        if (preset.targetType === 'static' && !base.targetAddress && DATA.pi) base.targetAddress = DATA.pi.ip;
      }
      value = base;
    }
    const distroOptions = (DATA.distros || [])
      .map((d) => `<option value="${esc(d.name)}" ${value.distro === d.name ? 'selected' : ''}>${esc(d.name)}${d.running ? ` · ${t('đang chạy')}` : ''}</option>`)
      .join('');
    const isEdit = Boolean(existing);
    const title = isEdit ? t('Sửa chuyển tiếp') : t('Mở cổng mới');
    const sub = isEdit ? `${existing.protocol.toUpperCase()} ${existing.listenPort} → ${existing.targetPort}` : t('LAN → WSL hoặc tới một IP cố định');
    const listenAddr = value.listenAddress || '0.0.0.0';
    const extraListen = listenAddr !== '0.0.0.0' && listenAddr !== '127.0.0.1'
      ? `<option value="${esc(listenAddr)}" selected>${esc(listenAddr)} — ${t('địa chỉ hiện tại')}</option>`
      : '';
    const loopback = listenAddr === '127.0.0.1';
    const body = `
      <div class="modal-head">
        <div><div class="modal-title">${esc(title)}</div><div class="modal-sub">${esc(sub)}</div></div>
        <button class="modal-close" data-action="close-modal" type="button">${ic('x')}</button>
      </div>
      <div class="modal-body">
        <form id="modal-form" class="form-grid" autocomplete="off">
          <div class="form-field full"><label>${t('Tên gợi nhớ')}</label><input class="input" id="f-name" maxlength="64" value="${esc(value.name || '')}" placeholder="${t('Ví dụ: Web app WSL, SSH, Jupyter...')}" /></div>
          <div class="form-field"><label>${t('Giao thức')}</label>
            <div class="seg" id="f-proto-seg">
              <button type="button" data-proto-pick="tcp" class="${value.protocol === 'tcp' ? 'active' : ''}">TCP</button>
              <button type="button" data-proto-pick="udp" class="${value.protocol === 'udp' ? 'active' : ''}">UDP</button>
            </div>
            <input type="hidden" id="f-proto" value="${esc(value.protocol)}" />
            <div class="hint">${t('TCP dùng netsh portproxy. UDP dùng relay của app.')}</div>
          </div>
          <div class="form-field"><label>${t('Địa chỉ lắng nghe')}</label>
            <select class="select" id="f-listen-address">
              ${extraListen}
              <option value="0.0.0.0" ${listenAddr === '0.0.0.0' ? 'selected' : ''}>${t('0.0.0.0 — mọi card mạng (LAN)')}</option>
              <option value="127.0.0.1" ${listenAddr === '127.0.0.1' ? 'selected' : ''}>${t('127.0.0.1 — chỉ máy này')}</option>
            </select>
          </div>
          <div class="form-field"><label>${t('Cổng lắng nghe (Windows)')}</label><input class="input" id="f-listen-port" type="number" min="1" max="65535" value="${value.listenPort || ''}" placeholder="2222" required /></div>
          <div class="form-field"><label>${t('Cổng đích')}</label><input class="input" id="f-target-port" type="number" min="1" max="65535" value="${value.targetPort || ''}" placeholder="22" required /></div>
          <div class="form-field"><label>${t('Kiểu đích')}</label>
            <select class="select" id="f-target-type">
              <option value="wsl" ${value.targetType === 'wsl' ? 'selected' : ''}>${t('WSL (IP tự động)')}</option>
              <option value="static" ${value.targetType === 'static' ? 'selected' : ''}>${t('IP cố định (Pi, máy khác...)')}</option>
            </select>
          </div>
          <div class="form-field" id="f-wsl-field"><label>${t('Distro WSL')}</label>
            <select class="select" id="f-distro"><option value="">${t('Tự động (distro đang chạy)')}</option>${distroOptions}</select>
            <div class="hint">${t('Trên Windows 10 các distro dùng chung một IP WSL.')}</div>
          </div>
          <div class="form-field" id="f-static-field" hidden><label>${t('IP đích')}</label><input class="input" id="f-target-address" value="${esc(value.targetAddress || '')}" placeholder="192.168.1.50" /></div>
          <div class="form-field full" id="f-static-hint" hidden><div class="callout">${ic('bulb')}<div>${t('Forward tĩnh vẫn cần firewall nếu muốn thiết bị khác truy cập. Đích không cần là WSL.')}</div></div></div>
          <div class="form-field full">
            <div class="row wrap" style="gap:18px">
              <label class="check-line" id="f-auto-line"><input type="checkbox" id="f-auto" ${value.autoSync ? 'checked' : ''}> ${t('Tự cập nhật IP WSL')}</label>
              <label class="check-line" id="f-firewall-line"><input type="checkbox" id="f-firewall" ${!loopback && value.firewall ? 'checked' : ''}> ${t('Tạo firewall rule inbound')}</label>
              <label class="check-line"><input type="checkbox" id="f-enabled" ${value.enabled !== false ? 'checked' : ''}> ${t('Đang bật')}</label>
            </div>
          </div>
          <div class="form-field full" id="f-fw-profiles"><label>${t('Profile firewall')}</label><div class="inline-options">${profileChecks(value.profiles || s.defaultProfiles, 'fProfile')}</div></div>
          <div class="form-field full" id="f-loopback-hint" hidden><div class="callout">${ic('lock')}<div>${t('Firewall inbound không cần khi chỉ lắng nghe trên máy này (127.0.0.1).')}</div></div></div>
          <div class="form-field full"><div class="callout warn">${ic('alert')}<div>${t('Chỉ mở cổng cần thiết. Với UDP, relay chỉ hoạt động khi PortBridge đang chạy; gói do phía client khởi tạo.')}</div></div></div>
        </form>
      </div>
      <div class="modal-foot">
        ${isEdit ? `<button class="btn btn-danger left" data-action="delete-forward" data-id="${esc(existing.id)}" type="button">${ic('trash')}${t('Xóa')}</button>` : ''}
        <button class="btn" data-action="close-modal" type="button">${t('Hủy')}</button>
        <button class="btn btn-primary" type="submit" form="modal-form" data-modal-submit>${ic('check')}${isEdit ? t('Lưu thay đổi') : t('Tạo forward')}</button>
      </div>`;
    showModal(body, 720);
    const form = byId('modal-form');
    const syncForwardFields = () => {
      const type = byId('f-target-type').value;
      byId('f-wsl-field').hidden = type !== 'wsl';
      byId('f-static-field').hidden = type !== 'static';
      byId('f-static-hint').hidden = type !== 'static';
      const autoLine = byId('f-auto-line');
      if (autoLine) autoLine.hidden = type !== 'wsl';
      const isLoopback = byId('f-listen-address').value === '127.0.0.1';
      const fwLine = byId('f-firewall-line');
      const fwProfiles = byId('f-fw-profiles');
      const loopHint = byId('f-loopback-hint');
      if (fwLine) fwLine.hidden = isLoopback;
      if (fwProfiles) fwProfiles.hidden = isLoopback;
      if (loopHint) loopHint.hidden = !isLoopback;
      if (isLoopback && byId('f-firewall')) byId('f-firewall').checked = false;
    };
    syncForwardFields();
    byId('f-target-type').addEventListener('change', syncForwardFields);
    byId('f-listen-address').addEventListener('change', syncForwardFields);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = $('[data-modal-submit]');
      if (submit) submit.disabled = true;
      const protocol = byId('f-proto').value;
      const listenPort = Number(byId('f-listen-port').value);
      const targetPort = Number(byId('f-target-port').value);
      const targetType = byId('f-target-type').value;
      const targetAddress = byId('f-target-address').value.trim();
      const listenAddress = byId('f-listen-address').value;
      const autoSync = targetType === 'wsl' ? byId('f-auto').checked : false;
      const payload = {
        name: byId('f-name').value.trim() || t('Cổng {port}', { port: listenPort || '' }),
        protocol,
        listenAddress,
        listenPort,
        targetType,
        distro: targetType === 'wsl' ? byId('f-distro').value : '',
        targetAddress: targetType === 'static' ? targetAddress : autoSync ? '' : DATA.wsl.ip || '',
        targetPort,
        autoSync,
        firewall: listenAddress === '127.0.0.1' ? false : byId('f-firewall').checked,
        profiles: $$('input[name="fProfile"]:checked').map((i) => i.value),
        enabled: byId('f-enabled').checked,
      };
      if (!listenPort || listenPort < 1 || listenPort > 65535 || !targetPort || targetPort < 1 || targetPort > 65535) {
        toast(t('Cổng phải nằm trong 1–65535.'), 'warn');
        if (submit) submit.disabled = false;
        return;
      }
      if (targetType === 'static' && !targetAddress) {
        toast(t('Cần nhập IP đích cho forward tĩnh.'), 'warn');
        if (submit) submit.disabled = false;
        return;
      }
      if (payload.firewall && !payload.profiles.length) {
        toast(t('Chọn ít nhất một profile firewall.'), 'warn');
        if (submit) submit.disabled = false;
        return;
      }
      const restoreForm = () => {
        if (isEdit) openForwardModal({ ...existing, ...payload, id: existing.id });
        else openForwardModal(null, payload);
      };
      const run = async (replaceExternal = false) => {
        try {
          if (replaceExternal) payload.replaceExternal = true;
          if (isEdit) {
            await mutate(`/api/forwards/${encodeURIComponent(existing.id)}`, 'PATCH', payload, t('Đã lưu thay đổi.'));
          } else {
            await mutate('/api/forwards', 'POST', payload, t('Đã tạo forward.'));
          }
          closeModal();
        } catch (error) {
          if (error.status === 409 && error.data && error.data.error && error.data.error.code === 'external-conflict') {
            const ok = await confirmDialog({
              title: t('Ghi đè portproxy bên ngoài?'),
              message: t('Cổng {port} đang có portproxy do công cụ khác tạo. Tiếp tục sẽ thay thế rule đó.', { port: esc(payload.listenPort) }),
              confirmText: t('Ghi đè'),
              danger: true,
            });
            if (ok) await run(true);
            else restoreForm();
            return;
          }
          toast(error.message, 'error', 6000);
          if (submit && UI.modalOpen) submit.disabled = false;
        }
      };
      await run(false);
    });
  }

  // ---------------------------------------------------------------- modals: firewall
  function openFirewallModal(existing = null, preset = null) {
    if (!DATA) return;
    const s = DATA.settings;
    const adapter = wslAdapter();
    const subnet = adapter ? networkCidr(adapter.ip, adapter.prefix) : '';
    let value = existing
      ? { ...existing }
      : {
          name: '',
          ports: '',
          protocol: 'tcp',
          profiles: s.defaultProfiles.slice(),
          remoteAddress: '',
          enabled: true,
          ...(preset || {}),
        };
    const remotePreset = !value.remoteAddress ? 'any' : value.remoteAddress === subnet ? 'wsl' : 'custom';
    const isEdit = Boolean(existing);
    const body = `
      <div class="modal-head">
        <div><div class="modal-title">${isEdit ? t('Sửa rule firewall') : t('Tạo rule firewall')}</div><div class="modal-sub">${isEdit ? esc(value.name) : t('Inbound allow — do PortBridge quản lý')}</div></div>
        <button class="modal-close" data-action="close-modal" type="button">${ic('x')}</button>
      </div>
      <div class="modal-body">
        <form id="modal-form" class="form-grid" autocomplete="off">
          <div class="form-field full"><label>${t('Tên rule')}</label><input class="input" id="fw-name" maxlength="64" value="${esc(value.name || '')}" placeholder="${t('Ví dụ: WSL → Windows API')}" /></div>
          <div class="form-field"><label>${t('Cổng')}</label><input class="input" id="fw-ports" value="${esc(value.ports || '')}" placeholder="3000 or 7400-7500,11811" required /><div class="hint">${t('Hỗ trợ số, dải, danh sách phân tách bằng dấu phẩy.')}</div></div>
          <div class="form-field"><label>${t('Giao thức')}</label>
            <div class="seg" id="fw-proto-seg">
              <button type="button" data-proto-pick="tcp" data-scope="fw" class="${value.protocol === 'tcp' ? 'active' : ''}">TCP</button>
              <button type="button" data-proto-pick="udp" data-scope="fw" class="${value.protocol === 'udp' ? 'active' : ''}">UDP</button>
            </div>
            <input type="hidden" id="fw-proto" value="${esc(value.protocol)}" />
          </div>
          <div class="form-field"><label>${t('Profile')}</label><div class="inline-options">${profileChecks(value.profiles || s.defaultProfiles, 'fwProfile')}</div></div>
          <div class="form-field"><label>${t('Nguồn được phép')}</label>
            <select class="select" id="fw-remote-preset">
              <option value="any" ${remotePreset === 'any' ? 'selected' : ''}>${t('Mọi địa chỉ (LAN)')}</option>
              <option value="wsl" ${remotePreset === 'wsl' ? 'selected' : ''}>${t('Chỉ subnet WSL')}${subnet ? ` (${subnet})` : ''}</option>
              <option value="custom" ${remotePreset === 'custom' ? 'selected' : ''}>${t('Tùy chỉnh')}</option>
            </select>
            <div class="hint">${t('Giới hạn RemoteAddress giúp giảm rủi ro khi mở cổng.')}</div>
          </div>
          <div class="form-field" id="fw-custom-remote" ${remotePreset === 'custom' ? '' : 'hidden'}><label>${t('Địa chỉ / CIDR')}</label><input class="input" id="fw-remote-address" value="${esc(value.remoteAddress || '')}" placeholder="172.23.112.0/20" /></div>
          <div class="form-field full" id="fw-wsl-hint" ${remotePreset === 'wsl' ? '' : 'hidden'}><div class="callout">${ic('bulb')}<div>${subnet ? t('Rule giới hạn ở subnet WSL hiện tại: {cidr}', { cidr: `<span class="mono">${esc(subnet)}</span>` }) : t('Rule giới hạn ở subnet WSL hiện tại. Chưa phát hiện adapter WSL — hãy khởi động WSL trước.')}</div></div></div>
          <div class="form-field full"><label class="check-line"><input type="checkbox" id="fw-enabled" ${value.enabled !== false ? 'checked' : ''}> ${t('Đang bật')}</label></div>
          <div class="form-field full"><div class="callout warn">${ic('alert')}<div>${t('Rule này chỉ dành cho lưu lượng vào Windows. Không thay thế firewall trên Pi/thiết bị khác.')}</div></div></div>
        </form>
      </div>
      <div class="modal-foot">
        ${isEdit ? `<button class="btn btn-danger left" data-action="delete-firewall" data-id="${esc(existing.id)}" type="button">${ic('trash')}${t('Xóa')}</button>` : ''}
        <button class="btn" data-action="close-modal" type="button">${t('Hủy')}</button>
        <button class="btn btn-primary" type="submit" form="modal-form" data-modal-submit>${ic('check')}${isEdit ? t('Lưu') : t('Tạo rule')}</button>
      </div>`;
    showModal(body, 640);
    const form = byId('modal-form');
    const remotePresetEl = byId('fw-remote-preset');
    const syncRemote = () => {
      const mode = remotePresetEl.value;
      byId('fw-custom-remote').hidden = mode !== 'custom';
      byId('fw-wsl-hint').hidden = mode !== 'wsl';
    };
    remotePresetEl.addEventListener('change', syncRemote);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = $('[data-modal-submit]');
      if (submit) submit.disabled = true;
      const mode = remotePresetEl.value;
      let remoteAddress = '';
      if (mode === 'wsl') remoteAddress = subnet;
      if (mode === 'custom') remoteAddress = byId('fw-remote-address').value.trim();
      const payload = {
        name: byId('fw-name').value.trim() || `Rule ${byId('fw-ports').value.trim()}`,
        ports: byId('fw-ports').value.trim(),
        protocol: byId('fw-proto').value,
        profiles: $$('input[name="fwProfile"]:checked').map((i) => i.value),
        remoteAddress,
        enabled: byId('fw-enabled') ? byId('fw-enabled').checked : true,
      };
      if (!payload.ports) {
        toast(t('Cần nhập cổng.'), 'warn');
        if (submit) submit.disabled = false;
        return;
      }
      if (!payload.profiles.length) {
        toast(t('Chọn ít nhất một profile firewall.'), 'warn');
        if (submit) submit.disabled = false;
        return;
      }
      try {
        if (isEdit) await mutate(`/api/firewall/${encodeURIComponent(existing.id)}`, 'PATCH', payload, t('Đã lưu rule firewall.'));
        else await mutate('/api/firewall', 'POST', payload, t('Đã tạo rule firewall.'));
        closeModal();
      } catch (error) {
        toast(error.message, 'error', 6000);
        if (submit) submit.disabled = false;
      }
    });
  }

  // ---------------------------------------------------------------- modals: device
  function openDeviceModal(host) {
    showModal(`
      <div class="modal-head"><div><div class="modal-title">${t('Lưu thiết bị')}</div><div class="modal-sub mono">${esc(host.ip)}</div></div><button class="modal-close" data-action="close-modal" type="button">${ic('x')}</button></div>
      <div class="modal-body"><form id="modal-form" class="form-grid">
        <div class="form-field full"><label>${t('Tên gợi nhớ')}</label><input class="input" id="d-label" value="${esc(t(KIND_LABEL[host.kind] || ''))} ${esc(host.ip)}" maxlength="64" /></div>
        <div class="form-field full"><label class="check-line"><input type="checkbox" id="d-pi" ${host.kind === 'pi' ? 'checked' : ''}> ${t('Đặt làm Raspberry Pi / MyCobot')}</label></div>
        <div class="form-field full"><div class="callout">${ic('bulb')}<div>${t('Cổng mở: {ports}', { ports: `<span class="mono">${esc((host.ports || []).join(', ') || '—')}</span>` })}</div></div></div>
      </form></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal" type="button">${t('Hủy')}</button><button class="btn btn-primary" type="submit" form="modal-form" data-modal-submit>${ic('check')}${t('Lưu thiết bị')}</button></div>`, 520);
    const form = byId('modal-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = $('[data-modal-submit]');
      if (submit) submit.disabled = true;
      try {
        await mutate('/api/devices', 'POST', {
          ip: host.ip,
          label: byId('d-label').value.trim(),
          kind: host.kind,
          ports: host.ports,
          banner: host.banner,
          setPi: byId('d-pi').checked,
        }, t('Đã lưu thiết bị.'));
        closeModal();
      } catch (error) {
        toast(error.message, 'error');
        if (submit) submit.disabled = false;
      }
    });
  }

  // ---------------------------------------------------------------- actions
  async function runAction(button, fn) {
    if (button) button.disabled = true;
    try {
      await fn();
    } catch (error) {
      toast(error.message || String(error), 'error', 6000);
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function scanNow(button) {
    await runAction(button, async () => {
      setLive(true, 'Đang quét...');
      const res = await api('/api/scan', { method: 'POST' });
      if (res.state) applyState(res.state);
      toast(t('Đã quét lại hệ thống.'), 'ok');
    });
  }

  async function syncNow(button) {
    await runAction(button, async () => {
      const res = await api('/api/sync', { method: 'POST' });
      if (res.state) applyState(res.state);
      toast(t('Đã đồng bộ portproxy và firewall.'), 'ok');
    });
  }

  async function deleteForward(id) {
    const forward = (DATA.forwards || []).find((f) => f.id === id);
    if (!forward) return;
    const ok = await confirmDialog({
      title: t('Xóa chuyển tiếp?'),
      message: t('Forward {name} ({protocol} {port}) sẽ bị xóa cùng portproxy và firewall rule do app tạo.', { name: `<b>${esc(forward.name)}</b>`, protocol: forward.protocol.toUpperCase(), port: forward.listenPort }),
      confirmText: t('Xóa'),
      danger: true,
    });
    if (!ok) return;
    await mutate(`/api/forwards/${encodeURIComponent(id)}`, 'DELETE', undefined, t('Đã xóa forward.'));
    closeModal();
  }

  async function gateExternalConflict(fn) {
    try {
      return await fn(false);
    } catch (error) {
      if (error.status === 409 && error.data && error.data.error && error.data.error.code === 'external-conflict') {
        const ok = await confirmDialog({
          title: t('Ghi đè rule bên ngoài?'),
          message: t('Cổng này đang có portproxy do công cụ khác tạo. Ghi đè sẽ thay thế rule đó.'),
          confirmText: t('Ghi đè'),
          danger: true,
        });
        if (ok) return fn(true);
      }
      throw error;
    }
  }

  async function scanServices(distro, button) {
    const select = byId('wsl-service-distro');
    const name = distro || (select && select.value) || selectedServiceDistro();
    if (!name) return;
    UI.servicesDistro = name;
    UI.servicesLoading = true;
    renderDiscovery();
    try {
      const res = await api(`/api/wsl/services?distro=${encodeURIComponent(name)}`);
      UI.services = { ...res, scannedAt: new Date().toISOString() };
      if (!res.running) toast(t('Distro đang tắt. Hãy khởi động distro trước.'), 'warn');
      else toast(t('Tìm thấy {n} dịch vụ trong {name}.', { n: res.services.length, name }), 'ok');
      if (UI.view !== 'discovery') navigate('discovery', { tab: 'wsl' });
    } catch (error) {
      toast(error.message, 'error', 6000);
    } finally {
      UI.servicesLoading = false;
      renderDiscovery();
    }
  }

  async function doScanLan(button) {
    const iface = (DATA.interfaces || []).find((i) => i.ip === UI.lanIface) || defaultInterface();
    if (!iface) {
      toast(t('Không tìm thấy card mạng để quét.'), 'warn');
      return;
    }
    const ports = (byId('lan-ports') ? byId('lan-ports').value : '')
      .split(/[\s,;]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535);
    UI.scanning = true;
    renderDiscovery();
    await runAction(button, async () => {
      try {
        const res = await api('/api/scan/lan', { method: 'POST', body: { ip: iface.ip, prefix: iface.prefix, ports } });
        if (res.state) applyState(res.state, { force: true });
        toast(t('Quét xong: {n} thiết bị.', { n: res.scan.hosts.length }), 'ok');
      } finally {
        UI.scanning = false;
        renderDiscovery();
      }
    });
  }

  async function generateRos2(button) {
    const piIp = byId('ros2-pi').value.trim();
    if (!piIp) {
      toast(t('Cần nhập IP Raspberry Pi.'), 'warn');
      return;
    }
    await runAction(button, async () => {
      const res = await api('/api/ros2/generate', {
        method: 'POST',
        body: {
          piIp,
          windowsIp: byId('ros2-windows').value.trim(),
          domainId: Number(byId('ros2-domain').value),
          middleware: byId('ros2-middleware').value,
        },
      });
      UI.ros2 = res.result;
      UI.ros2Written = (res.result.written && res.result.written.files) || [];
      UI.ros2Tab = 0;
      renderRos2Result();
      toast(t('Đã tạo cấu hình ROS 2.'), 'ok');
      setTimeout(() => {
        const host = byId('ros2-result');
        if (host) host.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    });
  }

  async function saveSettingsForm(form) {
    const s = DATA.settings;
    const payload = {
      autoSync: form.querySelector('[name="autoSync"]').checked,
      autoStartWsl: form.querySelector('[name="autoStartWsl"]').checked,
      openBrowser: form.querySelector('[name="openBrowser"]').checked,
      defaultFirewall: form.querySelector('[name="defaultFirewall"]').checked,
      syncIntervalSec: Number(form.querySelector('[name="syncIntervalSec"]').value),
      defaultProfiles: $$('input[name="defaultProfile"]:checked', form).map((i) => i.value),
      theme: s.theme,
    };
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await mutate('/api/settings', 'PATCH', payload, t('Đã lưu cài đặt.'));
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  async function toggleTask(button) {
    const installed = UI.integration && UI.integration.task && UI.integration.task.installed;
    const ok = await confirmDialog({
      title: installed ? t('Tắt khởi động cùng Windows?') : t('Bật khởi động cùng Windows?'),
      message: installed
        ? t('PortBridge sẽ không tự chạy khi đăng nhập nữa. Cấu hình vẫn được giữ.')
        : t('Tạo tác vụ Task Scheduler chạy ẩn với quyền cao nhất mỗi khi đăng nhập. Cần quyền Administrator.'),
      confirmText: installed ? t('Tắt') : t('Bật'),
      danger: installed,
    });
    if (!ok) return;
    await runAction(button, async () => {
      const res = await api('/api/integration/task', { method: 'POST', body: { enabled: !installed } });
      if (UI.integration) UI.integration.task = res.task;
      renderSettings();
      toast(res.task.installed ? t('Đã bật khởi động cùng Windows.') : t('Đã tắt khởi động cùng Windows.'), 'ok');
    });
  }

  async function registerMcp(button) {
    const ok = await confirmDialog({
      title: t('Thêm MCP vào OpenCode?'),
      message: t('PortBridge sẽ thêm key portbridge vào opencode.json và tạo file backup trước khi sửa.'),
      confirmText: t('Thêm MCP'),
    });
    if (!ok) return;
    await runAction(button, async () => {
      const res = await api('/api/integration/register-mcp', { method: 'POST', body: {} });
      ensureIntegration(true);
      toast(t('Đã thêm MCP. Backup: {path}', { path: res.backup || t('không có (file mới)') }), 'ok', 7000);
    });
  }

  async function relaunchAdmin(button) {
    if (DATA && DATA.system.elevated) {
      toast(t('Ứng dụng đã chạy với quyền Administrator.'), 'ok');
      return;
    }
    const ok = await confirmDialog({
      title: t('Chạy lại với quyền Admin?'),
      message: t('Ứng dụng sẽ dừng, Windows hiện hộp thoại UAC và khởi động lại. Trang sẽ tự kết nối lại.'),
      confirmText: t('Khởi động lại'),
    });
    if (!ok) return;
    await runAction(button, async () => {
      const res = await api('/api/daemon/relaunch-admin', { method: 'POST', body: {} });
      toast(res.message || t('Đang khởi động lại...'), 'warn', 7000);
      setLive(false, 'Đang chờ Admin...');
      pollRestart();
    });
  }

  function pollRestart() {
    let successes = 0;
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts += 1;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          successes += 1;
          if (successes >= 2) {
            clearInterval(timer);
            location.reload();
          }
        } else {
          successes = 0;
        }
      } catch {
        successes = 0;
      }
      if (attempts > 45) {
        clearInterval(timer);
        toast(t('Không kết nối lại được. Hãy mở lại app từ Start Menu.'), 'error', 9000);
        setLive(false, 'Đã dừng');
      }
    }, 1500);
  }

  async function stopDaemon(button) {
    const ok = await confirmDialog({
      title: t('Dừng PortBridge?'),
      message: t('Daemon sẽ dừng. Các portproxy đã tạo vẫn còn trên Windows; UDP relay sẽ tắt. Bạn có thể mở lại từ Start Menu.'),
      confirmText: t('Dừng'),
      danger: true,
    });
    if (!ok) return;
    await runAction(button, async () => {
      try {
        await api('/api/daemon/stop', { method: 'POST', body: {} });
      } catch {
        /* server có thể đóng trước khi trả lời */
      }
      setLive(false, 'Đã dừng');
      toast(t('Đã dừng ứng dụng.'), 'warn');
      DATA = null;
      const banner = byId('admin-banner');
      if (banner) banner.innerHTML = `<div class="banner danger">${ic('power')}<span>${t('PortBridge đã dừng. Mở lại bằng shortcut ngoài Desktop hoặc Start Menu.')}</span></div>`;
    });
  }

  async function exportConfig() {
    const res = await fetch('/api/config/export', { headers: { 'X-PF-Token': TOKEN } });
    if (!res.ok) {
      toast(t('Không tải được cấu hình.'), 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'portbridge-config.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function handleAction(action, button, dataset) {
    switch (action) {
      case 'refresh':
        await scanNow(button);
        break;
      case 'sync':
        await syncNow(button);
        break;
      case 'add-forward':
        openForwardModal();
        break;
      case 'edit-forward': {
        const forward = (DATA.forwards || []).find((f) => f.id === dataset.id);
        if (forward) openForwardModal(forward);
        break;
      }
      case 'delete-forward':
        await deleteForward(dataset.id);
        break;
      case 'probe-forward': {
        const forward = (DATA.forwards || []).find((f) => f.id === dataset.id);
        if (!forward) break;
        if (forward.protocol === 'udp') {
          toast(t('UDP relay không kiểm tra bằng TCP probe. Xem trạng thái relay trong danh sách.'), 'warn');
          break;
        }
        await runAction(button, async () => {
          const res = await api('/api/probe', { method: 'POST', body: { host: '127.0.0.1', port: forward.listenPort } });
          toast(res.result.open ? t('Cổng {port} phản hồi ({ms}ms).', { port: forward.listenPort, ms: res.result.ms }) : t('Cổng {port} không phản hồi. Kiểm tra service/target.', { port: forward.listenPort }), res.result.open ? 'ok' : 'warn');
        });
        break;
      }
      case 'adopt-proxy':
        await gateExternalConflict(async (replaceExternal) => {
          await mutate('/api/forwards/adopt', 'POST', {
            entry: {
              listenAddress: dataset.listen,
              listenPort: Number(dataset.port),
              connectAddress: dataset.connect,
              connectPort: Number(dataset.connectPort),
            },
            replaceExternal,
          }, t('Đã nhập portproxy vào app.'));
        });
        break;
      case 'delete-proxy': {
        const ok = await confirmDialog({
          title: t('Xóa portproxy ngoài app?'),
          message: t('Rule tại cổng {port} sẽ bị xóa khỏi Windows. Thao tác này không thể hoàn tác.', { port: `<b>${esc(dataset.port)}</b>` }),
          confirmText: t('Xóa rule'),
          danger: true,
        });
        if (!ok) break;
        await mutate('/api/portproxy/delete', 'POST', { listenAddress: dataset.listen, listenPort: Number(dataset.port) }, t('Đã xóa portproxy.'));
        break;
      }
      case 'add-firewall':
        openFirewallModal();
        break;
      case 'edit-firewall': {
        const configured = ((DATA.firewall && DATA.firewall.configured) || []).find((r) => r.id === dataset.id);
        if (configured) {
          openFirewallModal({
            id: configured.id,
            name: configured.name,
            ports: configured.ports,
            protocol: configured.protocol,
            profiles: configured.profiles,
            remoteAddress: configured.remoteAddress,
            enabled: configured.enabled !== false,
          });
          break;
        }
        const rule = ((DATA.firewall && DATA.firewall.desired) || []).find((r) => r.source && r.source.id === dataset.id);
        if (rule) {
          openFirewallModal({
            id: dataset.id,
            name: rule.source.name,
            ports: rule.ports,
            protocol: rule.protocol,
            profiles: rule.profiles,
            remoteAddress: rule.remoteAddress,
            enabled: true,
          });
        }
        break;
      }
      case 'delete-firewall': {
        const ok = await confirmDialog({
          title: t('Xóa rule firewall?'),
          message: t('Rule sẽ bị xóa khỏi Windows và khỏi cấu hình PortBridge.'),
          confirmText: t('Xóa rule'),
          danger: true,
        });
        if (!ok) break;
        await mutate(`/api/firewall/${encodeURIComponent(dataset.id)}`, 'DELETE', undefined, t('Đã xóa rule firewall.'));
        closeModal();
        break;
      }
      case 'delete-orphan': {
        const ok = await confirmDialog({
          title: t('Xóa rule mồ côi?'),
          message: t('Rule {name} sẽ bị xóa khỏi Windows.', { name: `<b>${esc(dataset.name)}</b>` }),
          confirmText: t('Xóa'),
          danger: true,
        });
        if (!ok) break;
        await mutate('/api/firewall/orphan/delete', 'POST', { name: dataset.name }, t('Đã xóa rule mồ côi.'));
        break;
      }
      case 'start-wsl':
        await runAction(button, async () => {
          const res = await api('/api/wsl/start', { method: 'POST', body: { distro: dataset.distro } });
          if (res.state) applyState(res.state, { force: true });
          UI.wslHost = null;
          UI.services = null;
          toast(t('Đã khởi động {name}{ip}.', { name: dataset.distro, ip: res.ip ? ' · ' + res.ip : '' }), 'ok');
        });
        break;
      case 'stop-wsl': {
        const ok = await confirmDialog({
          title: t('Tắt WSL?'),
          message: t('Distro {name} sẽ dừng. Các forward WSL sẽ chuyển sang trạng thái chờ.', { name: `<b>${esc(dataset.distro)}</b>` }),
          confirmText: t('Tắt'),
          danger: true,
        });
        if (!ok) break;
        await mutate('/api/wsl/terminate', 'POST', { distro: dataset.distro }, t('Đã tắt WSL.'));
        UI.services = null;
        UI.wslHost = null;
        break;
      }
      case 'scan-services':
        await scanServices(dataset.distro, button);
        break;
      case 'forward-service': {
        const port = Number(dataset.port);
        openForwardModal(null, {
          name: `${dataset.name} ${dataset.proto === 'udp' ? 'UDP' : ''}`.trim(),
          protocol: dataset.proto === 'udp' ? 'udp' : 'tcp',
          listenPort: port,
          targetPort: port,
          targetType: 'wsl',
          distro: dataset.distro,
          autoSync: true,
          firewall: true,
        });
        break;
      }
      case 'scan-lan':
        await doScanLan(button);
        break;
      case 'save-device': {
        const host = {
          ip: dataset.ip,
          kind: dataset.kind,
          ports: (dataset.ports || '').split(',').map(Number).filter(Boolean),
          banner: dataset.banner || '',
        };
        openDeviceModal(host);
        break;
      }
      case 'set-pi':
        await runAction(button, async () => {
          await mutate('/api/pi', 'POST', { ip: dataset.ip, label: 'MyCobot Pi' }, t('Đã đặt {ip} làm Pi.', { ip: dataset.ip }));
          UI.prefilled = false;
        });
        break;
      case 'delete-device': {
        const ok = await confirmDialog({
          title: t('Bỏ lưu thiết bị?'),
          message: t('Thiết bị {ip} sẽ bị xóa khỏi danh sách đã lưu.', { ip: `<b>${esc(dataset.ip)}</b>` }),
          confirmText: t('Bỏ lưu'),
          danger: true,
        });
        if (!ok) break;
        await mutate(`/api/devices/${encodeURIComponent(dataset.ip)}`, 'DELETE', undefined, t('Đã bỏ lưu thiết bị.'));
        break;
      }
      case 'goto-lan':
        UI.discTab = 'lan';
        navigate('discovery');
        break;
      case 'wsl-to-windows': {
        const adapter = wslAdapter();
        const subnet = adapter ? networkCidr(adapter.ip, adapter.prefix) : '';
        openFirewallModal(null, {
          name: 'WSL → Windows',
          protocol: 'tcp',
          profiles: ['Domain', 'Private', 'Public'],
          remoteAddress: subnet,
        });
        break;
      }
      case 'refresh-wsl-host':
        UI.wslHost = null;
        UI.wslHostFor = '';
        UI.hostAttemptAt = 0;
        ensureWslHost();
        break;
      case 'generate-ros2':
        await generateRos2(button);
        break;
      case 'probe-rosbridge': {
        const pi = byId('ros2-pi').value.trim() || (DATA.pi && DATA.pi.ip);
        if (!pi) {
          toast(t('Nhập IP Pi trước.'), 'warn');
          break;
        }
        await runAction(button, async () => {
          const res = await api('/api/probe', { method: 'POST', body: { host: pi, port: 9090 } });
          toast(res.result.open ? t('Pi {ip}:9090 đang mở rosbridge.', { ip: pi }) : t('Pi {ip}:9090 không phản hồi. Kiểm tra rosbridge/ufw.', { ip: pi }), res.result.open ? 'ok' : 'warn');
        });
        break;
      }
      case 'open-dds-firewall': {
        const exists = (DATA.firewall.desired || []).some((r) => String(r.ports).includes('7400-7500'));
        if (exists) {
          toast(t('Đã có rule UDP DDS.'), 'info');
          break;
        }
        const ok = await confirmDialog({
          title: t('Mở UDP cho DDS?'),
          message: t('Tạo rule inbound UDP 7400-7500,11811 trên các profile mặc định. Chỉ dùng khi bạn thật sự chạy DDS trên Windows/WSL.'),
          confirmText: t('Tạo rule'),
        });
        if (!ok) break;
        await mutate('/api/firewall', 'POST', {
          name: 'DDS unicast',
          ports: '7400-7500,11811',
          protocol: 'udp',
          profiles: DATA.settings.defaultProfiles,
          remoteAddress: '',
        }, t('Đã tạo rule UDP DDS.'));
        break;
      }
      case 'toggle-task':
        await toggleTask(button);
        break;
      case 'register-mcp':
        await registerMcp(button);
        break;
      case 'relaunch-admin':
        await relaunchAdmin(button);
        break;
      case 'stop-daemon':
        await stopDaemon(button);
        break;
      case 'export-config':
        await exportConfig();
        break;
      case 'clear-logs': {
        const ok = await confirmDialog({ title: t('Xóa log?'), message: t('Chỉ xóa bộ đệm log trong bộ nhớ, file log trên đĩa được giữ.'), confirmText: t('Xóa log') });
        if (!ok) break;
        await api('/api/logs', { method: 'DELETE' });
        if (DATA) DATA.logs = [];
        renderLogs();
        toast(t('Đã xóa bộ đệm log.'), 'ok');
        break;
      }
      case 'copy':
        await copyText(dataset.copy || '');
        break;
      case 'copy-target': {
        const target = dataset.target ? $(dataset.target) : null;
        if (target) await copyText(target.textContent || '');
        break;
      }
      case 'copy-log-path':
        await copyText(DATA ? DATA.system.logFile : '');
        break;
      case 'download-mcp':
        if (UI.integration) downloadText('portbridge-mcp.json', JSON.stringify(UI.integration.mcp.snippet, null, 2), 'application/json');
        break;
      case 'copy-ros2': {
        const file = UI.ros2 && UI.ros2.files[Number(dataset.index)];
        if (file) await copyText(file.content);
        break;
      }
      case 'download-ros2': {
        const file = UI.ros2 && UI.ros2.files[Number(dataset.index)];
        if (file) downloadText(file.name, file.content);
        break;
      }
      case 'zoom-in':
        applyZoom(UI.zoom + 0.1);
        break;
      case 'zoom-out':
        applyZoom(UI.zoom - 0.1);
        break;
      case 'zoom-reset':
        applyZoom(1);
        break;
      case 'zoom-fit':
        fitZoom();
        toast(t('Đã fit giao diện: {n}%', { n: Math.round(UI.zoom * 100) }), 'info', 2000);
        break;
      case 'toggle-theme': {
        const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        applyTheme(current === 'dark' ? 'light' : 'dark');
        break;
      }
      case 'toggle-nav':
        document.body.classList.toggle('nav-open');
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'open-settings':
        navigate('settings');
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- events
  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-nav]');
    if (nav) {
      event.preventDefault();
      navigate(nav.dataset.nav);
      return;
    }
    const tab = event.target.closest('[data-tab]');
    if (tab && tab.closest('#disc-tabs')) {
      UI.discTab = tab.dataset.tab;
      renderDiscovery();
      return;
    }
    const proto = event.target.closest('[data-proto-pick]');
    if (proto) {
      const scope = proto.dataset.scope === 'fw' ? 'fw' : 'f';
      const hidden = byId(`${scope}-proto`);
      if (hidden) hidden.value = proto.dataset.protoPick;
      const seg = proto.closest('.seg');
      if (seg) $$('button', seg).forEach((b) => b.classList.toggle('active', b === proto));
      return;
    }
    const preset = event.target.closest('[data-preset]');
    if (preset) {
      const item = PRESETS.find((p) => p.id === preset.dataset.preset);
      if (item) openForwardModal(null, item);
      return;
    }
    const iface = event.target.closest('[data-lan-iface]');
    if (iface) {
      UI.lanIface = iface.dataset.lanIface;
      renderDiscovery();
      return;
    }
    const ros2Tab = event.target.closest('[data-ros2-tab]');
    if (ros2Tab) {
      UI.ros2Tab = Number(ros2Tab.dataset.ros2Tab) || 0;
      renderRos2Result();
      return;
    }
    const localeEl = event.target.closest('[data-action="set-locale"]');
    if (localeEl) {
      if (!['SELECT', 'INPUT'].includes(localeEl.tagName)) {
        event.preventDefault();
        setLocale(localeEl.value || localeEl.dataset.locale);
      }
      return;
    }
    if (event.target.closest('[data-modal-backdrop]') && !event.target.closest('.modal')) {
      closeModal();
      return;
    }
    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      event.preventDefault();
      Promise.resolve(handleAction(actionEl.dataset.action, actionEl, actionEl.dataset)).catch((error) => {
        toast(error.message || String(error), 'error', 6000);
      });
    }
  });

  document.addEventListener('change', async (event) => {
    const target = event.target;
    if (target.matches('[data-action="set-locale"]')) {
      setLocale(target.value || target.dataset.locale);
      return;
    }
    if (target.matches('select[name="locale"], [data-locale-select]')) {
      setLocale(target.value);
      return;
    }
    if (target.matches('[data-toggle-forward]')) {
      const id = target.dataset.toggleForward;
      target.disabled = true;
      try {
        await api(`/api/forwards/${encodeURIComponent(id)}/toggle`, { method: 'POST', body: { enabled: target.checked } });
        await refreshState({ silent: true, force: true });
        toast(target.checked ? t('Đã bật forward.') : t('Đã tắt forward.'), 'ok', 2200);
      } catch (error) {
        toast(error.message, 'error');
        await refreshState({ silent: true, force: true });
      }
      return;
    }
    if (target.matches('[data-toggle-firewall]')) {
      const id = target.dataset.toggleFirewall;
      target.disabled = true;
      try {
        await api(`/api/firewall/${encodeURIComponent(id)}`, { method: 'PATCH', body: { enabled: target.checked } });
        await refreshState({ silent: true, force: true });
        toast(target.checked ? t('Đã bật rule.') : t('Đã tắt rule.'), 'ok', 2200);
      } catch (error) {
        toast(error.message, 'error');
        await refreshState({ silent: true, force: true });
      }
      return;
    }
    if (target.id === 'wsl-service-distro') {
      UI.servicesDistro = target.value;
      UI.services = null;
      renderDiscovery();
      return;
    }
    if (target.id === 'fw-remote-preset') {
      const custom = byId('fw-custom-remote');
      const hint = byId('fw-wsl-hint');
      if (custom) custom.hidden = target.value !== 'custom';
      if (hint) hint.hidden = target.value !== 'wsl';
      return;
    }
    if (target.id === 'f-target-type' || target.id === 'f-listen-address') {
      const typeEl = byId('f-target-type');
      const type = typeEl ? typeEl.value : 'wsl';
      const wsl = byId('f-wsl-field');
      const staticField = byId('f-static-field');
      const hint = byId('f-static-hint');
      const autoLine = byId('f-auto-line');
      if (wsl) wsl.hidden = type !== 'wsl';
      if (staticField) staticField.hidden = type !== 'static';
      if (hint) hint.hidden = type !== 'static';
      if (autoLine) autoLine.hidden = type !== 'wsl';
      const isLoopback = (byId('f-listen-address') || {}).value === '127.0.0.1';
      const fwLine = byId('f-firewall-line');
      const fwProfiles = byId('f-fw-profiles');
      const loopHint = byId('f-loopback-hint');
      if (fwLine) fwLine.hidden = isLoopback;
      if (fwProfiles) fwProfiles.hidden = isLoopback;
      if (loopHint) loopHint.hidden = !isLoopback;
      if (isLoopback && byId('f-firewall')) byId('f-firewall').checked = false;
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.id === 'pf-search') {
      UI.filters.pfQuery = target.value;
      renderPorts();
    } else if (target.id === 'fw-search') {
      UI.filters.fwQuery = target.value;
      renderFirewall();
    } else if (target.id === 'win-filter') {
      UI.filters.winQuery = target.value;
      renderWindowsListeners();
    } else if (target.id === 'log-search') {
      UI.filters.logQuery = target.value;
      renderLogs();
    } else if (target.id === 'lan-ports') {
      UI.lanPorts = target.value;
    }
  });

  document.addEventListener('focusout', (event) => {
    if (['pf-search', 'fw-search', 'win-filter', 'log-search'].includes(event.target.id)) {
      setTimeout(() => {
        if (!UI.modalOpen && !isEditing()) renderView();
      }, 120);
    }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.id === 'settings-form') {
      event.preventDefault();
      try {
        await saveSettingsForm(form);
      } catch (error) {
        toast(error.message, 'error', 6000);
        const submit = form.querySelector('button[type="submit"]');
        if (submit) submit.disabled = false;
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '_', '0'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') applyZoom(1);
      else if (event.key === '+' || event.key === '=') applyZoom(UI.zoom + 0.1);
      else applyZoom(UI.zoom - 0.1);
      return;
    }
    if (event.key === 'Escape') {
      if (UI.modalOpen) closeModal();
      else document.body.classList.remove('nav-open');
    }
  });

  window.addEventListener('resize', () => {
    if (UI.zoomMode === 'fit') fitZoom({ persist: true });
  });

  // ---------------------------------------------------------------- sse / init
  function connectSse() {
    if (UI.sse) UI.sse.close();
    const es = new EventSource(`/api/events?token=${encodeURIComponent(TOKEN)}`);
    UI.sse = es;
    es.addEventListener('state', (event) => {
      setLive(true, 'Đã kết nối');
      try {
        const data = JSON.parse(event.data);
        applyState(data);
      } catch {
        /* ignore */
      }
    });
    es.onopen = () => setLive(true, 'Đã kết nối');
    es.onerror = () => setLive(false, 'Đang kết nối lại...');
  }

  function bindFilters() {
    const filters = $$('#pf-filter button');
    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.filters.pf = btn.dataset.filter;
        filters.forEach((b) => b.classList.toggle('active', b === btn));
        renderPorts();
      });
    });
    const logFilters = $$('#log-filter button');
    logFilters.forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.filters.logLevel = btn.dataset.filter;
        logFilters.forEach((b) => b.classList.toggle('active', b === btn));
        renderLogs();
      });
    });
    byId('sidebar-backdrop')?.addEventListener('click', () => document.body.classList.remove('nav-open'));
  }

  async function init() {
    applyLocaleToDom();
    applyTheme(localStorage.getItem('pb-theme') === 'light' ? 'light' : 'dark');
    initZoom();
    bindFilters();
    renderSkeleton();
    const hash = (location.hash || '').replace(/^#\/?/, '');
    UI.view = TITLES[hash] ? hash : 'overview';
    window.addEventListener('hashchange', () => {
      const next = (location.hash || '').replace(/^#\/?/, '');
      if (TITLES[next] && next !== UI.view) {
        UI.view = next;
        if (next === 'settings') ensureIntegration();
        renderView();
      }
    });
    connectSse();
    try {
      await refreshState({ force: true });
    } catch {
      toast(t('Chưa kết nối được daemon. Đang thử lại...'), 'warn');
    }
    renderView();
  }

  init();
})();
