import { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// 手部骨骼连接关系 (21个关键点)
const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],           // 拇指
  [0, 5], [5, 6], [6, 7], [7, 8],           // 食指
  [0, 9], [9, 10], [10, 11], [11, 12],      // 中指
  [0, 13], [13, 14], [14, 15], [15, 16],    // 无名指
  [0, 17], [17, 18], [18, 19], [19, 20],    // 小指
  [5, 9], [9, 13], [13, 17],                // 手掌
];

/**
 * 主应用组件
 * 包含：摄像头视频层、Three.js 3D渲染层（含虚拟手）、UI层
 */
function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const jointsRef = useRef<THREE.Mesh[]>([]);
  const linesRef = useRef<THREE.Line[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef(-1);

  // 创建手部关节点
  const createHandJoints = useCallback((scene: THREE.Scene) => {
    const joints: THREE.Mesh[] = [];
    const geometry = new THREE.SphereGeometry(0.05, 16, 16);
    const material = new THREE.MeshBasicMaterial({ 
      color: 0x00ff88,
      transparent: true,
      opacity: 0.9
    });

    // 创建21个关节点
    for (let i = 0; i < 21; i++) {
      const joint = new THREE.Mesh(geometry, material);
      joint.visible = false;
      scene.add(joint);
      joints.push(joint);
    }

    return joints;
  }, []);

  // 创建手部连接线
  const createHandLines = useCallback((scene: THREE.Scene) => {
    const lines: THREE.Line[] = [];
    const material = new THREE.LineBasicMaterial({ 
      color: 0x00ff88,
      transparent: true,
      opacity: 0.6,
      linewidth: 2
    });

    for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(6);
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const line = new THREE.Line(geometry, material);
      line.visible = false;
      scene.add(line);
      lines.push(line);
    }

    return lines;
  }, []);

  // 更新手部渲染
  const updateHandVisualization = useCallback((landmarks: { x: number; y: number; z: number }[]) => {
    const joints = jointsRef.current;
    const lines = linesRef.current;

    if (joints.length === 0 || lines.length === 0) return;

    // 更新关节点位置
    landmarks.forEach((landmark, index) => {
      if (index < joints.length) {
        const joint = joints[index];
        // 坐标转换：MediaPipe (0-1) -> Three.js 3D空间
        joint.position.x = (landmark.x - 0.5) * 8;
        joint.position.y = -(landmark.y - 0.5) * 6;
        joint.position.z = -landmark.z * 3;
        joint.visible = true;
      }
    });

    // 更新连接线
    lines.forEach((line, index) => {
      const connection = HAND_CONNECTIONS[index];
      if (!connection) return;

      const [startIdx, endIdx] = connection;
      const startLandmark = landmarks[startIdx];
      const endLandmark = landmarks[endIdx];

      if (startLandmark && endLandmark) {
        const positions = line.geometry.attributes.position.array as Float32Array;
        
        positions[0] = (startLandmark.x - 0.5) * 8;
        positions[1] = -(startLandmark.y - 0.5) * 6;
        positions[2] = -startLandmark.z * 3;
        
        positions[3] = (endLandmark.x - 0.5) * 8;
        positions[4] = -(endLandmark.y - 0.5) * 6;
        positions[5] = -endLandmark.z * 3;
        
        line.geometry.attributes.position.needsUpdate = true;
        line.visible = true;
      }
    });
  }, []);

  // 处理视频帧
  const processVideoFrame = useCallback(() => {
    const video = videoRef.current;
    const handLandmarker = handLandmarkerRef.current;

    if (!video || !handLandmarker || video.paused || video.ended) {
      rafIdRef.current = requestAnimationFrame(processVideoFrame);
      return;
    }

    // 只在视频帧更新时处理
    if (video.currentTime !== lastVideoTimeRef.current) {
      lastVideoTimeRef.current = video.currentTime;
      
      const results = handLandmarker.detectForVideo(video, performance.now());
      
      if (results.landmarks && results.landmarks.length > 0) {
        // 只处理第一只手
        updateHandVisualization(results.landmarks[0]);
      } else {
        // 没有检测到手，隐藏所有元素
        jointsRef.current.forEach(joint => joint.visible = false);
        linesRef.current.forEach(line => line.visible = false);
      }
    }

    rafIdRef.current = requestAnimationFrame(processVideoFrame);
  }, [updateHandVisualization]);

  useEffect(() => {
    if (!containerRef.current) return;

    // 初始化 Three.js 场景
    const initThree = (): (() => void) => {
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
      containerRef.current!.appendChild(renderer.domElement);
      renderer.domElement.className = 'three-canvas';
      rendererRef.current = renderer;

      const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
      scene.add(ambientLight);

      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
      directionalLight.position.set(5, 5, 5);
      scene.add(directionalLight);

      jointsRef.current = createHandJoints(scene);
      linesRef.current = createHandLines(scene);

      const handleResize = (): void => {
        const newWidth = window.innerWidth;
        const newHeight = window.innerHeight;
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      };
      window.addEventListener('resize', handleResize);

      const animate = (): void => {
        requestAnimationFrame(animate);
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        window.removeEventListener('resize', handleResize);
        renderer.dispose();
        containerRef.current?.removeChild(renderer.domElement);
      };
    };

    // 初始化 HandLandmarker (使用本地模型)
    const initHandLandmarker = async (): Promise<void> => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          // WASM 文件所在目录
          window.location.href
        );

        const handLandmarker = await HandLandmarker.createFromOptions(
          filesetResolver,
          {
            baseOptions: {
              modelAssetPath: '/models/hand_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
          }
        );

        handLandmarkerRef.current = handLandmarker;
        console.log('HandLandmarker 初始化成功 (本地模型)');
      } catch (error) {
        console.error('HandLandmarker 初始化失败:', error);
      }
    };

    // 初始化摄像头
    let isCameraMounted = true;
    const initCamera = async (): Promise<void> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
        });

        if (!isCameraMounted || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        videoRef.current.srcObject = stream;
        
        try {
          await videoRef.current.play();
          rafIdRef.current = requestAnimationFrame(processVideoFrame);
        } catch (playError) {
          if (playError instanceof Error && playError.name !== 'AbortError') {
            console.error('视频播放失败:', playError);
          }
        }
      } catch (error) {
        console.error('摄像头初始化失败:', error);
      }
    };

    const cleanupThree = initThree();
    initHandLandmarker().then(() => {
      initCamera();
    });

    return () => {
      isCameraMounted = false;
      cleanupThree?.();
      
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
      
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
      
      handLandmarkerRef.current?.close();
    };
  }, [createHandJoints, createHandLines, processVideoFrame]);

  return (
    <div ref={containerRef} className="app-container">
      <video 
        ref={videoRef} 
        className="camera-layer" 
        playsInline 
        muted 
      />
      <div className="ui-layer">
      </div>
    </div>
  );
}

export default App;
