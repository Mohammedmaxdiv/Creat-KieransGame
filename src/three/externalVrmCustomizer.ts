import * as THREE from 'three';
import { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { BODY_PRESETS } from '../data/catalogs';
import {
  CharacterConfig,
  EnabledCharacterParts,
  ExternalColorOverrides,
  PantsStyleId,
  ShoesStyleId,
} from '../types/character';
import { getSharedFabricWrinklesBumpMap } from './proceduralTextures';

export type MaterialSlotCategory =
  | 'hair'
  | 'skin'
  | 'eyeIris'
  | 'eyeStatic'
  | 'eyelash'
  | 'brow'
  | 'mouthPart'
  | 'topOutfit'
  | 'bottomOutfit'
  | 'shoes'
  | 'accent';

interface MaterialSnapshot {
  category: MaterialSlotCategory;
  isIrisOnly: boolean;
  isCornea: boolean;
  baseTransparent: boolean;
  baseOpacity: number;
  baseColor: THREE.Color;
  baseShadeColor: THREE.Color | null;
  baseRoughness: number | null;
  baseMap: THREE.Texture | null;
  baseShadeMap: THREE.Texture | null;
  hasTextureMap: boolean;
  origPixels: { width: number; height: number; data: Uint8ClampedArray; avgLum: number } | null;
  recoloredKey: string | null;
  recoloredTex: THREE.CanvasTexture | null;
}

export interface RawBoneSnapshot {
  node: THREE.Object3D;
  restScale: THREE.Vector3;
  restPosition: THREE.Vector3;
  restLocalQuat: THREE.Quaternion;
  worldBindQuat: THREE.Quaternion;
  worldBindScale: THREE.Vector3;
  parentWorldQuat: THREE.Quaternion;
  parentWorldQuatInv: THREE.Quaternion;
  parentWorldScale: THREE.Vector3;
  worldBindPos: THREE.Vector3;
}

export interface ExternalVrmContext {
  materials: Map<THREE.Material, MaterialSnapshot>;
  separableHairObjects: THREE.Object3D[];
  hasOriginalHair: boolean;
  hasOriginalOutfit: boolean;
  hasMakeHumanMorphs: boolean;
  hasSeparateEyeMesh: boolean;
  rawBones: Partial<Record<VRMHumanBoneName, RawBoneSnapshot>>;
  headAnchor: {
    skullCenterWorld: THREE.Vector3;
    eyeCenterWorld: THREE.Vector3;
    headScaleFactor: number;
  };
  bodyMetrics: {
    torsoScale: number;
    shoulderScale: number;
    hipScale: number;
    armLenScale: number;
    thighLen: number;
    shinLen: number;
  };
}

const BONE_ALIASES: Partial<Record<VRMHumanBoneName, string[]>> = {
  hips: ['hips', 'pelvis', 'spine', 'mixamorig:Hips', 'mixamorigHips', 'Hips', 'Root'],
  spine: ['spine_02', 'spine.002', 'spine_01', 'spine.001', 'mixamorig:Spine1', 'mixamorig:Spine', 'mixamorigSpine', 'Spine', 'spine'],
  chest: ['chest', 'spine_03', 'spine.003', 'mixamorig:Spine2', 'mixamorigSpine2', 'Chest'],
  upperChest: ['upperChest', 'spine_03', 'spine.003', 'mixamorig:Spine2'],
  neck: ['neck', 'neck_01', 'spine.004', 'mixamorig:Neck', 'mixamorigNeck', 'Neck'],
  head: ['head', 'spine.005', 'mixamorig:Head', 'mixamorigHead', 'Head'],
  leftEye: ['leftEye', 'eye_l', 'mixamorig:LeftEye'],
  rightEye: ['rightEye', 'eye_r', 'mixamorig:RightEye'],
  leftShoulder: ['leftShoulder', 'clavicle_l', 'shoulder.L', 'mixamorig:LeftShoulder', 'mixamorigLeftShoulder'],
  leftUpperArm: ['leftUpperArm', 'upperarm_l', 'upper_arm.L', 'mixamorig:LeftArm', 'mixamorigLeftArm'],
  leftLowerArm: ['leftLowerArm', 'lowerarm_l', 'forearm.L', 'mixamorig:LeftForeArm', 'mixamorigLeftForeArm'],
  leftHand: ['leftHand', 'hand_l', 'hand.L', 'mixamorig:LeftHand', 'mixamorigLeftHand'],
  rightShoulder: ['rightShoulder', 'clavicle_r', 'shoulder.R', 'mixamorig:RightShoulder', 'mixamorigRightShoulder'],
  rightUpperArm: ['rightUpperArm', 'upperarm_r', 'upper_arm.R', 'mixamorig:RightArm', 'mixamorigRightArm'],
  rightLowerArm: ['rightLowerArm', 'lowerarm_r', 'forearm.R', 'mixamorig:RightForeArm', 'mixamorigRightForeArm'],
  rightHand: ['rightHand', 'hand_r', 'hand.R', 'mixamorig:RightHand', 'mixamorigRightHand'],
  leftUpperLeg: ['leftUpperLeg', 'thigh_l', 'thigh.L', 'mixamorig:LeftUpLeg', 'mixamorigLeftUpLeg'],
  leftLowerLeg: ['leftLowerLeg', 'calf_l', 'shin.L', 'mixamorig:LeftLeg', 'mixamorigLeftLeg'],
  leftFoot: ['leftFoot', 'foot_l', 'foot.L', 'mixamorig:LeftFoot', 'mixamorigLeftFoot'],
  rightUpperLeg: ['rightUpperLeg', 'thigh_r', 'thigh.R', 'mixamorig:RightUpLeg', 'mixamorigRightUpLeg'],
  rightLowerLeg: ['rightLowerLeg', 'calf_r', 'shin.R', 'mixamorig:RightLeg', 'mixamorigRightLeg'],
  rightFoot: ['rightFoot', 'foot_r', 'foot.R', 'mixamorig:RightFoot', 'mixamorigRightFoot'],
};

export function resolveHumanoidOrExternalBone(
  root: THREE.Object3D,
  vrm: VRM | null,
  name: VRMHumanBoneName,
  preferNormalized = false,
): THREE.Object3D | null {
  if (vrm?.humanoid) {
    const vrmBone = preferNormalized
      ? vrm.humanoid.getNormalizedBoneNode(name) || vrm.humanoid.getRawBoneNode(name)
      : vrm.humanoid.getRawBoneNode(name) || vrm.humanoid.getNormalizedBoneNode(name);
    if (vrmBone) return vrmBone;
  }

  const exact = root.getObjectByName(name);
  if (exact) return exact;

  const aliases = BONE_ALIASES[name] || [];
  for (const alias of aliases) {
    const found = root.getObjectByName(alias);
    if (found) return found;
  }
  return null;
}

const _qWorldDeltaInvTmp = new THREE.Quaternion();
const _qTargetLocalTmp = new THREE.Quaternion();

/**
 * Applies a world-space delta rotation cleanly onto a bone whose local rest pose
 * may be rotated (Blender Z-up, MakeHuman MPFB2, Rigify, Mixamo, etc.).
 */
export function applyWorldDeltaBoneRotation(
  snap: RawBoneSnapshot,
  qWorldDelta: THREE.Quaternion,
  dampAlpha: number,
) {
  _qWorldDeltaInvTmp.copy(snap.parentWorldQuatInv).multiply(qWorldDelta).multiply(snap.parentWorldQuat);
  _qTargetLocalTmp.copy(_qWorldDeltaInvTmp).multiply(snap.restLocalQuat);
  snap.node.quaternion.slerp(_qTargetLocalTmp, dampAlpha);
}

function classifyMaterial(matName: string, meshName: string): MaterialSlotCategory {
  const name = `${matName} ${meshName}`.toLowerCase();

  if (/eyelash|lash|eyeline|mastuge/i.test(name)) {
    return 'eyelash';
  }
  if (/eyebrow|brow|mayu/i.test(name)) {
    return 'brow';
  }
  if (/cornea|eye_?white|eyewhite|sclera|highlight|^eye$/i.test(matName.trim().toLowerCase()) ||
      /eye_?white|eyewhite|sclera|cornea/i.test(name)) {
    return 'eyeStatic';
  }
  if (/iris|pupil|hitomi/i.test(name) || (/eye/i.test(name) && !/eyeline|eyebrow|eyelash/i.test(name))) {
    return 'eyeIris';
  }
  if (/teeth|tongue/i.test(name)) {
    return 'mouthPart';
  }
  if (/beta_joints/i.test(name)) {
    return 'accent';
  }
  if (/hair_wear|ribbon|tie|bow|collar|belt|metal|plastic|backpack|glass|logo|other/i.test(name)) {
    return 'accent';
  }
  if (/hair|bang|ahoge|flonthair|hair_tail|kami/i.test(name)) {
    return 'hair';
  }
  if (/shoe|boot|sandal|heel|sole/i.test(name)) {
    return 'shoes';
  }
  if (/bottom|skirt|pant|trouser|short|sock|stocking|tight|body_wear|cloth1|cloth2/i.test(name)) {
    return 'bottomOutfit';
  }
  if (/top|shirt|jacket|coat|dress|uniform|sailor|vest|blouse|sweater|huku|wear|cloth/i.test(name)) {
    return 'topOutfit';
  }
  if (/skin|face|body|head|neck|hada|flesh|mouth|highlimbs|base/i.test(name) || matName.trim() === '') {
    return 'skin';
  }
  return 'accent';
}

function isSeparableHairMesh(obj: THREE.Object3D): boolean {
  const n = obj.name.toLowerCase();
  return (
    n === 'hair' ||
    n === 'hair_tail' ||
    n.startsWith('hair') ||
    n.includes('flonthair')
  );
}

function isHairClassifiedChild(obj: THREE.Mesh): boolean {
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  return mats.some((m) => m && classifyMaterial(m.name || '', obj.name || '') === 'hair');
}

export function captureExternalVrmContext(
  sceneRoot: THREE.Object3D,
  vrm: VRM | null,
): ExternalVrmContext {
  const materials = new Map<THREE.Material, MaterialSnapshot>();
  const hairObjSet = new Set<THREE.Object3D>();
  let hasOriginalOutfit = false;
  let hasMakeHumanMorphs = false;

  sceneRoot.updateMatrixWorld(true);

  sceneRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Group) {
      if (isSeparableHairMesh(obj) && obj !== sceneRoot) {
        hairObjSet.add(obj);
      }
    }
    if (!(obj instanceof THREE.Mesh)) return;

    if (obj.morphTargetDictionary && 'gender_male' in obj.morphTargetDictionary) {
      hasMakeHumanMorphs = true;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let meshHasHairMat = false;
    for (const mat of mats) {
      if (!mat) continue;
      const category = classifyMaterial(mat.name || '', obj.name || '');
      if (category === 'hair') {
        meshHasHairMat = true;
      }
      if (category === 'topOutfit' || category === 'bottomOutfit' || category === 'shoes') {
        hasOriginalOutfit = true;
      }
      if (materials.has(mat)) continue;
      const anyMat = mat as THREE.Material & {
        color?: THREE.Color;
        shadeColorFactor?: THREE.Color;
        roughness?: number;
        map?: THREE.Texture | null;
        shadeMultiplyTexture?: THREE.Texture | null;
      };
      if (!anyMat.color) continue;

      materials.set(mat, {
        category,
        isIrisOnly: /iris|pupil|hitomi/i.test(mat.name || ''),
        isCornea: /cornea/i.test(mat.name || ''),
        baseTransparent: Boolean(mat.transparent),
        baseOpacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
        baseColor: anyMat.color.clone(),
        baseShadeColor: anyMat.shadeColorFactor ? anyMat.shadeColorFactor.clone() : null,
        baseRoughness: typeof anyMat.roughness === 'number' ? anyMat.roughness : null,
        baseMap: anyMat.map ?? null,
        baseShadeMap: anyMat.shadeMultiplyTexture ?? null,
        hasTextureMap: Boolean(anyMat.map),
        origPixels: null,
        recoloredKey: null,
        recoloredTex: null,
      });
    }
    if (meshHasHairMat) {
      hairObjSet.add(obj);
    }
  });
  const separableHairObjects = Array.from(hairObjSet);
  const hasOriginalHair = separableHairObjects.length > 0;

  const boneNames: VRMHumanBoneName[] = [
    'hips',
    'spine',
    'chest',
    'upperChest',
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

  const rawBones: Partial<Record<VRMHumanBoneName, RawBoneSnapshot>> = {};
  for (const bName of boneNames) {
    const node = resolveHumanoidOrExternalBone(sceneRoot, vrm, bName, false);
    if (node) {
      const worldBindQuat = new THREE.Quaternion();
      const worldBindScale = new THREE.Vector3(1, 1, 1);
      const worldBindPos = new THREE.Vector3();
      const parentWorldQuat = new THREE.Quaternion();
      const parentWorldScale = new THREE.Vector3(1, 1, 1);
      node.getWorldQuaternion(worldBindQuat);
      node.getWorldScale(worldBindScale);
      node.getWorldPosition(worldBindPos);
      if (node.parent) {
        node.parent.getWorldQuaternion(parentWorldQuat);
        node.parent.getWorldScale(parentWorldScale);
      }
      rawBones[bName] = {
        node,
        restScale: node.scale.clone(),
        restPosition: node.position.clone(),
        restLocalQuat: node.quaternion.clone(),
        worldBindQuat,
        worldBindScale,
        parentWorldQuat,
        parentWorldQuatInv: parentWorldQuat.clone().invert(),
        parentWorldScale,
        worldBindPos,
      };
    }
  }

  // Measure actual face/head mesh bounds in world space at bind pose
  const sceneBox = new THREE.Box3().setFromObject(sceneRoot);
  const faceBox = new THREE.Box3();
  const eyeBox = new THREE.Box3();
  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isSeparableHairMesh(obj) || isHairClassifiedChild(obj)) return;
    const n = obj.name.toLowerCase();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasEyeMat = mats.some((m) => m && /eye|iris/i.test(m.name || ''));
    const hasFaceMat = mats.some((m) => m && /face/i.test(m.name || ''));
    const isHeadMesh = n.includes('face') || n === 'head' || hasFaceMat;

    if (hasEyeMat || n.includes('eye')) {
      eyeBox.expandByObject(obj);
    }
    if (isHeadMesh && !/cloth|wear|backpack|robo/i.test(n)) {
      faceBox.expandByObject(obj);
    }
  });

  const hasSeparateEyeMesh = Boolean(!eyeBox.isEmpty() || (rawBones.leftEye && rawBones.rightEye));
  const rawHeadPos = rawBones.head?.worldBindPos ?? new THREE.Vector3(0, sceneBox.max.y - 0.19, 0);
  let headScaleFactor = 1.06;
  let skullCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.068, 0));
  let eyeCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.055, 0.078));

  if (!faceBox.isEmpty()) {
    const faceSize = new THREE.Vector3();
    const faceCenter = new THREE.Vector3();
    faceBox.getSize(faceSize);
    faceBox.getCenter(faceCenter);

    headScaleFactor = THREE.MathUtils.clamp((faceSize.x / 0.196) * 1.02, 0.82, 1.42);
    if (!eyeBox.isEmpty()) {
      eyeBox.getCenter(eyeCenterWorld);
    } else if (rawBones.leftEye && rawBones.rightEye) {
      eyeCenterWorld
        .copy(rawBones.leftEye.worldBindPos)
        .add(rawBones.rightEye.worldBindPos)
        .multiplyScalar(0.5);
    } else {
      eyeCenterWorld.set(faceCenter.x, faceBox.max.y - 0.118 * headScaleFactor, faceBox.max.z - 0.015);
    }

    skullCenterWorld.set(
      faceCenter.x,
      faceBox.max.y - 0.108 * headScaleFactor,
      eyeCenterWorld.z - 0.076 * headScaleFactor,
    );
  } else if (!eyeBox.isEmpty()) {
    eyeBox.getCenter(eyeCenterWorld);
    if (!sceneBox.isEmpty()) {
      const headH = THREE.MathUtils.clamp(sceneBox.max.y - rawHeadPos.y, 0.15, 0.32);
      headScaleFactor = THREE.MathUtils.clamp(headH / 0.21, 0.85, 1.38);
    }
    skullCenterWorld.set(
      eyeCenterWorld.x,
      eyeCenterWorld.y + 0.014 * headScaleFactor,
      eyeCenterWorld.z - 0.078 * headScaleFactor,
    );
  } else if (rawBones.leftEye && rawBones.rightEye) {
    eyeCenterWorld
      .copy(rawBones.leftEye.worldBindPos)
      .add(rawBones.rightEye.worldBindPos)
      .multiplyScalar(0.5);
    skullCenterWorld.set(
      eyeCenterWorld.x,
      eyeCenterWorld.y + 0.015 * headScaleFactor,
      eyeCenterWorld.z - 0.076 * headScaleFactor,
    );
  } else if (!sceneBox.isEmpty()) {
    const headH = THREE.MathUtils.clamp(sceneBox.max.y - rawHeadPos.y, 0.14, 0.34);
    headScaleFactor = THREE.MathUtils.clamp(headH / 0.21, 0.82, 1.38);
    skullCenterWorld.set(
      rawHeadPos.x,
      rawHeadPos.y + headH * 0.46,
      rawHeadPos.z + 0.012 * headScaleFactor,
    );
    eyeCenterWorld.set(
      rawHeadPos.x,
      rawHeadPos.y + headH * 0.40,
      rawHeadPos.z + 0.088 * headScaleFactor,
    );
  }

  // Measure body segment ratios so KARINS 3D outfits fit snugly on any internet model
  const hipsY = rawBones.hips?.worldBindPos.y ?? 0.88;
  const neckY = rawBones.neck?.worldBindPos.y ?? 1.41;
  const torsoLen = Math.max(0.28, neckY - hipsY);
  const torsoScale = THREE.MathUtils.clamp(torsoLen / 0.44, 0.78, 1.32);

  const lShoulderX = rawBones.leftUpperArm?.worldBindPos.x ?? 0.17;
  const rShoulderX = rawBones.rightUpperArm?.worldBindPos.x ?? -0.17;
  const shoulderSpan = Math.max(0.22, Math.abs(lShoulderX - rShoulderX));
  const shoulderScale = THREE.MathUtils.clamp(shoulderSpan / 0.32, 0.78, 1.35);

  const lHipX = rawBones.leftUpperLeg?.worldBindPos.x ?? 0.1;
  const rHipX = rawBones.rightUpperLeg?.worldBindPos.x ?? -0.1;
  const hipSpan = Math.max(0.12, Math.abs(lHipX - rHipX));
  const hipScale = THREE.MathUtils.clamp(hipSpan / 0.185, 0.80, 1.35);

  const lHandPos = rawBones.leftHand?.worldBindPos;
  const lArmPos = rawBones.leftUpperArm?.worldBindPos;
  const armLen = lHandPos && lArmPos ? lHandPos.distanceTo(lArmPos) : 0.48;
  const armLenScale = THREE.MathUtils.clamp(armLen / 0.48, 0.75, 1.35);

  const lLegPos = rawBones.leftUpperLeg?.worldBindPos;
  const lKneePos = rawBones.leftLowerLeg?.worldBindPos;
  const lFootPos = rawBones.leftFoot?.worldBindPos;
  const thighLen = lLegPos && lKneePos ? Math.max(0.26, lLegPos.distanceTo(lKneePos)) : 0.40;
  const shinLen = lKneePos && lFootPos ? Math.max(0.26, lKneePos.distanceTo(lFootPos)) : 0.40;

  return {
    materials,
    separableHairObjects,
    hasOriginalHair,
    hasOriginalOutfit,
    hasMakeHumanMorphs,
    hasSeparateEyeMesh,
    rawBones,
    headAnchor: { skullCenterWorld, eyeCenterWorld, headScaleFactor },
    bodyMetrics: {
      torsoScale,
      shoulderScale,
      hipScale,
      armLenScale,
      thighLen,
      shinLen,
    },
  };
}

