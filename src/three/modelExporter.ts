import * as THREE from 'three';
import { GLTFExporter } from 'three-stdlib';
import { CharacterConfig } from '../types/character';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const HUMANOID_BONE_NAMES = [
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
] as const;

interface NodeSnapshot {
  obj: THREE.Object3D;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

interface MorphSnapshot {
  mesh: THREE.Mesh;
  influences: number[];
}

/**
 * Forces clean upright rest bind pose so exported .glb/.vrm moves freely in games
 * without any crouched/bent offset or sheared bone matrices, then returns restore callback.
 */
function prepareCleanBindPoseForExport(rootObject: THREE.Object3D, neckLength: number): () => void {
  const boneSnapshots: NodeSnapshot[] = [];
  const morphSnapshots: MorphSnapshot[] = [];

  const boneSet = new Set<string>(HUMANOID_BONE_NAMES);

  const isKarinsInternalRig = Boolean(rootObject.getObjectByName('TorsoMesh'));

  rootObject.traverse((obj) => {
    if (boneSet.has(obj.name)) {
      boneSnapshots.push({
        obj,
        position: obj.position.clone(),
        quaternion: obj.quaternion.clone(),
        scale: obj.scale.clone(),
      });

      obj.rotation.set(0, 0, 0);
      obj.quaternion.identity();

      if (isKarinsInternalRig) {
        if (obj.name === 'hips') {
          obj.position.set(0, 0.925, 0);
        } else if (obj.name === 'chest') {
          obj.position.set(0, 0.21, 0);
        } else if (obj.name === 'head') {
          obj.position.set(0, 0.065 + (neckLength - 1) * 0.022, 0);
        }
      }

      if (obj.name !== 'head') {
        obj.scale.set(1, 1, 1);
      }
    }

    if (obj instanceof THREE.Mesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
      morphSnapshots.push({
        mesh: obj,
        influences: [...obj.morphTargetInfluences],
      });

      // Populate ordered targetNames on userData so GLTFExporter always preserves morph names
      const orderedNames = Object.entries(obj.morphTargetDictionary)
        .sort((a, b) => a[1] - b[1])
        .map(([k]) => k);
      obj.userData.targetNames = orderedNames;

      // Clear transient runtime blink so game-ready rest pose has clean open eyes
      for (const transientKey of ['eyeBlink', 'eyeBlinkLeft', 'eyeBlinkRight']) {
        if (transientKey in obj.morphTargetDictionary) {
          obj.morphTargetInfluences[obj.morphTargetDictionary[transientKey]] = 0;
        }
      }
    }
  });

  rootObject.updateMatrixWorld(true);

  return () => {
    for (const snap of boneSnapshots) {
      snap.obj.position.copy(snap.position);
      snap.obj.quaternion.copy(snap.quaternion);
      snap.obj.scale.copy(snap.scale);
    }
    for (const mSnap of morphSnapshots) {
      if (mSnap.mesh.morphTargetInfluences) {
        for (let i = 0; i < mSnap.influences.length; i++) {
          mSnap.mesh.morphTargetInfluences[i] = mSnap.influences[i];
        }
      }
    }
    rootObject.updateMatrixWorld(true);
  };
}

/**
 * Injects full KARINS editable DNA (into BOTH .glb & .vrm), preserves morph targetNames,
 * and adds complete VRMC_vrm 1.0 humanoid + expressions metadata when exporting .vrm.
 */
function injectGameAndVrmMetadataIntoGlb(
  glbBuffer: ArrayBuffer,
  config: CharacterConfig,
  format: 'glb' | 'vrm',
): ArrayBuffer {
  const view = new DataView(glbBuffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) return glbBuffer;

  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a) return glbBuffer;

  const jsonBytes = new Uint8Array(glbBuffer, 20, jsonLen);
  const jsonText = new TextDecoder().decode(jsonBytes).trim();
  const gltfJson = JSON.parse(jsonText);

  // Embed full editable KARINS character DNA in both .glb and .vrm
  gltfJson.asset = gltfJson.asset || { version: '2.0' };
  gltfJson.asset.generator = 'KARINS Manhwa Studio Exporter v2';
  gltfJson.asset.extras = {
    ...(gltfJson.asset.extras || {}),
    karins: {
      version: 2,
      editable: true,
      config,
    },
  };
  if (Array.isArray(gltfJson.scenes) && gltfJson.scenes[0]) {
    gltfJson.scenes[0].extras = {
      ...(gltfJson.scenes[0].extras || {}),
      karins: config,
    };
  }

