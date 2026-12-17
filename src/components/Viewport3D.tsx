import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useCharacterStore } from '../store/characterStore';
import { createPedestalTexture } from '../three/proceduralTextures';
import { exportCharacterModel } from '../three/modelExporter';
import { CharacterRig } from './CharacterRig';
import { playInput } from '../utils/playInput';

export interface Viewport3DHandle {
  captureThumbnail: () => string;
  exportModel: (format: 'glb' | 'vrm') => Promise<void>;
  getScene?: () => THREE.Scene | null;
  getExportRoot?: () => THREE.Group | null;
}

const isSoftwareWebGL = (): boolean => {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
};

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetry: () => void },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode; onRetry: () => void }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error?.message || 'خطأ غير متوقع في العرض ثلاثي الأبعاد' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#09090e] text-center p-6">
          <p className="text-base font-bold text-[#f3d778]">تعذر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز</p>
          <p className="mt-2 text-xs text-slate-300 max-w-xs">{this.state.errorMsg}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMsg: '' });
              this.props.onRetry();
            }}
            className="mt-4 min-h-[40px] rounded-xl bg-[#d4af37] px-4 py-2 text-xs font-bold text-[#09090e] cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    return () => {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
};

const CameraRigController: React.FC<{
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  isSoftwareGl: boolean;
}> = ({ controlsRef, isSoftwareGl }) => {
  const cameraPreset = useCharacterStore((s) => s.cameraPreset);
  const autoRotate = useCharacterStore((s) => s.autoRotate);
  const height = useCharacterStore((s) => s.config.height);
  const { camera, size } = useThree();

  const transitionActiveRef = useRef(false);
  const targetPosRef = useRef(new THREE.Vector3(0.20, 1.03, 3.78));
  const targetLookRef = useRef(new THREE.Vector3(0, 0.94, 0));

  useEffect(() => {
    transitionActiveRef.current = true;
    const aspect = size.height > 0 ? size.width / size.height : 1;
    const isShortLandscape = size.height > 0 && size.height < 520;
    const portraitBoost = aspect < 0.95 ? THREE.MathUtils.clamp((0.95 - aspect) * 1.15, 0, 0.65) : 0;
    const landscapeBoost = isShortLandscape ? THREE.MathUtils.clamp(((520 - size.height) / 220) * 1.25, 0, 1.35) : 0;
    const distBoost = Math.max(portraitBoost, landscapeBoost);
    const hScale = Math.max(0.9, height);
    const fullLookY = (isShortLandscape ? 1.06 : 0.94) * height;

    if (cameraPreset === 'face') {
      const headY = 1.545 * height;
      targetPosRef.current.set(0.04, headY + 0.015, 0.82 + distBoost * 0.34);
      targetLookRef.current.set(0, headY, 0);
    } else if (cameraPreset === 'back') {
      targetPosRef.current.set(0.28, (isShortLandscape ? 1.14 : 1.03) * height, -(3.78 + distBoost) * hScale);
      targetLookRef.current.set(0, fullLookY, 0);
    } else {
      targetPosRef.current.set(0.20, (isShortLandscape ? 1.14 : 1.03) * height, (3.78 + distBoost) * hScale);
      targetLookRef.current.set(0, fullLookY, 0);
    }
  }, [cameraPreset, height, size.width, size.height]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (transitionActiveRef.current) {
      const dt = Math.min(delta, 0.05);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookRef.current.x, 8, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookRef.current.y, 8, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookRef.current.z, 8, dt);

      const curOffX = camera.position.x - controls.target.x;
      const curOffY = camera.position.y - controls.target.y;
      const curOffZ = camera.position.z - controls.target.z;
      const tgtOffX = targetPosRef.current.x - targetLookRef.current.x;
      const tgtOffY = targetPosRef.current.y - targetLookRef.current.y;
      const tgtOffZ = targetPosRef.current.z - targetLookRef.current.z;

      const curRadius = Math.max(0.4, Math.hypot(curOffX, curOffY, curOffZ));
      const tgtRadius = Math.max(0.4, Math.hypot(tgtOffX, tgtOffY, tgtOffZ));
      const curYaw = Math.atan2(curOffX, curOffZ);
      const tgtYaw = Math.atan2(tgtOffX, tgtOffZ);

      let yawDiff = tgtYaw - curYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      const nextRadius = THREE.MathUtils.damp(curRadius, tgtRadius, 8, dt);
      const nextYaw = curYaw + THREE.MathUtils.damp(0, yawDiff, 8, dt);
      const curPitch = Math.asin(THREE.MathUtils.clamp(curOffY / curRadius, -0.98, 0.98));
      const tgtPitch = Math.asin(THREE.MathUtils.clamp(tgtOffY / tgtRadius, -0.98, 0.98));
      const nextPitch = THREE.MathUtils.damp(curPitch, tgtPitch, 8, dt);

      const horiz = Math.cos(nextPitch) * nextRadius;
      camera.position.set(
        controls.target.x + Math.sin(nextYaw) * horiz,
        controls.target.y + Math.sin(nextPitch) * nextRadius,
        controls.target.z + Math.cos(nextYaw) * horiz,
      );
      controls.update();

      if (
        camera.position.distanceTo(targetPosRef.current) < 0.012 &&
        controls.target.distanceTo(targetLookRef.current) < 0.012
      ) {
        camera.position.copy(targetPosRef.current);
        controls.target.copy(targetLookRef.current);
        controls.update();
        transitionActiveRef.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      target={[0, 0.88, 0]}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.07}
      enablePan={false}
      autoRotate={autoRotate && !isSoftwareGl}
      autoRotateSpeed={1.6}
      minDistance={0.55}
      maxDistance={5.2}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI * 0.52}
      onStart={() => {
        transitionActiveRef.current = false;
      }}
    />
  );
};

