import * as THREE from 'three';
import { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { BODY_PRESETS } from '../data/catalogs';
import {
  CharacterConfig,
  ExternalColorOverrides,
  PantsStyleId,
  ShoesStyleId,
} from '../types/character';

export type MaterialSlotCategory =
  | 'hair'
  | 'skin'
  | 'eyeIris'
  | 'eyeStatic'
  | 'brow'
  | 'topOutfit'
  | 'bottomOutfit'
  | 'shoes'
  | 'accent';

interface MaterialSnapshot {
  category: MaterialSlotCategory;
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
  worldBindQuat: THREE.Quaternion;
  worldBindPos: THREE.Vector3;
}

export interface ExternalVrmContext {
  materials: Map<THREE.Material, MaterialSnapshot>;
  separableHairObjects: THREE.Object3D[];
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

function classifyMaterial(matName: string, meshName: string): MaterialSlotCategory {
  const name = `${matName} ${meshName}`.toLowerCase();

  if (/eye_?white|eyewhite|sclera|highlight|eyeline|mastuge|lash/i.test(name)) {
    return 'eyeStatic';
  }
  if (/brow|mayu/i.test(name)) {
    return 'brow';
  }
  if (/iris|pupil|hitomi/i.test(name) || (/eye/i.test(name) && !/eyeline|eyebrow/i.test(name))) {
    return 'eyeIris';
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
  if (/skin|face|body|head|neck|hada|flesh|mouth/i.test(name)) {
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

  sceneRoot.updateMatrixWorld(true);

  sceneRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Group) {
      if (isSeparableHairMesh(obj) && obj !== sceneRoot) {
        hairObjSet.add(obj);
      }
    }
    if (!(obj instanceof THREE.Mesh)) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let meshHasHairMat = false;
    for (const mat of mats) {
      if (!mat) continue;
      const category = classifyMaterial(mat.name || '', obj.name || '');
      if (category === 'hair') {
        meshHasHairMat = true;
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
    const node = vrm?.humanoid?.getRawBoneNode(bName) ?? sceneRoot.getObjectByName(bName) ?? null;
    if (node) {
      const worldBindQuat = new THREE.Quaternion();
      const worldBindPos = new THREE.Vector3();
      node.getWorldQuaternion(worldBindQuat);
      node.getWorldPosition(worldBindPos);
      rawBones[bName] = {
        node,
        restScale: node.scale.clone(),
        restPosition: node.position.clone(),
        worldBindQuat,
        worldBindPos,
      };
    }
  }

  // Measure actual face/head mesh bounds in world space at bind pose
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

  const rawHeadPos = rawBones.head?.worldBindPos ?? new THREE.Vector3(0, 1.4, 0);
  let headScaleFactor = 1.08;
  let skullCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.085, 0));
  let eyeCenterWorld = rawHeadPos.clone().add(new THREE.Vector3(0, 0.072, 0.075));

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
  }

  // Measure body segment ratios so KARINS 3D outfits fit snugly on any VRM
  const hipsY = rawBones.hips?.worldBindPos.y ?? 0.92;
  const chestY = (rawBones.chest || rawBones.spine)?.worldBindPos.y ?? 1.13;
  const neckY = rawBones.neck?.worldBindPos.y ?? 1.33;
  const torsoLen = Math.max(0.28, neckY - hipsY);
  const torsoScale = THREE.MathUtils.clamp(torsoLen / 0.42, 0.78, 1.32);

  const lShoulderX = rawBones.leftUpperArm?.worldBindPos.x ?? 0.16;
  const rShoulderX = rawBones.rightUpperArm?.worldBindPos.x ?? -0.16;
  const shoulderSpan = Math.max(0.22, Math.abs(lShoulderX - rShoulderX));
  const shoulderScale = THREE.MathUtils.clamp(shoulderSpan / 0.31, 0.78, 1.35);

  const lHipX = rawBones.leftUpperLeg?.worldBindPos.x ?? 0.09;
  const rHipX = rawBones.rightUpperLeg?.worldBindPos.x ?? -0.09;
  const hipSpan = Math.max(0.12, Math.abs(lHipX - rHipX));
  const hipScale = THREE.MathUtils.clamp(hipSpan / 0.18, 0.80, 1.35);

  const lHandPos = rawBones.leftHand?.worldBindPos;
  const lArmPos = rawBones.leftUpperArm?.worldBindPos;
  const armLen = lHandPos && lArmPos ? lHandPos.distanceTo(lArmPos) : 0.48;
  const armLenScale = THREE.MathUtils.clamp(armLen / 0.48, 0.75, 1.35);

  const lLegPos = rawBones.leftUpperLeg?.worldBindPos;
  const lKneePos = rawBones.leftLowerLeg?.worldBindPos;
  const lFootPos = rawBones.leftFoot?.worldBindPos;
  const thighLen = lLegPos && lKneePos ? Math.max(0.26, lLegPos.distanceTo(lKneePos)) : 0.40;
  const shinLen = lKneePos && lFootPos ? Math.max(0.26, lKneePos.distanceTo(lFootPos)) : 0.40;

  void chestY;

  return {
    materials,
    separableHairObjects,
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
 * onto an arbitrary raw VRM bone (even 90-degree rotated VRoid/Unity bones!).
 */
export function createBindAlignedBoneMount(
  snap: RawBoneSnapshot,
  worldOffset?: THREE.Vector3,
): THREE.Group {
  const mount = new THREE.Group();
  const invQuat = snap.worldBindQuat.clone().invert();
  mount.quaternion.copy(invQuat);
  if (worldOffset) {
    const localOffset = worldOffset.clone().applyQuaternion(invQuat);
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
  const key = `${mode}:${hexColor.toLowerCase()}`;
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

      // Preserve specular catchlights (bright & low saturation) and deep pupil blacks
      if (lum > 0.85 && sat < 0.22) {
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
      } else {
        const shade = lum < 0.09 ? lum * 3.5 : THREE.MathUtils.clamp(0.45 + (lum / Math.max(0.22, orig.avgLum)) * 0.72, 0.22, 1.45);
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
      // Preserve blush/lip warmth subtly while shifting skin tone
      const warmth = Math.max(0, r - (g + b) * 0.5);
      const rel = THREE.MathUtils.clamp(lum / refLum, 0.25, 1.25);
      dst[i] = Math.min(255, Math.round((tR * rel + warmth * 0.22) * 255));
      dst[i + 1] = Math.min(255, Math.round(tG * rel * 255));
      dst[i + 2] = Math.min(255, Math.round(tB * rel * 255));
      dst[i + 3] = a;
    }
  } else {
    // Vivid luma-preserving recolor so even dark skirts/boots/hair accept bright gold, white, crimson, cyan!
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
) {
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
        if (overrides.hair) {
          applyVividMaterialOverride(mat, snap, config.hairColor, 'vivid');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'skin':
        if (overrides.skin) {
          applyVividMaterialOverride(mat, snap, config.skinColor, 'skin');
        } else {
          restoreOriginalMaterial(mat, snap);
        }
        break;
      case 'eyeIris':
        if (overrides.eyes) {
          applyVividMaterialOverride(mat, snap, config.eyeColor, 'eye');
        } else {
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
      case 'eyeStatic':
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

/**
 * Maps anatomical world-space scale (sx, sy, sz) cleanly into a bone's local axes,
 * supporting 90-degree rotated VRoid/Unity bone spaces seamlessly!
 */
function worldScaleToLocalAxes(
  worldBindQuat: THREE.Quaternion,
  sx: number,
  sy: number,
  sz: number,
): THREE.Vector3 {
  const inv = worldBindQuat.clone().invert();
  const bx = new THREE.Vector3(1, 0, 0).applyQuaternion(inv);
  const by = new THREE.Vector3(0, 1, 0).applyQuaternion(inv);
  const bz = new THREE.Vector3(0, 0, 1).applyQuaternion(inv);
  return new THREE.Vector3(
    Math.abs(bx.x) * sx + Math.abs(by.x) * sy + Math.abs(bz.x) * sz,
    Math.abs(bx.y) * sx + Math.abs(by.y) * sy + Math.abs(bz.y) * sz,
    Math.abs(bx.z) * sx + Math.abs(by.z) * sy + Math.abs(bz.z) * sz,
  );
}

export function applyExternalVrmProportions(
  ctx: ExternalVrmContext,
  vrm: VRM | null,
  config: CharacterConfig,
) {
  const preset = BODY_PRESETS.find((p) => p.id === config.bodyPreset) ?? BODY_PRESETS[1];
  const rb = ctx.rawBones;

  // Reset all raw bones to rest first
  for (const key of Object.keys(rb) as VRMHumanBoneName[]) {
    const snap = rb[key];
    if (snap) {
      snap.node.scale.copy(snap.restScale);
      snap.node.position.copy(snap.restPosition);
    }
  }

  const weightFat = (config.weight - 0.22) * 0.34;
  const muscleBonus = preset.muscle * 0.08;

  const setAnatomicalScale = (snap: RawBoneSnapshot, sx: number, sy: number, sz: number) => {
    const ls = worldScaleToLocalAxes(snap.worldBindQuat, sx, sy, sz);
    snap.node.scale.set(
      snap.restScale.x * ls.x,
      snap.restScale.y * ls.y,
      snap.restScale.z * ls.z,
    );
  };

  const multAnatomicalScale = (snap: RawBoneSnapshot, sx: number, sy: number, sz: number) => {
    const ls = worldScaleToLocalAxes(snap.worldBindQuat, sx, sy, sz);
    snap.node.scale.x *= ls.x;
    snap.node.scale.y *= ls.y;
    snap.node.scale.z *= ls.z;
  };

  // 1. Hips width (compensate spine + thighs)
  const hipsXZ = THREE.MathUtils.clamp(config.hipsWidth + weightFat, 0.72, 1.45);
  if (rb.hips) {
    setAnatomicalScale(rb.hips, hipsXZ, 1, hipsXZ);
    const inv = 1 / hipsXZ;
    if (rb.spine) multAnatomicalScale(rb.spine, inv, 1, inv);
    if (rb.leftUpperLeg) multAnatomicalScale(rb.leftUpperLeg, inv, 1, inv);
    if (rb.rightUpperLeg) multAnatomicalScale(rb.rightUpperLeg, inv, 1, inv);
  }

  // 2. Spine / Waist width (compensate chest)
  const waistXZ = THREE.MathUtils.clamp(config.waistWidth + weightFat, 0.72, 1.42);
  if (rb.spine) {
    multAnatomicalScale(rb.spine, waistXZ, 1, waistXZ);
    const inv = 1 / waistXZ;
    if (rb.chest) multAnatomicalScale(rb.chest, inv, 1, inv);
  }

  // 3. Chest & Shoulders (compensate neck & arms)
  const chestTargetBone = rb.upperChest || rb.chest;
  const shoulderX = THREE.MathUtils.clamp(config.shoulderWidth + muscleBonus + weightFat * 0.6, 0.75, 1.38);
  const chestZ = THREE.MathUtils.clamp(config.chestScale + muscleBonus + weightFat * 0.7, 0.75, 1.38);
  if (chestTargetBone) {
    multAnatomicalScale(chestTargetBone, shoulderX, 1, chestZ);
    const invX = 1 / shoulderX;
    const invZ = 1 / chestZ;
    if (rb.neck) multAnatomicalScale(rb.neck, invX, 1, invZ);
    for (const armKey of ['leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm'] as VRMHumanBoneName[]) {
      const child = rb[armKey];
      if (child && child.node.parent === chestTargetBone.node) {
        multAnatomicalScale(child, invX, 1, invZ);
      }
    }
  }

  // 4. Neck thickness & length (compensate head so head scale stays independent)
  const neckXZ = THREE.MathUtils.clamp(config.neckThickness, 0.75, 1.35);
  const neckY = THREE.MathUtils.clamp(config.neckLength, 0.75, 1.25);
  if (rb.neck) {
    multAnatomicalScale(rb.neck, neckXZ, neckY, neckXZ);
    if (rb.head) multAnatomicalScale(rb.head, 1 / neckXZ, 1 / neckY, 1 / neckXZ);
  }

  // 5. Head size, width, height & jaw proportion (correctly mapped to world axes!)
  if (rb.head) {
    const hW = config.headSize * config.headWidth * (0.9 + config.jawWidth * 0.1);
    const hH = config.headSize * config.headHeight;
    const hD = config.headSize * ((config.headWidth + 1) * 0.5);
    multAnatomicalScale(rb.head, hW, hH, hD);
  }

  // 6. Individual & Unified Eye Sizing on VRM eye bones
  const unifiedEyeScale = 0.85 + config.eyeSize * 0.42;
  if (rb.leftEye) {
    rb.leftEye.node.scale.copy(rb.leftEye.restScale).multiplyScalar(unifiedEyeScale * config.leftEyeSize);
  }
  if (rb.rightEye) {
    rb.rightEye.node.scale.copy(rb.rightEye.restScale).multiplyScalar(unifiedEyeScale * config.rightEyeSize);
  }

  // 7. Limb thickness (arms & legs cross-section only, preserving bone lengths)
  const limbXZ = THREE.MathUtils.clamp(config.limbThickness + weightFat * 0.55 + muscleBonus, 0.72, 1.42);
  for (const limbKey of ['leftUpperArm', 'rightUpperArm'] as VRMHumanBoneName[]) {
    const snap = rb[limbKey];
    if (snap) {
      // Arms extend horizontally along world X in T-pose, so thickness is Y & Z!
      multAnatomicalScale(snap, 1, limbXZ, limbXZ);
    }
  }
  for (const limbKey of ['leftUpperLeg', 'rightUpperLeg'] as VRMHumanBoneName[]) {
    const snap = rb[limbKey];
    if (snap) {
      multAnatomicalScale(snap, limbXZ, 1, limbXZ);
    }
  }

  // 8. Hands & Feet
  const handComp = 1 / limbXZ;
  for (const handKey of ['leftHand', 'rightHand'] as VRMHumanBoneName[]) {
    const snap = rb[handKey];
    if (snap) {
      setAnatomicalScale(
        snap,
        config.handSize,
        config.handSize * handComp,
        config.handSize * handComp,
      );
    }
  }
  for (const footKey of ['leftFoot', 'rightFoot'] as VRMHumanBoneName[]) {
    const snap = rb[footKey];
    if (snap) {
      setAnatomicalScale(
        snap,
        config.footSize * handComp,
        config.footSize,
        config.footSize * handComp,
      );
    }
  }

  // 9. Expressions (VRM 1.0 + VRM 0.x via expressionManager)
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
 * Builds fitted 3D lower-body trousers/shorts/boots supplements for external VRMs
 * when the user switches to KARINS 3D outfits (`useExternalOriginalOutfit === false`).
 */
export function buildExternalLowerGarments(options: {
  pantsStyle: PantsStyleId;
  pantsColor: string;
  shoesStyle: ShoesStyleId;
  shoesColor: string;
  accentColor: string;
  bodyMetrics: ExternalVrmContext['bodyMetrics'];
}): {
  leftThighPants: THREE.Group;
  rightThighPants: THREE.Group;
  leftShinPants: THREE.Group;
  rightShinPants: THREE.Group;
  leftFootBoot: THREE.Group;
  rightFootBoot: THREE.Group;
} {
  const { pantsStyle, pantsColor, shoesStyle, shoesColor, accentColor, bodyMetrics } = options;
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pantsColor),
    roughness: 0.58,
    metalness: 0.05,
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

  const legWiden = pantsStyle === 'relaxed' ? 1.24 : pantsStyle === 'cargo' ? 1.16 : 1.02;
  const thighRTop = 0.068 * bodyMetrics.hipScale * legWiden;
  const thighRBot = 0.052 * bodyMetrics.hipScale * legWiden;
  const thighH = bodyMetrics.thighLen * (pantsStyle === 'shorts' ? 0.58 : 1.02);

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

  // Shoes / Boots on shins + feet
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

  return {
    leftThighPants,
    rightThighPants,
    leftShinPants,
    rightShinPants,
    leftFootBoot,
    rightFootBoot,
  };
}
