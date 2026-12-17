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
import {
  getSharedBrushedMetalRoughnessMap,
  getSharedFabricNormalMap,
  getSharedFabricWrinklesBumpMap,
  getSharedLeatherMaps,
} from './proceduralTextures';
import {
  createTaperedLimbTube,
  mergeGroupMeshesByMaterial,
  sampleExternalTorsoSlice,
} from './characterParts';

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

export interface LimbProfileSample {
  length: number;
  radii: number[];
  localOffsets?: [number, number, number][];
}

export interface FootBoundsSample {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface TorsoSliceSample {
  y: number;
  cx: number;
  cz: number;
  rx: number;
  rzFront: number;
  rzBack: number;
  sectorRadii: number[];
}

export interface ShoulderSliceSample {
  x: number;
  cy: number;
  cz: number;
  ry: number;
  rz: number;
}

export interface ExternalVrmContext {
  sceneRoot: THREE.Object3D;
  meshBindWorldMatrices: Map<THREE.Object3D, THREE.Matrix4>;
  lastMorphSignature: string | null;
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
    headScaleVec: THREE.Vector3;
  };
  bodyMetrics: {
    torsoScale: number;
    shoulderScale: number;
    hipScale: number;
    armLenScale: number;
    thighLen: number;
    shinLen: number;
    hipsPos: THREE.Vector3;
    spinePos: THREE.Vector3;
    chestPos: THREE.Vector3;
    neckPos: THREE.Vector3;
    morphedBonePos: Partial<Record<VRMHumanBoneName, THREE.Vector3>>;
    torsoSlices: TorsoSliceSample[];
    shoulderSlices?: {
      left: ShoulderSliceSample[];
      right: ShoulderSliceSample[];
    };
    footBounds?: {
      left?: FootBoundsSample;
      right?: FootBoundsSample;
    };
    limbs: {
      leftUpperArm?: LimbProfileSample;
      leftLowerArm?: LimbProfileSample;
      rightUpperArm?: LimbProfileSample;
      rightLowerArm?: LimbProfileSample;
      leftUpperLeg?: LimbProfileSample;
      leftLowerLeg?: LimbProfileSample;
      rightUpperLeg?: LimbProfileSample;
      rightLowerLeg?: LimbProfileSample;
    };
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

  const meshBindWorldMatrices = new Map<THREE.Object3D, THREE.Matrix4>();
  sceneRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.updateMatrixWorld(true);
      meshBindWorldMatrices.set(obj, obj.matrixWorld.clone());
    }
  });

  const measured = measureExternalBodyMetrics(sceneRoot, rawBones, meshBindWorldMatrices);

  return {
    sceneRoot,
    meshBindWorldMatrices,
    lastMorphSignature: computeMorphSignature(sceneRoot),
    materials,
    separableHairObjects,
    hasOriginalHair,
    hasOriginalOutfit,
    hasMakeHumanMorphs,
    hasSeparateEyeMesh: measured.hasSeparateEyeMesh,
    rawBones,
    headAnchor: measured.headAnchor,
    bodyMetrics: measured.bodyMetrics,
  };
}

function computeMorphSignature(sceneRoot: THREE.Object3D): string {
  const parts: string[] = [];
  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const infl = obj.morphTargetInfluences;
    if (!infl || infl.length === 0) return;
    for (let i = 0; i < infl.length; i++) {
      if (Math.abs(infl[i]) > 0.002) {
        parts.push(`${i}:${infl[i].toFixed(3)}`);
      }
    }
  });
  return parts.join('|');
}

export function syncExternalContextMetrics(ctx: ExternalVrmContext, force = false): void {
  if (!ctx.hasMakeHumanMorphs && !force) return;
  const sig = computeMorphSignature(ctx.sceneRoot);
  if (!force && sig === ctx.lastMorphSignature) return;
  ctx.lastMorphSignature = sig;
  const measured = measureExternalBodyMetrics(
    ctx.sceneRoot,
    ctx.rawBones,
    ctx.meshBindWorldMatrices,
  );
  ctx.headAnchor = measured.headAnchor;
  ctx.bodyMetrics = measured.bodyMetrics;
}