const SceneBridge: React.FC<{
  bridgeRef: React.MutableRefObject<{
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  } | null>;
}> = ({ bridgeRef }) => {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    bridgeRef.current = { gl, scene, camera };
  }, [gl, scene, camera, bridgeRef]);
  return null;
};

const PlayCameraController: React.FC = () => {
  const height = useCharacterStore((s) => s.config.height);
  const { camera, gl } = useThree();
  const targetLookRef = useRef(new THREE.Vector3(0, 1.0, 0));
  const desiredPosRef = useRef(new THREE.Vector3(0, 1.9, 3.8));
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== dom) return;
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      playInput.cameraYaw -= dx * 0.006;
      playInput.cameraPitch = THREE.MathUtils.clamp(
        playInput.cameraPitch + dy * 0.0045,
        0.06,
        1.05,
      );
    };
    const onPointerUp = () => {
      dragRef.current.active = false;
    };
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 36) {
        camera.fov = 36;
        camera.updateProjectionMatrix();
      }
    };
  }, [gl, camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    // Apply Right Joystick camera orbit velocity
    if (Math.abs(playInput.cameraStick.x) > 0.04) {
      playInput.cameraYaw -= playInput.cameraStick.x * 2.35 * dt;
    }
    if (Math.abs(playInput.cameraStick.y) > 0.04) {
      playInput.cameraPitch = THREE.MathUtils.clamp(
        playInput.cameraPitch + playInput.cameraStick.y * 1.45 * dt,
        0.06,
        1.05,
      );
    }

    const pos = playInput.characterPos;
    const hScale = Math.max(0.85, height);
    const lookY = pos.y + 1.10 * hScale;
    const dist = (playInput.isSprintingNow ? 4.65 : 4.20) * Math.max(0.92, hScale * 0.96);

    const horizDist = Math.cos(playInput.cameraPitch) * dist;
    const camY = lookY + Math.sin(playInput.cameraPitch) * dist;
    const camX = pos.x + Math.sin(playInput.cameraYaw) * horizDist;
    const camZ = pos.z + Math.cos(playInput.cameraYaw) * horizDist;

    desiredPosRef.current.set(camX, camY, camZ);
    targetLookRef.current.set(pos.x, lookY, pos.z);

    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPosRef.current.x, 14, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPosRef.current.y, 14, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPosRef.current.z, 14, dt);
    camera.lookAt(targetLookRef.current);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = playInput.isSprintingNow ? 46 : 38;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 9, dt);
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
};

