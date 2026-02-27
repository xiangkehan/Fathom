import React from 'react';
import { TRACKING_LOSS_CONFIG } from '@/hand/types';

/**
 * 追踪丢失提示组件
 * 当手部追踪丢失时显示，提醒用户将手移入画面
 */
export function TrackingLost(): React.ReactElement {
  return (
    <div className="tracking-lost-overlay">
      <div className="tracking-lost-content">
        <div className="tracking-lost-icon">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"
              fill="currentColor"
            />
          </svg>
        </div>
        <p className="tracking-lost-text">
          追踪丢失，请将手移入画面
        </p>
        <p className="tracking-lost-hint">
          等待 {TRACKING_LOSS_CONFIG.LOST_FRAME_THRESHOLD} 帧后开始淡出
        </p>
      </div>
    </div>
  );
}
