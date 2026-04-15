/**
 * NFC 桥接提示 UI
 *
 * 职责：在手机发送 UDP 广播后，在左上角显示配对按钮，点击后弹出本机 IP 提示和二维码
 */

import QRCode from 'qrcode';

interface ToastContent {
  titleHtml: string;
  bodyHtml: string;
  qrData: string;
}

export class NfcBridgeUI {
  private container: HTMLDivElement | null = null;
  private isVisible = false;
  private lastContent: ToastContent | null = null;
  private pairBtn: HTMLButtonElement | null = null;

  constructor() {
    this.pairBtn = document.querySelector('#nfc-pair-btn') as HTMLButtonElement | null;
    this.pairBtn?.addEventListener('click', () => this.openToast());
  }

  /**
   * 显示 IP 提示（更新状态并展示按钮，不直接弹窗）
   */
  showIp(ip: string, port: number): void {
    console.log('[NfcBridgeUI] 收到配对信息:', `${ip}:${port}`);
    this.lastContent = {
      titleHtml: '<strong style="font-size: 15px; color: #2c3e50;">检测到配对请求</strong>',
      bodyHtml: `
        <p style="margin: 0 0 12px 0; color: #5a737d;">请在手机上输入以下 IP 地址：</p>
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
        <p style="margin: 0; font-size: 12px; color: #5a737d;">提示：手机和电脑需在同一 WiFi / 热点下</p>
      `,
      qrData: `ws://${ip}:${port}/nfc-bridge`,
    };
    this.showPairButton();
    if (this.isVisible) {
      this.updateContent(this.lastContent);
    }
  }

  /**
   * 显示 Relay 配对码（更新状态并展示按钮，不直接弹窗）
   */
  showRelayInfo(roomId: string, ip: string, port: number): void {
    console.log('[NfcBridgeUI] 收到 Relay 配对码:', roomId, `${ip}:${port}`);
    this.lastContent = {
      titleHtml: '<strong style="font-size: 15px; color: #2c3e50;">检测到配对请求</strong>',
      bodyHtml: `
        <p style="margin: 0 0 8px 0; color: #5a737d;">配对码：</p>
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
        <p style="margin: 0 0 8px 0; font-size: 12px; color: #5a737d;">手动输入 IP：</p>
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
        <p style="margin: 0; font-size: 12px; color: #5a737d;">提示：手机和电脑需在同一 WiFi / 热点下</p>
      `,
      qrData: `fathom://relay?roomId=${roomId}&ip=${ip}:${port}`,
    };
    this.showPairButton();
    if (this.isVisible) {
      this.updateContent(this.lastContent);
    }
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
   * 显示左上角配对按钮
   */
  private showPairButton(): void {
    if (this.pairBtn) {
      this.pairBtn.style.display = '';
    }
  }

  /**
   * 点击按钮后打开弹窗
   */
  private openToast(): void {
    if (!this.lastContent) return;
    this.showToast(this.lastContent);
  }

  /**
   * 通用弹窗渲染
   */
  private showToast(content: ToastContent): void {
    if (this.isVisible) {
      this.updateContent(content);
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
        ${content.titleHtml}
      </div>
      ${content.bodyHtml}
      <div class="nfc-qr-wrapper" style="
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 12px;
      ">
        <canvas class="nfc-qr-canvas" style="border-radius: 8px;"></canvas>
        <p style="margin: 8px 0 0 0; font-size: 12px; color: #5a737d;">或使用手机扫描二维码连接</p>
      </div>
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

    this.updateQrCode(content.qrData);
  }

  /**
   * 更新弹窗内容（复用已有容器）
   */
  private updateContent(content: ToastContent): void {
    if (!this.container) return;

    // 重新渲染内部 HTML
    this.container.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
        <div style="width: 10px; height: 10px; background: #22c55e; border-radius: 50%; box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.15);"></div>
        ${content.titleHtml}
      </div>
      ${content.bodyHtml}
      <div class="nfc-qr-wrapper" style="
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 12px;
      ">
        <canvas class="nfc-qr-canvas" style="border-radius: 8px;"></canvas>
        <p style="margin: 8px 0 0 0; font-size: 12px; color: #5a737d;">或使用手机扫描二维码连接</p>
      </div>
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

    const closeBtn = this.container.querySelector('.nfc-close-btn') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => this.hide());
    closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = '#2c3e50'; });
    closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = '#6b7d87'; });

    this.updateQrCode(content.qrData);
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