const PlayArenaEnvironment: React.FC = () => {
  const pillarInstRef = useRef<THREE.InstancedMesh | null>(null);
  const crystalInstRef = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const x = Math.cos(angle) * 16.5;
      const z = Math.sin(angle) * 16.5;

      if (pillarInstRef.current) {
        dummy.position.set(x, 1.35, z);
        dummy.rotation.set(0, -angle, 0);
        dummy.updateMatrix();
        pillarInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (crystalInstRef.current) {
        dummy.position.set(x, 2.78, z);
        dummy.rotation.set(0, angle, 0);
        dummy.updateMatrix();
        crystalInstRef.current.setMatrixAt(i, dummy.matrix);
      }
    }
    if (pillarInstRef.current) {
      pillarInstRef.current.instanceMatrix.needsUpdate = true;
      pillarInstRef.current.computeBoundingSphere();
    }
    if (crystalInstRef.current) {
      crystalInstRef.current.instanceMatrix.needsUpdate = true;
      crystalInstRef.current.computeBoundingSphere();
    }
  }, []);

  return (
    <group position={[0, 0, 0]}>
      {/* Expansive dark obsidian arena surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[64, 64]} />
        <meshStandardMaterial color="#0d0d16" roughness={0.78} metalness={0.22} />
      </mesh>
      {/* Crisp spatial reference grid so movement and jumping feel fast and tangible */}
      <gridHelper args={[56, 28, '#d4af37', '#26233d']} position={[0, -0.008, 0]} />
      {/* Concentric speed-sense arena rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <ringGeometry args={[3.4, 3.52, 48]} />
        <meshBasicMaterial color="#d4af37" transparent opacity={0.38} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <ringGeometry args={[9.4, 9.52, 56]} />
        <meshBasicMaterial color="#8b5cf6" transparent opacity={0.26} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <ringGeometry args={[16.3, 16.5, 64]} />
        <meshBasicMaterial color="#d4af37" transparent opacity={0.32} />
      </mesh>
      {/* Instanced perimeter boundary pillars & glowing crystals (2 draw calls total) */}
      <instancedMesh ref={pillarInstRef} args={[undefined, undefined, 8]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.28, 2.7, 12]} />
        <meshStandardMaterial color="#181826" roughness={0.5} metalness={0.45} />
      </instancedMesh>
      <instancedMesh ref={crystalInstRef} args={[undefined, undefined, 8]}>
        <octahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial
          color="#d4af37"
          emissive="#8b5cf6"
          emissiveIntensity={0.65}
          roughness={0.25}
          metalness={0.7}
        />
      </instancedMesh>
    </group>
  );
};

const StudioPedestal: React.FC = () => {
  const pedestalTexture = useMemo(() => createPedestalTexture(), []);
  useEffect(() => {
    return () => pedestalTexture.dispose();
  }, [pedestalTexture]);

  return (
    <group position={[0, 0, 0]}>
      {/* Main obsidian-gold pedestal disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]} receiveShadow>
        <circleGeometry args={[0.92, 48]} />
        <meshStandardMaterial
          map={pedestalTexture}
          roughness={0.42}
          metalness={0.35}
        />
      </mesh>
      {/* Subtle metallic bevel rim */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]}>
        <ringGeometry args={[0.91, 0.96, 48]} />
        <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Soft contact shadow plane directly beneath character feet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <circleGeometry args={[0.38, 32]} />
        <meshBasicMaterial color="#05030a" transparent opacity={0.45} depthWrite={false} />
      </mesh>
    </group>
  );
};

