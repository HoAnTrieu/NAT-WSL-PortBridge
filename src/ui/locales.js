'use strict';

/*
 * PortBridge UI locale table.
 *
 * Loaded before app.js as a plain browser script (no modules, CSP-safe):
 *   <script src="/locales.js"></script>
 *   <script src="/app.js"></script>
 *
 * The table is intentionally flat so app.js can do a single lookup:
 *   window.PortBridgeLocales.messages[locale][key]
 *
 * Static markup uses:
 *   data-i18n            -> element.textContent
 *   data-i18n-html       -> element.innerHTML (trusted developer strings only)
 *   data-i18n-title      -> element.title
 *   data-i18n-placeholder-> element.placeholder
 *   data-i18n-aria-label -> element.aria-label
 *
 * PortBridgeLocales.apply(locale) applies every attribute above in one pass.
 * Vietnamese is the default/fallback locale.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PortBridgeLocales = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const vi = {
    'app.title': 'PortBridge — Windows ↔ WSL ↔ LAN',
    'brand.name': 'PortBridge',
    'brand.sub': 'Windows ↔ WSL ↔ LAN',

    'nav.workspace': 'Không gian làm việc',
    'nav.overview': 'Tổng quan',
    'nav.ports': 'Chuyển tiếp cổng',
    'nav.firewall': 'Tường lửa',
    'nav.discovery': 'Khám phá',
    'nav.integrations': 'Công thức',
    'nav.system': 'Hệ thống',
    'nav.logs': 'Nhật ký',
    'nav.info': 'Thông tin',
    'nav.settings': 'Cài đặt & MCP',

    'sidebar.syncing': 'Đang đồng bộ',
    'sidebar.toggleThemeTitle': 'Đổi giao diện sáng/tối',
    'sidebar.openSettingsTitle': 'Cài đặt',
    'sidebar.stopDaemonTitle': 'Dừng daemon (thoát hẳn)',
    'theme.dark': 'Tối',
    'theme.light': 'Sáng',

    'common.admin': 'Admin',
    'common.all': 'Tất cả',
    'common.needsAttention': 'Cần chú ý',
    'common.scan': 'Quét',
    'common.sync': 'Đồng bộ',
    'common.copyLogPath': 'Copy log path',

    'topbar.connected': 'Đang kết nối',
    'topbar.disconnected': 'Mất kết nối',
    'topbar.openMenu': 'Mở menu',
    'topbar.zoomGroup': 'Thu phóng giao diện',
    'topbar.zoomOutTitle': 'Thu nhỏ (Ctrl -)',
    'topbar.zoomResetTitle': 'Về 100%',
    'topbar.zoomInTitle': 'Phóng to (Ctrl +)',
    'topbar.zoomFitTitle': 'Fit theo màn hình',
    'topbar.refreshTitle': 'Quét lại toàn bộ',
    'topbar.openPort': 'Mở cổng',

    'page.overview.eyebrow': 'Bảng điều khiển',
    'page.overview.title': 'Tổng quan',
    'page.ports.eyebrow': 'Kết nối',
    'page.ports.title': 'Chuyển tiếp cổng',
    'page.firewall.eyebrow': 'Bảo mật',
    'page.firewall.title': 'Tường lửa',
    'page.discovery.eyebrow': 'Mạng',
    'page.discovery.title': 'Khám phá',
    'page.integrations.eyebrow': 'Công thức',
    'page.integrations.title': 'Tích hợp',
    'page.logs.eyebrow': 'Chẩn đoán',
    'page.logs.title': 'Nhật ký',
    'page.info.eyebrow': 'Trợ giúp',
    'page.info.title': 'Thông tin',
    'page.settings.eyebrow': 'Hệ thống',
    'page.settings.title': 'Cài đặt & MCP',

    'overview.kicker': 'WINDOWS ↔ WSL ↔ LAN',
    'overview.heroTitle': 'Một cầu nối.<br /><span>Mọi cổng.</span>',
    'overview.heroText': 'Mở dịch vụ trong WSL ra LAN, cấp quyền firewall và giữ port forward luôn đúng IP — tự động, kể cả khi WSL đổi IP sau mỗi lần khởi động.',
    'overview.openNewPort': 'Mở cổng mới',
    'overview.syncNow': 'Đồng bộ ngay',
    'overview.scanPcLan': 'Quét máy & LAN',
    'overview.nodeWindows': 'Windows',
    'overview.nodeWsl': 'WSL',
    'overview.nodeLan': 'LAN / Pi',
    'overview.statActivePorts': 'Cổng đang hoạt động',
    'overview.statWslRunning': 'WSL đang chạy',
    'overview.statFirewallRules': 'Firewall rule của app',
    'overview.statSavedDevices': 'Thiết bị / Pi đã lưu',
    'overview.yourForwards': 'Chuyển tiếp của bạn',
    'overview.forwardsSub': 'Tự động cập nhật theo IP WSL',
    'overview.viewAll': 'Xem tất cả',
    'overview.wslPanel': 'WSL',
    'overview.discovery': 'Khám phá',
    'overview.devicesPi': 'Thiết bị & Pi',
    'overview.devicesPiSub': 'Thiết bị tìm thấy trong LAN',
    'overview.scanLan': 'Quét LAN',
    'overview.recentActivity': 'Hoạt động gần đây',
    'overview.appLog': 'Nhật ký ứng dụng',
    'overview.logs': 'Nhật ký',

    'ports.searchPlaceholder': 'Tìm theo tên, cổng, distro...',
    'ports.addPort': 'Thêm cổng',
    'ports.externalTitle': 'Portproxy bên ngoài app',
    'ports.externalSub': 'Rule có sẵn trên Windows (netsh) — có thể nhập vào app để quản lý',

    'firewall.searchPlaceholder': 'Tìm rule, cổng, profile...',
    'firewall.addRule': 'Rule firewall',
    'firewall.managedTitle': 'Rule do PortBridge quản lý',
    'firewall.managedSub': 'Rule của forward được tạo/xóa tự động theo cấu hình',
    'firewall.orphansTitle': 'Rule mồ côi',
    'firewall.orphansSub': 'Rule có tiền tố của app nhưng không còn cấu hình tương ứng',

    'discovery.tabWsl': 'WSL & dịch vụ',
    'discovery.tabLan': 'Quét LAN',
    'discovery.tabWindows': 'Windows & cổng',
    'discovery.wslDistros': 'Distro WSL',
    'discovery.wslToWindows': 'WSL → Windows',
    'discovery.wslToWindowsSub': 'Địa chỉ Windows nhìn thấy từ trong WSL',
    'discovery.servicesTitle': 'Dịch vụ đang lắng nghe trong WSL',
    'discovery.servicesSub': 'Chọn một distro đang chạy để quét',
    'discovery.lanScanTitle': 'Quét thiết bị trong LAN',
    'discovery.lanScanSub': 'Tìm Pi, máy chủ, thiết bị ROS và dịch vụ đang mở',
    'discovery.interfaceLabel': 'Card mạng / dải quét',
    'discovery.extraPortsLabel': 'Cổng bổ sung (tuỳ chọn)',
    'discovery.startScan': 'Bắt đầu quét',
    'discovery.scanNote': 'Quét /24 quanh IP card mạng, tối đa ~45 giây.',
    'discovery.foundDevices': 'Thiết bị tìm thấy',
    'discovery.notScanned': 'Chưa quét',
    'discovery.savedDevices': 'Thiết bị đã lưu',
    'discovery.savedDevicesSub': 'Đặt một thiết bị làm Pi để điền sẵn công thức',
    'discovery.networkAddresses': 'Địa chỉ mạng',
    'discovery.networkAddressesSub': 'Windows, WSL và card mạng',
    'discovery.securityTips': 'Gợi ý bảo mật',
    'discovery.securityTipsSub': 'Mở firewall có kiểm soát',
    'discovery.winListenersTitle': 'Cổng đang mở trên Windows',
    'discovery.winListenersSub': 'Dịch vụ lắng nghe trên máy Windows',
    'discovery.winFilterPlaceholder': 'Lọc tiến trình/cổng',

    'integrations.intro': 'Công thức chỉ là điểm bắt đầu — mọi cổng TCP/UDP đều dùng được cho bất kỳ dự án nào.',
    'integrations.explainSecurity': 'Giải thích & bảo mật',
    'integrations.quickRecipes': 'Công thức nhanh',
    'integrations.quickRecipesSub': 'Bấm để mở form đã điền sẵn',
    'integrations.ros2Title': 'ROS 2 / MyCobot qua WSL2 NAT',
    'integrations.ros2Sub': 'Sinh cấu hình Fast DDS / CycloneDDS, discovery server và rosbridge',
    'integrations.raspberryIp': 'IP Raspberry Pi',
    'integrations.windowsLanIp': 'IP LAN của Windows',
    'integrations.windowsLanIpPlaceholder': 'Tự phát hiện',
    'integrations.middleware': 'Middleware',
    'integrations.fastDdsDefault': 'Fast DDS (mặc định)',
    'integrations.generateConfig': 'Tạo cấu hình',
    'integrations.checkPi': 'Kiểm tra Pi :9090',
    'integrations.openDdsUdp': 'Mở UDP DDS',
    'integrations.filesNote': 'File được ghi vào thư mục dữ liệu của app.',

    'info.kicker': 'TRỢ GIÚP & THÔNG TIN',
    'info.title': 'Mọi thứ về PortBridge',
    'info.intro': 'Giải thích tính năng, giới hạn WSL2, bảo mật và cách xử lý nhanh — gom một chỗ để các trang chính gọn hơn.',
    'info.quickStart': 'Bắt đầu nhanh',
    'info.quickStart.item1': 'Mở app bằng <span class="mono">PortBridge.exe</span> và bấm <b>Yes</b> ở UAC (cần Admin cho netsh/firewall).',
    'info.quickStart.item2': 'Vào <b>Chuyển tiếp cổng → Mở cổng</b>: chọn TCP/UDP, cổng lắng nghe, đích WSL hoặc IP cố định, bật firewall.',
    'info.quickStart.item3': 'Bấm <b>Kiểm tra</b> trên forward. Trạng thái <b>Hoạt động</b> nghĩa là rule đã áp dụng.',
    'info.quickStart.openPort': 'Mở cổng',
    'info.quickStart.scanWslLan': 'Quét WSL/LAN',
    'info.tcpUdp.title': 'TCP, UDP và portproxy',
    'info.tcpUdp.p1': '<b>TCP</b> dùng <span class="mono">netsh interface portproxy</span>, sống độc lập với app (miễn IP WSL không đổi). Cần Admin và dịch vụ <span class="mono">iphlpsvc</span>.',
    'info.tcpUdp.p2': '<b>UDP</b> không có portproxy trên Windows. PortBridge mở relay trong daemon, chỉ hoạt động khi app chạy và phù hợp luồng do client khởi tạo.',
    'info.tcpUdp.p3': 'Rule portproxy có sẵn có thể <b>Nhập vào app</b> ở trang Chuyển tiếp cổng.',
    'info.autoWsl.title': 'Tự động theo WSL và trạng thái',
    'info.autoWsl.p1': 'Mỗi 5–120 giây app lấy IP WSL hiện tại và vá lại portproxy. Bật <b>Tự cập nhật IP WSL</b> để theo IP mới; tắt nếu muốn ghim IP. Trên Windows 10 các distro dùng chung một IP.',
    'info.autoWsl.li1': '<b>Hoạt động</b>: rule đã áp dụng, target hợp lệ.',
    'info.autoWsl.li2': '<b>Chờ WSL</b>: chưa có distro chạy hoặc chưa lấy được IP.',
    'info.autoWsl.li3': '<b>Cần Admin</b>: daemon chưa elevated.',
    'info.autoWsl.li4': '<b>Đang bật</b>: UDP relay đang bind. <b>Lỗi</b>: xem Nhật ký.',
    'info.closeDaemon.title': 'Đóng app / tắt daemon',
    'info.closeDaemon.p1': 'Đóng cửa sổ Edge/Chrome <b>không</b> tắt daemon: port forwarding, UDP relay và đồng bộ WSL vẫn chạy nền (khoảng 40–60 MB RAM).',
    'info.closeDaemon.p2': 'Muốn tắt thật: nút <b>nguồn</b> ở sidebar, <b>Cài đặt → Vùng nguy hiểm → Dừng ứng dụng</b>, hoặc chạy <span class="mono">PortBridge.exe --stop</span> / <span class="mono">stop.cmd</span>.',
    'info.closeDaemon.p3': 'Nếu autostart đang bật, lần đăng nhập Windows sau daemon sẽ tự chạy lại. Tắt autostart trong Cài đặt hoặc cài lại với <span class="mono">--no-autostart</span> nếu chỉ muốn bật khi cần.',
    'info.firewallProfile.title': 'Firewall, profile và RemoteAddress',
    'info.firewallProfile.p1': 'PortBridge chỉ quản lý rule có tiền tố <span class="mono">PortBridge - </span>; rule hệ thống khác được giữ nguyên.',
    'info.firewallProfile.p2': '<b>Profile</b> phải khớp loại mạng Windows (Private/Domain/Public). Rule WSL → Windows nên dùng <b>RemoteAddress</b> = subnet WSL thay vì mở mọi nguồn.',
    'info.firewallProfile.p3': 'Rule mồ côi (còn trên Windows, hết cấu hình) có thể xóa ở trang Tường lửa.',
    'info.wslToWindows.title': 'WSL → Windows',
    'info.wslToWindows.p1': 'WSL gọi dịch vụ Windows qua IP gateway/nameserver (xem trang Khám phá). Dịch vụ Windows phải listen <span class="mono">0.0.0.0</span> hoặc IP adapter WSL, và firewall phải cho phép subnet WSL.',
    'info.wslToWindows.p2': 'Không cần portproxy cho chiều này; chỉ cần firewall rule giới hạn đúng nguồn.',
    'info.wslToWindows.grant': 'Cấp quyền WSL → Windows',
    'info.wsl2Ros.title': 'WSL2 NAT, ROS 2 và MyCobot',
    'info.wsl2Ros.p1': 'Windows 10 WSL2 dùng NAT: multicast DDS không qua LAN, Pi không chủ động vào WSL. Port forward TCP <b>không đủ</b> cho DDS.',
    'info.wsl2Ros.li1': 'Ổn định nhất: <b>rosbridge TCP 9090</b> hoặc <b>Tailscale/ZeroTier</b>.',
    'info.wsl2Ros.li2': 'Thử DDS: Fast DDS Discovery Server UDP 11811 + unicast peers hai phía.',
    'info.wsl2Ros.li3': 'Pi 2GB chỉ nên chạy node/rosbridge headless.',
    'info.wsl2Ros.openRos2': 'Mở công thức ROS 2',
    'info.wsl2Ros.firewallWsl': 'Firewall WSL',
    'info.security.title': 'Bảo mật',
    'info.security.li1': 'Chỉ mở cổng thật sự cần; ưu tiên bind <span class="mono">127.0.0.1</span> nếu chỉ dùng nội bộ.',
    'info.security.li2': 'Giới hạn <b>RemoteAddress</b> (subnet WSL/Tailscale) khi có thể.',
    'info.security.li3': 'Không mở SSH/Redis/DB không mật khẩu ra Internet.',
    'info.security.li4': 'PortBridge không mở router/NAT. Dùng Tailscale hoặc reverse proxy có xác thực.',
    'info.security.li5': 'Chỉ tin rule do bạn tạo; xem kỹ rule mồ côi trước khi xóa.',
    'info.mcp.title': 'MCP cho agent',
    'info.mcp.p1': 'Agent gọi <span class="mono">PortBridge.exe --mcp</span> (28 tool). UI tự sinh snippet và thêm vào OpenCode, có backup.',
    'info.mcp.openSettings': 'Mở Cài đặt & MCP',
    'info.docsData.title': 'Tài liệu & dữ liệu',
    'info.docsData.p1': 'Tài liệu trong gói ZIP: <span class="mono">HUONG-DAN-SU-DUNG.html</span>, <span class="mono">README.md</span>, <span class="mono">docs\\EXE.md</span>, <span class="mono">docs\\MCP-TOOLS.md</span>, <span class="mono">docs\\ROS2-WSL-PI.md</span>.',
    'info.docsData.p2Before': 'Dữ liệu: ',
    'info.docsData.p2After': '. Token/log nằm cùng thư mục; không gửi token cho người khác.',
    'info.docsData.p3': 'Nếu UI bị tràn trên màn hình nhỏ, dùng nút <b>− / + / Fit</b> ở góc phải trên.',

    'logs.searchPlaceholder': 'Tìm trong log...',
    'logs.filePath': 'Đường dẫn file',
    'logs.clearLogs': 'Xóa log',

    'settings.languageTitle': 'Ngôn ngữ',
    'settings.languageSub': 'Chọn ngôn ngữ hiển thị của giao diện.',
    'settings.languageSelectLabel': 'Ngôn ngữ',
    'locale.vi': 'Tiếng Việt',
    'locale.en': 'English',
    'settings.behaviorTitle': 'Hành vi tự động',
    'settings.behaviorSub': 'Áp dụng cho mọi dự án',
    'settings.mcpTitle': 'MCP cho agent',
    'settings.mcpSub': 'Cho OpenCode/Claude/Cursor điều khiển app bằng tool',
    'settings.addToOpenCode': 'Thêm vào OpenCode',
    'settings.startupTitle': 'Khởi động cùng Windows',
    'settings.startupSub': 'Task Scheduler, chạy quyền cao nhất',
    'settings.pathsTitle': 'Vị trí & phiên bản',
    'settings.dangerTitle': 'Vùng nguy hiểm',
    'settings.dangerSub': 'Thao tác ảnh hưởng hệ thống',
  };

  const en = {
    'app.title': 'PortBridge — Windows ↔ WSL ↔ LAN',
    'brand.name': 'PortBridge',
    'brand.sub': 'Windows ↔ WSL ↔ LAN',

    'nav.workspace': 'Workspace',
    'nav.overview': 'Overview',
    'nav.ports': 'Port forwarding',
    'nav.firewall': 'Firewall',
    'nav.discovery': 'Discovery',
    'nav.integrations': 'Recipes',
    'nav.system': 'System',
    'nav.logs': 'Logs',
    'nav.info': 'Info',
    'nav.settings': 'Settings & MCP',

    'sidebar.syncing': 'Syncing',
    'sidebar.toggleThemeTitle': 'Toggle light/dark theme',
    'sidebar.openSettingsTitle': 'Settings',
    'sidebar.stopDaemonTitle': 'Stop daemon (full exit)',
    'theme.dark': 'Dark',
    'theme.light': 'Light',

    'common.admin': 'Admin',
    'common.all': 'All',
    'common.needsAttention': 'Needs attention',
    'common.scan': 'Scan',
    'common.sync': 'Sync',
    'common.copyLogPath': 'Copy log path',

    'topbar.connected': 'Connected',
    'topbar.disconnected': 'Disconnected',
    'topbar.openMenu': 'Open menu',
    'topbar.zoomGroup': 'Interface zoom',
    'topbar.zoomOutTitle': 'Zoom out (Ctrl -)',
    'topbar.zoomResetTitle': 'Reset to 100%',
    'topbar.zoomInTitle': 'Zoom in (Ctrl +)',
    'topbar.zoomFitTitle': 'Fit to screen',
    'topbar.refreshTitle': 'Rescan everything',
    'topbar.openPort': 'Open port',

    'page.overview.eyebrow': 'Dashboard',
    'page.overview.title': 'Overview',
    'page.ports.eyebrow': 'Connectivity',
    'page.ports.title': 'Port forwarding',
    'page.firewall.eyebrow': 'Security',
    'page.firewall.title': 'Firewall',
    'page.discovery.eyebrow': 'Network',
    'page.discovery.title': 'Discovery',
    'page.integrations.eyebrow': 'Recipes',
    'page.integrations.title': 'Integrations',
    'page.logs.eyebrow': 'Diagnostics',
    'page.logs.title': 'Logs',
    'page.info.eyebrow': 'Help',
    'page.info.title': 'Info',
    'page.settings.eyebrow': 'System',
    'page.settings.title': 'Settings & MCP',

    'overview.kicker': 'WINDOWS ↔ WSL ↔ LAN',
    'overview.heroTitle': 'One bridge.<br /><span>Every port.</span>',
    'overview.heroText': 'Expose services in WSL to the LAN, grant firewall access and keep port forwards on the right IP — automatically, even when WSL changes IP after each boot.',
    'overview.openNewPort': 'Open new port',
    'overview.syncNow': 'Sync now',
    'overview.scanPcLan': 'Scan PC & LAN',
    'overview.nodeWindows': 'Windows',
    'overview.nodeWsl': 'WSL',
    'overview.nodeLan': 'LAN / Pi',
    'overview.statActivePorts': 'Active ports',
    'overview.statWslRunning': 'WSL running',
    'overview.statFirewallRules': 'App firewall rules',
    'overview.statSavedDevices': 'Saved devices / Pi',
    'overview.yourForwards': 'Your forwards',
    'overview.forwardsSub': 'Auto-updates with the WSL IP',
    'overview.viewAll': 'View all',
    'overview.wslPanel': 'WSL',
    'overview.discovery': 'Discovery',
    'overview.devicesPi': 'Devices & Pi',
    'overview.devicesPiSub': 'Devices found on the LAN',
    'overview.scanLan': 'Scan LAN',
    'overview.recentActivity': 'Recent activity',
    'overview.appLog': 'App log',
    'overview.logs': 'Logs',

    'ports.searchPlaceholder': 'Search by name, port, distro...',
    'ports.addPort': 'Add port',
    'ports.externalTitle': 'Portproxy outside the app',
    'ports.externalSub': 'Existing Windows rules (netsh) — import them into the app to manage',

    'firewall.searchPlaceholder': 'Search rules, ports, profiles...',
    'firewall.addRule': 'Firewall rule',
    'firewall.managedTitle': 'Rules managed by PortBridge',
    'firewall.managedSub': 'Forward rules are created/removed automatically from config',
    'firewall.orphansTitle': 'Orphaned rules',
    'firewall.orphansSub': 'Rules with the app prefix that no longer have matching config',

    'discovery.tabWsl': 'WSL & services',
    'discovery.tabLan': 'Scan LAN',
    'discovery.tabWindows': 'Windows & ports',
    'discovery.wslDistros': 'WSL distros',
    'discovery.wslToWindows': 'WSL → Windows',
    'discovery.wslToWindowsSub': 'Windows address as seen from inside WSL',
    'discovery.servicesTitle': 'Services listening in WSL',
    'discovery.servicesSub': 'Choose a running distro to scan',
    'discovery.lanScanTitle': 'Scan devices on the LAN',
    'discovery.lanScanSub': 'Find Pi, servers, ROS devices and open services',
    'discovery.interfaceLabel': 'Network card / scan range',
    'discovery.extraPortsLabel': 'Extra ports (optional)',
    'discovery.startScan': 'Start scan',
    'discovery.scanNote': 'Scans /24 around the interface IP, up to ~45 seconds.',
    'discovery.foundDevices': 'Devices found',
    'discovery.notScanned': 'Not scanned yet',
    'discovery.savedDevices': 'Saved devices',
    'discovery.savedDevicesSub': 'Set a device as Pi to prefill recipes',
    'discovery.networkAddresses': 'Network addresses',
    'discovery.networkAddressesSub': 'Windows, WSL and network cards',
    'discovery.securityTips': 'Security tips',
    'discovery.securityTipsSub': 'Open the firewall in a controlled way',
    'discovery.winListenersTitle': 'Open ports on Windows',
    'discovery.winListenersSub': 'Services listening on the Windows host',
    'discovery.winFilterPlaceholder': 'Filter processes/ports',

    'integrations.intro': 'Recipes are just a starting point — any TCP/UDP port works for any project.',
    'integrations.explainSecurity': 'Explanation & security',
    'integrations.quickRecipes': 'Quick recipes',
    'integrations.quickRecipesSub': 'Click to open a prefilled form',
    'integrations.ros2Title': 'ROS 2 / MyCobot over WSL2 NAT',
    'integrations.ros2Sub': 'Generate Fast DDS / CycloneDDS config, discovery server and rosbridge',
    'integrations.raspberryIp': 'Raspberry Pi IP',
    'integrations.windowsLanIp': 'Windows LAN IP',
    'integrations.windowsLanIpPlaceholder': 'Auto-detect',
    'integrations.middleware': 'Middleware',
    'integrations.fastDdsDefault': 'Fast DDS (default)',
    'integrations.generateConfig': 'Generate config',
    'integrations.checkPi': 'Check Pi :9090',
    'integrations.openDdsUdp': 'Open DDS UDP',
    'integrations.filesNote': 'Files are written to the app data folder.',

    'info.kicker': 'HELP & INFORMATION',
    'info.title': 'Everything about PortBridge',
    'info.intro': 'Feature explanations, WSL2 limits, security and quick fixes — gathered in one place so the main pages stay compact.',
    'info.quickStart': 'Quick start',
    'info.quickStart.item1': 'Open the app with <span class="mono">PortBridge.exe</span> and click <b>Yes</b> at UAC (Admin is required for netsh/firewall).',
    'info.quickStart.item2': 'Go to <b>Port forwarding → Open port</b>: choose TCP/UDP, listening port, WSL or a static IP target, and enable the firewall.',
    'info.quickStart.item3': 'Click <b>Check</b> on the forward. A <b>Active</b> status means the rule has been applied.',
    'info.quickStart.openPort': 'Open port',
    'info.quickStart.scanWslLan': 'Scan WSL/LAN',
    'info.tcpUdp.title': 'TCP, UDP and portproxy',
    'info.tcpUdp.p1': '<b>TCP</b> uses <span class="mono">netsh interface portproxy</span> and lives independently of the app (as long as the WSL IP does not change). Admin and the <span class="mono">iphlpsvc</span> service are required.',
    'info.tcpUdp.p2': '<b>UDP</b> has no portproxy on Windows. PortBridge runs a relay inside the daemon; it only works while the app is running and fits client-initiated flows.',
    'info.tcpUdp.p3': 'Existing portproxy rules can be <b>imported into the app</b> on the Port forwarding page.',
    'info.autoWsl.title': 'WSL auto-sync and status',
    'info.autoWsl.p1': 'Every 5–120 seconds the app reads the current WSL IP and patches portproxy again. Enable <b>Auto-update WSL IP</b> to follow new IPs; disable it to pin an IP. On Windows 10 all distros share one IP.',
    'info.autoWsl.li1': '<b>Active</b>: the rule is applied and the target is valid.',
    'info.autoWsl.li2': '<b>Waiting for WSL</b>: no distro is running or the IP is not available yet.',
    'info.autoWsl.li3': '<b>Needs Admin</b>: the daemon is not elevated.',
    'info.autoWsl.li4': '<b>On</b>: the UDP relay is bound. <b>Error</b>: see Logs.',
    'info.closeDaemon.title': 'Closing the app / stopping the daemon',
    'info.closeDaemon.p1': 'Closing the Edge/Chrome window does <b>not</b> stop the daemon: port forwarding, the UDP relay and WSL sync keep running in the background (about 40–60 MB RAM).',
    'info.closeDaemon.p2': 'To stop it for real: the <b>power</b> button in the sidebar, <b>Settings → Danger zone → Stop app</b>, or run <span class="mono">PortBridge.exe --stop</span> / <span class="mono">stop.cmd</span>.',
    'info.closeDaemon.p3': 'If autostart is on, the daemon will start again at the next Windows sign-in. Disable autostart in Settings or install again with <span class="mono">--no-autostart</span> if you only want to start it on demand.',
    'info.firewallProfile.title': 'Firewall, profiles and RemoteAddress',
    'info.firewallProfile.p1': 'PortBridge only manages rules with the <span class="mono">PortBridge - </span> prefix; other system rules are left untouched.',
    'info.firewallProfile.p2': '<b>Profile</b> must match the Windows network type (Private/Domain/Public). WSL → Windows rules should use <b>RemoteAddress</b> = the WSL subnet instead of allowing all sources.',
    'info.firewallProfile.p3': 'Orphaned rules (still on Windows, no matching config) can be removed on the Firewall page.',
    'info.wslToWindows.title': 'WSL → Windows',
    'info.wslToWindows.p1': 'WSL reaches Windows services through the gateway/nameserver IP (see the Discovery page). The Windows service must listen on <span class="mono">0.0.0.0</span> or the WSL adapter IP, and the firewall must allow the WSL subnet.',
    'info.wslToWindows.p2': 'No portproxy is needed in this direction; only a firewall rule restricted to the right source.',
    'info.wslToWindows.grant': 'Grant WSL → Windows',
    'info.wsl2Ros.title': 'WSL2 NAT, ROS 2 and MyCobot',
    'info.wsl2Ros.p1': 'Windows 10 WSL2 uses NAT: DDS multicast does not cross the LAN, and the Pi cannot initiate into WSL. TCP port forwarding is <b>not enough</b> for DDS.',
    'info.wsl2Ros.li1': 'Most stable: <b>rosbridge TCP 9090</b> or <b>Tailscale/ZeroTier</b>.',
    'info.wsl2Ros.li2': 'DDS attempt: Fast DDS Discovery Server UDP 11811 + unicast peers on both sides.',
    'info.wsl2Ros.li3': 'A 2GB Pi should only run headless nodes/rosbridge.',
    'info.wsl2Ros.openRos2': 'Open ROS 2 recipes',
    'info.wsl2Ros.firewallWsl': 'WSL firewall',
    'info.security.title': 'Security',
    'info.security.li1': 'Only open ports you actually need; prefer binding <span class="mono">127.0.0.1</span> for internal use.',
    'info.security.li2': 'Restrict <b>RemoteAddress</b> (WSL/Tailscale subnet) whenever possible.',
    'info.security.li3': 'Never expose SSH/Redis/DB without a password to the Internet.',
    'info.security.li4': 'PortBridge does not open the router/NAT. Use Tailscale or an authenticated reverse proxy.',
    'info.security.li5': 'Only trust rules you created; review orphaned rules before deleting them.',
    'info.mcp.title': 'MCP for agents',
    'info.mcp.p1': 'Agents run <span class="mono">PortBridge.exe --mcp</span> (28 tools). The UI generates the snippet and adds it to OpenCode, with a backup.',
    'info.mcp.openSettings': 'Open Settings & MCP',
    'info.docsData.title': 'Docs & data',
    'info.docsData.p1': 'Docs in the ZIP package: <span class="mono">HUONG-DAN-SU-DUNG.html</span>, <span class="mono">README.md</span>, <span class="mono">docs\\EXE.md</span>, <span class="mono">docs\\MCP-TOOLS.md</span>, <span class="mono">docs\\ROS2-WSL-PI.md</span>.',
    'info.docsData.p2Before': 'Data: ',
    'info.docsData.p2After': '. Tokens/logs live in the same folder; never share the token with anyone.',
    'info.docsData.p3': 'If the UI overflows on a small screen, use the <b>− / + / Fit</b> buttons in the top-right corner.',

    'logs.searchPlaceholder': 'Search logs...',
    'logs.filePath': 'File path',
    'logs.clearLogs': 'Clear logs',

    'settings.languageTitle': 'Language',
    'settings.languageSub': 'Choose the interface display language.',
    'settings.languageSelectLabel': 'Language',
    'locale.vi': 'Tiếng Việt',
    'locale.en': 'English',
    'settings.behaviorTitle': 'Automation behavior',
    'settings.behaviorSub': 'Applies to all projects',
    'settings.mcpTitle': 'MCP for agents',
    'settings.mcpSub': 'Let OpenCode/Claude/Cursor control the app via tools',
    'settings.addToOpenCode': 'Add to OpenCode',
    'settings.startupTitle': 'Start with Windows',
    'settings.startupSub': 'Task Scheduler, runs elevated',
    'settings.pathsTitle': 'Paths & version',
    'settings.dangerTitle': 'Danger zone',
    'settings.dangerSub': 'Actions that affect the system',
  };

  const messages = { vi, en };
  const defaultLocale = 'vi';
  const fallbackLocale = 'vi';
  const supportedLocales = ['vi', 'en'];

  // Source-text lookup: app.js can keep its existing "translate by Vietnamese
  // source string" map and fill any gaps from this table.
  const enBySource = {};
  for (const key of Object.keys(vi)) {
    if (!Object.prototype.hasOwnProperty.call(enBySource, vi[key])) {
      enBySource[vi[key]] = en[key];
    }
  }

  function normalizeLocale(locale) {
    const value = String(locale || '').toLowerCase();
    return supportedLocales.includes(value) ? value : defaultLocale;
  }

  function resolve(locale, key) {
    const lang = messages[normalizeLocale(locale)] || messages[defaultLocale];
    if (lang && Object.prototype.hasOwnProperty.call(lang, key)) return lang[key];
    if (normalizeLocale(locale) === 'en' && Object.prototype.hasOwnProperty.call(enBySource, key)) {
      return enBySource[key];
    }
    return undefined;
  }

  function translate(locale, key, fallback) {
    const value = resolve(locale, key);
    if (value != null) return value;
    const base = messages[fallbackLocale] || {};
    if (Object.prototype.hasOwnProperty.call(base, key)) return base[key];
    return fallback == null ? key : fallback;
  }

  function translateSource(locale, source, fallback) {
    if (normalizeLocale(locale) === 'en' && Object.prototype.hasOwnProperty.call(enBySource, source)) {
      return enBySource[source];
    }
    return source == null ? (fallback == null ? '' : fallback) : source;
  }

  function enrichSourceMap(target) {
    if (!target || typeof target !== 'object') return target;
    for (const source of Object.keys(enBySource)) {
      if (!Object.prototype.hasOwnProperty.call(target, source)) target[source] = enBySource[source];
    }
    return target;
  }

  function currentLocale() {
    if (typeof window !== 'undefined' && window.PortBridgeI18n && typeof window.PortBridgeI18n.getLocale === 'function') {
      return window.PortBridgeI18n.getLocale();
    }
    try {
      return localStorage.getItem('portbridge.locale') || defaultLocale;
    } catch {
      return defaultLocale;
    }
  }

  function apply(locale, root) {
    const doc = root || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelectorAll !== 'function') return normalizeLocale(locale);

    const lang = normalizeLocale(locale == null ? currentLocale() : locale);
    const nodes = (selector) => Array.from(doc.querySelectorAll(selector));
    const valueFor = (key) => {
      const value = resolve(lang, key);
      if (value != null) return value;
      return lang === 'vi' ? key : undefined;
    };

    nodes('[data-i18n]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n'));
      if (value != null) el.textContent = value;
    });
    nodes('[data-i18n-html]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n-html'));
      if (value != null) el.innerHTML = value;
    });
    nodes('[data-i18n-title]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n-title'));
      if (value != null) el.setAttribute('title', value);
    });
    nodes('[data-i18n-placeholder]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n-placeholder'));
      if (value != null) el.setAttribute('placeholder', value);
    });
    nodes('[data-i18n-aria-label]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n-aria-label'));
      if (value != null) el.setAttribute('aria-label', value);
    });
    nodes('[data-i18n-value]').forEach((el) => {
      const value = valueFor(el.getAttribute('data-i18n-value'));
      if (value != null) el.value = value;
    });

    if (doc.documentElement) doc.documentElement.lang = lang;
    return lang;
  }

  return {
    defaultLocale,
    fallbackLocale,
    supportedLocales,
    messages,
    enBySource,
    vi,
    en,
    normalizeLocale,
    currentLocale,
    resolve,
    translate,
    t: translate,
    translateSource,
    enrichSourceMap,
    apply,
    applyTranslations: apply,
  };
});