function measureExternalBodyMetrics(
  sceneRoot: THREE.Object3D,
  rawBones: Partial<Record<VRMHumanBoneName, RawBoneSnapshot>>,
  meshBindWorldMatrices: Map<THREE.Object3D, THREE.Matrix4>,
): Pick<ExternalVrmContext, 'hasSeparateEyeMesh' | 'headAnchor' | 'bodyMetrics'> {
  // Collect morphed body vertices & compute per-bone skin-weighted morph offsets in canonical bind space
  const faceBox = new THREE.Box3();
  const eyeBox = new THREE.Box3();
  const rawVerts: { x: number; y: number; z: number; region: 'torso' | 'arm' | 'leg' | 'head' }[] = [];

  const nodeToBoneNames = new Map<THREE.Object3D, VRMHumanBoneName[]>();
  const boneDeltaSums = new Map<VRMHumanBoneName, { dx: number; dy: number; dz: number; wSum: number }>();
  for (const bName of Object.keys(rawBones) as VRMHumanBoneName[]) {
    const snap = rawBones[bName];
    if (!snap) continue;
    const list = nodeToBoneNames.get(snap.node) ?? [];
    list.push(bName);
    nodeToBoneNames.set(snap.node, list);
    boneDeltaSums.set(bName, { dx: 0, dy: 0, dz: 0, wSum: 0 });
  }

  const vTmp = new THREE.Vector3();
  const vBaseTmp = new THREE.Vector3();
  let maxVertY = -Infinity;

  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isSeparableHairMesh(obj) || isHairClassifiedChild(obj)) return;
    const n = obj.name.toLowerCase();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasEyeMat = mats.some((m) => m && /eye|iris/i.test(m.name || ''));
    const hasFaceMat = mats.some((m) => m && /face/i.test(m.name || ''));
    const isHeadMesh = n.includes('face') || n === 'head' || hasFaceMat;
    const bindMat = meshBindWorldMatrices.get(obj) ?? obj.matrixWorld;

    if (hasEyeMat || n.includes('eye')) {
      const box = obj.geometry?.boundingBox?.clone();
      if (box) {
        box.applyMatrix4(bindMat);
        eyeBox.union(box);
      } else {
        eyeBox.expandByObject(obj);
      }
    }
    if (isHeadMesh && !/cloth|wear|backpack|robo/i.test(n)) {
      const box = obj.geometry?.boundingBox?.clone();
      if (box) {
        box.applyMatrix4(bindMat);
        faceBox.union(box);
      } else {
        faceBox.expandByObject(obj);
      }
    }

    const isSkinOrBody =
      n === 'base' ||
      n.includes('body') ||
      n.includes('face') ||
      n === 'head' ||
      mats.some((m) => m && /skin|body|face|flesh/i.test(m.name || ''));
    if (!isSkinOrBody || hasEyeMat || /eyelash|eyebrow|teeth|tongue/i.test(n)) return;

    const geom = obj.geometry;
    const posAttr = geom?.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return;

    const skinIdxAttr = geom.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
    const skinWtAttr = geom.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
    const skelBones = (obj as THREE.SkinnedMesh).skeleton?.bones;
    const skelIdxToNames: (VRMHumanBoneName[] | undefined)[] | null =
      skelBones && skinIdxAttr && skinWtAttr
        ? skelBones.map((b) => nodeToBoneNames.get(b))
        : null;

    // Collect active morph targets (MakeHuman gender/weight/muscle/height deform GPU vertices in bind space)
    const morphPosAttrs = geom.morphAttributes?.position as THREE.BufferAttribute[] | undefined;
    const infl = obj.morphTargetInfluences;
    const isRelMorph = geom.morphTargetsRelative !== false;
    const activeMorphs: { attr: THREE.BufferAttribute; w: number }[] = [];
    if (morphPosAttrs && infl) {
      const len = Math.min(morphPosAttrs.length, infl.length);
      for (let mIdx = 0; mIdx < len; mIdx++) {
        const w = infl[mIdx];
        if (Math.abs(w) > 0.002 && morphPosAttrs[mIdx]) {
          activeMorphs.push({ attr: morphPosAttrs[mIdx], w });
        }
      }
    }

    const stride = posAttr.count > 28000 ? 2 : 1;
    for (let i = 0; i < posAttr.count; i += stride) {
      const bx = posAttr.getX(i);
      const by = posAttr.getY(i);
      const bz = posAttr.getZ(i);
      let lx = bx;
      let ly = by;
      let lz = bz;
      if (activeMorphs.length > 0) {
        for (let mIdx = 0; mIdx < activeMorphs.length; mIdx++) {
          const { attr, w } = activeMorphs[mIdx];
          if (isRelMorph) {
            lx += attr.getX(i) * w;
            ly += attr.getY(i) * w;
            lz += attr.getZ(i) * w;
          } else {
            lx += (attr.getX(i) - bx) * w;
            ly += (attr.getY(i) - by) * w;
            lz += (attr.getZ(i) - bz) * w;
          }
        }
      }
      vTmp.set(lx, ly, lz).applyMatrix4(bindMat);
      const { x, y, z } = vTmp;
      if (y > maxVertY) maxVertY = y;

      if (skelIdxToNames && skinIdxAttr && skinWtAttr && activeMorphs.length > 0) {
        vBaseTmp.set(bx, by, bz).applyMatrix4(bindMat);
        const ddx = x - vBaseTmp.x;
        const ddy = y - vBaseTmp.y;
        const ddz = z - vBaseTmp.z;
        for (let k = 0; k < 4; k++) {
          const wt = skinWtAttr.getComponent(i, k);
          if (wt <= 0.15) continue;
          const bIdx = skinIdxAttr.getComponent(i, k);
          const mappedNames = skelIdxToNames[bIdx];
          if (!mappedNames) continue;
          for (const bName of mappedNames) {
            const acc = boneDeltaSums.get(bName);
            if (acc) {
              acc.dx += ddx * wt;
              acc.dy += ddy * wt;
              acc.dz += ddz * wt;
              acc.wSum += wt;
            }
          }
        }
      }

      rawVerts.push({ x, y, z, region: 'torso' });
    }
  });

  // Resolve exact morphed joint positions for every skeleton bone
  const morphedBonePos: Partial<Record<VRMHumanBoneName, THREE.Vector3>> = {};
  for (const bName of Object.keys(rawBones) as VRMHumanBoneName[]) {
    const snap = rawBones[bName];
    if (!snap) continue;
    const acc = boneDeltaSums.get(bName);
    const pos = snap.worldBindPos.clone();
    if (acc && acc.wSum > 0.2) {
      pos.x += acc.dx / acc.wSum;
      pos.y += acc.dy / acc.wSum;
      pos.z += acc.dz / acc.wSum;
    }
    morphedBonePos[bName] = pos;
  }

  const hipsPos = morphedBonePos.hips?.clone() ?? new THREE.Vector3(0, 0.94, 0);
  const spinePos = morphedBonePos.spine?.clone() ?? new THREE.Vector3(0, 1.03, 0);
  const chestPos = morphedBonePos.chest?.clone() ?? new THREE.Vector3(0, 1.12, 0);
  const neckPos = morphedBonePos.neck?.clone() ?? new THREE.Vector3(0, 1.41, 0);
  const rawHeadPos = morphedBonePos.head?.clone() ?? new THREE.Vector3(0, 1.50, 0);

  const lShoulderX = morphedBonePos.leftUpperArm?.x ?? 0.17;
  const rShoulderX = morphedBonePos.rightUpperArm?.x ?? -0.17;
  const armCutX = Math.max(0.115, Math.min(Math.abs(lShoulderX), Math.abs(rShoulderX)) * 0.92);

  const distPointToSeg = (
    px: number,
    py: number,
    pz: number,
    a?: THREE.Vector3,
    b?: THREE.Vector3,
  ): number => {
    if (!a || !b) return Infinity;
    const ax = a.x;
    const ay = a.y;
    const az = a.z;
    const abx = b.x - ax;
    const aby = b.y - ay;
    const abz = b.z - az;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    if (abLenSq < 1e-6) return Math.hypot(px - ax, py - ay, pz - az);
    const t = THREE.MathUtils.clamp(
      ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq,
      0,
      1,
    );
    return Math.hypot(px - (ax + abx * t), py - (ay + aby * t), pz - (az + abz * t));
  };

  const bodyVerts = rawVerts;
  for (let i = 0; i < bodyVerts.length; i++) {
    const v = bodyVerts[i];
    if (v.y >= neckPos.y + 0.03) {
      v.region = 'head';
    } else {
      const armDist = Math.min(
        distPointToSeg(v.x, v.y, v.z, morphedBonePos.leftUpperArm, morphedBonePos.leftLowerArm),
        distPointToSeg(v.x, v.y, v.z, morphedBonePos.leftLowerArm, morphedBonePos.leftHand),
        distPointToSeg(v.x, v.y, v.z, morphedBonePos.rightUpperArm, morphedBonePos.rightLowerArm),
        distPointToSeg(v.x, v.y, v.z, morphedBonePos.rightLowerArm, morphedBonePos.rightHand),
      );
      const isOutsideTorsoWidth =
        Math.abs(v.x) > armCutX &&
        (v.y > spinePos.y + 0.02 || Math.abs(v.x) > Math.max(0.20, armCutX * 1.18));
      if (
        v.y < neckPos.y + 0.05 &&
        v.y > hipsPos.y - 0.38 &&
        (isOutsideTorsoWidth || (armDist < 0.125 && Math.abs(v.x) > armCutX * 0.80))
      ) {
        v.region = 'arm';
      } else if (v.y < hipsPos.y - 0.04) {
        v.region = 'leg';
      }
    }
  }

  if (rawHeadPos.y <= 0 && Number.isFinite(maxVertY)) {
    rawHeadPos.y = maxVertY - 0.16;
  }

  const hasSeparateEyeMesh = Boolean(!eyeBox.isEmpty() || (rawBones.leftEye && rawBones.rightEye));
  let headScaleFactor = 1.04;
  const headScaleVec = new THREE.Vector3(1.02, 1.02, 1.04);
  const skullCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.055, 0));
  const eyeCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.04, 0.08));

  const craniumCutY = Math.max(neckPos.y + 0.065, rawHeadPos.y + 0.024);
  const craniumVerts = bodyVerts.filter((v) => v.region === 'head' && v.y >= craniumCutY);

  if (craniumVerts.length > 20) {
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const v of craniumVerts) {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }

    const headCenterX = (minX + maxX) * 0.5;
    const headWidth = Math.max(0.12, maxX - minX);
    const headDepth = Math.max(0.14, maxZ - minZ);
    const crownTop = maxY;
    const midY = THREE.MathUtils.lerp(craniumCutY, crownTop, 0.42);
    const skullCy = THREE.MathUtils.clamp(crownTop - 0.114, midY - 0.015, crownTop - 0.088);
    const skullCz = (minZ + maxZ) * 0.5;

    skullCenterWorld.set(headCenterX, skullCy, skullCz);

    if (!eyeBox.isEmpty()) {
      eyeBox.getCenter(eyeCenterWorld);
    } else if (rawBones.leftEye && rawBones.rightEye) {
      eyeCenterWorld
        .copy(rawBones.leftEye.worldBindPos)
        .add(rawBones.rightEye.worldBindPos)
        .multiplyScalar(0.5);
    } else {
      eyeCenterWorld.set(headCenterX, skullCy - 0.004, maxZ - 0.024);
    }

    // Iterative clearance verification against superquadric skullPoint formula (r0 = 0.098)
    let sx = THREE.MathUtils.clamp((headWidth * 0.54) / 0.092, 0.85, 1.38);
    let sy = THREE.MathUtils.clamp((crownTop - skullCy + 0.008) / 0.111, 0.92, 1.35);
    let sz = THREE.MathUtils.clamp((headDepth * 0.53) / 0.102, 0.85, 1.42);

    for (let iter = 0; iter < 3; iter++) {
      let reqXZ = 1;
      let reqY = 1;
      for (const v of craniumVerts) {
        const dx = (v.x - skullCenterWorld.x) / sx;
        const dy = (v.y - skullCenterWorld.y) / sy;
        const dz = (v.z - skullCenterWorld.z) / sz;
        const ny = THREE.MathUtils.clamp(dy / (dy >= 0 ? 0.098 * 1.13 : 0.098 * 1.19), -0.6, 0.99);
        const horiz = Math.pow(Math.max(0.012, 1 - ny * ny), 0.42);
        const targetRx = 0.098 * (0.94 - Math.max(0, ny) * 0.05) * horiz;
        const targetRz = 0.098 * (dz < 0 ? 1.07 : 0.99) * horiz;
        const normR = Math.hypot(dx / Math.max(0.015, targetRx), dz / Math.max(0.015, targetRz));
        if (normR > 0.95 && dy > -0.02) {
          reqXZ = Math.max(reqXZ, (normR + 0.07) / 1.0);
        }
        const topSurfY = 0.098 * 1.13 * ny;
        if (dy > topSurfY - 0.005 && Math.hypot(dx, dz) < 0.065) {
          reqY = Math.max(reqY, (dy + 0.009) / Math.max(0.02, topSurfY));
        }
      }
      sx = THREE.MathUtils.clamp(sx * Math.min(1.16, reqXZ), 0.85, 1.42);
      sz = THREE.MathUtils.clamp(sz * Math.min(1.16, reqXZ), 0.85, 1.46);
      sy = THREE.MathUtils.clamp(sy * Math.min(1.12, reqY), 0.94, 1.38);
    }

    headScaleVec.set(sx, sy, sz);
    headScaleFactor = (sx + sy + sz) / 3;
  } else if (!faceBox.isEmpty()) {
    const faceSize = new THREE.Vector3();
    const faceCenter = new THREE.Vector3();
    faceBox.getSize(faceSize);
    faceBox.getCenter(faceCenter);
    headScaleFactor = THREE.MathUtils.clamp((faceSize.x / 0.196) * 1.02, 0.82, 1.42);
    headScaleVec.setScalar(headScaleFactor);
    if (!eyeBox.isEmpty()) {
      eyeBox.getCenter(eyeCenterWorld);
    } else {
      eyeCenterWorld.set(faceCenter.x, faceBox.max.y - 0.118 * headScaleFactor, faceBox.max.z - 0.015);
    }
    skullCenterWorld.set(
      faceCenter.x,
      faceBox.max.y - 0.108 * headScaleFactor,
      eyeCenterWorld.z - 0.076 * headScaleFactor,
    );
  }

  // Build 24-sector radial torso slices from hips to neck base for tight zero-clipping outfits
  const torsoSlices: TorsoSliceSample[] = [];
  const torsoMaxX = Math.max(0.21, armCutX * 1.20);
  const torsoVerts = bodyVerts.filter(
    (v) =>
      v.region === 'torso' &&
      v.y >= hipsPos.y - 0.10 &&
      v.y <= neckPos.y + 0.045 &&
      Math.abs(v.x) <= torsoMaxX,
  );
  const yStart = hipsPos.y - 0.055;
  const yEnd = Math.max(yStart + 0.25, neckPos.y + 0.014);
  const sliceCount = 20;
  const sectors = 24;

  for (let s = 0; s <= sliceCount; s++) {
    const wy = THREE.MathUtils.lerp(yStart, yEnd, s / sliceCount);
    const bandVerts = torsoVerts.filter((v) => Math.abs(v.y - wy) <= 0.028);
    if (bandVerts.length < 10) {
      const prev = torsoSlices[torsoSlices.length - 1];
      if (prev) {
        torsoSlices.push({ ...prev, y: wy, sectorRadii: [...prev.sectorRadii] });
      } else {
        torsoSlices.push({
          y: wy,
          cx: 0,
          cz: hipsPos.z,
          rx: 0.125,
          rzFront: 0.085,
          rzBack: 0.085,
          sectorRadii: new Array(sectors).fill(0.105),
        });
      }
      continue;
    }

    let sumX = 0;
    let sumZ = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const v of bandVerts) {
      sumX += v.x;
      sumZ += v.z;
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }
    const cx = sumX / bandVerts.length;
    const cz = sumZ / bandVerts.length;
    const rx = THREE.MathUtils.clamp((maxX - minX) * 0.5, 0.055, 0.23);
    const rzFront = THREE.MathUtils.clamp(maxZ - cz, 0.048, 0.19);
    const rzBack = THREE.MathUtils.clamp(cz - minZ, 0.048, 0.19);

    const sectorBuckets: number[][] = Array.from({ length: sectors }, () => []);
    for (const v of bandVerts) {
      const dx = v.x - cx;
      const dz = v.z - cz;
      let ang = Math.atan2(dz, dx);
      if (ang < 0) ang += Math.PI * 2;
      const sec = Math.min(sectors - 1, Math.floor((ang / (Math.PI * 2)) * sectors));
      sectorBuckets[sec].push(Math.hypot(dx, dz));
    }
    const rawRadii = sectorBuckets.map((b, idx) => {
      if (b.length === 0) {
        const a = (idx / sectors) * Math.PI * 2;
        return Math.min(
          0.24,
          Math.hypot(rx * Math.cos(a), (Math.sin(a) >= 0 ? rzFront : rzBack) * Math.sin(a)),
        );
      }
      b.sort((a, c) => a - c);
      return Math.min(0.24, b[Math.min(b.length - 1, Math.floor(b.length * 0.99))]);
    });
    const sectorRadii = rawRadii.map((r, i) => {
      const prev = rawRadii[(i - 1 + sectors) % sectors];
      const next = rawRadii[(i + 1) % sectors];
      return Math.max(r, 0.94 * Math.max(prev, next));
    });

    torsoSlices.push({ y: wy, cx, cz, rx, rzFront, rzBack, sectorRadii });
  }

  // Strictly region-scoped & morphed-bone-axis centered limb measurement (eliminates sleeve drooping!)
  const measureLimbSegment = (
    p0: THREE.Vector3 | undefined,
    p1: THREE.Vector3 | undefined,
    regionFilter: 'arm' | 'leg',
    sideSign: 1 | -1,
    fallbackR: number,
    fallbackLen: number,
  ): LimbProfileSample => {
    if (!p0 || !p1) {
      return { length: fallbackLen, radii: [fallbackR, fallbackR * 0.9, fallbackR * 0.82, fallbackR * 0.74] };
    }
    const axis = p1.clone().sub(p0);
    const length = Math.max(0.14, axis.length());
    axis.normalize();

    const pivotInvQuat = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis)
      .invert();

    const segVerts = bodyVerts.filter((v) => {
      if (v.region !== regionFilter) return false;
      if (sideSign > 0 ? v.x < 0.01 : v.x > -0.01) return false;
      const dx = v.x - p0.x;
      const dy = v.y - p0.y;
      const dz = v.z - p0.z;
      const proj = dx * axis.x + dy * axis.y + dz * axis.z;
      if (proj < -0.025 || proj > length + 0.018) return false;
      const radial = Math.hypot(dx - axis.x * proj, dy - axis.y * proj, dz - axis.z * proj);
      return radial < fallbackR * (regionFilter === 'arm' ? 1.95 : 2.55);
    });

    const bands = 5;
    const radii: number[] = [];
    const localOffsets: [number, number, number][] = [];
    const perpTmp = new THREE.Vector3();

    for (let b = 0; b < bands; b++) {
      const targetProj =
        b === 0 && regionFilter === 'arm' ? length * 0.10 : (b / (bands - 1)) * length;
      const bandWindow = b === 0 || b === bands - 1 ? length * 0.13 : length * 0.18;
      const bandPerps: [number, number, number][] = [];
      for (const v of segVerts) {
        const dx = v.x - p0.x;
        const dy = v.y - p0.y;
        const dz = v.z - p0.z;
        const proj = dx * axis.x + dy * axis.y + dz * axis.z;
        if (Math.abs(proj - targetProj) <= bandWindow) {
          bandPerps.push([
            dx - axis.x * proj,
            dy - axis.y * proj,
            dz - axis.z * proj,
          ]);
        }
      }
      if (bandPerps.length >= 4) {
        let minPx = Infinity;
        let maxPx = -Infinity;
        let minPy = Infinity;
        let maxPy = -Infinity;
        let minPz = Infinity;
        let maxPz = -Infinity;
        for (const [px, py, pz] of bandPerps) {
          if (px < minPx) minPx = px;
          if (px > maxPx) maxPx = px;
          if (py < minPy) minPy = py;
          if (py > maxPy) maxPy = py;
          if (pz < minPz) minPz = pz;
          if (pz > maxPz) maxPz = pz;
        }
        const cx = (minPx + maxPx) * 0.5;
        const cy = (minPy + maxPy) * 0.5;
        const cz = (minPz + maxPz) * 0.5;

        const centeredDists = bandPerps
          .map(([px, py, pz]) => Math.hypot(px - cx, py - cy, pz - cz))
          .sort((a, c) => a - c);
        const pct = regionFilter === 'arm' ? 0.88 : 0.90;
        const rSample = centeredDists[Math.min(centeredDists.length - 1, Math.floor(centeredDists.length * pct))];
        const maxMult = regionFilter === 'arm' ? (b === 0 ? 1.15 : 1.16) : 1.32;
        radii.push(THREE.MathUtils.clamp(rSample, fallbackR * 0.74, fallbackR * maxMult));

        perpTmp.set(cx, cy, cz).applyQuaternion(pivotInvQuat);
        localOffsets.push([
          THREE.MathUtils.clamp(perpTmp.x, -0.022, 0.022),
          0,
          THREE.MathUtils.clamp(perpTmp.z, -0.022, 0.022),
        ]);
      } else {
        const taper = 1 - (b / (bands - 1)) * 0.24;
        radii.push(fallbackR * taper);
        localOffsets.push([0, 0, 0]);
      }
    }
    return { length, radii, localOffsets };
  };

  // Measure body segment ratios using morphed positions
  const torsoLen = Math.max(0.28, neckPos.y - hipsPos.y);
  const torsoScale = THREE.MathUtils.clamp(torsoLen / 0.44, 0.78, 1.32);

  const shoulderSpan = Math.max(0.22, Math.abs(lShoulderX - rShoulderX));
  const shoulderScale = THREE.MathUtils.clamp(shoulderSpan / 0.32, 0.78, 1.35);

  const lHipX = morphedBonePos.leftUpperLeg?.x ?? 0.1;
  const rHipX = morphedBonePos.rightUpperLeg?.x ?? -0.1;
  const hipSpan = Math.max(0.12, Math.abs(lHipX - rHipX));
  const hipScale = THREE.MathUtils.clamp(hipSpan / 0.185, 0.80, 1.35);

  const lHandPos = morphedBonePos.leftHand;
  const lArmPos = morphedBonePos.leftUpperArm;
  const armLen = lHandPos && lArmPos ? lHandPos.distanceTo(lArmPos) : 0.48;
  const armLenScale = THREE.MathUtils.clamp(armLen / 0.48, 0.75, 1.35);

  const lLegPos = morphedBonePos.leftUpperLeg;
  const lKneePos = morphedBonePos.leftLowerLeg;
  const lFootPos = morphedBonePos.leftFoot;
  const thighLen = lLegPos && lKneePos ? Math.max(0.26, lLegPos.distanceTo(lKneePos)) : 0.40;
  const shinLen = lKneePos && lFootPos ? Math.max(0.26, lKneePos.distanceTo(lFootPos)) : 0.40;

  const limbs = {
    leftUpperArm: measureLimbSegment(morphedBonePos.leftUpperArm, morphedBonePos.leftLowerArm, 'arm', 1, 0.048, 0.25),
    leftLowerArm: measureLimbSegment(morphedBonePos.leftLowerArm, morphedBonePos.leftHand, 'arm', 1, 0.038, 0.23),
    rightUpperArm: measureLimbSegment(morphedBonePos.rightUpperArm, morphedBonePos.rightLowerArm, 'arm', -1, 0.048, 0.25),
    rightLowerArm: measureLimbSegment(morphedBonePos.rightLowerArm, morphedBonePos.rightHand, 'arm', -1, 0.038, 0.23),
    leftUpperLeg: measureLimbSegment(morphedBonePos.leftUpperLeg, morphedBonePos.leftLowerLeg, 'leg', 1, 0.074, thighLen),
    leftLowerLeg: measureLimbSegment(morphedBonePos.leftLowerLeg, morphedBonePos.leftFoot, 'leg', 1, 0.052, shinLen),
    rightUpperLeg: measureLimbSegment(morphedBonePos.rightUpperLeg, morphedBonePos.rightLowerLeg, 'leg', -1, 0.074, thighLen),
    rightLowerLeg: measureLimbSegment(morphedBonePos.rightLowerLeg, morphedBonePos.rightFoot, 'leg', -1, 0.052, shinLen),
  };

  const measureFootBounds = (fp: THREE.Vector3 | undefined, sideSign: 1 | -1): FootBoundsSample | undefined => {
    if (!fp) return undefined;
    const verts = bodyVerts.filter(
      (v) =>
        v.region === 'leg' &&
        (sideSign > 0 ? v.x > 0.01 : v.x < -0.01) &&
        v.y <= fp.y + 0.036 &&
        Math.abs(v.x - fp.x) < 0.115 &&
        Math.abs(v.z - fp.z) < 0.26,
    );
    if (verts.length < 8) return undefined;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const v of verts) {
      const dx = v.x - fp.x;
      const dy = v.y - fp.y;
      const dz = v.z - fp.z;
      if (dx < minX) minX = dx;
      if (dx > maxX) maxX = dx;
      if (dy < minY) minY = dy;
      if (dy > maxY) maxY = dy;
      if (dz < minZ) minZ = dz;
      if (dz > maxZ) maxZ = dz;
    }
    return { minX, maxX, minY, maxY, minZ, maxZ };
  };

  const footBounds = {
    left: measureFootBounds(morphedBonePos.leftFoot, 1),
    right: measureFootBounds(morphedBonePos.rightFoot, -1),
  };

  // Measure anatomical shoulder ridge contours from collarbone out to morphed outer-arm deltoid
  const measureShoulderRidge = (sideSign: 1 | -1): ShoulderSliceSample[] => {
    const armPos = sideSign > 0 ? morphedBonePos.leftUpperArm : morphedBonePos.rightUpperArm;
    const shX = Math.abs((armPos?.x ?? sideSign * 0.17) - chestPos.x);
    const shY = armPos?.y ?? neckPos.y - 0.092;
    const minBandY = shY - 0.048;
    const maxBandY = neckPos.y + 0.032;
    const xStations = [
      0.056,
      0.092,
      Math.min(shX * 0.78, 0.128),
      Math.max(shX * 0.94, 0.158),
      Math.max(shX + 0.022, 0.186),
    ];
    const out: ShoulderSliceSample[] = [];

    for (let s = 0; s < xStations.length; s++) {
      const targetX = sideSign * xStations[s];
      const maxAllowY = neckPos.y + (s === 0 ? 0.024 : s === 1 ? 0.014 : 0.008);
      const bandVerts = bodyVerts.filter(
        (v) =>
          (v.region === 'torso' || v.region === 'arm') &&
          Math.abs(v.x - targetX) <= 0.024 &&
          v.y >= minBandY &&
          v.y <= Math.min(maxBandY, maxAllowY),
      );
      if (bandVerts.length >= 4) {
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const v of bandVerts) {
          if (v.y < minY) minY = v.y;
          if (v.y > maxY) maxY = v.y;
          if (v.z < minZ) minZ = v.z;
          if (v.z > maxZ) maxZ = v.z;
        }
        const isOuter = s >= xStations.length - 2;
        const maxRy = isOuter ? 0.064 : 0.072;
        out.push({
          x: targetX,
          cy: (minY + maxY) * 0.5,
          cz: (minZ + maxZ) * 0.5,
          ry: THREE.MathUtils.clamp((maxY - minY) * 0.52, 0.044, maxRy),
          rz: THREE.MathUtils.clamp((maxZ - minZ) * 0.52, 0.056, isOuter ? 0.076 : 0.104),
        });
      } else {
        out.push({
          x: targetX,
          cy: THREE.MathUtils.lerp(neckPos.y - 0.02, shY + 0.004, s / (xStations.length - 1)),
          cz: chestPos.z + 0.012,
          ry: 0.052,
          rz: 0.076,
        });
      }
    }
    return out;
  };

  const shoulderSlices = {
    left: measureShoulderRidge(1),
    right: measureShoulderRidge(-1),
  };

  return {
    hasSeparateEyeMesh,
    headAnchor: { skullCenterWorld, eyeCenterWorld, headScaleFactor, headScaleVec },
    bodyMetrics: {
      torsoScale,
      shoulderScale,
      hipScale,
      armLenScale,
      thighLen,
      shinLen,
      hipsPos,
      spinePos,
      chestPos,
      neckPos,
      morphedBonePos,
      torsoSlices,
      shoulderSlices,
      footBounds,
      limbs,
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
      const rel = THREE.MathUtils.clamp(lum / refLum, 0.35, 1.04);
      dst[i] = Math.min(255, Math.round((tR * rel + warmth * 0.14) * 255));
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
    roughness?: number;
    envMapIntensity?: number;
    clearcoat?: number;
    map?: THREE.Texture | null;
    shadeMultiplyTexture?: THREE.Texture | null;
    needsUpdate?: boolean;
  };
  if (!anyMat.color) return;

  if (mode === 'eye') {
    if (typeof anyMat.roughness === 'number') anyMat.roughness = 0.07;
    if (typeof anyMat.envMapIntensity === 'number') anyMat.envMapIntensity = 0.85;
  } else if (mode === 'skin') {
    if (typeof anyMat.roughness === 'number') anyMat.roughness = 0.74;
    if (typeof anyMat.envMapIntensity === 'number') anyMat.envMapIntensity = 0.26;
  }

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
    const anyMat = mat as THREE.Material & { roughness?: number; envMapIntensity?: number };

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
            const hCol = new THREE.Color(config.hairColor);
            const hLum = 0.299 * hCol.r + 0.587 * hCol.g + 0.114 * hCol.b;
            const browHex =
              hLum > 0.36
                ? `#${hCol.clone().lerp(new THREE.Color('#271e24'), THREE.MathUtils.clamp((hLum - 0.28) * 1.15, 0.45, 0.72)).getHexString()}`
                : config.hairColor;
            applyVividMaterialOverride(mat, snap, browHex, 'vivid');
            if (typeof anyMat.envMapIntensity === 'number') anyMat.envMapIntensity = 0.22;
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
            applyVividMaterialOverride(mat, snap, '#101018', 'vivid');
            if (typeof anyMat.envMapIntensity === 'number') anyMat.envMapIntensity = 0.2;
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
          if (typeof anyMat.envMapIntensity === 'number') anyMat.envMapIntensity = 0.38;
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
          if (snap.isCornea && typeof anyMat.roughness === 'number') {
            anyMat.roughness = 0.05;
          }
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

  // Face shape & jaw morphs (crisp anime V-line aesthetics)
  let cheek = -0.10;
  let jaw = (config.jawWidth - 1) * 1.65 - 0.22;
  let chin = 0.24;
  let forehead = 0;
  if (config.faceShape === 'round') {
    cheek = 0.72;
    jaw = (config.jawWidth - 1) * 1.65 + 0.42;
    chin = -0.35;
    forehead = 0.28;
  } else if (config.faceShape === 'sharp') {
    cheek = -0.36;
    jaw = (config.jawWidth - 1) * 1.65 - 0.85;
    chin = 0.64;
  } else if (config.faceShape === 'oval') {
    cheek = 0.20;
    jaw = (config.jawWidth - 1) * 1.65 - 0.35;
    chin = 0.28;
  } else if (config.faceShape === 'heart') {
    forehead = 0.56;
    cheek = 0.46;
    jaw = (config.jawWidth - 1) * 1.65 - 0.80;
    chin = 0.42;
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
          (0.95 + config.eyeSize * 0.40) * (side > 0 ? config.leftEyeSize : config.rightEyeSize);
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
 * Builds fitted 3D lower-body trousers/shorts/skirt-bridge & 6 distinct shoe styles for external models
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
  hipsPelvisPants: THREE.Group;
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

  const pColor = new THREE.Color(pantsColor);
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: pColor,
    roughness: 0.62,
    metalness: 0.05,
    normalMap: getSharedFabricNormalMap(),
    normalScale: new THREE.Vector2(0.32, 0.32),
    bumpMap: getSharedFabricWrinklesBumpMap(),
    bumpScale: 0.0038,
    sheen: 0.36,
    sheenRoughness: 0.68,
    sheenColor: pColor.clone().lerp(new THREE.Color('#ffffff'), 0.24),
    side: THREE.DoubleSide,
  });
  const leatherMaps = getSharedLeatherMaps();
  const isTextileShoe = shoesStyle === 'sneakers';
  const bootMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(shoesColor),
    roughness: isTextileShoe ? 0.58 : 0.40,
    metalness: isTextileShoe ? 0.05 : 0.14,
    bumpMap: isTextileShoe ? getSharedFabricWrinklesBumpMap() : leatherMaps.bumpMap,
    bumpScale: 0.004,
    roughnessMap: isTextileShoe ? undefined : leatherMaps.roughnessMap,
    clearcoat: isTextileShoe ? 0.0 : 0.22,
    clearcoatRoughness: 0.36,
    sheen: isTextileShoe ? 0.35 : 0.08,
    side: THREE.DoubleSide,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shoesStyle === 'sneakers' ? '#f1f5f9' : '#121218'),
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentColor),
    roughness: 0.24,
    metalness: 0.88,
    roughnessMap: getSharedBrushedMetalRoughnessMap(),
    anisotropy: 0.72,
    clearcoat: 0.14,
  });

  const hipsPelvisPants = new THREE.Group();
  hipsPelvisPants.name = 'CustomOutfitExtPelvis';
  const leftThighPants = new THREE.Group();
  const rightThighPants = new THREE.Group();
  const leftShinPants = new THREE.Group();
  const rightShinPants = new THREE.Group();
  const leftFootBoot = new THREE.Group();
  const rightFootBoot = new THREE.Group();

  const legWiden =
    pantsStyle === 'relaxed'
      ? 1.18
      : pantsStyle === 'cargo'
        ? 1.11
        : pantsStyle === 'shorts'
          ? 1.02
          : 1.04;
  const clrThigh =
    pantsStyle === 'relaxed'
      ? 0.015
      : pantsStyle === 'cargo'
        ? 0.013
        : pantsStyle === 'shorts'
          ? 0.009
          : 0.012;
  const clrShin = pantsStyle === 'relaxed' ? 0.016 : 0.012;

  if (includePants) {
    // Sleek pelvis / waistband bridge shell inside hips space (kept compact above skirt drop when skirt is active)
    const slices = bodyMetrics.torsoSlices;
    const hipsPos = bodyMetrics.hipsPos;
    if (slices.length >= 2) {
      const pelvisHeights =
        pantsStyle === 'skirt'
          ? [hipsPos.y + 0.004, hipsPos.y + 0.036, hipsPos.y + 0.072]
          : [hipsPos.y - 0.082, hipsPos.y - 0.020, hipsPos.y + 0.026, hipsPos.y + 0.076];
      const segs = slices[0].sectorRadii.length;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const clrPelvis =
        pantsStyle === 'skirt' ? 0.008 : pantsStyle === 'relaxed' ? 0.015 : 0.012;

      for (let i = 0; i < pelvisHeights.length; i++) {
        const wy = pelvisHeights[i];
        const sl = sampleExternalTorsoSlice(slices, wy);
        const v = i / (pelvisHeights.length - 1);
        const yLocal = wy - hipsPos.y;
        const dx = sl.cx - hipsPos.x;
        const dz = sl.cz - hipsPos.z;
        for (let j = 0; j <= segs; j++) {
          const u = j / segs;
          const jj = j % segs;
          const a = (jj / segs) * Math.PI * 2;
          const r = sl.radiusAt(a) + clrPelvis;
          positions.push(dx + Math.cos(a) * r, yLocal, dz + Math.sin(a) * r);
          uvs.push(u, v);
        }
      }
      const stride = segs + 1;
      for (let i = 0; i < pelvisHeights.length - 1; i++) {
        for (let j = 0; j < segs; j++) {
          const a = i * stride + j;
          const b = i * stride + j + 1;
          const c = (i + 1) * stride + j + 1;
          const d = (i + 1) * stride + j;
          indices.push(a, d, b, b, d, c);
        }
      }
      const pelvisGeom = new THREE.BufferGeometry();
      pelvisGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      pelvisGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      pelvisGeom.setIndex(indices);
      pelvisGeom.computeVertexNormals();
      const pelvisMesh = new THREE.Mesh(pelvisGeom, pantsMat);
      pelvisMesh.castShadow = true;
      hipsPelvisPants.add(pelvisMesh);

      // Sleek anatomical crotch gusset bridging cleanly between pelvis & both thighs (eliminates groin skin gap across all heights!)
      if (pantsStyle !== 'skirt') {
        const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.125, 0.172), pantsMat);
        gusset.position.set(0, -0.068, 0.004);
        gusset.castShadow = true;
        hipsPelvisPants.add(gusset);
      }
    }

    if (pantsStyle !== 'skirt') {
      const lProf = bodyMetrics.limbs.leftUpperLeg;
      const rProf = bodyMetrics.limbs.rightUpperLeg;
      const thighLenFactor = pantsStyle === 'shorts' ? 0.50 : 1.03;

      for (const [tg, prof, side] of [
        [leftThighPants, lProf, 1],
        [rightThighPants, rProf, -1],
      ] as [THREE.Group, LimbProfileSample | undefined, number][]) {
        tg.name = 'CustomOutfitExtLeg';
        const rawRadii = prof?.radii ?? [0.074, 0.068, 0.062, 0.056, 0.050];
        const segLen = (prof?.length ?? bodyMetrics.thighLen) * thighLenFactor;
        const baseRadii = pantsStyle === 'shorts' ? rawRadii.slice(0, 3) : [...rawRadii];
        const usedRadii = baseRadii.map((r, idx) =>
          idx === 0
            ? r * 1.02
            : idx === 1
              ? r * (0.94 + 0.06 / Math.max(1, legWiden))
              : r,
        );
        const usedOffsets = pantsStyle === 'shorts' ? prof?.localOffsets?.slice(0, 3) : prof?.localOffsets;
        const geom = createTaperedLimbTube(usedRadii, segLen, clrThigh, legWiden, 24, 0.012, usedOffsets);
        const mesh = new THREE.Mesh(geom, pantsMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tg.add(mesh);

        const offTop = usedOffsets?.[0] ?? [0, 0, 0];
        const topCap = new THREE.Mesh(
          new THREE.SphereGeometry(usedRadii[0] * Math.min(legWiden, 1.08) + clrThigh * 0.4, 16, 12),
          pantsMat,
        );
        topCap.scale.set(1.06, 0.52, 1.06);
        topCap.position.set(offTop[0] - side * 0.012, offTop[1] + 0.004, offTop[2] + 0.004);
        tg.add(topCap);

        if (pantsStyle !== 'shorts') {
          const offBot = usedOffsets?.[usedOffsets.length - 1] ?? [0, 0, 0];
          const kneeCap = new THREE.Mesh(
            new THREE.SphereGeometry((usedRadii[usedRadii.length - 1] * legWiden + clrThigh) * 0.98, 16, 12),
            pantsMat,
          );
          kneeCap.position.set(offBot[0], -segLen * 0.97 + offBot[1], offBot[2]);
          tg.add(kneeCap);
        }
      }

      if (pantsStyle === 'slim' || pantsStyle === 'relaxed' || pantsStyle === 'cargo') {
        const lShin = bodyMetrics.limbs.leftLowerLeg;
        const rShin = bodyMetrics.limbs.rightLowerLeg;
        for (const [sg, prof] of [
          [leftShinPants, lShin],
          [rightShinPants, rShin],
        ] as [THREE.Group, LimbProfileSample | undefined][]) {
          sg.name = 'CustomOutfitExtLeg';
          const radii = prof?.radii ?? [0.054, 0.050, 0.045, 0.040, 0.036];
          const segLen = (prof?.length ?? bodyMetrics.shinLen) * 0.95;
          const geom = createTaperedLimbTube(
            radii,
            segLen,
            clrShin,
            legWiden,
            24,
            0.008,
            prof?.localOffsets,
          );
          const mesh = new THREE.Mesh(geom, pantsMat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          sg.add(mesh);
        }
      }
    }
  }

  if (includeShoes) {
    // Sleek sculpted curved outsole + 7-station sloped anatomical shoe upper (zero boxy toe blocks!)
    const createSoleGeom = (w: number, len: number, h: number): THREE.BufferGeometry => {
      const hw = w * 0.5;
      const hl = len * 0.5;
      const heelW = hw * 0.78;
      const toeW = hw * 0.68;
      const shape = new THREE.Shape();
      shape.moveTo(0, -hl);
      shape.bezierCurveTo(heelW * 0.92, -hl, hw, -hl * 0.42, hw, hl * 0.14);
      shape.bezierCurveTo(hw, hl * 0.68, toeW * 0.9, hl, 0, hl);
      shape.bezierCurveTo(-toeW * 0.9, hl, -hw, hl * 0.68, -hw, hl * 0.14);
      shape.bezierCurveTo(-hw, -hl * 0.42, -heelW * 0.92, -hl, 0, -hl);

      const bevel = 0.002;
      const depth = Math.max(0.004, h - bevel * 2);
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        curveSegments: 14,
      });
      geom.rotateX(Math.PI / 2);
      geom.translate(0, depth + bevel, 0);
      geom.computeVertexNormals();
      return geom;
    };

    const createSlopedShoeUpperGeom = (
      cx: number,
      yBase: number,
      zBack: number,
      zFront: number,
      maxW: number,
      collarH: number,
      instepH: number,
      toeH: number,
    ): THREE.BufferGeometry => {
      const stations = [
        { t: 0.0, w: maxW * 0.28, h: collarH * 0.72 },
        { t: 0.10, w: maxW * 0.44, h: collarH },
        { t: 0.30, w: maxW * 0.47, h: collarH * 0.90 },
        { t: 0.52, w: maxW * 0.50, h: instepH },
        { t: 0.74, w: maxW * 0.52, h: Math.max(instepH * 0.78, toeH * 1.12) },
        { t: 0.88, w: maxW * 0.48, h: toeH },
        { t: 0.96, w: maxW * 0.36, h: toeH * 0.78 },
        { t: 1.0, w: 0.012, h: 0.012 },
      ];
      const archSegs = 14;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        const z = THREE.MathUtils.lerp(zBack, zFront, st.t);
        for (let j = 0; j <= archSegs; j++) {
          const u = j / archSegs;
          const theta = u * Math.PI;
          const x = cx - Math.cos(theta) * st.w;
          const y = yBase + Math.pow(Math.sin(theta), 0.56) * st.h;
          positions.push(x, y, z);
          uvs.push(u, st.t);
        }
      }

      const stride = archSegs + 1;
      for (let i = 0; i < stations.length - 1; i++) {
        for (let j = 0; j < archSegs; j++) {
          const a = i * stride + j;
          const b = i * stride + j + 1;
          const c = (i + 1) * stride + j + 1;
          const d = (i + 1) * stride + j;
          indices.push(a, d, b, b, d, c);
        }
      }

      // Close rear heel seam cleanly
      const backCenterIdx = positions.length / 3;
      positions.push(cx, yBase + collarH * 0.34, zBack - 0.004);
      uvs.push(0.5, 0);
      for (let j = 0; j < archSegs; j++) {
        indices.push(backCenterIdx, j, j + 1);
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      return geom;
    };

    for (const [sg, fg, shinProf, fBound] of [
      [leftShinPants, leftFootBoot, bodyMetrics.limbs.leftLowerLeg, bodyMetrics.footBounds?.left],
      [rightShinPants, rightFootBoot, bodyMetrics.limbs.rightLowerLeg, bodyMetrics.footBounds?.right],
    ] as [THREE.Group, THREE.Group, LimbProfileSample | undefined, FootBoundsSample | undefined][]) {
      fg.name = 'CustomOutfitExtLeg';
      const shinLen = shinProf?.length ?? bodyMetrics.shinLen;
      const shinRadii = shinProf?.radii ?? [0.052, 0.048, 0.044, 0.040, 0.036];
      const shinOffs = shinProf?.localOffsets;
      const ankleR = shinRadii[shinRadii.length - 1] + 0.008;
      const ankleOff = shinOffs?.[shinOffs.length - 1] ?? [0, 0, 0];

      const fb = fBound ?? {
        minX: -0.046,
        maxX: 0.046,
        minY: -0.078,
        maxY: 0.014,
        minZ: -0.052,
        maxZ: 0.162,
      };
      const padX = 0.011;
      const padZFront = 0.016;
      const padZBack = 0.009;
      const padYBot = 0.005;

      const xMin = fb.minX - padX;
      const xMax = fb.maxX + padX;
      const zMin = fb.minZ - padZBack;
      const zMax = fb.maxZ + padZFront;
      const yMin = fb.minY - padYBot;

      const footCx = (xMin + xMax) * 0.5;
      const footW = THREE.MathUtils.clamp(xMax - xMin, 0.098, 0.132);
      const footCz = (zMin + zMax) * 0.5;
      const footLen = THREE.MathUtils.clamp(zMax - zMin, 0.215, 0.285);

      if (shoesStyle === 'tall') {
        const cuffRatio = 0.56;
        const cuffH = shinLen * cuffRatio;
        const shaftRadii = shinRadii.slice(2);
        const shaftOffs = shinOffs ? shinOffs.slice(2) : undefined;
        const shaftGeom = createTaperedLimbTube(
          shaftRadii,
          cuffH,
          0.012,
          1.03,
          22,
          0.006,
          shaftOffs,
        );
        const bootShaft = new THREE.Mesh(shaftGeom, bootMat);
        bootShaft.position.set(0, -(shinLen - cuffH), 0);
        bootShaft.castShadow = true;
        sg.add(bootShaft);

        const topOff = shaftOffs?.[0] ?? [0, 0, 0];
        const strap = new THREE.Mesh(
          new THREE.TorusGeometry(shaftRadii[0] * 1.03 + 0.014, 0.004, 8, 22),
          accentMat,
        );
        strap.rotation.x = Math.PI / 2;
        strap.position.set(topOff[0], -(shinLen - cuffH) - 0.010, topOff[2]);
        sg.add(strap);
      } else if (shoesStyle === 'combat') {
        const cuffRatio = 0.30;
        const cuffH = shinLen * cuffRatio;
        const shaftRadii = shinRadii.slice(3);
        const shaftOffs = shinOffs ? shinOffs.slice(3) : undefined;
        const shaftGeom = createTaperedLimbTube(
          shaftRadii,
          cuffH,
          0.012,
          1.05,
          20,
          0.006,
          shaftOffs,
        );
        const combatShaft = new THREE.Mesh(shaftGeom, bootMat);
        combatShaft.position.set(0, -(shinLen - cuffH), 0);
        combatShaft.castShadow = true;
        sg.add(combatShaft);

        const laceR = shaftRadii[0] * 1.05 + 0.013;
        const laceOff = shaftOffs?.[shaftOffs.length - 1] ?? [0, 0, 0];
        for (let b = 0; b < 3; b++) {
          const lace = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0045, 0.010), accentMat);
          lace.position.set(laceOff[0], -shinLen + 0.028 + b * 0.028, laceOff[2] + laceR);
          sg.add(lace);
        }
      }

      if (shoesStyle === 'sandals') {
        const soleH = 0.013;
        const baseSole = new THREE.Mesh(
          createSoleGeom(footW * 0.94, footLen * 0.95, soleH),
          bootMat,
        );
        baseSole.position.set(footCx, yMin, footCz);
        baseSole.castShadow = true;
        fg.add(baseSole);

        for (const side of [-1, 1]) {
          const thong = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.007, footLen * 0.44), accentMat);
          thong.position.set(footCx + side * footW * 0.16, yMin + soleH + 0.018, footCz + footLen * 0.05);
          thong.rotation.y = side * -0.22;
          thong.rotation.x = 0.18;
          fg.add(thong);
        }
      } else {
        const isSneaker = shoesStyle === 'sneakers';
        const isLoafer = shoesStyle === 'loafers';
        const isTallOrCombat = shoesStyle === 'tall' || shoesStyle === 'combat';
        const soleH = shoesStyle === 'combat' ? 0.017 : isSneaker ? 0.016 : 0.012;

        const outSole = new THREE.Mesh(
          createSoleGeom(footW * 0.98, footLen * 0.98, soleH),
          soleMat,
        );
        outSole.position.set(footCx, yMin, footCz);
        outSole.castShadow = true;
        fg.add(outSole);

        const collarH = isTallOrCombat ? 0.088 : isSneaker ? 0.072 : 0.062;
        const instepH = isTallOrCombat ? 0.062 : 0.054;
        const toeH = shoesStyle === 'combat' ? 0.046 : 0.042;
        const vampUpper = new THREE.Mesh(
          createSlopedShoeUpperGeom(
            footCx,
            yMin + soleH * 0.65,
            footCz - footLen * 0.48,
            footCz + footLen * 0.49,
            footW * 0.96,
            collarH,
            instepH,
            toeH,
          ),
          bootMat,
        );
        vampUpper.castShadow = true;
        fg.add(vampUpper);

        if (isTallOrCombat) {
          const ankleSleeve = new THREE.Mesh(
            new THREE.CylinderGeometry(ankleR * 0.96, ankleR * 1.02, 0.040, 20),
            bootMat,
          );
          ankleSleeve.position.set(ankleOff[0], yMin + soleH + collarH * 0.72, ankleOff[2] - 0.004);
          fg.add(ankleSleeve);
        }

        if (isSneaker) {
          for (const side of [-1, 1]) {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, footLen * 0.36), accentMat);
            stripe.position.set(footCx + side * (footW * 0.42), yMin + soleH + 0.020, footCz + 0.01);
            stripe.rotation.x = 0.14;
            fg.add(stripe);
          }
        } else if (isLoafer) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(footW * 0.48, 0.007, 0.018), accentMat);
          bar.position.set(footCx, yMin + soleH + instepH * 0.78, footCz + footLen * 0.04);
          fg.add(bar);
        }
      }
    }
  }

  for (const partGroup of [
    hipsPelvisPants,
    leftThighPants,
    rightThighPants,
    leftShinPants,
    rightShinPants,
    leftFootBoot,
    rightFootBoot,
  ]) {
    mergeGroupMeshesByMaterial(partGroup);
  }

  return {
    hipsPelvisPants,
    leftThighPants,
    rightThighPants,
    leftShinPants,
    rightShinPants,
    leftFootBoot,
    rightFootBoot,
  };
}
