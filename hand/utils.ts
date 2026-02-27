import type { HandLandmarkerResult } from '@mediapipe/tasks-vision';

/**
 * 将归一化坐标转换为像素坐标
 */
export function normalizeToPixel(
  x: number, 
  y: number, 
  width: number, 
  height: number
): { x: number; y: number } {
  return {
    x: x * width,
    y: y * height
  };
}

/**
 * 将 MediaPipe 结果转换为标准化格式
 */
export function parseHandResults(results: HandLandmarkerResult): {
  landmarks: { x: number; y: number; z: number }[][];
  handedness: string[];
} {
  if (!results.landmarks || results.landmarks.length === 0) {
    return { landmarks: [], handedness: [] };
  }

  const landmarks = results.landmarks.map(hand => 
    hand.map(lm => ({
      x: lm.x,
      y: lm.y,
      z: lm.z
    }))
  );

  // 提取左右手信息
  const handedness: string[] = [];
  if (results.handednesses) {
    for (const hand of results.handednesses) {
      if (hand && hand.length > 0) {
        handedness.push(hand[0].categoryName);
      }
    }
  }

  return { landmarks, handedness };
}