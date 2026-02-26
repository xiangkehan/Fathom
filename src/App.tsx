import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * 主应用组件
 * 包含：摄像头视频层、Three.js 3D渲染层、UI层
 */
function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // 初始化 Three.js 场景
    // 初始化 Three.js 场景，返回清理函数
    const initThree = (): (() => void) => {
      const width = window.innerWidth;
      const height = window.innerHeight;

      // 创建场景
      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // 创建相机（透视相机，模拟人眼视角）
      const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
      camera.position.z = 5;
      cameraRef.current = camera;

      // 创建渲染器（透明背景，叠加在摄像头画面上）
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0); // 透明背景
      containerRef.current!.appendChild(renderer.domElement);
      renderer.domElement.className = 'three-canvas';
      rendererRef.current = renderer;

      // 添加环境光（均匀照亮场景）
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
      scene.add(ambientLight);

      // 添加方向光（模拟主光源）
      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
      directionalLight.position.set(5, 5, 5);
      scene.add(directionalLight);

      // 窗口大小变化时调整渲染器
      const handleResize = (): void => {
        const newWidth = window.innerWidth;
        const newHeight = window.innerHeight;
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      };
      window.addEventListener('resize', handleResize);

      // 渲染循环
      const animate = (): void => {
        requestAnimationFrame(animate);
        renderer.render(scene, camera);
      };
      animate();

      // 清理函数
      return () => {
        window.removeEventListener('resize', handleResize);
        renderer.dispose();
        containerRef.current?.removeChild(renderer.domElement);
      };
    };

    const cleanup = initThree();

    // 初始化摄像头
    const initCamera = async (): Promise<void> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user', // 前置摄像头
          },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (error) {
        console.error('摄像头初始化失败:', error);
      }
    };
    initCamera();

    return () => {
      cleanup?.();
      // 停止摄像头流
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <div ref={containerRef}>
      {/* 摄像头视频层 - 底层 */}
      <video ref={videoRef} className="camera-layer" playsInline muted />

      {/* Three.js 画布由 renderer 动态插入 */}

      {/* UI层 - 顶层，用于工具轮盘等UI元素 */}
      <div className="ui-layer">
        {/* 后续添加工具轮盘、状态反馈等 */}
      </div>
    </div>
  );
}

export default App;
