import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMHumanBoneName, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { BASE_MODELS, BODY_PRESETS, DEFAULT_JOINTS } from '../data/catalogs';
import { useCharacterStore } from '../store/characterStore';
import { createAnimeEyeTexture } from '../three/proceduralTextures';
import {
  buildAccessoryGroups,
  buildHairGroup,
  buildOutfitGroups,
} from '../three/characterParts';
import {
  BLANK_WHITE_MODEL_ID,
  downloadAndCacheModel,
  getCachedModelBuffer,
  isInternetBaseModelId,
  ONLINE_MODELS,
} from '../utils/modelCache';
import { playInput } from '../utils/playInput';
import {
  applyExternalVrmHairVisibility,
  applyExternalVrmMaterials,
  applyExternalVrmProportions,
  applyWorldDeltaBoneRotation,
  buildExternalLowerGarments,
  captureExternalVrmContext,
  createBindAlignedBoneMount,
  ExternalVrmContext,
  resolveHumanoidOrExternalBone,
  syncExternalContextMetrics,
} from '../three/externalVrmCustomizer';

interface CharacterRigProps {
  exportRootRef: React.MutableRefObject<THREE.Group | null>;
  isExportingRef: React.MutableRefObject<boolean>;
  onLoadingChange?: (loading: boolean) => void;
}

type BoneMap = Partial<Record<VRMHumanBoneName, THREE.Object3D>>;

const CUSTOM_ATTACHMENT_NAMES = new Set([
  'CustomHairGroup',
  'CustomOutfitSpine',
  'CustomOutfitChest',
  'CustomOutfitHips',
  'CustomOutfitLArm',
  'CustomOutfitRArm',
  'CustomOutfitLForearm',
  'CustomOutfitRForearm',
  'CustomOutfitLThigh',
  'CustomOutfitRThigh',
  'CustomOutfitExtLeg',
  'CustomOutfitExtPelvis',
  'CustomHeadAccessories',
  'CustomNeckAccessories',
]);

// Pre-allocated math helpers for zero-GC external VRM T-pose articulation
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _qSwing = new THREE.Quaternion();
const _qDrop = new THREE.Quaternion();
const _qTwist = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler();
const _hipsPosOffset = new THREE.Vector3();
const _hipsTargetPos = new THREE.Vector3();

function resolveBones(root: THREE.Object3D, vrm: VRM | null, preferNormalized = false): BoneMap {
  const names: VRMHumanBoneName[] = [
    'hips',
    'spine',
    'chest',
    'neck',
    'head',
    'leftEye',
    'rightEye',
    'leftShoulder',
    'leftUpperArm',
    'leftLowerArm',
    'leftHand',
    'rightShoulder',
    'rightUpperArm',
    'rightLowerArm',
    'rightHand',
    'leftUpperLeg',
    'leftLowerLeg',
    'leftFoot',
    'rightUpperLeg',
    'rightLowerLeg',
    'rightFoot',
  ];
  const map: BoneMap = {};
  for (const name of names) {
    const bone = resolveHumanoidOrExternalBone(root, vrm, name, preferNormalized);
    if (bone) {
      map[name] = bone;
    }
  }
  return map;
}

function setMorphByName(
  root: THREE.Object3D,
  meshName: string | null,
  targetName: string,
  value: number,
) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (meshName && obj.name !== meshName) return;
    const dict = obj.morphTargetDictionary;
    const infl = obj.morphTargetInfluences;
    if (dict && infl && targetName in dict) {
      infl[dict[targetName]] = value;
    }
  });
}

function applyHeadFeatureMask(root: THREE.Object3D, hasNose: boolean, hasEars: boolean) {
  const headObj = root.getObjectByName('HeadMesh');
  if (!(headObj instanceof THREE.Mesh)) return;
  const geom = headObj.geometry;
  const posAttr = geom.getAttribute('position');
  if (!(posAttr instanceof THREE.BufferAttribute)) return;

  if (!geom.userData.origHeadPos) {
    geom.userData.origHeadPos = Float32Array.from(posAttr.array as Float32Array);
  }
  const maskKey = `${hasNose}_${hasEars}`;
  if (geom.userData.maskKey === maskKey) return;
  geom.userData.maskKey = maskKey;

  const orig = geom.userData.origHeadPos as Float32Array;
  const arr = posAttr.array as Float32Array;
  arr.set(orig);

  if (!hasNose || !hasEars) {
    for (let i = 0; i < posAttr.count; i++) {
      let x = arr[i * 3];
      const y = arr[i * 3 + 1];
      let z = arr[i * 3 + 2];

      if (!hasNose && Math.abs(x) < 0.025 && y > 0.056 && y < 0.104 && z > 0.080) {
        const t = THREE.MathUtils.clamp((y - 0.056) / 0.046, 0, 1);
        const maxZ = 0.0815 + t * 0.0157 - x * x * 3.2;
        if (z > maxZ) z = maxZ;
      }

      if (!hasEars && Math.abs(x) > 0.0845 && y > 0.070 && y < 0.140 && z > -0.032 && z < 0.015) {
        x = Math.sign(x) * 0.0845;
      }

      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();
}

function disposeObjectTexturesAndGeoms(root: THREE.Object3D) {
  const disposedTextures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          for (const tex of [m.map, m.bumpMap, m.normalMap, m.roughnessMap]) {
            if (tex && !tex.userData?.isSharedCached && !disposedTextures.has(tex)) {
              disposedTextures.add(tex);
              tex.dispose();
            }
          }
        }
        m.dispose();
      });
    }
  });
}

function clearGroupChildren(parent: THREE.Object3D | undefined, tagName: string) {
  if (!parent) return;
  const toRemove = parent.children.filter((c) => c.name === tagName);
  toRemove.forEach((child) => {
    parent.remove(child);
    disposeObjectTexturesAndGeoms(child);
  });
}

function stripExportedCustomAttachments(sceneRoot: THREE.Object3D) {
  const found: THREE.Object3D[] = [];
  sceneRoot.traverse((obj) => {
    if (CUSTOM_ATTACHMENT_NAMES.has(obj.name)) {
      found.push(obj);
    }
  });
  found.forEach((obj) => {
    obj.parent?.remove(obj);
    disposeObjectTexturesAndGeoms(obj);
  });
}

function sanitizeVrmExpressions(vrm: VRM | null) {
  const em = vrm?.expressionManager;
  if (!em) return;
  for (const expr of em.expressions) {
    for (const bind of [...expr.binds]) {
      const maybeTexBind = bind as {
        material?: THREE.Material | null;
        offset?: unknown;
        scale?: unknown;
        _properties?: Array<[string, unknown]>;
      };
      // Guard against broken VRMExpressionTextureTransformBind entries with null material/texture
      if (maybeTexBind && 'offset' in maybeTexBind && 'scale' in maybeTexBind) {
        const mat = maybeTexBind.material as (THREE.Material & Record<string, unknown>) | null | undefined;
        if (!mat) {
          expr.deleteBind(bind);
          continue;
        }
        const props = maybeTexBind._properties;
        const hasMissingTex =
          Array.isArray(props) && props.some(([propName]) => !mat[propName]);
        if (hasMissingTex || !('map' in mat && mat.map)) {
          expr.deleteBind(bind);
        }
      }
    }
  }
}

interface CachedSceneData {
  vrm: VRM | null;
  sceneRoot: THREE.Object3D;
  bones: BoneMap;
  isExternalModel: boolean;
  isBlankInternetBase: boolean;
  externalCtx: ExternalVrmContext | null;
  baseHeightScale: number;
  groundOffsetY: number;
  restRootYaw: number;
  restHipsY: number;
  restChestY: number;
  restHeadY: number;
}
const MODEL_CACHE = new Map<string, CachedSceneData>();