/**
 * Helper: attaches a standard-character-oriented (+Y up, +Z front, +X left) mount
 * onto an arbitrary raw bone (even 90-degree rotated Blender/MakeHuman/Unity/Mixamo 0.01 bones!).
 */
export function createBindAlignedBoneMount(
  snap: RawBoneSnapshot,
  worldOffset?: THREE.Vector3,
): THREE.Group {
  const mount = new THREE.Group();
  const invQuat = snap.worldBindQuat.clone().invert();
  const sx = Math.max(0.001, Math.abs(snap.worldBindScale.x));
  const sy = Math.max(0.001, Math.abs(snap.worldBindScale.y));
  const sz = Math.max(0.001, Math.abs(snap.worldBindScale.z));
  mount.quaternion.copy(invQuat);
  mount.scale.set(1 / sx, 1 / sy, 1 / sz);
  if (worldOffset) {
    const localOffset = worldOffset.clone().applyQuaternion(invQuat);
    localOffset.set(localOffset.x / sx, localOffset.y / sy, localOffset.z / sz);
    mount.position.copy(localOffset);
  }
  return mount;
}

function extractPixelsOnce(snap: MaterialSnapshot) {
  if (snap.origPixels || !snap.baseMap) return snap.origPixels;
  const img = snap.baseMap.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') return null;

  const rawW = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width || 0;
  const rawH = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height || 0;
  if (rawW <= 0 || rawH <= 0) return null;

  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(1, Math.round(rawW * scale));
  const h = Math.max(1, Math.round(rawH * scale));

  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let lumSum = 0;
    let lumCount = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 20) continue;
      lumSum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      lumCount++;
    }
    const avgLum = lumCount > 0 ? Math.max(0.08, lumSum / lumCount) : 0.5;
    snap.origPixels = { width: w, height: h, data: d, avgLum };
    return snap.origPixels;
  } catch {
    return null;
  }
}

