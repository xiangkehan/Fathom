/**
 * NFC Bridge 工具函数
 */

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
