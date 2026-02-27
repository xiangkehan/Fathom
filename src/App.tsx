import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useHandTracking } from './hand/useHandTracking';
import { HandType, HandState, GestureType } from './hand/types';

/**
 * 主应用组件
 * 包含：摄像头视频层、Three.js 3D渲染层（含程序化虚拟手）、UI层
 */
function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rafIdRef = useRef<number | null>(null);
  
  // 使用状态来触发 useHandTracking 重新初始化
  const [isReady, setIsReady] = useState(false);

  // 初始化 Three.js 场景
  useEffect(() => {
    if (!containerRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    // 创建场景
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 创建相机
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 5;
    cameraRef.current = camera;

    // 创建渲染器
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

    // 添加环境光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    // 添加方向光
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    // 渲染循环
    const animate = (): void => {
      rafIdRef.current = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    // 窗口大小调整
    const handleResize = (): void => {
      const newWidth = window.innerWidth;
      const newHeight = window.innerHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };
    window.addEventListener('resize', handleResize);
    
    // 检查是否准备好初始化手部追踪
    const checkReady = (): void => {
      const video = videoRef.current;
      if (video && video.readyState >= 2 && sceneRef.current) {
        setIsReady(true);
      }
    };
    
    // 立即检查一次
    checkReady();
    
    // 监听视频加载事件
    const video = videoRef.current;
    if (video) {
      video.addEventListener('loadeddata', checkReady);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      if (video) {
        video.removeEventListener('loadeddata', checkReady);
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
      renderer.dispose();
      if (containerRef.current && renderer.domElement.parentNode === containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 初始化摄像头
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let isMounted = true;

    const initCamera = async (): Promise<void> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
        });

        if (!isMounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        video.srcObject = stream;

        try {
          await video.play();
          console.log('📹 摄像头已启动');
        } catch (playError) {
          if (playError instanceof Error && playError.name !== 'AbortError') {
            console.error('视频播放失败:', playError);
          }
        }
      } catch (error) {
        console.error('摄像头初始化失败:', error);
      }
    };

    initCamera();

    return () => {
      isMounted = false;
      if (video.srcObject) {
        const stream = video.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        video.srcObject = null;
      }
    };
  }, []);
  
  // 当场景和视频都准备好后，触发 isReady
  useEffect(() => {
    if (sceneRef.current && videoRef.current && videoRef.current.readyState >= 2) {
      setIsReady(true);
    }
  }, []);

  // 使用手部追踪系统
  const { isTracking, handCount } = useHandTracking({
    scene: sceneRef.current,
    video: videoRef.current,
    enabled: isReady,
    onGesture: (result) => {
      // 手势事件回调
      switch (result.type) {
        case GestureType.PINCH:
          console.log('🤏 捏合开始:', result.handType);
          break;
        case GestureType.FIST:
          console.log('✊ 握拳开始:', result.handType);
          break;
        case GestureType.NONE:
          console.log('👋 手势释放:', result.handType);
          break;
      }
    },
    onStateChange: (handType, state) => {
      // 状态变更回调
      const handName = handType === HandType.LEFT ? '左手' : '右手';
      switch (state) {
        case HandState.IDLE:
          console.log(`${handName}: 空闲`);
          break;
        case HandState.WHEEL:
          console.log(`${handName}: 轮盘选择中`);
          break;
        case HandState.SPAWN:
          console.log(`${handName}: 工具召唤中`);
          break;
        case HandState.USING:
          console.log(`${handName}: 使用工具中`);
          break;
      }
    },
  });

  return (
    <div ref={containerRef} className="app-container">
      <video 
        ref={videoRef} 
        className="camera-layer" 
        playsInline 
        muted 
      />
      <div className="ui-layer">
        <div style={{
          position: 'absolute',
          top: '20px',
          left: '20px',
          color: 'white',
          fontFamily: 'monospace',
          fontSize: '14px',
          backgroundColor: 'rgba(0,0,0,0.5)',
          padding: '10px',
          borderRadius: '8px',
        }}>
          <div>追踪状态: {isTracking ? '🟢 追踪中' : '🔴 未追踪'}</div>
          <div>检测到手: {handCount} 只</div>
        </div>
      </div>
    </div>
  );
}

export default App;