function buildRecoloredTexture(
  snap: MaterialSnapshot,
  hexColor: string,
  mode: 'vivid' | 'skin' | 'eye',
): THREE.CanvasTexture | null {
  const key = `${mode}:${snap.isIrisOnly ? 'iris' : 'full'}:${hexColor.toLowerCase()}`;
  if (snap.recoloredKey === key && snap.recoloredTex) {
    return snap.recoloredTex;
  }
  const orig = extractPixelsOnce(snap);
  if (!orig || !snap.baseMap) return null;

  const canvas = document.createElement('canvas');
  canvas.width = orig.width;
  canvas.height = orig.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const out = ctx.createImageData(orig.width, orig.height);
  const src = orig.data;
  const dst = out.data;

  const target = new THREE.Color(hexColor);
  const tR = target.r;
  const tG = target.g;
  const tB = target.b;

  if (mode === 'eye') {
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a < 8) {
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
        continue;
      }
      const r = src[i] / 255;
      const g = src[i + 1] / 255;
      const b = src[i + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      if (!snap.isIrisOnly && lum > 0.72 && sat < 0.22) {
        // Preserve sclera whites & catchlights on unified eye atlases
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
      } else if (snap.isIrisOnly && lum < 0.06) {
        // Deep pupil stays dark crisp black
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
      } else {
        const shade =
          lum < 0.09
            ? lum * 3.5
            : THREE.MathUtils.clamp(0.45 + (lum / Math.max(0.20, orig.avgLum)) * 0.72, 0.25, 1.42);
        dst[i] = Math.min(255, Math.round(tR * shade * 255));
        dst[i + 1] = Math.min(255, Math.round(tG * shade * 255));
        dst[i + 2] = Math.min(255, Math.round(tB * shade * 255));
        dst[i + 3] = a;
      }
    }
  } else if (mode === 'skin') {
    const refLum = Math.max(0.4, orig.avgLum);
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a < 8) {
        dst[i + 3] = a;
        continue;
      }
      const r = src[i] / 255;
      const g = src[i + 1] / 255;
      const b = src[i + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const warmth = Math.max(0, r - (g + b) * 0.5);
      const rel = THREE.MathUtils.clamp(lum / refLum, 0.35, 1.18);
      dst[i] = Math.min(255, Math.round((tR * rel + warmth * 0.16) * 255));
      dst[i + 1] = Math.min(255, Math.round(tG * rel * 255));
      dst[i + 2] = Math.min(255, Math.round(tB * rel * 255));
      dst[i + 3] = a;
    }
  } else {
    const normFactor = 1.0 / THREE.MathUtils.clamp(orig.avgLum, 0.16, 0.85);
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a < 8) {
        dst[i + 3] = a;
        continue;
      }
      const r = src[i] / 255;
      const g = src[i + 1] / 255;
      const b = src[i + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const detailShade = THREE.MathUtils.clamp(0.32 + lum * normFactor * 0.68, 0.18, 1.22);
      dst[i] = Math.min(255, Math.round(tR * detailShade * 255));
      dst[i + 1] = Math.min(255, Math.round(tG * detailShade * 255));
      dst[i + 2] = Math.min(255, Math.round(tB * detailShade * 255));
      dst[i + 3] = a;
    }
  }

  ctx.putImageData(out, 0, 0);

  if (snap.recoloredTex) {
    snap.recoloredTex.dispose();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = snap.baseMap.flipY;
  tex.wrapS = snap.baseMap.wrapS;
  tex.wrapT = snap.baseMap.wrapT;
  tex.colorSpace = snap.baseMap.colorSpace;
  tex.needsUpdate = true;

  snap.recoloredKey = key;
  snap.recoloredTex = tex;
  return tex;
}