export const CharacterRig: React.FC<CharacterRigProps> = ({
  exportRootRef,
  isExportingRef,
  onLoadingChange,
}) => {
  const config = useCharacterStore((s) => s.config);
  const customModelUrl = useCharacterStore((s) => s.customModelUrl);
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const useExternalOriginalHair = useCharacterStore((s) => s.useExternalOriginalHair);
  const useExternalOriginalOutfit = useCharacterStore((s) => s.useExternalOriginalOutfit);
  const externalColorOverrides = useCharacterStore((s) => s.externalColorOverrides);
  const activePage = useCharacterStore((s) => s.activePage);
  const isTestingMotion = useCharacterStore((s) => s.isTestingMotion);
  const testMotion = useCharacterStore((s) => s.testMotion);

  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);
  const [isExternalActive, setIsExternalActive] = useState(false);
  const [isBlankInternetActive, setIsBlankInternetActive] = useState(true);
  const vrmRef = useRef<VRM | null>(null);
  const bonesRef = useRef<BoneMap>({});
  const externalCtxRef = useRef<ExternalVrmContext | null>(null);
  const metaRef = useRef<{
    isExternalModel: boolean;
    isBlankInternetBase: boolean;
    baseHeightScale: number;
    groundOffsetY: number;
    restRootYaw: number;
    restHipsY: number;
    restChestY: number;
    restHeadY: number;
  }>({
    isExternalModel: false,
    isBlankInternetBase: true,
    baseHeightScale: 1,
    groundOffsetY: 0,
    restRootYaw: 0,
    restHipsY: 0.925,
    restChestY: 0.21,
    restHeadY: 0.065,
  });
  const blinkTimerRef = useRef(0);
  const blinkPhaseRef = useRef(0);
  const hydratedCustomUrlRef = useRef<string | null>(null);
  const windTargetsRef = useRef<{ hips: THREE.Object3D | null; chest: THREE.Object3D | null }>({
    hips: null,
    chest: null,
  });
  const mhBlinkTargetsRef = useRef<Array<{ mesh: THREE.Mesh; idx: number }>>([]);
  const builtInBlinkTargetsRef = useRef<Array<{ mesh: THREE.Mesh; idx: number }>>([]);

  const effectiveOnlineId = customModelUrl ? null : activeOnlineModelId || BLANK_WHITE_MODEL_ID;

  const modelUrl = useMemo(() => {
    if (customModelUrl) return customModelUrl;
    const preset = ONLINE_MODELS.find((m) => m.id === effectiveOnlineId) || ONLINE_MODELS[0];
    return preset.url;
  }, [customModelUrl, effectiveOnlineId]);

  // Load internet CC0 base mesh, cached online GLB/VRM, or user-imported file
  useEffect(() => {
    let active = true;

    const isBlankInternetBase = Boolean(!customModelUrl && isInternetBaseModelId(effectiveOnlineId));
    const cacheKey = customModelUrl
      ? null
      : effectiveOnlineId
        ? `online:${effectiveOnlineId}`
        : `base:${modelUrl}`;

    if (cacheKey && MODEL_CACHE.has(cacheKey)) {
      const cached = MODEL_CACHE.get(cacheKey)!;
      vrmRef.current = cached.vrm;
      bonesRef.current = cached.bones;
      externalCtxRef.current = cached.externalCtx;
      metaRef.current = {
        isExternalModel: cached.isExternalModel,
        isBlankInternetBase: cached.isBlankInternetBase,
        baseHeightScale: cached.baseHeightScale,
        groundOffsetY: cached.groundOffsetY,
        restRootYaw: cached.restRootYaw,
        restHipsY: cached.restHipsY,
        restChestY: cached.restChestY,
        restHeadY: cached.restHeadY,
      };
      setIsExternalActive(cached.isExternalModel);
      setIsBlankInternetActive(cached.isBlankInternetBase);
      setLoadedScene(cached.sceneRoot);
      onLoadingChange?.(false);
      return;
    }

    onLoadingChange?.(true);

    const loader = new GLTFLoader();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    loader.register((parser) => new VRMLoaderPlugin(parser as any) as any);

    const finalizeGltf = (gltf: GLTF) => {
      if (!active) return;
      const vrm = (gltf.userData?.vrm as VRM | undefined) ?? null;
      const sceneRoot = vrm ? vrm.scene : gltf.scene;

      let hasKarinsDna = false;
      if (customModelUrl) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const json = (gltf.parser as any)?.json;
        const karinsDna =
          json?.asset?.extras?.karins?.config ??
          json?.asset?.extras?.karins ??
          json?.scenes?.[0]?.extras?.karins;
        if (karinsDna && typeof karinsDna === 'object') {
          hasKarinsDna = true;
          stripExportedCustomAttachments(sceneRoot);
          if (hydratedCustomUrlRef.current !== customModelUrl) {
            hydratedCustomUrlRef.current = customModelUrl;
            useCharacterStore.getState().loadImportedDna(karinsDna);
          }
        }
      } else {
        hydratedCustomUrlRef.current = null;
      }

      const isKarinsBuiltInMesh = Boolean(sceneRoot.getObjectByName('TorsoMesh'));
      const isExternalModel =
        !isKarinsBuiltInMesh &&
        !hasKarinsDna &&
        (Boolean(effectiveOnlineId) || Boolean(customModelUrl));

      if (vrm) {
        sanitizeVrmExpressions(vrm);
      }

      if (isExternalModel && vrm) {
        const metaVer = (vrm.meta as { metaVersion?: string } | undefined)?.metaVersion;
        if (metaVer === '0') {
          VRMUtils.rotateVRM0(vrm);
        }
      }

      // Normalize facing to +Z for non-VRM internet base meshes exported facing +X or -Z
      let restRootYaw = 0;
      if (isExternalModel && !vrm) {
        sceneRoot.rotation.set(0, 0, 0);
        sceneRoot.scale.setScalar(1);
        sceneRoot.position.set(0, 0, 0);
        sceneRoot.updateMatrixWorld(true);
        const lArmTmp = resolveHumanoidOrExternalBone(sceneRoot, null, 'leftUpperArm', false);
        const rArmTmp = resolveHumanoidOrExternalBone(sceneRoot, null, 'rightUpperArm', false);
        if (lArmTmp && rArmTmp) {
          const pL = new THREE.Vector3();
          const pR = new THREE.Vector3();
          lArmTmp.getWorldPosition(pL);
          rArmTmp.getWorldPosition(pR);
          const dx = pL.x - pR.x;
          const dz = pL.z - pR.z;
          if (Math.abs(dz) > Math.abs(dx) * 1.4) {
            restRootYaw = dz < 0 ? -Math.PI / 2 : Math.PI / 2;
          } else if (dx < 0) {
            restRootYaw = Math.PI;
          }
          sceneRoot.rotation.y = restRootYaw;
        }
      }

      sceneRoot.traverse((obj) => {
        if (
          !isExternalModel &&
          (obj.name === 'LashesNode' ||
            obj.name === 'LashesMesh' ||
            obj.name === 'lashes' ||
            obj.name.toLowerCase().includes('lash'))
        ) {
          obj.visible = false;
        }
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (isExternalModel) {
            obj.frustumCulled = false;
            if (obj.morphTargetInfluences && obj.morphTargetInfluences.length > 0) {
              obj.morphTargetInfluences.fill(0);
            }
          }
        }
      });

      let baseHeightScale = 1;
      let groundOffsetY = 0;
      if (isExternalModel) {
        sceneRoot.scale.setScalar(1);
        sceneRoot.position.set(0, 0, 0);
        sceneRoot.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(sceneRoot);
        const rawHeight = box.max.y - box.min.y;
        if (rawHeight > 0.1 && (rawHeight < 1.15 || rawHeight > 1.95)) {
          baseHeightScale = 1.65 / rawHeight;
          sceneRoot.scale.setScalar(baseHeightScale);
          sceneRoot.updateMatrixWorld(true);
          box.setFromObject(sceneRoot);
        }
        if (Number.isFinite(box.min.y)) {
          groundOffsetY = -box.min.y;
        }
      }

      const bones = resolveBones(sceneRoot, vrm, isExternalModel && Boolean(vrm));
      const externalCtx = isExternalModel ? captureExternalVrmContext(sceneRoot, vrm) : null;
      const restHipsY = bones.hips ? bones.hips.position.y : 0.925;
      const restChestY = bones.chest ? bones.chest.position.y : 0.21;
      const restHeadY = bones.head ? bones.head.position.y : 0.065;

      vrmRef.current = vrm;
      bonesRef.current = bones;
      externalCtxRef.current = externalCtx;
      metaRef.current = {
        isExternalModel,
        isBlankInternetBase,
        baseHeightScale,
        groundOffsetY,
        restRootYaw,
        restHipsY,
        restChestY,
        restHeadY,
      };

      if (cacheKey) {
        MODEL_CACHE.set(cacheKey, {
          vrm,
          sceneRoot,
          bones,
          isExternalModel,
          isBlankInternetBase,
          externalCtx,
          baseHeightScale,
          groundOffsetY,
          restRootYaw,
          restHipsY,
          restChestY,
          restHeadY,
        });
      }

      setIsExternalActive(isExternalModel);
      setIsBlankInternetActive(isBlankInternetBase);
      setLoadedScene(sceneRoot);
      onLoadingChange?.(false);
    };

    const handleFailure = (err: unknown) => {
      console.error('Failed to load model:', err);
      if (!active) return;
      if (effectiveOnlineId && effectiveOnlineId !== 'internet_male_base_cc0' && !customModelUrl) {
        useCharacterStore
          .getState()
          .setActiveOnlineModel('internet_male_base_cc0');
        useCharacterStore
          .getState()
          .setNotice('تم التبديل تلقائياً إلى المجسم القياسي الخفيف لضمان سرعة التحميل');
        return;
      }
      onLoadingChange?.(false);
      useCharacterStore
        .getState()
        .setNotice('تعذر تحميل المجسم من الإنترنت، تحقق من الاتصال أو استورد ملف GLB محلي');
    };

    if (effectiveOnlineId && !customModelUrl) {
      (async () => {
        try {
          let buffer = await getCachedModelBuffer(effectiveOnlineId);
          if (!buffer) {
            const preset = ONLINE_MODELS.find((m) => m.id === effectiveOnlineId) || ONLINE_MODELS[0];
            await downloadAndCacheModel({
              id: preset.id,
              name: preset.name,
              url: preset.url,
              format: preset.format,
              saveToDeviceStorage: false,
            });
            buffer = await getCachedModelBuffer(preset.id);
          }
          if (!active) return;
          if (!buffer) throw new Error('لم يتم العثور على بيانات النموذج');
          loader.parse(buffer, '', finalizeGltf, handleFailure);
        } catch (err) {
          handleFailure(err);
        }
      })();
    } else {
      loader.load(modelUrl, finalizeGltf, undefined, handleFailure);
    }

    return () => {
      active = false;
    };
  }, [modelUrl, customModelUrl, effectiveOnlineId, onLoadingChange]);

  const eyeTexture = useMemo(() => createAnimeEyeTexture(config.eyeColor), [config.eyeColor]);
  useEffect(() => {
    return () => {
      eyeTexture.dispose();
    };
  }, [eyeTexture]);

  // Cache blink morph target references once per loadedScene for zero-traversal useFrame
  useEffect(() => {
    const mh: Array<{ mesh: THREE.Mesh; idx: number }> = [];
    const builtIn: Array<{ mesh: THREE.Mesh; idx: number }> = [];
    if (loadedScene) {
      loadedScene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.morphTargetDictionary || !obj.morphTargetInfluences) {
          return;
        }
        const dict = obj.morphTargetDictionary;
        if ('blink_left' in dict) mh.push({ mesh: obj, idx: dict.blink_left });
        if ('blink_right' in dict) mh.push({ mesh: obj, idx: dict.blink_right });
        if (
          (obj.name === 'LeftEyeMesh' ||
            obj.name === 'RightEyeMesh' ||
            obj.name === 'LashesMesh' ||
            obj.name === 'EyesMesh') &&
          'eyeBlink' in dict
        ) {
          builtIn.push({ mesh: obj, idx: dict.eyeBlink });
        }
      });
    }
    mhBlinkTargetsRef.current = mh;
    builtInBlinkTargetsRef.current = builtIn;
  }, [loadedScene]);

  // Apply materials & lower-body mesh visibility (skin, eyes, brows, mouth, trousers, shorts, boots/shoes)
  useEffect(() => {
    if (!loadedScene) return;
    if (isExternalActive) {
      if (externalCtxRef.current) {
        applyExternalVrmMaterials(
          externalCtxRef.current,
          config,
          externalColorOverrides,
          useExternalOriginalOutfit,
          isBlankInternetActive,
          config.enabledParts,
        );
      }
      return;
    }

    const enabled = config.enabledParts;
    const isWhiteBlankClay =
      config.skinColor.toLowerCase() === '#ffffff' ||
      config.skinColor.toLowerCase() === '#f8fafc';

    const showTrousers =
      enabled.pants &&
      (config.pantsStyle === 'slim' ||
        config.pantsStyle === 'relaxed' ||
        config.pantsStyle === 'cargo');
    const showShorts =
      enabled.pants && (config.pantsStyle === 'shorts' || config.pantsStyle === 'skirt');

    applyHeadFeatureMask(loadedScene, enabled.nose, enabled.ears);

    loadedScene.traverse((obj) => {
      if (
        obj.name === 'LashesNode' ||
        obj.name === 'LashesMesh' ||
        obj.name === 'lashes' ||
        obj.name.toLowerCase().includes('lash')
      ) {
        obj.visible = false;
        return;
      }

      if (
        obj.name === 'LeftEyeMesh' ||
        obj.name === 'RightEyeMesh' ||
        obj.name === 'EyesMesh' ||
        obj.name === 'leftEye' ||
        obj.name === 'rightEye'
      ) {
        obj.visible = enabled.eyes;
      } else if (obj.name === 'BrowsMesh' || obj.name === 'brows') {
        obj.visible = enabled.brows;
      } else if (obj.name === 'MouthMesh' || obj.name === 'mouth') {
        obj.visible = enabled.mouth;
      } else if (obj.name === 'TrousersNode' || obj.name === 'TrousersMesh') {
        obj.visible = showTrousers;
      } else if (obj.name === 'ShortsNode' || obj.name === 'ShortsMesh') {
        obj.visible = showShorts;
      } else if (obj.name === 'TallBootsNode' || obj.name === 'TallBootsMesh') {
        obj.visible = enabled.shoes && config.shoesStyle === 'tall';
      } else if (obj.name === 'LowShoesNode' || obj.name === 'LowShoesMesh') {
        obj.visible = enabled.shoes && config.shoesStyle === 'low';
      }

      if (!(obj instanceof THREE.Mesh)) return;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshPhysicalMaterial)) {
          return;
        }
        if (mat.name === 'SkinMat') {
          mat.color.set(config.skinColor);
          mat.roughness = isWhiteBlankClay ? 0.64 : 0.54;
          mat.metalness = 0.02;
          mat.vertexColors = !isWhiteBlankClay && Boolean(obj.geometry.getAttribute('color'));
          mat.needsUpdate = true;
        } else if (mat.name === 'EyeMat') {
          mat.color.set('#ffffff');
          mat.map = eyeTexture;
          mat.transparent = true;
          mat.alphaTest = 0.16;
          mat.depthWrite = true;
          mat.roughness = 0.14;
          mat.needsUpdate = true;
        } else if (mat.name === 'BrowMat') {
          mat.color.set(config.hairColor).multiplyScalar(0.72);
        } else if (mat.name === 'LashMat') {
          mat.color.set(config.hairColor).lerp(new THREE.Color('#0c0912'), 0.78);
          mat.roughness = 0.45;
        } else if (mat.name === 'MouthMat') {
          mat.color.set('#a8595f');
          mat.roughness = 0.42;
        } else if (mat.name === 'OutfitMat') {
          mat.color.set(config.outfitColor);
          mat.roughness = 0.48;
        } else if (mat.name === 'AccentMat') {
          mat.color.set(config.outfitAccentColor);
          mat.metalness = 0.78;
          mat.roughness = 0.24;
        } else if (mat.name === 'TrousersMat') {
          mat.color.set(config.pantsColor);
          mat.roughness = 0.6;
          mat.metalness = 0.05;
          mat.vertexColors = Boolean(obj.geometry.getAttribute('color'));
          mat.needsUpdate = true;
        } else if (mat.name === 'BootsMat') {
          mat.color.set(config.shoesColor);
          mat.roughness = 0.42;
          mat.metalness = 0.16;
          mat.vertexColors = Boolean(obj.geometry.getAttribute('color'));
          mat.needsUpdate = true;
        }
      });
    });

    const wideVal =
      config.pantsStyle === 'relaxed' ? 0.95 : config.pantsStyle === 'cargo' ? 0.7 : 0.0;
    setMorphByName(loadedScene, 'TrousersMesh', 'pantsWide', wideVal);
  }, [
    loadedScene,
    config.enabledParts,
    config.skinColor,
    config.hairColor,
    config.hairSheen,
    config.eyeColor,
    config.outfitColor,
    config.outfitAccentColor,
    config.pantsColor,
    config.shoesColor,
    config.pantsStyle,
    config.shoesStyle,
    eyeTexture,
    isExternalActive,
    isBlankInternetActive,
    externalColorOverrides,
    useExternalOriginalOutfit,
  ]);

  // Apply ZERO-SHEAR proportion morphs (pure unit bone scale except uniform headSize + root height!)
  useEffect(() => {
    if (!loadedScene) return;
    const bones = bonesRef.current;
    const preset = BODY_PRESETS.find((p) => p.id === config.bodyPreset) ?? BODY_PRESETS[1];
    const meta = metaRef.current;

    // Uniform root height scale (100% shear-free in Unity / Godot / Blender / Three.js!)
    loadedScene.scale.setScalar(config.height * meta.baseHeightScale);
    loadedScene.position.y = meta.groundOffsetY * config.height;

    if (meta.isExternalModel) {
      if (externalCtxRef.current) {
        applyExternalVrmProportions(
          externalCtxRef.current,
          vrmRef.current,
          config,
          loadedScene,
          isBlankInternetActive,
        );
      }
      return;
    }

    // Keep all articulated skeleton bones strictly at unit (1,1,1) scale to guarantee ZERO bending shear!
    const unitScaleBones: (THREE.Object3D | undefined)[] = [
      bones.hips,
      bones.spine,
      bones.chest,
      bones.neck,
      bones.leftShoulder,
      bones.leftUpperArm,
      bones.leftLowerArm,
      bones.leftHand,
      bones.rightShoulder,
      bones.rightUpperArm,
      bones.rightLowerArm,
      bones.rightHand,
      bones.leftUpperLeg,
      bones.leftLowerLeg,
      bones.leftFoot,
      bones.rightUpperLeg,
      bones.rightLowerLeg,
      bones.rightFoot,
    ];
    for (const b of unitScaleBones) {
      if (b) b.scale.set(1, 1, 1);
    }

    if (bones.head) {
      bones.head.scale.setScalar(config.headSize);
      // Natural neck length adjust via subtle translation within overlap (never disconnects!)
      bones.head.position.y = 0.065 + (config.neckLength - 1) * 0.022;
    }

    // Body proportion morph targets across TorsoMesh, TrousersMesh, ShortsMesh, Boots
    const shoulderBroad = (config.shoulderWidth - 1) * 1.4;
    const chestFull = (config.chestScale - 1) * 1.4;
    const waistSlim = (config.waistWidth - 1) * 1.4;
    const hipsBroad = (config.hipsWidth - 1) * 1.4;
    const limbThick = (config.limbThickness - 1) * 1.4;
    const neckThick = (config.neckThickness - 1) * 1.4;
    const handScale = (config.handSize - 1) * 1.4;
    const footScale = (config.footSize - 1) * 1.4;

    setMorphByName(loadedScene, null, 'bodyWeight', config.weight);
    setMorphByName(loadedScene, null, 'bodyMuscle', preset.muscle);
    setMorphByName(loadedScene, null, 'shoulderBroad', shoulderBroad);
    setMorphByName(loadedScene, null, 'chestFull', chestFull);
    setMorphByName(loadedScene, null, 'waistSlim', waistSlim);
    setMorphByName(loadedScene, null, 'hipsBroad', hipsBroad);
    setMorphByName(loadedScene, null, 'limbThick', limbThick);
    setMorphByName(loadedScene, null, 'neckThick', neckThick);
    setMorphByName(loadedScene, null, 'handScale', handScale);
    setMorphByName(loadedScene, null, 'footScale', footScale);

    // Head & Facial Feature Morphs (shape, skull width/height, jaw width, nose size, sculpted ears)
    setMorphByName(loadedScene, 'HeadMesh', 'faceRound', config.faceShape === 'round' ? 1 : 0);
    setMorphByName(loadedScene, 'HeadMesh', 'faceSharp', config.faceShape === 'sharp' ? 1 : 0);
    setMorphByName(loadedScene, 'HeadMesh', 'faceOval', config.faceShape === 'oval' ? 1 : 0);
    setMorphByName(loadedScene, 'HeadMesh', 'faceHeart', config.faceShape === 'heart' ? 1 : 0);
    setMorphByName(loadedScene, 'HeadMesh', 'headWidth', (config.headWidth - 1) * 1.4);
    setMorphByName(loadedScene, 'HeadMesh', 'headHeight', (config.headHeight - 1) * 1.4);
    setMorphByName(loadedScene, 'HeadMesh', 'jawSharp', (1 - config.jawWidth) * 1.4);
    setMorphByName(
      loadedScene,
      'HeadMesh',
      'noseSize',
      config.enabledParts.nose ? (config.noseSize - 1) * 1.4 : 0,
    );
    setMorphByName(
      loadedScene,
      'HeadMesh',
      'earSize',
      config.enabledParts.ears ? (config.earSize - 1) * 1.4 : 0,
    );

    // Individual Left & Right Eye Sizing + Unified Size + Eye Spacing & Vertical Height + Lashes Sync
    const leftEyeDelta = (config.leftEyeSize - 1) * 1.45;
    const rightEyeDelta = (config.rightEyeSize - 1) * 1.45;
    const leftCombinedEye = THREE.MathUtils.clamp(config.eyeSize + leftEyeDelta, -0.45, 1.55);
    const rightCombinedEye = THREE.MathUtils.clamp(config.eyeSize + rightEyeDelta, -0.45, 1.55);

    setMorphByName(loadedScene, 'LeftEyeMesh', 'eyeSize', leftCombinedEye);
    setMorphByName(loadedScene, 'RightEyeMesh', 'eyeSize', rightCombinedEye);
    setMorphByName(loadedScene, 'EyesMesh', 'eyeSize', config.eyeSize);

    setMorphByName(loadedScene, 'LashesMesh', 'eyeSize', config.eyeSize);
    setMorphByName(loadedScene, 'LashesMesh', 'leftEyeScale', leftEyeDelta);
    setMorphByName(loadedScene, 'LashesMesh', 'rightEyeScale', rightEyeDelta);

    for (const mesh of ['LeftEyeMesh', 'RightEyeMesh', 'LashesMesh', 'BrowsMesh', 'EyesMesh']) {
      setMorphByName(loadedScene, mesh, 'eyeSpacing', config.eyeSpacing);
      setMorphByName(loadedScene, mesh, 'eyeHeight', config.eyeHeight);
    }

    // Expressions
    const happyVal = config.eyeExpression === 'happy' ? config.eyeExpressionIntensity : 0;
    const angryVal = config.eyeExpression === 'angry' ? config.eyeExpressionIntensity : 0;
    const sadVal = config.eyeExpression === 'sad' ? config.eyeExpressionIntensity : 0;
    const winkVal = config.eyeExpression === 'wink' ? config.eyeExpressionIntensity : 0;

    const vrm = vrmRef.current;
    if (vrm?.expressionManager) {
      vrm.expressionManager.setValue('happy', happyVal);
      vrm.expressionManager.setValue('angry', angryVal);
      vrm.expressionManager.setValue('sad', sadVal);
      vrm.expressionManager.setValue('blinkRight', winkVal);
      vrm.expressionManager.setValue(
        'aa',
        config.mouthExpression === 'open' ? config.mouthExpressionIntensity : 0,
      );
    }

    for (const mesh of ['LeftEyeMesh', 'RightEyeMesh', 'LashesMesh', 'EyesMesh']) {
      setMorphByName(loadedScene, mesh, 'eyeHappy', happyVal);
      setMorphByName(loadedScene, mesh, 'eyeAngry', angryVal);
      setMorphByName(loadedScene, mesh, 'eyeSad', sadVal);
    }
    setMorphByName(loadedScene, 'LeftEyeMesh', 'eyeBlink', 0);
    setMorphByName(loadedScene, 'RightEyeMesh', 'eyeBlink', winkVal);
    setMorphByName(loadedScene, 'EyesMesh', 'eyeBlink', winkVal);
    setMorphByName(loadedScene, 'LashesMesh', 'eyeBlink', 0);
    setMorphByName(loadedScene, 'LashesMesh', 'eyeBlinkLeft', 0);
    setMorphByName(loadedScene, 'LashesMesh', 'eyeBlinkRight', winkVal);

    setMorphByName(
      loadedScene,
      'MouthMesh',
      'mouthSmile',
      config.mouthExpression === 'smile' ? config.mouthExpressionIntensity : 0,
    );
    setMorphByName(
      loadedScene,
      'MouthMesh',
      'mouthOpen',
      config.mouthExpression === 'open' ? config.mouthExpressionIntensity : 0,
    );
    setMorphByName(
      loadedScene,
      'MouthMesh',
      'mouthFrown',
      config.mouthExpression === 'frown' ? config.mouthExpressionIntensity : 0,
    );
    setMorphByName(loadedScene, 'MouthMesh', 'mouthWidth', (config.mouthWidth - 1) * 1.4);

    setMorphByName(
      loadedScene,
      'BrowsMesh',
      'browHappy',
      config.browExpression === 'happy' ? config.browExpressionIntensity : 0,
    );
    setMorphByName(
      loadedScene,
      'BrowsMesh',
      'browAngry',
      config.browExpression === 'angry' ? config.browExpressionIntensity : 0,
    );
    setMorphByName(
      loadedScene,
      'BrowsMesh',
      'browSad',
      config.browExpression === 'sad' ? config.browExpressionIntensity : 0,
    );
    setMorphByName(
      loadedScene,
      'BrowsMesh',
      'browSurprised',
      config.browExpression === 'surprised' ? config.browExpressionIntensity : 0,
    );
  }, [loadedScene, config, isBlankInternetActive]);

  // Attach dense fitted Hair + Bangs to Head bone (supports both built-in KARINS and downloaded external VRMs)
  useEffect(() => {
    if (!loadedScene) return;
    const normHead = bonesRef.current.head || loadedScene;
    const extRawHead = externalCtxRef.current?.rawBones.head?.node;
    clearGroupChildren(normHead, 'CustomHairGroup');
    clearGroupChildren(extRawHead, 'CustomHairGroup');

    if (isExternalActive && externalCtxRef.current) {
      const ctx = externalCtxRef.current;
      syncExternalContextMetrics(ctx);
      applyExternalVrmHairVisibility(
        ctx,
        ctx.hasOriginalHair && useExternalOriginalHair,
        config.hairVolume,
        config.hairLength,
      );
      if (ctx.hasOriginalHair && useExternalOriginalHair) return;
      if (!ctx.hasOriginalHair && !config.enabledParts.hair) return;

      const hairGroup = buildHairGroup({
        styleId: config.hairStyle,
        bangsStyle: config.bangsStyle,
        hairColor: config.hairColor,
        hairLength: config.hairLength,
        bangsLength: config.bangsLength,
        hairVolume: config.hairVolume,
        hairSheen: config.hairSheen,
        hairMessiness: config.hairMessiness,
        showAhoge: config.showAhoge,
        showFlyaways: config.showFlyaways,
      });

      const hv = ctx.headAnchor.headScaleVec;
      const rawHeadSnap = ctx.rawBones.head;
      if (rawHeadSnap) {
        const mount = createBindAlignedBoneMount(
          rawHeadSnap,
          ctx.headAnchor.skullCenterWorld.clone().sub(rawHeadSnap.worldBindPos),
        );
        mount.name = 'CustomHairGroup';
        hairGroup.scale.copy(hv);
        hairGroup.position.set(0, -0.115 * hv.y, 0);
        mount.add(hairGroup);
        rawHeadSnap.node.add(mount);
      } else {
        hairGroup.scale.copy(hv);
        hairGroup.position.set(0, -0.115 * hv.y, 0);
        normHead.add(hairGroup);
      }
      return;
    }

    if (!isExternalActive && !config.enabledParts.hair) {
      return;
    }

    const hairGroup = buildHairGroup({
      styleId: config.hairStyle,
      bangsStyle: config.bangsStyle,
      hairColor: config.hairColor,
      hairLength: config.hairLength,
      bangsLength: config.bangsLength,
      hairVolume: config.hairVolume,
      hairSheen: config.hairSheen,
      hairMessiness: config.hairMessiness,
      showAhoge: config.showAhoge,
      showFlyaways: config.showFlyaways,
    });
    const sx = 1 + (config.headWidth - 1) * 0.308;
    const sy = 1 + (config.headHeight - 1) * 0.308;
    hairGroup.scale.set(sx, sy, 1);
    hairGroup.position.set(0, 0.115 * (1 - sy), 0);
    normHead.add(hairGroup);
  }, [
    loadedScene,
    isExternalActive,
    useExternalOriginalHair,
    config.enabledParts.hair,
    config.hairStyle,
    config.bangsStyle,
    config.hairColor,
    config.hairLength,
    config.bangsLength,
    config.hairVolume,
    config.hairSheen,
    config.hairMessiness,
    config.showAhoge,
    config.showFlyaways,
    config.headWidth,
    config.headHeight,
    config.faceShape,
    config.jawWidth,
    config.gender,
    config.weight,
    config.bodyPreset,
    config.height,
  ]);

  // Attach zero-clipping modular Outfit, Sleeves, Harness, Cargo pockets & Skirt
  useEffect(() => {
    if (!loadedScene) return;
    const bones = bonesRef.current;
    const preset = BODY_PRESETS.find((p) => p.id === config.bodyPreset) ?? BODY_PRESETS[1];

    const spine = bones.spine || loadedScene;
    const chest = bones.chest || spine;
    const hips = bones.hips || loadedScene;
    const lArm = bones.leftUpperArm;
    const rArm = bones.rightUpperArm;
    const lForearm = bones.leftLowerArm;
    const rForearm = bones.rightLowerArm;
    const lThigh = bones.leftUpperLeg;
    const rThigh = bones.rightUpperLeg;

    clearGroupChildren(spine, 'CustomOutfitSpine');
    clearGroupChildren(chest, 'CustomOutfitChest');
    clearGroupChildren(hips, 'CustomOutfitHips');
    clearGroupChildren(lArm, 'CustomOutfitLArm');
    clearGroupChildren(rArm, 'CustomOutfitRArm');
    clearGroupChildren(lForearm, 'CustomOutfitLForearm');
    clearGroupChildren(rForearm, 'CustomOutfitRForearm');
    clearGroupChildren(lThigh, 'CustomOutfitLThigh');
    clearGroupChildren(rThigh, 'CustomOutfitRThigh');

    const extRb = externalCtxRef.current?.rawBones;
    if (extRb) {
      for (const boneKey of Object.keys(extRb) as VRMHumanBoneName[]) {
        const node = extRb[boneKey]?.node;
        if (!node) continue;
        for (const tag of [
          'CustomOutfitSpine',
          'CustomOutfitChest',
          'CustomOutfitHips',
          'CustomOutfitLArm',
          'CustomOutfitRArm',
          'CustomOutfitLForearm',
          'CustomOutfitRForearm',
          'CustomOutfitLThigh',
          'CustomOutfitRThigh',
          'CustomOutfitExtLeg',
          'CustomOutfitExtPelvis',
        ]) {
          clearGroupChildren(node, tag);
        }
      }
    }

    windTargetsRef.current = { hips: null, chest: null };

    if (isExternalActive) {
      const ctx = externalCtxRef.current;
      if (!ctx) return;
      if (ctx.hasOriginalOutfit && useExternalOriginalOutfit) return;
      if (
        !ctx.hasOriginalOutfit &&
        !config.enabledParts.outfit &&
        !config.enabledParts.pants &&
        !config.enabledParts.shoes
      ) {
        return;
      }
      syncExternalContextMetrics(ctx);
      const m = ctx.bodyMetrics;
      const rb = ctx.rawBones;

      const outfit = buildOutfitGroups({
        outfitId: config.outfitId,
        outfitColor: config.outfitColor,
        accentColor: config.outfitAccentColor,
        pantsColor: config.pantsColor,
        pantsStyle: config.pantsStyle,
        sleeveStyle: config.sleeveStyle,
        showHarness: config.showHarness,
        gender: config.gender,
        includeTop: ctx.hasOriginalOutfit ? true : config.enabledParts.outfit,
        includePants: ctx.hasOriginalOutfit ? true : config.enabledParts.pants,
        fit: {
          weight: config.weight,
          muscle: preset.muscle,
          shoulderWidth: 1 + (config.shoulderWidth - 1) * 0.35,
          chestScale: 1,
          waistWidth: 1,
          hipsWidth: 1,
          limbThickness: 1,
          externalMetrics: {
            torsoSlices: m.torsoSlices,
            shoulderSlices: m.shoulderSlices,
            hipsPos: m.hipsPos,
            spinePos: m.spinePos,
            chestPos: m.chestPos,
            neckPos: m.neckPos,
            leftShoulderPos: m.morphedBonePos.leftUpperArm ?? rb.leftUpperArm?.worldBindPos,
            rightShoulderPos: m.morphedBonePos.rightUpperArm ?? rb.rightUpperArm?.worldBindPos,
            limbs: m.limbs,
          },
        },
      });

      const lower = buildExternalLowerGarments({
        pantsStyle: config.pantsStyle,
        pantsColor: config.pantsColor,
        shoesStyle: config.shoesStyle,
        shoesColor: config.shoesColor,
        accentColor: config.outfitAccentColor,
        bodyMetrics: m,
        includePants: ctx.hasOriginalOutfit ? true : config.enabledParts.pants,
        includeShoes: ctx.hasOriginalOutfit ? true : config.enabledParts.shoes,
      });

      if (rb.spine) {
        const worldOff = m.spinePos.clone().sub(rb.spine.worldBindPos);
        const mount = createBindAlignedBoneMount(rb.spine, worldOff);
        mount.name = 'CustomOutfitSpine';
        mount.add(outfit.spine);
        rb.spine.node.add(mount);
      }

      const chestSnap = rb.chest || rb.spine;
      if (chestSnap) {
        const worldOff = m.chestPos.clone().sub(chestSnap.worldBindPos);
        const mount = createBindAlignedBoneMount(chestSnap, worldOff);
        mount.name = 'CustomOutfitChest';
        mount.add(outfit.chest);
        chestSnap.node.add(mount);
      }

      if (rb.hips) {
        const worldOff = m.hipsPos.clone().sub(rb.hips.worldBindPos);
        const mount = createBindAlignedBoneMount(rb.hips, worldOff);
        mount.name = 'CustomOutfitHips';
        mount.add(outfit.hips);
        mount.add(lower.hipsPelvisPants);
        rb.hips.node.add(mount);
      }

      const attachAlignedSegment = (
        startSnap: typeof rb.leftUpperArm,
        startMorphedPos: THREE.Vector3 | undefined,
        endMorphedPos: THREE.Vector3 | undefined,
        fallbackDir: THREE.Vector3,
        tag: string,
        children: THREE.Object3D[],
      ) => {
        if (!startSnap) return;
        const startPos = startMorphedPos ?? startSnap.worldBindPos;
        const worldOff = startPos.clone().sub(startSnap.worldBindPos);
        const mount = createBindAlignedBoneMount(startSnap, worldOff);
        mount.name = tag;
        const dirWorld = endMorphedPos
          ? endMorphedPos.clone().sub(startPos)
          : fallbackDir.clone();
        if (dirWorld.lengthSq() < 1e-6) {
          dirWorld.copy(fallbackDir);
        }
        dirWorld.normalize();
        const pivot = new THREE.Group();
        pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirWorld);
        for (const child of children) {
          pivot.add(child);
        }
        mount.add(pivot);
        startSnap.node.add(mount);
      };

      const mb = m.morphedBonePos;
      attachAlignedSegment(
        rb.leftUpperArm,
        mb.leftUpperArm,
        mb.leftLowerArm ?? rb.leftLowerArm?.worldBindPos,
        new THREE.Vector3(1, -0.35, 0),
        'CustomOutfitLArm',
        [outfit.leftArm],
      );
      attachAlignedSegment(
        rb.leftLowerArm,
        mb.leftLowerArm,
        mb.leftHand ?? rb.leftHand?.worldBindPos,
        new THREE.Vector3(1, -0.35, 0),
        'CustomOutfitLForearm',
        [outfit.leftForearm],
      );
      attachAlignedSegment(
        rb.rightUpperArm,
        mb.rightUpperArm,
        mb.rightLowerArm ?? rb.rightLowerArm?.worldBindPos,
        new THREE.Vector3(-1, -0.35, 0),
        'CustomOutfitRArm',
        [outfit.rightArm],
      );
      attachAlignedSegment(
        rb.rightLowerArm,
        mb.rightLowerArm,
        mb.rightHand ?? rb.rightHand?.worldBindPos,
        new THREE.Vector3(-1, -0.35, 0),
        'CustomOutfitRForearm',
        [outfit.rightForearm],
      );

      attachAlignedSegment(
        rb.leftUpperLeg,
        mb.leftUpperLeg,
        mb.leftLowerLeg ?? rb.leftLowerLeg?.worldBindPos,
        new THREE.Vector3(0, -1, 0),
        'CustomOutfitLThigh',
        [outfit.leftThigh, lower.leftThighPants],
      );
      attachAlignedSegment(
        rb.rightUpperLeg,
        mb.rightUpperLeg,
        mb.rightLowerLeg ?? rb.rightLowerLeg?.worldBindPos,
        new THREE.Vector3(0, -1, 0),
        'CustomOutfitRThigh',
        [outfit.rightThigh, lower.rightThighPants],
      );
      attachAlignedSegment(
        rb.leftLowerLeg,
        mb.leftLowerLeg,
        mb.leftFoot ?? rb.leftFoot?.worldBindPos,
        new THREE.Vector3(0, -1, 0),
        'CustomOutfitExtLeg',
        [lower.leftShinPants],
      );
      attachAlignedSegment(
        rb.rightLowerLeg,
        mb.rightLowerLeg,
        mb.rightFoot ?? rb.rightFoot?.worldBindPos,
        new THREE.Vector3(0, -1, 0),
        'CustomOutfitExtLeg',
        [lower.rightShinPants],
      );

      if (rb.leftFoot) {
        const lFootOff = mb.leftFoot ? mb.leftFoot.clone().sub(rb.leftFoot.worldBindPos) : undefined;
        const mount = createBindAlignedBoneMount(rb.leftFoot, lFootOff);
        mount.name = 'CustomOutfitExtLeg';
        mount.add(lower.leftFootBoot);
        rb.leftFoot.node.add(mount);
      }
      if (rb.rightFoot) {
        const rFootOff = mb.rightFoot ? mb.rightFoot.clone().sub(rb.rightFoot.worldBindPos) : undefined;
        const mount = createBindAlignedBoneMount(rb.rightFoot, rFootOff);
        mount.name = 'CustomOutfitExtLeg';
        mount.add(lower.rightFootBoot);
        rb.rightFoot.node.add(mount);
      }
      windTargetsRef.current = { hips: outfit.hips, chest: outfit.chest };
      return;
    }

    if (!config.enabledParts.outfit && !config.enabledParts.pants) {
      return;
    }

    const outfit = buildOutfitGroups({
      outfitId: config.outfitId,
      outfitColor: config.outfitColor,
      accentColor: config.outfitAccentColor,
      pantsColor: config.pantsColor,
      pantsStyle: config.pantsStyle,
      sleeveStyle: config.sleeveStyle,
      showHarness: config.showHarness,
      gender: config.gender,
      includeTop: config.enabledParts.outfit,
      includePants: config.enabledParts.pants,
      fit: {
        weight: config.weight,
        muscle: preset.muscle,
        shoulderWidth: config.shoulderWidth,
        chestScale: config.chestScale,
        waistWidth: config.waistWidth,
        hipsWidth: config.hipsWidth,
        limbThickness: config.limbThickness,
      },
    });
    spine.add(outfit.spine);
    chest.add(outfit.chest);
    hips.add(outfit.hips);
    if (lArm) lArm.add(outfit.leftArm);
    if (rArm) rArm.add(outfit.rightArm);
    if (lForearm) lForearm.add(outfit.leftForearm);
    if (rForearm) rForearm.add(outfit.rightForearm);
    if (lThigh) lThigh.add(outfit.leftThigh);
    if (rThigh) rThigh.add(outfit.rightThigh);
    windTargetsRef.current = { hips: outfit.hips, chest: outfit.chest };
  }, [
    loadedScene,
    isExternalActive,
    useExternalOriginalOutfit,
    config.enabledParts.outfit,
    config.enabledParts.pants,
    config.enabledParts.shoes,
    config.outfitId,
    config.outfitColor,
    config.outfitAccentColor,
    config.pantsColor,
    config.pantsStyle,
    config.shoesStyle,
    config.shoesColor,
    config.sleeveStyle,
    config.showHarness,
    config.gender,
    config.bodyPreset,
    config.weight,
    config.shoulderWidth,
    config.chestScale,
    config.waistWidth,
    config.hipsWidth,
    config.limbThickness,
    config.height,
  ]);

  // Attach Accessories (glasses, hat, headphones, scarf) on both built-in & external VRMs
  useEffect(() => {
    if (!loadedScene) return;
    const bones = bonesRef.current;
    const normHead = bones.head || loadedScene;
    const normChest = bones.chest || bones.spine || loadedScene;
    const extRawHead = externalCtxRef.current?.rawBones.head?.node;
    const extRawNeck =
      externalCtxRef.current?.rawBones.neck?.node ||
      externalCtxRef.current?.rawBones.chest?.node;

    clearGroupChildren(normHead, 'CustomHeadAccessories');
    clearGroupChildren(normChest, 'CustomNeckAccessories');
    clearGroupChildren(extRawHead, 'CustomHeadAccessories');
    clearGroupChildren(extRawNeck, 'CustomNeckAccessories');

    const extCtx = externalCtxRef.current;
    if (isExternalActive && extCtx) {
      syncExternalContextMetrics(extCtx);
    }
    const extNeckYRel =
      isExternalActive && extCtx
        ? extCtx.rawBones.neck
          ? 0.004
          : extCtx.bodyMetrics.neckPos.y - extCtx.bodyMetrics.chestPos.y
        : 0.168;

    const { headAccessories, neckAccessories } = buildAccessoryGroups(
      config.accessories,
      config.outfitAccentColor,
      extNeckYRel,
    );

    if (isExternalActive && extCtx) {
      const hv = extCtx.headAnchor.headScaleVec;
      const rawHeadSnap = extCtx.rawBones.head;

      if (rawHeadSnap) {
        const headMount = createBindAlignedBoneMount(
          rawHeadSnap,
          extCtx.headAnchor.skullCenterWorld.clone().sub(rawHeadSnap.worldBindPos),
        );
        headMount.name = 'CustomHeadAccessories';
        headAccessories.scale.copy(hv);
        headAccessories.position.set(0, -0.115 * hv.y, 0);
        headMount.add(headAccessories);
        rawHeadSnap.node.add(headMount);
      } else {
        headAccessories.scale.copy(hv);
        headAccessories.position.set(0, -0.115 * hv.y, 0);
        normHead.add(headAccessories);
      }

      const rawNeckSnap = extCtx.rawBones.neck || extCtx.rawBones.chest;
      if (rawNeckSnap) {
        const worldOff = extCtx.rawBones.neck
          ? extCtx.bodyMetrics.neckPos.clone().sub(rawNeckSnap.worldBindPos)
          : extCtx.bodyMetrics.chestPos.clone().sub(rawNeckSnap.worldBindPos);
        const neckMount = createBindAlignedBoneMount(rawNeckSnap, worldOff);
        neckMount.name = 'CustomNeckAccessories';
        neckMount.add(neckAccessories);
        rawNeckSnap.node.add(neckMount);
      }
      return;
    }

    const sx = 1 + (config.headWidth - 1) * 0.308;
    const sy = 1 + (config.headHeight - 1) * 0.308;
    headAccessories.scale.set(sx, sy, 1);
    headAccessories.position.set(0, 0.115 * (1 - sy), 0);

    const nThick = 1 + (config.neckThickness - 1) * 0.25;
    neckAccessories.scale.set(nThick, 1, nThick);

    normHead.add(headAccessories);
    normChest.add(neckAccessories);
  }, [
    loadedScene,
    isExternalActive,
    config.accessories,
    config.outfitAccentColor,
    config.headWidth,
    config.headHeight,
    config.neckThickness,
    config.gender,
    config.weight,
    config.bodyPreset,
    config.height,
  ]);

  // Full 29-DOF smooth real-time bone articulation, breathing, wave motion, and blinking
  useFrame((state, delta) => {
    if (isExportingRef.current || !loadedScene) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const bones = bonesRef.current;
    const meta = metaRef.current;

    // Dynamic wind and fabric motion simulation using cached refs (zero scene traversal)
    const windSpeed = 2.8;
    const windFlutter = Math.sin(t * windSpeed) * 0.022 + Math.cos(t * 1.5) * 0.012;
    const windGust = Math.sin(t * 0.85) * 0.028;

    const hipsWindTarget = windTargetsRef.current.hips;
    if (hipsWindTarget) {
      hipsWindTarget.rotation.x = THREE.MathUtils.damp(hipsWindTarget.rotation.x, windGust * 0.45, 7, dt);
      hipsWindTarget.rotation.z = THREE.MathUtils.damp(hipsWindTarget.rotation.z, windFlutter * 0.4, 7, dt);
    }
    const chestWindTarget = windTargetsRef.current.chest;
    if (chestWindTarget) {
      chestWindTarget.rotation.z = THREE.MathUtils.damp(chestWindTarget.rotation.z, windFlutter * 0.25, 7, dt);
    }

    const j = activePage === 'play' ? DEFAULT_JOINTS : config.joints;
    const sway = Math.sin(t * 1.4) * 0.012;
    const waveOsc = activePage !== 'play' && config.pose === 'wave' ? Math.sin(t * 5.0) * 0.16 : 0;

    let motionHipsY = 0;
    let motionSpinePitch = 0;
    let motionSpineYaw = 0;
    let motionLUpperLegX = 0;
    let motionRUpperLegX = 0;
    let motionLLowerLegX = 0;
    let motionRLowerLegX = 0;
    let motionLUpperArmX = 0;
    let motionRUpperArmX = 0;
    let motionLLowerArmX = 0;
    let motionRLowerArmX = 0;

    if (activePage === 'play') {
      const sx = playInput.moveStick.x;
      const sy = playInput.moveStick.y;
      const stickMag = Math.min(1, Math.hypot(sx, sy));
      const isMoving = stickMag > 0.08;
      const isSprinting = playInput.sprintEnabled || playInput.shiftSprintHeld;
      const maxSpeed = isSprinting ? 8.8 : 4.0;
      const targetSpeed = isMoving ? maxSpeed * stickMag : 0;
      playInput.currentSpeed = THREE.MathUtils.damp(playInput.currentSpeed, targetSpeed, 18, dt);
      playInput.isSprintingNow = isMoving && isSprinting;

      if (isMoving) {
        const camYaw = playInput.cameraYaw;
        const fx = -Math.sin(camYaw);
        const fz = -Math.cos(camYaw);
        const rx = Math.cos(camYaw);
        const rz = -Math.sin(camYaw);
        const worldX = rx * sx + fx * sy;
        const worldZ = rz * sx + fz * sy;
        const len = Math.hypot(worldX, worldZ) || 1;
        const dirX = worldX / len;
        const dirZ = worldZ / len;

        playInput.characterPos.x = THREE.MathUtils.clamp(
          playInput.characterPos.x + dirX * playInput.currentSpeed * dt,
          -22.5,
          22.5,
        );
        playInput.characterPos.z = THREE.MathUtils.clamp(
          playInput.characterPos.z + dirZ * playInput.currentSpeed * dt,
          -22.5,
          22.5,
        );

        const targetYaw = Math.atan2(dirX, dirZ);
        let diff = targetYaw - playInput.characterYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playInput.characterYaw += diff * Math.min(1, 16 * dt);
      }

      if (playInput.jumpQueued && playInput.isGrounded) {
        playInput.velocityY = 7.6;
        playInput.isGrounded = false;
      }
      playInput.jumpQueued = false;

      if (!playInput.isGrounded || playInput.characterPos.y > 0) {
        playInput.velocityY -= 20.0 * dt;
        playInput.characterPos.y += playInput.velocityY * dt;
        if (playInput.characterPos.y <= 0) {
          playInput.characterPos.y = 0;
          playInput.velocityY = 0;
          playInput.isGrounded = true;
        }
      }

      if (exportRootRef.current) {
        exportRootRef.current.position.set(
          playInput.characterPos.x,
          playInput.characterPos.y,
          playInput.characterPos.z,
        );
      }
      loadedScene.rotation.y = playInput.characterYaw;

      if (!playInput.isGrounded) {
        // Airborne jump pose
        motionHipsY = 0.034;
        motionSpinePitch = 0.1;
        motionLUpperLegX = 0.46;
        motionRUpperLegX = -0.24;
        motionLLowerLegX = 0.96;
        motionRLowerLegX = 0.58;
        motionLUpperArmX = -0.9;
        motionRUpperArmX = -0.78;
        motionLLowerArmX = -0.45;
        motionRLowerArmX = -0.45;
      } else if (playInput.currentSpeed > 4.6) {
        // High-speed crisp sprint animation
        const rt = t * 11.4;
        motionHipsY = Math.abs(Math.sin(rt)) * 0.046;
        motionSpinePitch = 0.26;
        motionSpineYaw = Math.sin(rt) * 0.11;
        motionLUpperLegX = Math.sin(rt) * 1.0;
        motionRUpperLegX = -Math.sin(rt) * 1.0;
        motionLLowerLegX = Math.max(0, -Math.sin(rt) * 1.38);
        motionRLowerLegX = Math.max(0, Math.sin(rt) * 1.38);
        motionLUpperArmX = -Math.sin(rt) * 0.95;
        motionRUpperArmX = Math.sin(rt) * 0.95;
        motionLLowerArmX = -1.18;
        motionRLowerArmX = -1.18;
      } else if (playInput.currentSpeed > 0.22) {
        // Responsive fast walk animation
        const wt = t * 6.4;
        motionHipsY = Math.sin(wt * 2) * 0.02;
        motionSpinePitch = 0.07;
        motionSpineYaw = Math.sin(wt) * 0.06;
        motionLUpperLegX = Math.sin(wt) * 0.56;
        motionRUpperLegX = -Math.sin(wt) * 0.56;
        motionLLowerLegX = Math.max(0, -Math.sin(wt) * 0.72);
        motionRLowerLegX = Math.max(0, Math.sin(wt) * 0.72);
        motionLUpperArmX = -Math.sin(wt) * 0.52;
        motionRUpperArmX = Math.sin(wt) * 0.52;
        motionLLowerArmX = -0.35;
        motionRLowerArmX = -0.35;
      }
    } else {
      if (exportRootRef.current) {
        exportRootRef.current.position.set(0, 0, 0);
      }

      if (isTestingMotion) {
        if (testMotion === 'walk') {
          const wt = t * 4.6;
          motionHipsY = Math.sin(wt * 2) * 0.018;
          motionSpineYaw = Math.sin(wt) * 0.06;
          motionLUpperLegX = Math.sin(wt) * 0.48;
          motionRUpperLegX = -Math.sin(wt) * 0.48;
          motionLLowerLegX = Math.max(0, -Math.sin(wt) * 0.65);
          motionRLowerLegX = Math.max(0, Math.sin(wt) * 0.65);
          motionLUpperArmX = -Math.sin(wt) * 0.45;
          motionRUpperArmX = Math.sin(wt) * 0.45;
          motionLLowerArmX = -0.3;
          motionRLowerArmX = -0.3;
        } else if (testMotion === 'run') {
          const rt = t * 7.8;
          motionHipsY = Math.abs(Math.sin(rt)) * 0.042;
          motionSpinePitch = 0.22;
          motionSpineYaw = Math.sin(rt) * 0.09;
          motionLUpperLegX = Math.sin(rt) * 0.95;
          motionRUpperLegX = -Math.sin(rt) * 0.95;
          motionLLowerLegX = Math.max(0, -Math.sin(rt) * 1.35);
          motionRLowerLegX = Math.max(0, Math.sin(rt) * 1.35);
          motionLUpperArmX = -Math.sin(rt) * 0.85;
          motionRUpperArmX = Math.sin(rt) * 0.85;
          motionLLowerArmX = -1.15;
          motionRLowerArmX = -1.15;
        } else if (testMotion === 'jump') {
          const jt = (t * 2.2) % (Math.PI * 2);
          const inAir = Math.sin(jt);
          if (inAir > 0) {
            motionHipsY = inAir * 0.28;
            motionLUpperLegX = 0.45;
            motionRUpperLegX = 0.45;
            motionLLowerLegX = 0.95;
            motionRLowerLegX = 0.95;
            motionLUpperArmX = -1.1;
            motionRUpperArmX = -1.1;
          } else {
            motionHipsY = inAir * 0.08;
            motionLLowerLegX = -inAir * 0.45;
            motionRLowerLegX = -inAir * 0.45;
          }
        } else if (testMotion === 'spin') {
          loadedScene.rotation.y = (t * 2.5) % (Math.PI * 2);
          motionLUpperArmX = -0.35;
          motionRUpperArmX = -0.35;
          motionHipsY = Math.sin(t * 5) * 0.01;
        } else if (testMotion === 'wave') {
          motionRUpperArmX = -1.6;
          motionLUpperArmX = 0.1;
          motionSpineYaw = Math.sin(t * 1.5) * 0.05;
        } else if (testMotion === 'dance') {
          const dt2 = t * 4.2;
          motionHipsY = Math.abs(Math.sin(dt2 * 2)) * 0.025;
          motionSpineYaw = Math.sin(dt2) * 0.18;
          motionLUpperArmX = Math.sin(dt2) * 0.65;
          motionRUpperArmX = -Math.cos(dt2) * 0.65;
          motionLLowerArmX = -0.7;
          motionRLowerArmX = -0.7;
          motionLUpperLegX = Math.sin(dt2) * 0.3;
          motionRUpperLegX = -Math.sin(dt2) * 0.3;
        }
      } else if (testMotion !== 'spin') {
        loadedScene.rotation.y = meta.restRootYaw;
      }
    }

    const dampAlpha = 1 - Math.exp(-(activePage === 'play' ? 15 : 10) * dt);
    const rb = externalCtxRef.current?.rawBones;

    if (meta.isExternalModel && !vrmRef.current && rb) {
      // Universal world-delta skeletal articulation for internet GLBs (MakeHuman MPFB2, Rigify, Mixamo)
      if (rb.hips) {
        const kneeDrop = Math.min(j.leftKneeBend, j.rightKneeBend) * 0.16;
        const spreadDrop = Math.max(j.leftLegSpread, j.rightLegSpread) * 0.05;
        const targetLift = -kneeDrop - spreadDrop + j.hipsLift + motionHipsY;
        _hipsPosOffset.set(0, targetLift, 0).applyQuaternion(rb.hips.parentWorldQuatInv);
        _hipsTargetPos.copy(rb.hips.restPosition).add(_hipsPosOffset);
        rb.hips.node.position.lerp(_hipsTargetPos, dampAlpha);
        _eulerTmp.set(j.hipsPitch, j.hipsYaw, 0, 'YXZ');
        _qTarget.setFromEuler(_eulerTmp);
        applyWorldDeltaBoneRotation(rb.hips, _qTarget, dampAlpha);
      }

      const spineBone = rb.chest || rb.spine;
      if (spineBone) {
        _eulerTmp.set(j.spinePitch + motionSpinePitch, j.spineYaw + motionSpineYaw, j.spineRoll, 'YXZ');
        _qTarget.setFromEuler(_eulerTmp);
        applyWorldDeltaBoneRotation(spineBone, _qTarget, dampAlpha);
      }

      if (rb.head) {
        _eulerTmp.set(
          j.headPitch + Math.sin(t * 1.4) * 0.011,
          j.headYaw + Math.sin(t * 0.7) * 0.014,
          j.headRoll,
          'YXZ',
        );
        _qTarget.setFromEuler(_eulerTmp);
        applyWorldDeltaBoneRotation(rb.head, _qTarget, dampAlpha);
      }

      // Arms relative to rest pose (A-pose at idle, smooth articulation during poses/walk/run/jump)
      const relLArmRaise = j.leftArmRaise - DEFAULT_JOINTS.leftArmRaise;
      const relLArmSpread = j.leftArmSpread - DEFAULT_JOINTS.leftArmSpread;
      const relRArmRaise = j.rightArmRaise - DEFAULT_JOINTS.rightArmRaise;
      const relRArmSpread = j.rightArmSpread - DEFAULT_JOINTS.rightArmSpread;

      if (rb.leftUpperArm) {
        const overheadSpread = Math.max(0, relLArmRaise - 1.0) * 0.35;
        _qSwing.setFromAxisAngle(_axisX, -relLArmRaise + motionLUpperArmX);
        _qDrop.setFromAxisAngle(_axisZ, relLArmSpread + overheadSpread + sway);
        _qTwist.setFromAxisAngle(_axisY, j.leftArmTwist);
        _qTarget.copy(_qSwing).multiply(_qDrop).multiply(_qTwist);
        applyWorldDeltaBoneRotation(rb.leftUpperArm, _qTarget, dampAlpha);
      }
      if (rb.leftLowerArm) {
        const relElbow = j.leftElbowBend - DEFAULT_JOINTS.leftElbowBend - motionLLowerArmX * 0.6;
        _qTarget.setFromAxisAngle(_axisX, -Math.max(0, relElbow));
        applyWorldDeltaBoneRotation(rb.leftLowerArm, _qTarget, dampAlpha);
      }
      if (rb.leftHand) {
        _qTarget.setFromAxisAngle(_axisZ, -j.leftWristPitch);
        applyWorldDeltaBoneRotation(rb.leftHand, _qTarget, dampAlpha);
      }

      if (rb.rightUpperArm) {
        const overheadSpread = Math.max(0, relRArmRaise - 1.0) * 0.35;
        _qSwing.setFromAxisAngle(_axisX, -relRArmRaise + motionRUpperArmX);
        _qDrop.setFromAxisAngle(_axisZ, -(relRArmSpread + overheadSpread + waveOsc + sway));
        _qTwist.setFromAxisAngle(_axisY, -j.rightArmTwist);
        _qTarget.copy(_qSwing).multiply(_qDrop).multiply(_qTwist);
        applyWorldDeltaBoneRotation(rb.rightUpperArm, _qTarget, dampAlpha);
      }
      if (rb.rightLowerArm) {
        const relElbow = j.rightElbowBend - DEFAULT_JOINTS.rightElbowBend - motionRLowerArmX * 0.6;
        _qTarget.setFromAxisAngle(_axisX, -Math.max(0, relElbow));
        applyWorldDeltaBoneRotation(rb.rightLowerArm, _qTarget, dampAlpha);
      }
      if (rb.rightHand) {
        _qTarget.setFromAxisAngle(_axisZ, j.rightWristPitch);
        applyWorldDeltaBoneRotation(rb.rightHand, _qTarget, dampAlpha);
      }

      // Legs
      if (rb.leftUpperLeg) {
        _eulerTmp.set(-j.leftLegRaise + motionLUpperLegX, j.leftLegTwist, j.leftLegSpread - DEFAULT_JOINTS.leftLegSpread, 'YXZ');
        _qTarget.setFromEuler(_eulerTmp);
        applyWorldDeltaBoneRotation(rb.leftUpperLeg, _qTarget, dampAlpha);
      }
      if (rb.leftLowerLeg) {
        _qTarget.setFromAxisAngle(_axisX, j.leftKneeBend + motionLLowerLegX);
        applyWorldDeltaBoneRotation(rb.leftLowerLeg, _qTarget, dampAlpha);
      }
      if (rb.leftFoot) {
        _qTarget.setFromAxisAngle(_axisX, (j.leftLegRaise - j.leftKneeBend) * 0.5 + j.leftFootPitch);
        applyWorldDeltaBoneRotation(rb.leftFoot, _qTarget, dampAlpha);
      }

      if (rb.rightUpperLeg) {
        _eulerTmp.set(-j.rightLegRaise + motionRUpperLegX, -j.rightLegTwist, -(j.rightLegSpread - DEFAULT_JOINTS.rightLegSpread), 'YXZ');
        _qTarget.setFromEuler(_eulerTmp);
        applyWorldDeltaBoneRotation(rb.rightUpperLeg, _qTarget, dampAlpha);
      }
      if (rb.rightLowerLeg) {
        _qTarget.setFromAxisAngle(_axisX, j.rightKneeBend + motionRLowerLegX);
        applyWorldDeltaBoneRotation(rb.rightLowerLeg, _qTarget, dampAlpha);
      }
      if (rb.rightFoot) {
        _qTarget.setFromAxisAngle(_axisX, (j.rightLegRaise - j.rightKneeBend) * 0.5 + j.rightFootPitch);
        applyWorldDeltaBoneRotation(rb.rightFoot, _qTarget, dampAlpha);
      }

      // Natural blinking on MakeHuman morph targets (cached refs, zero traversal)
      if (externalCtxRef.current?.hasMakeHumanMorphs && config.enabledParts.eyes && config.eyeExpression !== 'wink') {
        blinkTimerRef.current += dt;
        if (blinkTimerRef.current > 3.8) {
          blinkPhaseRef.current += dt * 11;
          const val = blinkPhaseRef.current >= Math.PI ? 0 : Math.max(0, Math.sin(blinkPhaseRef.current));
          if (blinkPhaseRef.current >= Math.PI) {
            blinkTimerRef.current = 0;
            blinkPhaseRef.current = 0;
          }
          const targets = mhBlinkTargetsRef.current;
          for (let i = 0; i < targets.length; i++) {
            const infl = targets[i].mesh.morphTargetInfluences;
            if (infl) infl[targets[i].idx] = val;
          }
        }
      }
      return;
    }

    if (bones.chest && !meta.isExternalModel) {
      bones.chest.position.y = meta.restChestY + Math.sin(t * 2.1) * 0.002;
    }

    if (bones.hips) {
      const kneeDrop = Math.min(j.leftKneeBend, j.rightKneeBend) * 0.16;
      const spreadDrop = Math.max(j.leftLegSpread, j.rightLegSpread) * 0.05;
      const targetHipsY = meta.restHipsY - kneeDrop - spreadDrop + j.hipsLift + motionHipsY;
      bones.hips.position.y = THREE.MathUtils.damp(bones.hips.position.y, targetHipsY, 8, dt);
      bones.hips.rotation.y = THREE.MathUtils.damp(bones.hips.rotation.y, j.hipsYaw, 8, dt);
      bones.hips.rotation.x = THREE.MathUtils.damp(bones.hips.rotation.x, j.hipsPitch, 8, dt);
    }

    if (bones.spine) {
      bones.spine.rotation.y = THREE.MathUtils.damp(bones.spine.rotation.y, j.spineYaw + motionSpineYaw, 8, dt);
      bones.spine.rotation.x = THREE.MathUtils.damp(bones.spine.rotation.x, j.spinePitch + motionSpinePitch, 8, dt);
      bones.spine.rotation.z = THREE.MathUtils.damp(bones.spine.rotation.z, j.spineRoll, 8, dt);
    }

    if (bones.head) {
      bones.head.rotation.y = THREE.MathUtils.damp(
        bones.head.rotation.y,
        j.headYaw + Math.sin(t * 0.7) * 0.014,
        8,
        dt,
      );
      bones.head.rotation.x = THREE.MathUtils.damp(
        bones.head.rotation.x,
        j.headPitch + Math.sin(t * 1.4) * 0.011,
        8,
        dt,
      );
      bones.head.rotation.z = THREE.MathUtils.damp(bones.head.rotation.z, j.headRoll, 8, dt);
    }

    if (meta.isExternalModel) {
      // Standard VRM T-pose normalized arms (horizontal ±X at rest -> drop ~1.28 rad into natural A-pose)
      if (bones.leftUpperArm) {
        const overheadSpread = Math.max(0, j.leftArmRaise - 1.1) * 0.35;
        const dropZ = -(1.28 - (j.leftArmSpread + overheadSpread + sway));
        _qDrop.setFromAxisAngle(_axisZ, dropZ);
        _qSwing.setFromAxisAngle(_axisX, -j.leftArmRaise + motionLUpperArmX);
        _qTwist.setFromAxisAngle(_axisX, j.leftArmTwist);
        _qTarget.copy(_qSwing).multiply(_qDrop).multiply(_qTwist);
        bones.leftUpperArm.quaternion.slerp(_qTarget, dampAlpha);
      }
      if (bones.leftLowerArm) {
        _eulerTmp.set(0, -(j.leftElbowBend - motionLLowerArmX), 0);
        _qTarget.setFromEuler(_eulerTmp);
        bones.leftLowerArm.quaternion.slerp(_qTarget, dampAlpha);
      }
      if (bones.leftHand) {
        bones.leftHand.rotation.z = THREE.MathUtils.damp(bones.leftHand.rotation.z, -j.leftWristPitch, 9, dt);
      }

      if (bones.rightUpperArm) {
        const overheadSpread = Math.max(0, j.rightArmRaise - 1.1) * 0.35;
        const dropZ = 1.28 - (j.rightArmSpread + overheadSpread + waveOsc + sway);
        _qDrop.setFromAxisAngle(_axisZ, dropZ);
        _qSwing.setFromAxisAngle(_axisX, -j.rightArmRaise + motionRUpperArmX);
        _qTwist.setFromAxisAngle(_axisX, -j.rightArmTwist);
        _qTarget.copy(_qSwing).multiply(_qDrop).multiply(_qTwist);
        bones.rightUpperArm.quaternion.slerp(_qTarget, dampAlpha);
      }
      if (bones.rightLowerArm) {
        _eulerTmp.set(0, j.rightElbowBend - motionRLowerArmX, 0);
        _qTarget.setFromEuler(_eulerTmp);
        bones.rightLowerArm.quaternion.slerp(_qTarget, dampAlpha);
      }
      if (bones.rightHand) {
        bones.rightHand.rotation.z = THREE.MathUtils.damp(bones.rightHand.rotation.z, j.rightWristPitch, 9, dt);
      }
    } else {
      // Built-in KARINS arms (rest pose already hangs downward along -Y)
      if (bones.leftUpperArm) {
        const overheadSpread = Math.max(0, j.leftArmRaise - 1.1) * 0.35;
        bones.leftUpperArm.rotation.x = THREE.MathUtils.damp(
          bones.leftUpperArm.rotation.x,
          -j.leftArmRaise + motionLUpperArmX,
          9,
          dt,
        );
        bones.leftUpperArm.rotation.z = THREE.MathUtils.damp(
          bones.leftUpperArm.rotation.z,
          j.leftArmSpread + overheadSpread + sway,
          9,
          dt,
        );
        bones.leftUpperArm.rotation.y = THREE.MathUtils.damp(
          bones.leftUpperArm.rotation.y,
          j.leftArmTwist,
          9,
          dt,
        );
      }
      if (bones.leftLowerArm) {
        bones.leftLowerArm.rotation.x = THREE.MathUtils.damp(
          bones.leftLowerArm.rotation.x,
          -j.leftElbowBend + motionLLowerArmX,
          9,
          dt,
        );
      }
      if (bones.leftHand) {
        bones.leftHand.rotation.x = THREE.MathUtils.damp(
          bones.leftHand.rotation.x,
          j.leftWristPitch,
          9,
          dt,
        );
      }

      if (bones.rightUpperArm) {
        const overheadSpread = Math.max(0, j.rightArmRaise - 1.1) * 0.35;
        bones.rightUpperArm.rotation.x = THREE.MathUtils.damp(
          bones.rightUpperArm.rotation.x,
          -j.rightArmRaise + motionRUpperArmX,
          9,
          dt,
        );
        bones.rightUpperArm.rotation.z = THREE.MathUtils.damp(
          bones.rightUpperArm.rotation.z,
          -(j.rightArmSpread + overheadSpread + waveOsc + sway),
          9,
          dt,
        );
        bones.rightUpperArm.rotation.y = THREE.MathUtils.damp(
          bones.rightUpperArm.rotation.y,
          -j.rightArmTwist,
          9,
          dt,
        );
      }
      if (bones.rightLowerArm) {
        bones.rightLowerArm.rotation.x = THREE.MathUtils.damp(
          bones.rightLowerArm.rotation.x,
          -j.rightElbowBend + motionRLowerArmX,
          9,
          dt,
        );
      }
      if (bones.rightHand) {
        bones.rightHand.rotation.x = THREE.MathUtils.damp(
          bones.rightHand.rotation.x,
          j.rightWristPitch,
          9,
          dt,
        );
      }
    }

    // Left Leg (5-DOF)
    if (bones.leftUpperLeg) {
      bones.leftUpperLeg.rotation.x = THREE.MathUtils.damp(
        bones.leftUpperLeg.rotation.x,
        -j.leftLegRaise + motionLUpperLegX,
        9,
        dt,
      );
      bones.leftUpperLeg.rotation.z = THREE.MathUtils.damp(
        bones.leftUpperLeg.rotation.z,
        j.leftLegSpread,
        9,
        dt,
      );
      bones.leftUpperLeg.rotation.y = THREE.MathUtils.damp(
        bones.leftUpperLeg.rotation.y,
        j.leftLegTwist,
        9,
        dt,
      );
    }
    if (bones.leftLowerLeg) {
      bones.leftLowerLeg.rotation.x = THREE.MathUtils.damp(
        bones.leftLowerLeg.rotation.x,
        j.leftKneeBend + motionLLowerLegX,
        9,
        dt,
      );
    }
    if (bones.leftFoot) {
      bones.leftFoot.rotation.x = THREE.MathUtils.damp(
        bones.leftFoot.rotation.x,
        (j.leftLegRaise - j.leftKneeBend) * 0.5 + j.leftFootPitch,
        9,
        dt,
      );
    }

    // Right Leg (5-DOF)
    if (bones.rightUpperLeg) {
      bones.rightUpperLeg.rotation.x = THREE.MathUtils.damp(
        bones.rightUpperLeg.rotation.x,
        -j.rightLegRaise + motionRUpperLegX,
        9,
        dt,
      );
      bones.rightUpperLeg.rotation.z = THREE.MathUtils.damp(
        bones.rightUpperLeg.rotation.z,
        -j.rightLegSpread,
        9,
        dt,
      );
      bones.rightUpperLeg.rotation.y = THREE.MathUtils.damp(
        bones.rightUpperLeg.rotation.y,
        -j.rightLegTwist,
        9,
        dt,
      );
    }
    if (bones.rightLowerLeg) {
      bones.rightLowerLeg.rotation.x = THREE.MathUtils.damp(
        bones.rightLowerLeg.rotation.x,
        j.rightKneeBend + motionRLowerLegX,
        9,
        dt,
      );
    }
    if (bones.rightFoot) {
      bones.rightFoot.rotation.x = THREE.MathUtils.damp(
        bones.rightFoot.rotation.x,
        (j.rightLegRaise - j.rightKneeBend) * 0.5 + j.rightFootPitch,
        9,
        dt,
      );
    }

    // Natural eye blinking (both built-in morphs and external VRM expressionManager)
    if (config.eyeExpression !== 'wink') {
      blinkTimerRef.current += dt;
      if (blinkTimerRef.current > 3.8) {
        blinkPhaseRef.current += dt * 11;
        const val = blinkPhaseRef.current >= Math.PI ? 0 : Math.max(0, Math.sin(blinkPhaseRef.current));
        if (blinkPhaseRef.current >= Math.PI) {
          blinkTimerRef.current = 0;
          blinkPhaseRef.current = 0;
        }
        if (meta.isExternalModel) {
          vrmRef.current?.expressionManager?.setValue('blink', val);
        } else {
          const targets = builtInBlinkTargetsRef.current;
          for (let i = 0; i < targets.length; i++) {
            const infl = targets[i].mesh.morphTargetInfluences;
            if (infl) infl[targets[i].idx] = val;
          }
        }
      }
    }

    if (vrmRef.current) {
      if (meta.isExternalModel) {
        try {
          vrmRef.current.update(dt);
        } catch (err) {
          console.warn('VRM expression update bypassed invalid bind:', err);
          sanitizeVrmExpressions(vrmRef.current);
        }
      } else {
        vrmRef.current.springBoneManager?.update(dt);
      }
    }
  });

  return (
    <group ref={exportRootRef} name="KARINS_ExportRoot" position={[0, 0, 0]}>
      {loadedScene && <primitive object={loadedScene} />}
    </group>
  );
};
