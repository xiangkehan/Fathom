/**
 * 颜色工具函数
 *
 * 提供纯函数式的颜色处理工具，供玩家成长系统各组件共享
 */

/**
 * 暗化十六进制颜色
 * @param color 十六进制颜色字符串（如 '#FFD700'）
 * @param amount 暗化量（0-255）
 * @returns 暗化后的十六进制颜色
 */
export function darkenColor(color: string, amount: number): string {
  const hex = color.replace('#', '');
  const r = Math.max(0, parseInt(hex.substring(0, 2), 16) - amount);
  const g = Math.max(0, parseInt(hex.substring(2, 4), 16) - amount);
  const b = Math.max(0, parseInt(hex.substring(4, 6), 16) - amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
