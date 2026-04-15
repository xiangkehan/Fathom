/**
 * NFC Bridge 工具函数
 */

import os from 'os';

/**
 * 获取本机局域网 IPv4 地址
 * 优先返回非内部、非回环的首个 IPv4 地址
 */
export function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  const candidates: { name: string; address: string }[] = [];

  for (const name of Object.keys(interfaces)) {
    const ifaceList = interfaces[name];
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4') {
        candidates.push({ name, address: iface.address });
      }
    }
  }

  // 优先尝试无线网卡
  const wireless = candidates.find((c) => /wlan|wi-fi|wireless/i.test(c.name));
  if (wireless) {
    return wireless.address;
  }

  // 排除常见虚拟网卡
  const physical = candidates.find(
    (c) =>
      !/vmware|virtualbox|hyper-v|vEthernet/i.test(c.name) &&
      !c.address.startsWith('127.')
  );
  if (physical) {
    return physical.address;
  }

  // 兜底
  const first = candidates.find((c) => !c.address.startsWith('127.'));
  if (first) {
    return first.address;
  }
  return '127.0.0.1';
}

/**
 * 生成 6 位字母数字配对码（排除易混淆字符）
 */
export function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