function restoreOriginalMaterial(mat: THREE.Material, snap: MaterialSnapshot) {
  const anyMat = mat as THREE.Material & {
    color?: THREE.Color;
    shadeColorFactor?: THREE.Color;
    roughness?: number;
    map?: THREE.Texture | null;
    shadeMultiplyTexture?: THREE.Texture | null;
    needsUpdate?: boolean;
  };
  mat.transparent = snap.baseTransparent;
  mat.opacity = snap.baseOpacity;
  if (anyMat.color) anyMat.color.copy(snap.baseColor);
  if (anyMat.shadeColorFactor && snap.baseShadeColor) {
    anyMat.shadeColorFactor.copy(snap.baseShadeColor);
  }
  if (typeof anyMat.roughness === 'number' && snap.baseRoughness !== null) {
    anyMat.roughness = snap.baseRoughness;
  }
  if ('map' in anyMat && anyMat.map !== snap.baseMap) {
    anyMat.map = snap.baseMap;
  }
  if ('shadeMultiplyTexture' in anyMat && anyMat.shadeMultiplyTexture !== snap.baseShadeMap) {
    anyMat.shadeMultiplyTexture = snap.baseShadeMap;
  }
  anyMat.needsUpdate = true;
}

function applyNeutralClayLook(mat: THREE.Material, hexClay = '#eaeef4') {
  const anyMat = mat as THREE.Material & {
    color?: THREE.Color;
    roughness?: number;
    map?: THREE.Texture | null;
    needsUpdate?: boolean;
  };
  mat.transparent = false;
  mat.opacity = 1;
  if ('map' in anyMat) anyMat.map = null;
  if (anyMat.color) anyMat.color.set(hexClay);
  if (typeof anyMat.roughness === 'number') anyMat.roughness = 0.62;
  anyMat.needsUpdate = true;
}

function applyVividMaterialOverride(
  mat: THREE.Material,
  snap: MaterialSnapshot,
  hexColor: string,
  mode: 'vivid' | 'skin' | 'eye',
) {
  const anyMat = mat as THREE.Material & {
    color?: THREE.Color;
    shadeColorFactor?: THREE.Color;
    map?: THREE.Texture | null;
    shadeMultiplyTexture?: THREE.Texture | null;
    needsUpdate?: boolean;
  };
  if (!anyMat.color) return;

  const target = new THREE.Color(hexColor);
  if (snap.hasTextureMap && snap.baseMap) {
    const tex = buildRecoloredTexture(snap, hexColor, mode);
    if (tex) {
      anyMat.map = tex;
      anyMat.color.setRGB(1, 1, 1);
      if (anyMat.shadeColorFactor) {
        anyMat.shadeColorFactor.setRGB(0.76, 0.76, 0.8);
      }
      if ('shadeMultiplyTexture' in anyMat) {
        anyMat.shadeMultiplyTexture = null;
      }
      anyMat.needsUpdate = true;
      return;
    }
  }

  anyMat.color.copy(target);
  if (anyMat.shadeColorFactor) {
    anyMat.shadeColorFactor.copy(target).multiplyScalar(0.72);
  }
  anyMat.needsUpdate = true;
}