export const Viewport3D = forwardRef<Viewport3DHandle>((_, ref) => {
  const activePage = useCharacterStore((s) => s.activePage);
  const isSoftwareGl = useMemo(() => isSoftwareWebGL(), []);
  const exportRootRef = useRef<THREE.Group | null>(null);
  const isExportingRef = useRef(false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const bridgeRef = useRef<{
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  useImperativeHandle(ref, () => ({
    captureThumbnail: () => {
      const bridge = bridgeRef.current;
      if (!bridge) return '';
      bridge.gl.render(bridge.scene, bridge.camera);
      try {
        return bridge.gl.domElement.toDataURL('image/jpeg', 0.85);
      } catch {
        return '';
      }
    },
    exportModel: async (format: 'glb' | 'vrm') => {
      if (!exportRootRef.current) {
        throw new Error('لم يتم تحميل الشخصية بعد');
      }
      isExportingRef.current = true;
      try {
        const currentConfig = useCharacterStore.getState().config;
        await exportCharacterModel(exportRootRef.current, format, currentConfig);
      } finally {
        isExportingRef.current = false;
      }
    },
    getScene: () => bridgeRef.current?.scene ?? null,
    getExportRoot: () => exportRootRef.current ?? null,
  }));

  return (
    <div className="relative w-full h-full min-h-[140px] overflow-hidden bg-[#09090e] touch-none select-none">
      {/* Subtle Violet Studio Aura Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(124, 58, 237, 0.24) 0%, rgba(88, 28, 135, 0.12) 32%, rgba(9, 9, 14, 0.96) 72%)',
        }}
      />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#09090e]/95 text-center p-6">
          <p className="text-lg font-semibold text-[#f3d778]">تمت استعادة سياق العرض ثلاثي الأبعاد</p>
          <p className="mt-2 text-sm text-slate-300">يرجى الانتظار لحظة لإعادة تهيئة المشهد.</p>
        </div>
      )}

      {isLoading && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="rounded-xl border border-[#d4af37]/30 bg-[#12121b]/90 px-5 py-3 text-sm text-[#f3d778] shadow-lg">
            جاري تجهيز الشخصية ثلاثية الأبعاد...
          </div>
        </div>
      )}

      <CanvasErrorBoundary onRetry={() => setCanvasKey((k) => k + 1)}>
        <Canvas
          key={canvasKey}
          style={{ width: '100%', height: '100%', display: 'block' }}
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0.20, 1.03, 3.78], fov: 36, near: 0.1, far: 40 }}
          gl={{
            preserveDrawingBuffer: true,
            antialias: !isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            failIfMajorPerformanceCaveat: false,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl, scene, camera }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            if (!isSoftwareGl) {
              gl.compile(scene, camera);
            }
            const dom = gl.domElement;
            dom.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            dom.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
        <fog attach="fog" args={['#09090e', activePage === 'play' ? 14 : 6, activePage === 'play' ? 42 : 16]} />
        <StudioEnvironment />

        {/* Three-Point Studio Lighting + Violet Rim Aura */}
        <hemisphereLight args={['#c4b5fd', '#1a1625', 0.65]} />
        <directionalLight
          position={[2.8, 4.2, 3.2]}
          intensity={1.75}
          color="#fff6e0"
          castShadow={!isSoftwareGl}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
          shadow-camera-left={-1.6}
          shadow-camera-right={1.6}
          shadow-camera-top={2.2}
          shadow-camera-bottom={-0.4}
        />
        <directionalLight position={[-3.0, 2.2, 1.8]} intensity={0.75} color="#e2e8f0" />
        {/* Violet Aura Rim Light behind character */}
        <pointLight position={[0, 1.45, -1.65]} intensity={4.2} distance={5} color="#8b5cf6" />
        <directionalLight position={[0, 2.6, -2.5]} intensity={1.35} color="#a78bfa" />

        <StudioPedestal />
        {activePage === 'play' && <PlayArenaEnvironment />}
        <CharacterRig
          exportRootRef={exportRootRef}
          isExportingRef={isExportingRef}
          onLoadingChange={setIsLoading}
        />
        {activePage === 'play' ? (
          <PlayCameraController />
        ) : (
          <CameraRigController controlsRef={controlsRef} isSoftwareGl={isSoftwareGl} />
        )}
          <SceneBridge bridgeRef={bridgeRef} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
});

Viewport3D.displayName = 'Viewport3D';