  if (format === 'vrm') {
    gltfJson.extensionsUsed = Array.from(new Set([...(gltfJson.extensionsUsed || []), 'VRMC_vrm']));
    gltfJson.extensions = gltfJson.extensions || {};

    const nodeByName = new Map<string, number>();
    if (Array.isArray(gltfJson.nodes)) {
      gltfJson.nodes.forEach((n: { name?: string }, idx: number) => {
        if (n?.name) {
          nodeByName.set(n.name, idx);
        }
      });
    }

    const humanBones: Record<string, { node: number }> = {};
    for (const boneName of HUMANOID_BONE_NAMES) {
      const idx = nodeByName.get(boneName);
      if (idx !== undefined) {
        humanBones[boneName] = { node: idx };
      }
    }

    const findMorphIndex = (nodeName: string, morphName: string): number | null => {
      const nodeIdx = nodeByName.get(nodeName);
      if (nodeIdx === undefined) return null;
      const meshIdx = gltfJson.nodes?.[nodeIdx]?.mesh;
      if (meshIdx === undefined) return null;
      const targetNames = gltfJson.meshes?.[meshIdx]?.extras?.targetNames;
      if (!Array.isArray(targetNames)) return null;
      const tIdx = targetNames.indexOf(morphName);
      return tIdx >= 0 ? tIdx : null;
    };

    const bind = (nodeName: string, morphName: string, weight: number) => {
      const node = nodeByName.get(nodeName);
      const index = findMorphIndex(nodeName, morphName);
      if (node === undefined || index === null) return null;
      return { node, index, weight };
    };

    const compactBinds = (items: Array<{ node: number; index: number; weight: number } | null>) =>
      items.filter((x): x is { node: number; index: number; weight: number } => x !== null);

    gltfJson.extensions.VRMC_vrm = {
      specVersion: '1.0',
      meta: {
        name: config.name || 'KARINS Character',
        version: '1.0',
        authors: ['محمد عاصم'],
        licenseUrl: 'https://vrm.dev/licenses/1.0/',
        avatarPermission: 'everyone',
        commercialUsage: 'personalNonProfit',
        creditNotation: 'unnecessary',
        modification: 'allowModificationRedistribution',
      },
      humanoid: { humanBones },
      expressions: {
        preset: {
          happy: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeHappy', 1.0),
              bind('rightEye', 'eyeHappy', 1.0),
              bind('lashes', 'eyeHappy', 1.0),
              bind('brows', 'browHappy', 1.0),
              bind('mouth', 'mouthSmile', 1.0),
            ]),
          },
          angry: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeAngry', 1.0),
              bind('rightEye', 'eyeAngry', 1.0),
              bind('lashes', 'eyeAngry', 1.0),
              bind('brows', 'browAngry', 1.0),
              bind('mouth', 'mouthFrown', 0.8),
            ]),
          },
          sad: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeSad', 1.0),
              bind('rightEye', 'eyeSad', 1.0),
              bind('lashes', 'eyeSad', 1.0),
              bind('brows', 'browSad', 1.0),
              bind('mouth', 'mouthFrown', 1.0),
            ]),
          },
          surprised: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeSize', 0.9),
              bind('rightEye', 'eyeSize', 0.9),
              bind('lashes', 'eyeSize', 0.9),
              bind('brows', 'browSurprised', 1.0),
              bind('mouth', 'mouthOpen', 0.85),
            ]),
          },
          blink: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeBlink', 1.0),
              bind('rightEye', 'eyeBlink', 1.0),
              bind('lashes', 'eyeBlink', 1.0),
            ]),
          },
          blinkLeft: {
            morphTargetBinds: compactBinds([
              bind('leftEye', 'eyeBlink', 1.0),
              bind('lashes', 'eyeBlinkLeft', 1.0),
            ]),
          },
          blinkRight: {
            morphTargetBinds: compactBinds([
              bind('rightEye', 'eyeBlink', 1.0),
              bind('lashes', 'eyeBlinkRight', 1.0),
            ]),
          },
          aa: {
            morphTargetBinds: compactBinds([bind('mouth', 'mouthOpen', 1.0)]),
          },
          neutral: {
            morphTargetBinds: [],
          },
        },
      },
    };
  }

  const nextJsonBytes = new TextEncoder().encode(JSON.stringify(gltfJson));
  const jsonPad = (4 - (nextJsonBytes.byteLength % 4)) % 4;
  const nextJsonChunkLen = nextJsonBytes.byteLength + jsonPad;

  const restOffset = 20 + jsonLen;
  const restBytes = new Uint8Array(glbBuffer, restOffset);
  const totalLen = 12 + 8 + nextJsonChunkLen + restBytes.byteLength;

  const out = new ArrayBuffer(totalLen);
  const outView = new DataView(out);
  const outU8 = new Uint8Array(out);

  outView.setUint32(0, 0x46546c67, true);
  outView.setUint32(4, 2, true);
  outView.setUint32(8, totalLen, true);
  outView.setUint32(12, nextJsonChunkLen, true);
  outView.setUint32(16, 0x4e4f534a, true);
  outU8.set(nextJsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) outU8[20 + nextJsonBytes.byteLength + i] = 0x20;
  outU8.set(restBytes, 20 + nextJsonChunkLen);

  return out;
}

export async function exportCharacterModel(
  rootObject: THREE.Object3D,
  format: 'glb' | 'vrm',
  config: CharacterConfig,
): Promise<void> {
  const exporter = new GLTFExporter();
  const safeName = (config.name || 'karins_character')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .slice(0, 40);

  const restorePose = prepareCleanBindPoseForExport(rootObject, config.neckLength);

  try {
    const result = await exporter.parseAsync(rootObject, {
      binary: true,
      embedImages: true,
      onlyVisible: true,
    });

    if (!(result instanceof ArrayBuffer)) {
      throw new Error('Unexpected export output format');
    }

    const finalBuffer = injectGameAndVrmMetadataIntoGlb(result, config, format);
    const blob = new Blob([finalBuffer], { type: 'model/gltf-binary' });
    triggerDownload(blob, `${safeName}.${format}`);
  } finally {
    restorePose();
  }
}

export function exportCharacterJson(data: unknown, characterName: string): void {
  const safeName = (characterName || 'karins_character')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .slice(0, 40);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${safeName}.karins.json`);
}
