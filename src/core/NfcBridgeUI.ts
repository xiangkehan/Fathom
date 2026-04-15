/**
 * NFC 桥接提示 UI
 *
 * 职责：在手机发送 UDP 广播后，弹出本机 IP 提示和二维码，方便用户连接
 */

import QRCode from 'qrcode';

export class NfcBridgeUI {
  private container: HTMLDivElement | null = null;
  private isVisible = false;

  /**
   * 显示 IP 提示弹窗（含二维码）
   */
  showIp(ip: string, port: number): void {
    console.log('[NfcBridgeUI] 显示配对提示:', `${ip}:${port}`);
    if (this.isVisible) {
      this.updateIpText(ip, port);
      this.updateQrCode(`ws://${ip}:${port}/nfc-bridge`);
      return;
    }

    this.container = document.createElement('div');
    this.container.className = 'nfc-bridge-toast';
    this.container.style.cssText = `
      position: fixed;
      top: 24px;
      right: 24px;
      width: 280px;
      background: rgba(245, 242, 235, 0.96);
      color: #2c3e50;
      padding: 20px;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      z-index: 9999;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.08);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(61, 90, 102, 0.12);
      animation: nfcSlideIn 0.3s ease;
    `;

    this.container.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
        <div style="width: 10px; height: 10px; background: #22c55e; border-radius: 50%; box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.15);"></div>
        <strong style="font-size: 15px; color: #2c3e50;">检测到配对请求</strong>
      </div>
      <p style="margin: 0 0 12px 0; color: #5a737d;">
        请在手机上输入以下 IP 地址：
      </p>
      <div class="nfc-ip-box" style="
        background: rgba(0, 0, 0, 0.06);
        padding: 12px 16px;
        border-radius: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 16px;
        letter-spacing: 0.5px;
        color: #4a5c66;
        margin-bottom: 12px;
        user-select: all;
      ">${ip}:${port}</div>
      <div class="nfc-qr-wrapper" style="
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 12px;
      ">
        <canvas class="nfc-qr-canvas" style="border-radius: 8px;"></canvas>
        <p style="margin: 8px 0 0 0; font-size: 12px; color: #5a737d;">
          或使用手机扫描二维码连接
        </p>
      </div>
      <p style="margin: 0; font-size: 12px; color: #5a737d;">
        提示：手机和电脑需在同一 WiFi / 热点下
      </p>
      <button class="nfc-close-btn" style="
        position: absolute;
        top: 12px;
        right: 12px;
        width: 24px;
        height: 24px;
        border: none;
        background: transparent;
        color: #6b7d87;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        border-radius: 4px;
        transition: color 0.2s;
      ">×</button>
    `;

    // 注入动画样式（仅首次）
    this.injectKeyframes();

    // 绑定关闭事件
    const closeBtn = this.container.querySelector('.nfc-close-btn') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.hide());
    closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = '#2c3e50'; });
    closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = '#6b7d87'; });

    document.body.appendChild(this.container);
    this.isVisible = true;

    // 生成二维码
    this.updateQrCode(`ws://${ip}:${port}/nfc-bridge`);
  }