export function applyExternalVrmMaterials(
  ctx: ExternalVrmContext,
  config: CharacterConfig,
  overrides: ExternalColorOverrides,
  useOriginalOutfit: boolean,
  isBlankInternetBase = false,
  enabledParts?: EnabledCharacterParts,
) {
  const parts = enabledParts || config.enabledParts;
  const isWhiteClay = config.skinColor.toLowerCase() === '#ffffff' || config.skinColor.toLowerCase() === '#f8fafc';

  ctx.materials.forEach((snap, mat) => {
    const anyMat = mat as THREE.Material & { roughness?: number };

    // Toggle original clothing visibility when user swaps to KARINS 3D outfits
    if (!useOriginalOutfit && (snap.category === 'topOutfit' || snap.category === 'bottomOutfit' || snap.category === 'shoes')) {
      mat.visible = false;
    } else {
      mat.visible = true;
    }

    switch (snap.category) {
      case 'hair':
        if (overrides.hair) {
          applyVividMaterialOverride(mat, snap, config.hairColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        if (typeof anyMat.roughness === 'number' && snap.baseRoughness !== null) {
          anyMat.roughness = THREE.MathUtils.clamp(
            snap.baseRoughness * (1.15 - config.hairSheen * 0.45),
            0.12,
            0.95,
          );
        }
        break;
      case 'brow':
        if (isBlankInternetBase && !parts.brows) {
          mat.visible = false;
        } else {
          mat.visible = true;
          if (overrides.hair || isBlankInternetBase) {
            applyVividMaterialOverride(mat, snap, config.hairColor, 'vivid');
          } else {
            restoreOriginalMaterial(mat, snap);
          }
        }
        break;
      case 'eyelash':
        if (isBlankInternetBase && !parts.eyes) {
          mat.visible = false;
        } else {
          mat.visible = true;
          if (overrides.hair || isBlankInternetBase) {
            applyVividMaterialOverride(mat, snap, '#14141d', 'vivid');
          } else {
            restoreOriginalMaterial(mat, snap);
          }
        }
        break;
      case 'mouthPart':
        if (isBlankInternetBase && !parts.mouth) {
          mat.visible = false;
        } else {
          mat.visible = true;
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'skin':
        if (isBlankInternetBase && isWhiteClay) {
          applyNeutralClayLook(mat, '#eaeef4');
        } else if (overrides.skin || isBlankInternetBase) {
          applyVividMaterialOverride(mat, snap, config.skinColor, 'skin');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'eyeIris':
        if (isBlankInternetBase && !parts.eyes) {
          applyNeutralClayLook(mat, '#eaeef4');
        } else if (overrides.eyes || isBlankInternetBase) {
          applyVividMaterialOverride(mat, snap, config.eyeColor, 'eye');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'eyeStatic':
        if (isBlankInternetBase && !parts.eyes) {
          if (snap.isCornea || snap.baseTransparent) {
            mat.visible = false;
          } else {
            applyNeutralClayLook(mat, '#eaeef4');
          }
        } else {
          mat.visible = true;
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'topOutfit':
        if (overrides.outfit) {
          applyVividMaterialOverride(mat, snap, config.outfitColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'bottomOutfit':
        if (overrides.pants) {
          applyVividMaterialOverride(mat, snap, config.pantsColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'shoes':
        if (overrides.shoes) {
          applyVividMaterialOverride(mat, snap, config.shoesColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'accent':
        if (overrides.accent) {
          applyVividMaterialOverride(mat, snap, config.outfitAccentColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      default:
        break;
    }
  });
}

export function applyExternalVrmHairVisibility(
  ctx: ExternalVrmContext,
  useOriginalHair: boolean,
  hairVolume: number,
  hairLength: number,
) {
  for (const obj of ctx.separableHairObjects) {
    obj.visible = useOriginalHair;
    if (useOriginalHair) {
      const vol = 1 + (hairVolume - 1) * 0.35;
      const len = 1 + (hairLength - 1) * 0.18;
      obj.scale.set(vol, len, vol);
    }
  }
}

const _axisVecTmp = new THREE.Vector3();
const _worldOffsetTmp = new THREE.Vector3();

/**
 * Projects desired world-space axis scale (wx, wy, wz) onto a bone's local rest axes
 * so arbitrarily oriented Blender / MakeHuman / Rigify / Mixamo bones scale without skew.
 */
function worldScaleToBoneLocal(
  snap: RawBoneSnapshot,
  wx: number,
  wy: number,
  wz: number,
): THREE.Vector3 {
  const q = snap.worldBindQuat;
  _axisVecTmp.set(1, 0, 0).applyQuaternion(q);
  const sx = Math.hypot(_axisVecTmp.x * wx, _axisVecTmp.y * wy, _axisVecTmp.z * wz);

  _axisVecTmp.set(0, 1, 0).applyQuaternion(q);
  const sy = Math.hypot(_axisVecTmp.x * wx, _axisVecTmp.y * wy, _axisVecTmp.z * wz);

  _axisVecTmp.set(0, 0, 1).applyQuaternion(q);
  const sz = Math.hypot(_axisVecTmp.x * wx, _axisVecTmp.y * wy, _axisVecTmp.z * wz);

  return new THREE.Vector3(sx, sy, sz);
}

function setMakeHumanMorphs(
  sceneRoot: THREE.Object3D,
  config: CharacterConfig,
  isBlankInternetBase: boolean,
) {
  const preset = BODY_PRESETS.find((p) => p.id === config.bodyPreset) ?? BODY_PRESETS[1];

  const setMorph = (name: string, val: number) => {
    sceneRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const dict = obj.morphTargetDictionary;
      const infl = obj.morphTargetInfluences;
      if (dict && infl && name in dict) {
        infl[dict[name]] = THREE.MathUtils.clamp(val, 0, 1);
      }
    });
  };

  const setBipolar = (decr: string, incr: string, signedVal: number) => {
    const clamped = THREE.MathUtils.clamp(signedVal, -1, 1);
    setMorph(decr, clamped < 0 ? -clamped : 0);
    setMorph(incr, clamped > 0 ? clamped : 0);
  };

  setMorph('gender_male', config.gender === 'male' ? 0.68 : 0);
  setMorph('gender_female', config.gender === 'female' ? 0.72 : 0);
  setBipolar('weight_min', 'weight_max', (config.weight - 0.25) * 1.45);
  setBipolar('muscle_min', 'muscle_max', (preset.muscle - 0.3) * 1.35);
  setBipolar('height_short', 'height_tall', (config.height - 1.0) * 1.8);

  if (config.gender === 'female') {
    setBipolar('breast_cup_min', 'breast_cup_max', (config.chestScale - 1.0) * 2.1);
  } else {
    setMorph('breast_cup_min', 0);
    setMorph('breast_cup_max', 0);
  }

  // Face shape & jaw morphs
  let cheek = 0;
  let jaw = (config.jawWidth - 1) * 1.65;
  let chin = 0;
  let forehead = 0;
  if (config.faceShape === 'round') {
    cheek = 0.72;
    jaw += 0.42;
    chin = -0.35;
    forehead = 0.28;
  } else if (config.faceShape === 'sharp') {
    cheek = -0.32;
    jaw -= 0.75;
    chin = 0.58;
  } else if (config.faceShape === 'oval') {
    cheek = 0.22;
    jaw -= 0.35;
    chin = 0.28;
  } else if (config.faceShape === 'heart') {
    forehead = 0.58;
    cheek = 0.52;
    jaw -= 0.72;
    chin = 0.35;
  }
  setBipolar('face_cheekbones_decr', 'face_cheekbones_incr', cheek);
  setBipolar('face_jaw_width_decr', 'face_jaw_width_incr', jaw);
  setBipolar('face_chin_decr', 'face_chin_incr', chin);
  setBipolar('face_forehead_decr', 'face_forehead_incr', forehead);

  const noseVal =
    isBlankInternetBase && !config.enabledParts.nose
      ? -1.0
      : (config.noseSize - 1) * 1.8;
  setBipolar('face_nose_width_decr', 'face_nose_width_incr', noseVal);
  setBipolar('face_nose_length_decr', 'face_nose_length_incr', noseVal);
  setBipolar('face_nose_height_decr', 'face_nose_height_incr', noseVal);

  const earVal =
    isBlankInternetBase && !config.enabledParts.ears
      ? -1.0
      : (config.earSize - 1) * 1.8;
  setBipolar('face_ear_size_decr', 'face_ear_size_incr', earVal);

  setBipolar('face_eye_size_decr', 'face_eye_size_incr', (config.eyeSize - 0.36) * 2.0);
  setBipolar('face_eye_spacing_decr', 'face_eye_spacing_incr', config.eyeSpacing * 2.0);
  setBipolar('face_mouth_width_decr', 'face_mouth_width_incr', (config.mouthWidth - 1) * 1.8);

  const eyeTilt =
    config.eyeExpression === 'angry'
      ? config.eyeExpressionIntensity * 0.85
      : config.eyeExpression === 'sad'
        ? -config.eyeExpressionIntensity * 0.85
        : config.eyeExpression === 'happy'
          ? config.eyeExpressionIntensity * 0.55
          : 0;
  setBipolar('face_eye_tilt_decr', 'face_eye_tilt_incr', eyeTilt);

  if (config.eyeExpression === 'wink') {
    setMorph('blink_left', 0);
    setMorph('blink_right', config.eyeExpressionIntensity);
  } else if (config.eyeExpression === 'happy') {
    const h = config.eyeExpressionIntensity * 0.48;
    setMorph('blink_left', h);
    setMorph('blink_right', h);
  } else {
    setMorph('blink_left', 0);
    setMorph('blink_right', 0);
  }
}

/**
 * Directly deforms MakeHuman Eyes, Eyelashes, Eyebrows, Teeth, Tongue & Body lip/nose regions
 * whenever facial parameters change, so every slider & expression produces crisp real-time edits.
 */
function applyMakeHumanFacialDeformations(
  sceneRoot: THREE.Object3D,
  config: CharacterConfig,
  isBlankInternetBase: boolean,
) {
  const sig = [
    isBlankInternetBase ? 1 : 0,
    config.enabledParts.nose ? 1 : 0,
    config.enabledParts.mouth ? 1 : 0,
    config.eyeSize.toFixed(3),
    config.leftEyeSize.toFixed(3),
    config.rightEyeSize.toFixed(3),
    config.eyeSpacing.toFixed(3),
    config.eyeHeight.toFixed(3),
    config.eyeExpression,
    config.eyeExpressionIntensity.toFixed(3),
    config.browExpression,
    config.browExpressionIntensity.toFixed(3),
    config.mouthExpression,
    config.mouthExpressionIntensity.toFixed(3),
    config.mouthWidth.toFixed(3),
  ].join('|');

  const eAmt = config.eyeExpressionIntensity;
  const bAmt = config.browExpressionIntensity;
  const mAmt = config.mouthExpressionIntensity;
  const eyeGapX = config.eyeSpacing * 0.0085;
  const eyeShiftY = config.eyeHeight * 0.013;

  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;
    const posAttr = geom.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return;

    const meshName = obj.name.toLowerCase();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const matNames = mats.map((m) => (m?.name || '').toLowerCase()).join(' ');

    const isEyePart =
      meshName.includes('eye') &&
      !meshName.includes('eyebrow') &&
      !meshName.includes('eyelash');
    const isEyeOrLashMat = /\b(eye|iris|cornea|eyelash)\b/i.test(matNames);
    const isBrow = meshName.includes('eyebrow') || /\beyebrow\b/i.test(matNames);
    const isTeeth = meshName.includes('teeth') || /\bteeth\b/i.test(matNames);
    const isTongue = meshName.includes('tongue') || /\btongue\b/i.test(matNames);
    const isBody =
      meshName === 'base' || meshName.includes('body') || /\bskin\b/i.test(matNames);

    if (!isEyePart && !isEyeOrLashMat && !isBrow && !isTeeth && !isTongue && !isBody) {
      return;
    }

    if (geom.userData.extFaceSig === sig) return;
    if (!geom.userData.origExtFacePos) {
      geom.userData.origExtFacePos = Float32Array.from(posAttr.array as Float32Array);
    }
    geom.userData.extFaceSig = sig;

    const orig = geom.userData.origExtFacePos as Float32Array;
    const arr = posAttr.array as Float32Array;
    arr.set(orig);

    if (isEyePart || isEyeOrLashMat) {
      const isLash = meshName.includes('eyelash') || /\beyelash\b/i.test(matNames);
      for (let i = 0; i < posAttr.count; i++) {
        const ox = orig[i * 3];
        const oy = orig[i * 3 + 1];
        const oz = orig[i * 3 + 2];
        const side = ox >= 0 ? 1 : -1;
        const cx = side * 0.030;
        const cy = 1.553;
        const cz = 0.122;
        const eyeScale =
          (0.86 + config.eyeSize * 0.36) * (side > 0 ? config.leftEyeSize : config.rightEyeSize);
        let nx = cx + (ox - cx) * eyeScale + side * eyeGapX;
        let ny = cy + (oy - cy) * eyeScale + eyeShiftY;
        const nz = cz + (oz - cz) * eyeScale;

        if (isLash) {
          if (config.eyeExpression === 'wink' && side < 0) {
            ny = THREE.MathUtils.lerp(ny, cy + eyeShiftY - 0.004, eAmt);
          } else if (config.eyeExpression === 'happy') {
            ny += eAmt * 0.0025;
          } else if (config.eyeExpression === 'angry') {
            const innerF = THREE.MathUtils.clamp((0.038 - Math.abs(ox)) / 0.02, 0, 1);
            ny += (0.5 - innerF) * eAmt * 0.0045;
          } else if (config.eyeExpression === 'sad') {
            const outerF = THREE.MathUtils.clamp((Math.abs(ox) - 0.022) / 0.02, 0, 1);
            ny -= outerF * eAmt * 0.0045;
          }
        }
        arr[i * 3] = nx;
        arr[i * 3 + 1] = ny;
        arr[i * 3 + 2] = nz;
      }
      posAttr.needsUpdate = true;
      geom.computeVertexNormals();
      return;
    }

    if (isBrow) {
      for (let i = 0; i < posAttr.count; i++) {
        const ox = orig[i * 3];
        const oy = orig[i * 3 + 1];
        const oz = orig[i * 3 + 2];
        const side = ox >= 0 ? 1 : -1;
        const innerF = THREE.MathUtils.clamp((0.048 - Math.abs(ox)) / 0.032, 0, 1);
        const outerF = 1 - innerF;
        const archF = Math.sin(innerF * Math.PI);
        let dy = eyeShiftY;
        const disp = bAmt * 0.0095;
        if (config.browExpression === 'angry') {
          dy += (-innerF * 1.15 + outerF * 0.55) * disp;
        } else if (config.browExpression === 'sad') {
          dy += (innerF * 1.05 - outerF * 0.65) * disp;
        } else if (config.browExpression === 'happy') {
          dy += (0.45 + archF * 0.65) * disp;
        } else if (config.browExpression === 'surprised') {
          dy += (1.1 + archF * 0.75) * disp;
        }
        arr[i * 3] = ox + side * eyeGapX;
        arr[i * 3 + 1] = oy + dy;
        arr[i * 3 + 2] = oz;
      }
      posAttr.needsUpdate = true;
      geom.computeVertexNormals();
      return;
    }

    if (isTeeth || isTongue) {
      const openDrop = config.mouthExpression === 'open' ? mAmt * 0.011 : 0;
      const widthScale = config.mouthWidth;
      for (let i = 0; i < posAttr.count; i++) {
        const ox = orig[i * 3];
        const oy = orig[i * 3 + 1];
        arr[i * 3] = ox * widthScale;
        if (isTeeth) {
          arr[i * 3 + 1] = oy < 1.489 ? oy - openDrop : oy + openDrop * 0.15;
        } else {
          arr[i * 3 + 1] = oy - openDrop * 0.65;
        }
      }
      posAttr.needsUpdate = true;
      geom.computeVertexNormals();
      return;
    }

    if (isBody) {
      const hideNose = isBlankInternetBase && !config.enabledParts.nose;
      const hideMouth = isBlankInternetBase && !config.enabledParts.mouth;

      for (let i = 0; i < posAttr.count; i++) {
        let x = orig[i * 3];
        let y = orig[i * 3 + 1];
        let z = orig[i * 3 + 2];

        // Smooth out nose protrusion when nose is toggled OFF on blank white mannequin
        if (hideNose && Math.abs(x) < 0.025 && y > 1.507 && y < 1.552 && z > 0.135) {
          const wx = 1 - THREE.MathUtils.clamp(Math.abs(x) / 0.025, 0, 1);
          const wy = THREE.MathUtils.clamp(
            Math.min((y - 1.507) / 0.012, (1.552 - y) / 0.014),
            0,
            1,
          );
          const flatZ = 0.140 - x * x * 4.5 + (y - 1.507) * 0.03;
          if (z > flatZ) {
            z = THREE.MathUtils.lerp(z, flatZ, wx * wy * 0.92);
          }
        }

        // Smooth lip detail when mouth is OFF, or apply Smile / Open / Frown when mouth is ON
        if (Math.abs(x) < 0.036 && y > 1.460 && y < 1.506 && z > 0.132) {
          const wx = 1 - THREE.MathUtils.clamp((Math.abs(x) - 0.016) / 0.020, 0, 1);
          if (hideMouth) {
            if (y > 1.474 && y < 1.503 && z > 0.140) {
              const wy = THREE.MathUtils.clamp(
                Math.min((y - 1.474) / 0.008, (1.503 - y) / 0.008),
                0,
                1,
              );
              const smoothZ = 0.1475 - x * x * 5.0;
              z = THREE.MathUtils.lerp(z, smoothZ, wx * wy * 0.95);
            }
          } else if (config.mouthExpression !== 'neutral') {
            const cornerF = THREE.MathUtils.clamp((Math.abs(x) - 0.008) / 0.022, 0, 1);
            const yBand = THREE.MathUtils.clamp(
              Math.min((y - 1.462) / 0.012, (1.505 - y) / 0.009),
              0,
              1,
            );
            const w = wx * yBand;
            if (config.mouthExpression === 'smile') {
              y += cornerF * w * mAmt * 0.0075;
              x *= 1 + w * mAmt * 0.07;
            } else if (config.mouthExpression === 'frown') {
              y -= cornerF * w * mAmt * 0.0075;
            } else if (config.mouthExpression === 'open') {
              const centerF = 1 - cornerF * 0.45;
              if (y >= 1.4895) {
                y += centerF * w * mAmt * 0.0055;
              } else {
                const lowerW = THREE.MathUtils.clamp((y - 1.458) / 0.031, 0, 1);
                y -= centerF * wx * lowerW * mAmt * 0.0135;
              }
            }
          }
        }

        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    }
  });
}

export function applyExternalVrmProportions(
  ctx: ExternalVrmContext,
  vrm: VRM | null,
  config: CharacterConfig,
  sceneRoot?: THREE.Object3D | null,
  isBlankInternetBase = false,
) {
  const rb = ctx.rawBones;
  const preset = BODY_PRESETS.find((p) => p.id === config.bodyPreset) ?? BODY_PRESETS[1];

  // Reset all raw bones to rest first
  for (const key of Object.keys(rb) as VRMHumanBoneName[]) {
    const snap = rb[key];
    if (snap) {
      snap.node.scale.copy(snap.restScale);
      snap.node.position.copy(snap.restPosition);
    }
  }

  const weightGain = (config.weight - 0.22) * 0.22;
  const muscleGain = (preset.muscle - 0.3) * 0.14;
  const shoulderWideBoost = 1 + (config.shoulderWidth - 1) * 0.45;

  const hipsX = THREE.MathUtils.clamp(config.hipsWidth * (1 + weightGain * 0.7), 0.72, 1.45);
  const hipsZ = THREE.MathUtils.clamp(1 + (config.hipsWidth - 1) * 0.65 + weightGain * 0.75, 0.72, 1.45);
  const waistX = THREE.MathUtils.clamp(config.waistWidth * (1 + weightGain * 0.8), 0.68, 1.45);
  const waistZ = THREE.MathUtils.clamp(1 + (config.waistWidth - 1) * 0.7 + weightGain * 0.85, 0.68, 1.45);
  const chestX = THREE.MathUtils.clamp(
    config.chestScale * shoulderWideBoost * (1 + weightGain * 0.65 + muscleGain * 0.65),
    0.72,
    1.48,
  );
  const chestZ = THREE.MathUtils.clamp(
    1 + (config.chestScale - 1) * 0.75 + weightGain * 0.75 + muscleGain * 0.55,
    0.72,
    1.45,
  );
  const neckRad = THREE.MathUtils.clamp(config.neckThickness, 0.72, 1.45);
  const neckLen = THREE.MathUtils.clamp(config.neckLength, 0.72, 1.35);
  const headX = THREE.MathUtils.clamp(config.headSize * config.headWidth, 0.68, 1.55);
  const headY = THREE.MathUtils.clamp(config.headSize * config.headHeight, 0.68, 1.55);
  const headZ = THREE.MathUtils.clamp(
    config.headSize * ((config.headWidth + config.headHeight) * 0.5),
    0.68,
    1.55,
  );
  const limbRad = THREE.MathUtils.clamp(
    config.limbThickness * (1 + weightGain * 0.4 + muscleGain * 0.45),
    0.72,
    1.45,
  );

  // Track cumulative ancestor world-scale factor per bone so child bones compensate cleanly
  const effectiveWorldScale = new Map<THREE.Object3D, THREE.Vector3>();
  const getParentWorldMult = (snap: RawBoneSnapshot): THREE.Vector3 => {
    let p = snap.node.parent;
    while (p) {
      const found = effectiveWorldScale.get(p);
      if (found) return found.clone();
      p = p.parent;
    }
    return new THREE.Vector3(1, 1, 1);
  };

  const applyTargetWorldScale = (
    snap: RawBoneSnapshot | undefined,
    twx: number,
    twy: number,
    twz: number,
  ) => {
    if (!snap) return;
    const parentMult = getParentWorldMult(snap);
    const relWx = twx / Math.max(0.05, parentMult.x);
    const relWy = twy / Math.max(0.05, parentMult.y);
    const relWz = twz / Math.max(0.05, parentMult.z);
    const localScale = worldScaleToBoneLocal(snap, relWx, relWy, relWz);
    snap.node.scale.copy(snap.restScale).multiply(localScale);
    effectiveWorldScale.set(snap.node, new THREE.Vector3(twx, twy, twz));
  };

  // Apply torso & head hierarchy top-down (hips -> spine -> chest -> neck -> head)
  applyTargetWorldScale(rb.hips, hipsX, 1, hipsZ);
  applyTargetWorldScale(rb.spine, waistX, 1, waistZ);
  applyTargetWorldScale(rb.chest, chestX, 1, chestZ);
  applyTargetWorldScale(rb.neck, neckRad, neckLen, neckRad);
  applyTargetWorldScale(rb.head, headX, headY, headZ);

  // Shoulder width offset on upper arms (widens/narrows shoulder span cleanly in world X)
  const shoulderDeltaX = (config.shoulderWidth - 1) * 0.045;
  if (Math.abs(shoulderDeltaX) > 0.001) {
    const offsetArm = (snap: RawBoneSnapshot | undefined, dir: number) => {
      if (!snap) return;
      _worldOffsetTmp.set(dir * shoulderDeltaX, 0, 0).applyQuaternion(snap.parentWorldQuatInv);
      _worldOffsetTmp.set(
        _worldOffsetTmp.x / Math.max(0.001, Math.abs(snap.parentWorldScale.x)),
        _worldOffsetTmp.y / Math.max(0.001, Math.abs(snap.parentWorldScale.y)),
        _worldOffsetTmp.z / Math.max(0.001, Math.abs(snap.parentWorldScale.z)),
      );
      snap.node.position.copy(snap.restPosition).add(_worldOffsetTmp);
    };
    offsetArm(rb.leftUpperArm, 1);
    offsetArm(rb.rightUpperArm, -1);
  }

  // Arms, Legs, Hands & Feet: detect primary local bone axis from child bone offset (handles both Blender +Y and Mixamo +X)
  const scaleRadialLimb = (
    snap: RawBoneSnapshot | undefined,
    endSnap: RawBoneSnapshot | undefined,
    radial: number,
    uniformEnd?: number,
  ) => {
    if (!snap) return;
    const pMult = getParentWorldMult(snap);
    const pAvgRad = Math.max(0.05, (pMult.x + pMult.z) * 0.5);
    if (uniformEnd !== undefined) {
      const rel = uniformEnd / Math.max(0.05, pAvgRad);
      const localS = worldScaleToBoneLocal(snap, rel, uniformEnd / Math.max(0.05, pMult.y), rel);
      snap.node.scale.copy(snap.restScale).multiply(localS);
      effectiveWorldScale.set(snap.node, new THREE.Vector3(uniformEnd, uniformEnd, uniformEnd));
      return;
    }

    // Determine which local axis points along the limb (toward endSnap)
    const dir = endSnap ? endSnap.restPosition : snap.node.children[0]?.position;
    let lenAxis: 'x' | 'y' | 'z' = 'y';
    if (dir && dir.lengthSq() > 0.0001) {
      const ax = Math.abs(dir.x);
      const ay = Math.abs(dir.y);
      const az = Math.abs(dir.z);
      if (ax > ay && ax > az) lenAxis = 'x';
      else if (az > ay && az > ax) lenAxis = 'z';
    }

    const relR = radial / pAvgRad;
    snap.node.scale.set(
      snap.restScale.x * (lenAxis === 'x' ? 1 : relR),
      snap.restScale.y * (lenAxis === 'y' ? 1 : relR),
      snap.restScale.z * (lenAxis === 'z' ? 1 : relR),
    );
    effectiveWorldScale.set(snap.node, new THREE.Vector3(radial, 1, radial));
  };

  applyTargetWorldScale(rb.leftShoulder, chestX, 1, chestZ);
  applyTargetWorldScale(rb.rightShoulder, chestX, 1, chestZ);
  scaleRadialLimb(rb.leftUpperArm, rb.leftLowerArm, limbRad);
  scaleRadialLimb(rb.leftLowerArm, rb.leftHand, limbRad);
  scaleRadialLimb(rb.leftHand, undefined, limbRad, config.handSize);
  scaleRadialLimb(rb.rightUpperArm, rb.rightLowerArm, limbRad);
  scaleRadialLimb(rb.rightLowerArm, rb.rightHand, limbRad);
  scaleRadialLimb(rb.rightHand, undefined, limbRad, config.handSize);

  scaleRadialLimb(rb.leftUpperLeg, rb.leftLowerLeg, limbRad);
  scaleRadialLimb(rb.leftLowerLeg, rb.leftFoot, limbRad);
  scaleRadialLimb(rb.leftFoot, undefined, limbRad, config.footSize);
  scaleRadialLimb(rb.rightUpperLeg, rb.rightLowerLeg, limbRad);
  scaleRadialLimb(rb.rightLowerLeg, rb.rightFoot, limbRad);
  scaleRadialLimb(rb.rightFoot, undefined, limbRad, config.footSize);

  // Individual & Unified Eye Sizing on VRM eye bones
  const unifiedEyeScale = 0.85 + config.eyeSize * 0.42;
  if (rb.leftEye) {
    rb.leftEye.node.scale.copy(rb.leftEye.restScale).multiplyScalar(unifiedEyeScale * config.leftEyeSize);
  }
  if (rb.rightEye) {
    rb.rightEye.node.scale.copy(rb.rightEye.restScale).multiplyScalar(unifiedEyeScale * config.rightEyeSize);
  }

  // MakeHuman 92-morph facial/body features & direct facial mesh deformations
  if (sceneRoot && ctx.hasMakeHumanMorphs) {
    setMakeHumanMorphs(sceneRoot, config, isBlankInternetBase);
    applyMakeHumanFacialDeformations(sceneRoot, config, isBlankInternetBase);
  }

  // VRM Expressions (for downloaded/imported VRM characters)
  if (vrm?.expressionManager) {
    const em = vrm.expressionManager;
    const happyVal = Math.max(
      config.eyeExpression === 'happy' ? config.eyeExpressionIntensity : 0,
      config.browExpression === 'happy' ? config.browExpressionIntensity * 0.55 : 0,
      config.mouthExpression === 'smile' ? config.mouthExpressionIntensity * 0.7 : 0,
    );
    const angryVal = Math.max(
      config.eyeExpression === 'angry' ? config.eyeExpressionIntensity : 0,
      config.browExpression === 'angry' ? config.browExpressionIntensity * 0.75 : 0,
    );
    const sadVal = Math.max(
      config.eyeExpression === 'sad' ? config.eyeExpressionIntensity : 0,
      config.browExpression === 'sad' ? config.browExpressionIntensity * 0.75 : 0,
      config.mouthExpression === 'frown' ? config.mouthExpressionIntensity * 0.65 : 0,
    );
    const surprisedVal = config.browExpression === 'surprised' ? config.browExpressionIntensity : 0;
    const winkVal = config.eyeExpression === 'wink' ? config.eyeExpressionIntensity : 0;
    const mouthOpenVal = config.mouthExpression === 'open' ? config.mouthExpressionIntensity : 0;

    em.setValue('happy', happyVal);
    em.setValue('angry', angryVal);
    em.setValue('sad', sadVal);
    em.setValue('surprised', surprisedVal);
    em.setValue('blinkRight', winkVal);
    em.setValue('aa', mouthOpenVal);
  }
}

/**
 * Builds fitted 3D lower-body trousers/shorts/boots supplements for external models
 */
export function buildExternalLowerGarments(options: {
  pantsStyle: PantsStyleId;
  pantsColor: string;
  shoesStyle: ShoesStyleId;
  shoesColor: string;
  accentColor: string;
  bodyMetrics: ExternalVrmContext['bodyMetrics'];
  includePants?: boolean;
  includeShoes?: boolean;
}): {
  leftThighPants: THREE.Group;
  rightThighPants: THREE.Group;
  leftShinPants: THREE.Group;
  rightShinPants: THREE.Group;
  leftFootBoot: THREE.Group;
  rightFootBoot: THREE.Group;
} {
  const {
    pantsStyle,
    pantsColor,
    shoesStyle,
    shoesColor,
    accentColor,
    bodyMetrics,
    includePants = true,
    includeShoes = true,
  } = options;
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pantsColor),
    roughness: 0.62,
    metalness: 0.05,
    bumpMap: getSharedFabricWrinklesBumpMap(),
    bumpScale: 0.0036,
    side: THREE.DoubleSide,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shoesColor),
    roughness: 0.42,
    metalness: 0.16,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor),
    roughness: 0.25,
    metalness: 0.82,
  });

  const leftThighPants = new THREE.Group();
  const rightThighPants = new THREE.Group();
  const leftShinPants = new THREE.Group();
  const rightShinPants = new THREE.Group();
  const leftFootBoot = new THREE.Group();
  const rightFootBoot = new THREE.Group();

  const legWiden = pantsStyle === 'relaxed' ? 1.28 : pantsStyle === 'cargo' ? 1.20 : 1.08;
  const thighRTop = (0.076 * bodyMetrics.hipScale + 0.012) * legWiden;
  const thighRBot = (0.058 * bodyMetrics.hipScale + 0.010) * legWiden;
  const thighH = bodyMetrics.thighLen * (pantsStyle === 'shorts' ? 0.58 : 1.02);

  if (includePants) {
    for (const tg of [leftThighPants, rightThighPants]) {
      tg.name = 'CustomOutfitExtLeg';
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(thighRTop, thighRBot, thighH, 20),
        pantsMat,
      );
      mesh.position.set(0, -thighH * 0.5, 0);
      mesh.castShadow = true;
      tg.add(mesh);
    }

    if (pantsStyle === 'slim' || pantsStyle === 'relaxed' || pantsStyle === 'cargo') {
      const shinH = bodyMetrics.shinLen * 0.94;
      const shinRBot = 0.044 * bodyMetrics.hipScale * (pantsStyle === 'relaxed' ? 1.28 : 1.0);
      for (const sg of [leftShinPants, rightShinPants]) {
        sg.name = 'CustomOutfitExtLeg';
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(thighRBot, shinRBot, shinH, 20),
          pantsMat,
        );
        mesh.position.set(0, -shinH * 0.5, 0);
        mesh.castShadow = true;
        sg.add(mesh);
      }
    }
  }

  if (includeShoes) {
    for (const [sg, fg] of [
      [leftShinPants, leftFootBoot],
      [rightShinPants, rightFootBoot],
    ]) {
      fg.name = 'CustomOutfitExtLeg';
      if (shoesStyle === 'tall') {
        const cuffH = bodyMetrics.shinLen * 0.52;
        const bootShaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.054 * bodyMetrics.hipScale, 0.046 * bodyMetrics.hipScale, cuffH, 20),
          bootMat,
        );
        bootShaft.position.set(0, -bodyMetrics.shinLen + cuffH * 0.5, 0);
        bootShaft.castShadow = true;
        sg.add(bootShaft);

        const strap = new THREE.Mesh(
          new THREE.TorusGeometry(0.053 * bodyMetrics.hipScale, 0.004, 8, 20),
          accentMat,
        );
        strap.rotation.x = Math.PI / 2;
        strap.position.set(0, -bodyMetrics.shinLen + cuffH - 0.02, 0);
        sg.add(strap);
      }

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.052, 0.195), bootMat);
      sole.position.set(0, -0.02, 0.042);
      sole.castShadow = true;
      fg.add(sole);
    }
  }

  return {
    leftThighPants,
    rightThighPants,
    leftShinPants,
    rightShinPants,
    leftFootBoot,
    rightFootBoot,
  };
}
