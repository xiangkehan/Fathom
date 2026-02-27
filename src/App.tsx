import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';

import {
  HandTracker,
  HandRenderer,
  HandTrackingResult,
  createHandTracker,
} from '@/hand';
import {
  WheelMenu,
  WheelInteractionController,
  ToolType,
} from '@/ui';

/**
 * 主应用组件
 * 集成：摄像头视频层、Three.js 3D渲染层、手势追踪、工具轮盘
 */
function App() {
  // 容器和渲染器引用
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // 手势追踪相关引用
  const handTrackerRef = useRef<HandTracker | null>(null);
  const handRendererRef = useRef<HandRenderer | null>(null);
  const wheelInteractionRef = useRef<WheelInteractionController | null>(null);
  const latestTrackingResultRef = useRef<HandTrackingResult | null>(null);
  const fistDurationRef = useRef(0);
  const lastFistTimeRef = useRef(0);
  const isFistTrackingRef = useRef(false); // 是否正在握拳计时中

  // 轮盘UI状态
  const [wheelVisible, setWheelVisible] = useState(false);
  const [wheelCenter, setWheelCenter] = useState({ x: 0.5, y: 0.5 });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedTool, setSelectedTool] = useState<ToolType | null>(null);
  const [trackerStatus, setTrackerStatus] = useState<string>('idle');
  const [fistDuration, setFistDuration] = useState(0);

  // 初始化
  useEffect(() => {
    if (!containerRef.current) return;

    // ========== 初始化 Three.js 场景 ==========
    const width = window.innerWidth;
    const height = window.innerHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 5;
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    containerRef.current.appendChild(renderer.domElement);
    renderer.domElement.className = 'three-canvas';
    rendererRef.current = renderer;

    // 添加光源
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    // ========== 初始化 HandRenderer ==========
    const handRenderer = new HandRenderer({
      canvasWidth: width,
      canvasHeight: height,
      emaAlpha: 0.3,
      depthScale: 5,
    });
    handRendererRef.current = handRenderer;
    scene.add(handRenderer.modelGroup);

    // ========== 初始化 WheelInteractionController ==========
    const wheelInteraction = new WheelInteractionController({
      fistDurationThreshold: 300,
      selectionConfirmDelay: 200,
      closeAnimationDuration: 200,
    });
    wheelInteractionRef.current = wheelInteraction;

    wheelInteraction.setOnToolSelect((tool: ToolType) => {
      setSelectedTool(tool);
      console.log('选中工具:', tool);
    });

    // ========== 初始化 HandTracker ==========
    const initHandTracker = async (): Promise<void> => {
      try {
        const tracker = createHandTracker({
          maxHands: 2,
          minDetectionConfidence: 0.7,
          minTrackingConfidence: 0.5,
          mirrorMode: false,
        });

        await tracker.initialize();
        setTrackerStatus(tracker.status);
        handTrackerRef.current = tracker;

        // 设置追踪结果回调
        tracker.onResult((result: HandTrackingResult) => {
          latestTrackingResultRef.current = result;

          // 调试：输出完整结果
          console.log('📋 onResult 回调, hands数量:', result.hands.length, 'isReliable:', result.isReliable);
          
          if (result.hands.length > 0) {
            result.hands.forEach((hand, idx) => {
              console.log(`🖐️ 手[${idx}] ${hand.handedness}:`, {
                isFist: hand.gesture.isFist,
                isPinching: hand.gesture.isPinching,
                confidence: hand.confidence.toFixed(2)
              });
            });
          }
          // 更新握拳持续时间
          if (result.hands.length > 0) {
            const hand = result.hands[0];
            const now = performance.now();

            if (hand.gesture.isFist) {
              // 握拳检测到
              if (!isFistTrackingRef.current) {
                // 握拳刚开始，记录开始时间
                lastFistTimeRef.current = now;
                isFistTrackingRef.current = true;
              }
              // 计算握拳持续时间
              fistDurationRef.current = now - lastFistTimeRef.current;
              setFistDuration(fistDurationRef.current);
              console.log('✊ 握拳持续:', fistDurationRef.current.toFixed(0), 'ms');
            } else {
              // 握拳结束，重置状态
              isFistTrackingRef.current = false;
              fistDurationRef.current = 0;
              setFistDuration(0);
            }

            // 更新轮盘交互
            const wheelState = wheelInteraction.update(
              hand.gesture.isFist,
              fistDurationRef.current,
              hand.landmarks[9] // 使用中指根部作为手部位置参考
            );
            
            console.log('🎡 轮盘状态:', {
              shouldShow: wheelState.shouldShow,
              selectedIndex: wheelState.selectedIndex,
              wheelCenter: wheelState.wheelCenter
            });

            setWheelVisible(wheelState.shouldShow);
            setWheelCenter(wheelState.wheelCenter);
            setSelectedIndex(wheelState.selectedIndex);
          } else {
            // 没有检测到手
            isFistTrackingRef.current = false;
            fistDurationRef.current = 0;
            setFistDuration(0);
            const wheelState = wheelInteraction.update(false, 0, null);
            setWheelVisible(wheelState.shouldShow);
          }
        });

        // 注意：HandTracker 有自己的摄像头管理，但我们使用外部视频元素
        // 所以我们需要手动调用检测循环
        console.log('HandTracker 初始化完成');
      } catch (error) {
        console.error('HandTracker 初始化失败:', error);
        setTrackerStatus('error');
      }
    };

    initHandTracker();

    // ========== 初始化摄像头 ==========
    const initCamera = async (): Promise<void> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.autoplay = true;
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;
          
          // 等待视频准备好后启动检测
          videoRef.current.onloadeddata = () => {
            startDetectionLoop();
          };
        }
      } catch (error) {
        console.error('摄像头初始化失败:', error);
      }
    };

    // ========== 检测循环 ==========
    let animationFrameId: number | null = null;
    const startDetectionLoop = (): void => {
      const tracker = handTrackerRef.current;
      const video = videoRef.current;

      if (!tracker || !video || tracker.status !== 'ready') {
        // 延迟重试
        setTimeout(startDetectionLoop, 100);
        return;
      }

      const detect = (): void => {
        if (video.readyState >= 2 && tracker.status === 'ready') {
          try {
            // 使用公开方法进行检测
            tracker.detectFromVideo(video);
          } catch (error) {
            console.error('检测错误:', error);
          }
        }
        animationFrameId = requestAnimationFrame(detect);
      };

      detect();
    };

    initCamera();

    // ========== 渲染循环 ==========
    const animate = (): void => {
      requestAnimationFrame(animate);

      // 更新手部渲染
      if (handRendererRef.current) {
        handRendererRef.current.update(latestTrackingResultRef.current);
      }

      renderer.render(scene, camera);
    };
    animate();

    // ========== 窗口大小调整 ==========
    const handleResize = (): void => {
      const newWidth = window.innerWidth;
      const newHeight = window.innerHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);

      // 更新 HandRenderer 尺寸
      if (handRendererRef.current) {
        handRendererRef.current.resize(newWidth, newHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    // ========== 清理函数 ==========
    return () => {
      window.removeEventListener('resize', handleResize);

      // 停止检测循环
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }

      // 销毁 HandTracker
      if (handTrackerRef.current) {
        handTrackerRef.current.destroy();
      }

      // 销毁 HandRenderer
      if (handRendererRef.current) {
        handRendererRef.current.dispose();
      }

      // 停止摄像头
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }

      // 清理 Three.js
      renderer.dispose();
      containerRef.current?.removeChild(renderer.domElement);
    };
  }, []);

  // 工具选择回调
  const handleToolSelect = useCallback((tool: ToolType) => {
    setSelectedTool(tool);
    console.log('工具选择:', tool);
  }, []);

  return (
    <div ref={containerRef}>
      {/* 摄像头视频层 - 底层 */}
      <video ref={videoRef} className="camera-layer" playsInline muted />

      {/* Three.js 画布由 renderer 动态插入 */}

      {/* 工具轮盘 UI */}
      <WheelMenu
        visible={wheelVisible}
        centerX={wheelCenter.x}
        centerY={wheelCenter.y}
        selectedIndex={selectedIndex}
        onSelect={handleToolSelect}
      />

      {/* 状态提示层 */}
      <div className="status-layer">
        {trackerStatus !== 'ready' && (
          <div className="status-message">
            {trackerStatus === 'idle' && '等待初始化...'}
            {trackerStatus === 'initializing' && '正在加载手势识别模型...'}
            {trackerStatus === 'error' && '手势识别初始化失败'}
          </div>
        )}
        {selectedTool && (
          <div className="selected-tool">
            当前工具: {selectedTool === 'camera' ? '📷 相机' : selectedTool === 'ruler' ? '📏 营造尺' : '🧭 罗盘'}
          </div>
        )}
      </div>
      
      {/* 调试面板 */}
      <div style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        background: 'rgba(0,0,0,0.7)',
        color: 'white',
        padding: '10px 15px',
        borderRadius: 8,
        fontSize: 12,
        fontFamily: 'monospace',
        zIndex: 200,
      }}>
        <div>握拳: {fistDuration > 0 ? `✊ ${(fistDuration/1000).toFixed(1)}s` : '✋ 未检测'}</div>
        <div>轮盘: {wheelVisible ? '✅ 显示中' : '❌ 隐藏'}</div>
        <div>进度: {Math.min(100, (fistDuration / 300 * 100)).toFixed(0)}%</div>
      </div>
    </div>
  );
}

export default App;