  /**
   * 显示 Relay 配对码弹窗（含二维码）
   */
  showRelayInfo(roomId: string, ip: string, port: number): void {
    console.log('[NfcBridgeUI] 显示 Relay 配对码:', roomId, `${ip}:${port}`);
    if (this.isVisible) {
      this.updateRelayText(roomId, ip, port);
      this.updateQrCode(`fathom://relay?roomId=${roomId}&ip=${ip}:${port}`);
      return;
    }

    this.container = document.createElement('div');
    this.container.className = 'nfc-bridge-toast';
    this.container.style.cssText = `
      position: fixed;
      top: 24px;
      right: 24px;
      width: 280px;
      background: rgba(245, 242, 235, 0.96);
      color: #2c3e50;
      padding: 20px;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      z-index: 9999;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.08);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(61, 90, 102, 0.12);
      animation: nfcSlideIn 0.3s ease;
    `;

    this.container.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
        <div style="width: 10px; height: 10px; background: #22c55e; border-radius: 50%; box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.15);"></div>
        <strong style="font-size: 15px; color: #2c3e50;">检测到配对请求</strong>
      </div>
      <p style="margin: 0 0 8px 0; color: #5a737d;">
        配对码：
      </p>
      <div class="nfc-room-id-box" style="
        background: rgba(34, 197, 94, 0.1);
        padding: 12px 16px;
        border-radius: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 20px;
        font-weight: 700;
        letter-spacing: 2px;
        color: #15803d;
        margin-bottom: 12px;
        user-select: all;
        text-align: center;
        border: 1px solid rgba(34, 197, 94, 0.2);
      ">${roomId}</div>
      <p style="margin: 0 0 8px 0; font-size: 12px; color: #5a737d;">
        手动输入 IP：
      </p>
      <div class="nfc-ip-box" style="
        background: rgba(0, 0, 0, 0.06);
        padding: 8px 12px;
        border-radius: 6px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 14px;
        letter-spacing: 0.5px;
        color: #4a5c66;
        margin-bottom: 12px;
        user-select: all;
      ">${ip}:${port}</div>
      <div class="nfc-qr-wrapper" style="
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 12px;
      ">
        <canvas class="nfc-qr-canvas" style="border-radius: 8px;"></canvas>
        <p style="margin: 8px 0 0 0; font-size: 12px; color: #5a737d;">
          或使用手机扫描二维码连接
        </p>
      </div>
      <p style="margin: 0; font-size: 12px; color: #5a737d;">
        提示：手机和电脑需在同一 WiFi / 热点下
      </p>
      <button class="nfc-close-btn" style="
        position: absolute;
        top: 12px;
        right: 12px;
        width: 24px;
        height: 24px;
        border: none;
        background: transparent;
        color: #6b7d87;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        border-radius: 4px;
        transition: color 0.2s;
      ">×</button>
    `;

    this.injectKeyframes();

    const closeBtn = this.container.querySelector('.nfc-close-btn') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.hide());
    closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = '#2c3e50'; });
    closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = '#6b7d87'; });

    document.body.appendChild(this.container);
    this.isVisible = true;

    this.updateQrCode(`fathom://relay?roomId=${roomId}&ip=${ip}:${port}`);
  }

  /**
   * 隐藏弹窗
   */
  hide(): void {
    console.log('[NfcBridgeUI] 隐藏配对提示');
    if (!this.container || !this.isVisible) return;
    this.container.style.animation = 'nfcSlideOut 0.25s ease forwards';
    setTimeout(() => {
      this.container?.remove();
      this.container = null;
      this.isVisible = false;
    }, 250);
  }

  /**
   * 更新 IP 文本
   */
  private updateIpText(ip: string, port: number): void {
    const box = this.container?.querySelector('.nfc-ip-box');
    if (box) {
      box.textContent = `${ip}:${port}`;
    }
  }

  /**
   * 更新 Relay 弹窗文本
   */
  private updateRelayText(roomId: string, ip: string, port: number): void {
    const roomBox = this.container?.querySelector('.nfc-room-id-box');
    if (roomBox) {
      roomBox.textContent = roomId;
    }
    const ipBox = this.container?.querySelector('.nfc-ip-box');
    if (ipBox) {
      ipBox.textContent = `${ip}:${port}`;
    }
  }

  /**
   * 更新二维码
   */
  private async updateQrCode(content: string): Promise<void> {
    const canvas = this.container?.querySelector('.nfc-qr-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    try {
      await QRCode.toCanvas(canvas, content, { width: 180, margin: 2 });
    } catch (err) {
      console.error('[NfcBridgeUI] 生成二维码失败:', err);
    }
  }

  /**
   * 注入 CSS 动画
   */
  private injectKeyframes(): void {
    const id = 'nfc-bridge-animations';
    if (document.getElementById(id)) return;

    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      @keyframes nfcSlideIn {
        from { opacity: 0; transform: translateX(20px); }
        to { opacity: 1; transform: translateX(0); }
      }
      @keyframes nfcSlideOut {
        from { opacity: 1; transform: translateX(0); }
        to { opacity: 0; transform: translateX(20px); }
      }
    `;
    document.head.appendChild(style);
  }
}
