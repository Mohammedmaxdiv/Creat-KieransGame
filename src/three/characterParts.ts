import * as THREE from 'three';
import { BangsStyleId, PantsStyleId, SleeveStyleId } from '../types/character';
import { createHairStrandTextures, getSharedFabricWrinklesBumpMap } from './proceduralTextures';
import type { LimbProfileSample, ShoulderSliceSample, TorsoSliceSample } from './externalVrmCustomizer';

function createMat(
  color: string,
  roughness = 0.58,
  metalness = 0.08,
  doubleSide = false,
  withFabricWrinkles = true,
) {
  const bump = withFabricWrinkles ? getSharedFabricWrinklesBumpMap() : null;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    bumpMap: bump,
    bumpScale: 0.0038,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function createHairMat(hairColor: string, sheenIntensity = 0.65) {
  const { map, bumpMap } = createHairStrandTextures(hairColor, sheenIntensity);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    bumpMap,
    bumpScale: 0.0028,
    roughness: THREE.MathUtils.clamp(0.66 - sheenIntensity * 0.24, 0.34, 0.78),
    metalness: 0.04,
    side: THREE.FrontSide,
  });
}

function createScalpRootMat(hairColor: string) {
  const rootTint = new THREE.Color(hairColor).multiplyScalar(0.86);
  return new THREE.MeshStandardMaterial({
    color: rootTint,
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
}

/**
 * Superquadric cranium surface point (`HeadMesh` center at y = 0.115, r0 = 0.098).
 * Gives fuller dome coverage around top-forehead & temples so zero bare skin peeks through!
 */
function skullPoint(phi: number, ny: number, extraOut = 0.004): [number, number, number] {
  const r0 = 0.098;
  const clampedNy = THREE.MathUtils.clamp(ny, -0.85, 0.995);
  const horiz = Math.pow(Math.max(0.012, 1 - clampedNy * clampedNy), 0.42);
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const craniumX = 0.94 - Math.max(0, clampedNy) * 0.05;
  const rx = r0 * craniumX * horiz + extraOut;
  const rz = r0 * (cosP < 0 ? 1.07 : 0.99) * horiz + extraOut;
  const ry = clampedNy >= 0 ? r0 * 1.13 : r0 * 1.19;
  return [sinP * rx, 0.115 + clampedNy * ry, cosP * rz];
}

/**
 * Sculpted ribbon-tapered individual anime hair strand with skull-radial stabilized framing.
 */
function createTaperedLockGeometry(
  points: [number, number, number][],
  baseWidth: number,
  baseThickness: number,
  radialSegs = 6,
  lengthSegs = 9,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const skullCenter = new THREE.Vector3(0, 0.115, 0);

  const vertCount = (lengthSegs + 1) * radialSegs;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const prevSide = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const radial = pt.clone().sub(skullCenter);
    const outward = radial.clone().addScaledVector(tangent, -radial.dot(tangent));
    if (outward.lengthSq() < 1e-6) {
      outward.copy(prevSide).cross(tangent);
    }
    if (outward.lengthSq() < 1e-6) {
      outward.set(0, 1, 0);
    }
    outward.normalize();

    const side = new THREE.Vector3().crossVectors(tangent, outward);
    if (side.lengthSq() < 1e-6) {
      side.copy(prevSide);
    } else {
      side.normalize();
      if (i > 0 && side.dot(prevSide) < 0) {
        side.negate();
        outward.negate();
      }
    }
    prevSide.copy(side);

    // Smooth sculpted anime belly -> natural soft-tapered tip (not rigid needles)
    const widthProfile =
      Math.sin(Math.pow(1 - t, 0.52) * Math.PI * 0.5) * (0.85 + 0.25 * Math.sin(t * Math.PI)) +
      0.08 * (1 - t);
    const thickProfile = (1 - Math.pow(t, 1.35)) * 0.92 + 0.08;
    const w = baseWidth * Math.max(0.06, widthProfile);
    const th = baseThickness * Math.max(0.05, thickProfile);

    for (let j = 0; j < radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const idx = i * radialSegs + j;

      positions[idx * 3] = pt.x + side.x * (cosA * w) + outward.x * (sinA * th);
      positions[idx * 3 + 1] = pt.y + side.y * (cosA * w) + outward.y * (sinA * th);
      positions[idx * 3 + 2] = pt.z + side.z * (cosA * w) + outward.z * (sinA * th);
      uvs[idx * 2] = j / radialSegs;
      uvs[idx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const nextJ = (j + 1) % radialSegs;
      const a = i * radialSegs + j;
      const b = (i + 1) * radialSegs + j;
      const c = (i + 1) * radialSegs + nextJ;
      const d = i * radialSegs + nextJ;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function addLock(
  group: THREE.Group,
  mat: THREE.Material,
  points: [number, number, number][],
  width: number,
  thickness: number,
) {
  const geom = createTaperedLockGeometry(points, width, thickness);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/**
 * Full cranium root underlay stopping cleanly above the brows (front rimNy = 0.40)
 * and hugging down to the nape (back rimNy = -0.28) so zero bald white skull peeks through!
 */
function createRecessedScalpUnderlay(): THREE.BufferGeometry {
  const phiSegs = 32;
  const nySegs = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nySegs; i++) {
    const v = i / nySegs; // 0 = hairline rim, 1 = top crown pole
    for (let j = 0; j <= phiSegs; j++) {
      const u = j / phiSegs;
      const phi = (u - 0.5) * Math.PI * 2;
      const frontWeight = Math.max(0, Math.cos(phi));
      const backWeight = Math.max(0, -Math.cos(phi));
      const rimNy = 0.48 * frontWeight + 0.14 * (1 - frontWeight - backWeight) - 0.26 * backWeight;
      const ny = THREE.MathUtils.lerp(rimNy, 0.99, v);
      const [x, y, z] = skullPoint(phi, ny, 0.0042);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = phiSegs + 1;
  for (let i = 0; i < nySegs; i++) {
    for (let j = 0; j < phiSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export interface HairOptions {
  styleId: number;
  bangsStyle: BangsStyleId;
  hairColor: string;
  hairLength?: number;
  bangsLength?: number;
  hairVolume?: number;
  hairSheen?: number;
  hairMessiness?: number;
  showAhoge?: boolean;
  showFlyaways?: boolean;
}

/**
 * Multi-Strand Sculpted Anime Hair Architecture (12 Distinct Styles, Full 360° Skull Fit)
 */
export function buildHairGroup(
  styleIdOrOpts: number | HairOptions,
  legacyBangsStyle?: BangsStyleId,
  legacyHairColor?: string,
  legacyHairLength?: number,
): THREE.Group {
  const opts: HairOptions =
    typeof styleIdOrOpts === 'object'
      ? styleIdOrOpts
      : {
          styleId: styleIdOrOpts,
          bangsStyle: legacyBangsStyle ?? 'parted',
          hairColor: legacyHairColor ?? '#181822',
          hairLength: legacyHairLength ?? 1.0,
          bangsLength: 1.0,
          hairVolume: 1.0,
          hairSheen: 0.65,
          hairMessiness: 0.25,
          showAhoge: true,
          showFlyaways: true,
        };

  const {
    styleId = 0,
    bangsStyle = 'parted',
    hairColor = '#181822',
    hairLength = 1.0,
    bangsLength = 1.0,
    hairVolume = 1.0,
    hairSheen = 0.65,
    hairMessiness = 0.25,
    showAhoge = true,
    showFlyaways = true,
  } = opts;

  const group = new THREE.Group();
  group.name = 'CustomHairGroup';
  const mat = createHairMat(hairColor, hairSheen);
  const scalpMat = createScalpRootMat(hairColor);
  const len = THREE.MathUtils.clamp(hairLength, 0.5, 2.0);
  const bLen = THREE.MathUtils.clamp(bangsLength, 0.5, 1.6);
  const mess = THREE.MathUtils.clamp(hairMessiness, 0.0, 1.0);
  const vol = THREE.MathUtils.clamp(hairVolume, 0.75, 1.35);

  const scalpBase = new THREE.Mesh(createRecessedScalpUnderlay(), scalpMat);
  scalpBase.receiveShadow = true;
  group.add(scalpBase);

  const isSweptBackStyle = styleId === 0 || styleId === 8 || styleId === 11;
  const isOpenForehead = styleId === 0 || styleId === 8 || bangsStyle === 'open';
  const isShortClippedSides = styleId === 0 || styleId === 5 || styleId === 8 || styleId === 9 || styleId === 10 || styleId === 11;

  // 1. Full-360 Overlapping Skull Coverage Ribbons
  const crownStrandCount = 26;
  for (let i = 0; i < crownStrandCount; i++) {
    const u = i / crownStrandCount;
    const phi = (u - 0.5) * Math.PI * 2;
    const cosP = Math.cos(phi);
    const sideWeight = Math.abs(Math.sin(phi));
    const backWeight = Math.max(0, -cosP);
    const frontWeight = Math.max(0, cosP);
    const jitter = Math.sin(i * 2.3) * 0.03 * mess;
    const baseLift = (0.0065 + (i % 3) * 0.0020) * vol;
    const sideReduce = isShortClippedSides ? 1 - sideWeight * 0.24 : 1;

    if (isOpenForehead && frontWeight > 0.38) {
      // Smoothly sweep front crown strands upward & back instead of pointy teeth on the brow
      const backSweepPhi = (phi >= 0 ? 1 : -1) * Math.max(Math.abs(phi) * 1.35, 1.05);
      const p0 = skullPoint(phi, 0.56, 0.005);
      const p1 = skullPoint(THREE.MathUtils.lerp(phi, backSweepPhi, 0.4), 0.80, (baseLift + 0.005) * vol);
      const p2 = skullPoint(backSweepPhi, 0.90, baseLift * 0.95);
      const p3 = skullPoint(backSweepPhi * 1.15, 0.62, baseLift * 0.8);
      addLock(group, mat, [p0, p1, p2, p3], 0.021, 0.0062 * vol);
      continue;
    }

    const p0 = skullPoint(phi + jitter * 0.2, 0.96, 0.005);
    const p1 = skullPoint(phi + jitter * 0.5, 0.70, baseLift * sideReduce + 0.003);
    const midNy = frontWeight > 0.45 ? 0.54 : backWeight > 0.3 ? 0.16 : 0.28;
    const p2 = skullPoint(phi + jitter * 0.8, midNy, baseLift * 1.05 * sideReduce);
    const endNy =
      frontWeight > 0.45
        ? 0.44
        : backWeight > 0.35
          ? -0.32 - 0.10 * (len - 1)
          : 0.08;
    const p3 = skullPoint(phi + jitter, endNy, baseLift * 0.82 * sideReduce);

    addLock(
      group,
      mat,
      [p0, p1, p2, p3],
      (0.0185 + (i % 2) * 0.0028) * sideReduce,
      0.0058 * vol * sideReduce,
    );
  }

  // 2. Style-Specific Top Crown Flow (smooth natural arch — zero blocky dome!)
  if (styleId === 0 || styleId === 8) {
    const waveLift = (styleId === 8 ? 0.018 : 0.012) * vol;
    const strandN = 10;
    for (let k = 0; k < strandN; k++) {
      const s = (k / (strandN - 1)) * 2 - 1;
      const startPhi = s * 0.78;
      const asymSweep = styleId === 8 ? 0.22 : 0.04;
      const backPhi = s < 0 ? -Math.PI + Math.abs(s) * 0.65 : Math.PI - Math.abs(s) * 0.65;

      const rootPt = skullPoint(startPhi, 0.52, 0.005);
      const crestPt = skullPoint(startPhi * 0.85 + asymSweep, 0.84, waveLift * (1 - Math.abs(s) * 0.35));
      const upperBackPt = skullPoint(backPhi * 0.92, 0.56, waveLift * 0.75);
      const midBackPt = skullPoint(backPhi, 0.12, 0.009 * vol);
      const tipBackPt = skullPoint(backPhi, -0.32 - 0.12 * (len - 1), 0.006);

      addLock(
        group,
        mat,
        [rootPt, crestPt, upperBackPt, midBackPt, tipBackPt],
        0.0185,
        0.0068,
      );
    }
  }

  // 3. Temple / Cheek Framing Locks (tailored to each hairstyle)
  if (!isSweptBackStyle) {
    const cheekDrop =
      styleId === 4
        ? -0.04 - 0.09 * len
        : styleId === 3
          ? 0.015
          : styleId === 2
            ? 0.005 - 0.04 * len
            : 0.048 - 0.03 * (len - 1);
    const lockW = styleId === 3 ? 0.022 : 0.0165;
    for (const side of [-1, 1]) {
      addLock(
        group,
        mat,
        [
          skullPoint(side * 1.06, 0.56, 0.006),
          skullPoint(side * 1.15, 0.26, 0.009 * vol),
          [side * 0.088 * vol, 0.095, 0.042],
          [side * 0.078 * vol, cheekDrop, 0.040],
        ],
        lockW,
        0.0065,
      );
      addLock(
        group,
        mat,
        [
          skullPoint(side * 1.32, 0.58, 0.0055),
          skullPoint(side * 1.40, 0.24, 0.008 * vol),
          [side * 0.085 * vol, 0.055 - 0.02 * (len - 1), 0.012],
        ],
        0.015,
        0.0055,
      );
    }
  }

  // 4. Sculpted Layered Bangs Helper
  const addBangCurve = (
    phi0: number,
    phi1: number,
    endNy: number,
    endYOverride: number | null,
    w: number,
    outBoost = 0.009,
    endZBoost = 0,
  ) => {
    const p0 = skullPoint(phi0, 0.88, 0.006);
    const p1 = skullPoint(THREE.MathUtils.lerp(phi0, phi1, 0.42), 0.64, (0.010 + outBoost * 0.35) * vol);
    const p2 = skullPoint(THREE.MathUtils.lerp(phi0, phi1, 0.82), 0.40, (0.012 + outBoost * 0.55) * vol);
    const p3 = skullPoint(phi1, endNy, (0.010 + outBoost * 0.45) * vol);
    if (endYOverride !== null) {
      p3[1] = endYOverride;
    }
    p3[2] += endZBoost;
    addLock(group, mat, [p0, p1, p2, p3], w, 0.0062 * vol);
  };

  // Style-aware bangs: swept/comma/two-block styles use custom bangs unless user picks open/curtain explicitly
  const useCustomStyleBangs =
    bangsStyle === 'parted' &&
    (styleId === 0 || styleId === 3 || styleId === 6 || styleId === 7 || styleId === 8 || styleId === 9 || styleId === 10 || styleId === 11);

  const addIndividualBangs = () => {
    if (bangsStyle === 'open') {
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 0.36, 0.54, 0.005),
            skullPoint(side * 0.68, 0.68, 0.010 * vol),
            skullPoint(side * 1.18, 0.56, 0.008),
          ],
          0.016,
          0.0055,
        );
      }
      return;
    }

    if (bangsStyle === 'curtain') {
      for (const side of [-1, 1]) {
        addBangCurve(side * 0.05, side * 0.52, 0.14, 0.118 - 0.022 * (bLen - 1), 0.020, 0.011, 0.008);
        addBangCurve(side * 0.20, side * 0.74, 0.06, 0.088 - 0.024 * (bLen - 1), 0.018, 0.010, 0.006);
      }
      return;
    }

    if (bangsStyle === 'sideSweep') {
      const sweepSpecs = [
        { p0: -0.45, p1: 0.08, endY: 0.130, w: 0.020 },
        { p0: -0.15, p1: 0.36, endY: 0.125, w: 0.0195 },
        { p0: 0.10, p1: 0.60, endY: 0.118, w: 0.0185 },
        { p0: 0.38, p1: 0.82, endY: 0.106, w: 0.017 },
      ];
      for (const sp of sweepSpecs) {
        addBangCurve(sp.p0, sp.p1, 0.22, sp.endY - 0.02 * (bLen - 1), sp.w, 0.010, 0.007);
      }
      return;
    }

    if (bangsStyle === 'wispy') {
      const wispySpecs = [
        { phi: -0.58, endY: 0.118, w: 0.016 },
        { phi: -0.26, endY: 0.132, w: 0.0155 },
        { phi: 0.03, endY: 0.136, w: 0.0155 },
        { phi: 0.30, endY: 0.131, w: 0.0155 },
        { phi: 0.60, endY: 0.116, w: 0.016 },
      ];
      for (const ws of wispySpecs) {
        addBangCurve(ws.phi, ws.phi * 1.06, 0.26, ws.endY - 0.02 * (bLen - 1), ws.w, 0.008, 0.005);
      }
      return;
    }

    // Default 'parted': thick smooth layered forehead sweep (never pointy comb teeth!)
    const partedSpecs = [
      { phi0: 0.44, phi1: 0.78, endY: 0.108, w: 0.020 },
      { phi0: 0.18, phi1: 0.50, endY: 0.126, w: 0.0195 },
      { phi0: 0.02, phi1: 0.22, endY: 0.134, w: 0.018 },
      { phi0: -0.06, phi1: -0.28, endY: 0.132, w: 0.018 },
      { phi0: -0.24, phi1: -0.56, endY: 0.122, w: 0.0195 },
      { phi0: -0.48, phi1: -0.80, endY: 0.106, w: 0.020 },
    ];
    for (const ps of partedSpecs) {
      addBangCurve(ps.phi0, ps.phi1, 0.24, ps.endY - 0.020 * (bLen - 1), ps.w, 0.010, 0.007);
    }
  };

  if (!useCustomStyleBangs) {
    addIndividualBangs();
  }

  // 5. Style-Specific Back & Signature Front Silhouette Sculpting (0..11)
  const addBackStrandRing = (
    count: number,
    spreadHalfPhi: number,
    bottomY: number,
    outOffset: number,
    width: number,
    thick: number,
    waveAmt = 0.01,
  ) => {
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const phi = Math.PI - u * spreadHalfPhi;
      const wave = Math.sin(i * 1.9) * waveAmt * (0.4 + mess);
      const pTop = skullPoint(phi, 0.56, 0.007 * vol);
      const pMid = skullPoint(phi, 0.04, outOffset + 0.003);
      pMid[0] += wave;
      const pLow = [
        pMid[0] + wave * 1.4,
        bottomY + Math.abs(u) * 0.026,
        pMid[2] - 0.010,
      ] as [number, number, number];
      addLock(group, mat, [pTop, pMid, pLow], width, thick);
    }
  };

  switch (styleId) {
    case 0: {
      // 0: مسحوب للخلف — clean open forehead + 2 subtle side-swept temple curls
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 0.35, 0.56, 0.006),
            skullPoint(side * 0.68, 0.66, 0.011 * vol),
            skullPoint(side * 1.12, 0.42, 0.007),
          ],
          0.016,
          0.0055,
        );
      }
      addBackStrandRing(11, 1.05, 0.025 - 0.03 * (len - 1), 0.011 * vol, 0.017, 0.0062, 0.004);
      break;
    }
    case 1: {
      // 1: طبقات ناعمة متدرجة متوسطة الطول — layered shoulder-grazing bob
      addBackStrandRing(13, 1.40, -0.03 - 0.07 * len, 0.015 * vol, 0.0185, 0.0068, 0.007);
      break;
    }
    case 2: {
      // 2: تدرج كثيف علوي مع أطراف خلفية متفرعة (Wolf Cut) — bold outward neck wings!
      addBackStrandRing(11, 1.25, 0.045, 0.015 * vol, 0.0175, 0.0065, 0.008);
      for (const side of [-1, 1]) {
        for (let w = 0; w < 3; w++) {
          const p0 = skullPoint(side * (1.38 + w * 0.25), 0.36, 0.010 * vol);
          const p1: [number, number, number] = [side * (0.095 + w * 0.006), 0.04 - w * 0.012, 0.008 - w * 0.018];
          const p2: [number, number, number] = [side * (0.122 + w * 0.008), -0.055 - 0.04 * len - w * 0.016, 0.016 - w * 0.020];
          addLock(group, mat, [p0, p1, p2], 0.017, 0.0062);
        }
      }
      for (let i = -5; i <= 5; i++) {
        const phi = Math.PI - (i / 5) * 1.25;
        const flick = (i === 0 ? 0.01 : i < 0 ? -1 : 1) * (0.024 + 0.012 * mess);
        const pTop = skullPoint(phi, 0.28, 0.010 * vol);
        const pMid = skullPoint(phi, -0.15, 0.016 * vol);
        const pTip: [number, number, number] = [
          pMid[0] + flick,
          -0.08 - 0.085 * len,
          pMid[2] - 0.016,
        ];
        addLock(group, mat, [pTop, pMid, pTip], 0.0165, 0.006);
      }
      break;
    }
    case 3: {
      // 3: طويل مستقيم بخصل جانبية محددة (Hime Cut) — blunt straight bangs above eyes + bold cheek blocks + long cape
      if (useCustomStyleBangs) {
        const himeBangs = [-0.48, -0.26, -0.08, 0.10, 0.28, 0.50];
        for (const phi of himeBangs) {
          addBangCurve(phi, phi * 1.02, 0.28, 0.140 - 0.012 * (bLen - 1), 0.023, 0.010, 0.008);
        }
      }
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 1.02, 0.62, 0.008),
            [side * 0.094 * vol, 0.148, 0.058],
            [side * 0.092 * vol, 0.072, 0.056],
            [side * 0.086 * vol, 0.018, 0.052],
          ],
          0.025,
          0.0095,
        );
      }
      addBackStrandRing(15, 1.42, -0.20 - 0.20 * len, 0.015 * vol, 0.020, 0.0075, 0.002);
      break;
    }
    case 4: {
      // 4: طويل كثيف متموج الطبقات — front shoulder S-waves + waist-length wavy back
      for (const side of [-1, 1]) {
        for (let f = 0; f < 2; f++) {
          const xBase = side * (0.094 + f * 0.012) * vol;
          addLock(
            group,
            mat,
            [
              skullPoint(side * (1.12 + f * 0.18), 0.54, 0.008),
              [xBase, 0.06, 0.055 - f * 0.012],
              [xBase + side * 0.016, -0.06 - 0.03 * len, 0.068 - f * 0.012],
              [xBase - side * 0.006, -0.17 - 0.07 * len, 0.056 - f * 0.010],
            ],
            0.018,
            0.0072,
          );
        }
      }
      for (let i = -6; i <= 6; i++) {
        const u = i / 6;
        const phi = Math.PI - u * 1.38;
        const w1 = Math.sin(i * 1.4) * 0.016;
        const w2 = -Math.cos(i * 1.4) * 0.018;
        const p0 = skullPoint(phi, 0.65, 0.007 * vol);
        const p1 = skullPoint(phi, 0.10, 0.016 * vol);
        const p2: [number, number, number] = [p1[0] + w1, -0.07 - 0.10 * len, p1[2] - 0.016];
        const p3: [number, number, number] = [p1[0] + w2, -0.20 - 0.20 * len, p1[2] - 0.008];
        addLock(group, mat, [p0, p1, p2, p3], 0.0195, 0.0072);
      }
      break;
    }
    case 5: {
      // 5: قصير مرتب متدرج الجوانب — sleek boyish neat crop
      addBackStrandRing(10, 1.08, 0.042 - 0.02 * (len - 1), 0.008 * vol, 0.015, 0.0055, 0.003);
      break;
    }
    case 6: {
      // 6: خصل حادة متفرعة للأعلى بميلان — full 360° starburst anime spikes + slanted eye fringe
      if (useCustomStyleBangs) {
        addBangCurve(-0.35, 0.05, 0.22, 0.116 - 0.018 * (bLen - 1), 0.020, 0.012, 0.010);
        addBangCurve(0.10, 0.48, 0.22, 0.108 - 0.020 * (bLen - 1), 0.020, 0.013, 0.010);
        addBangCurve(-0.55, -0.78, 0.20, 0.120, 0.018, 0.011, 0.006);
      }
      for (let i = 0; i < 16; i++) {
        const phi = (i / 16) * Math.PI * 2;
        const leanX = 0.022;
        const pRoot = skullPoint(phi, 0.64, 0.005);
        const pMid = skullPoint(phi, 0.84, 0.022 * vol);
        const pTip = skullPoint(phi, 0.90, 0.054 * len * vol);
        pMid[0] += leanX * 0.5;
        pTip[0] += leanX;
        pTip[1] += 0.022 * len;
        addLock(group, mat, [pRoot, pMid, pTip], 0.018, 0.0065);
      }
      for (const side of [-1, 1]) {
        for (let s = 0; s < 3; s++) {
          const nyS = 0.42 - s * 0.18;
          const p0 = skullPoint(side * 1.48, nyS, 0.006);
          const p1 = skullPoint(side * 1.54, nyS - 0.05, 0.024 * vol);
          const p2 = skullPoint(side * 1.56, nyS - 0.10, 0.048 * len * vol);
          addLock(group, mat, [p0, p1, p2], 0.016, 0.0058);
        }
      }
      addBackStrandRing(9, 1.05, 0.025, 0.011 * vol, 0.0155, 0.0058, 0.007);
      break;
    }
    case 7: {
      // 7: كثيف مبعثر متعدد الاتجاهات — crisscrossed tousled anime shag + side flips
      if (useCustomStyleBangs) {
        addBangCurve(-0.48, 0.12, 0.22, 0.118 - 0.018 * (bLen - 1), 0.0185, 0.011, 0.009);
        addBangCurve(0.42, -0.08, 0.22, 0.124 - 0.018 * (bLen - 1), 0.0185, 0.012, 0.012);
        addBangCurve(0.18, 0.68, 0.18, 0.110 - 0.020 * (bLen - 1), 0.0175, 0.010, 0.007);
        addBangCurve(-0.22, -0.74, 0.18, 0.114 - 0.020 * (bLen - 1), 0.0175, 0.010, 0.007);
      }
      for (const side of [-1, 1]) {
        const p0 = skullPoint(side * 1.35, 0.36, 0.007);
        const p1 = skullPoint(side * 1.45, 0.16, 0.022 * vol);
        const p2: [number, number, number] = [side * 0.118 * vol, 0.075, 0.026];
        addLock(group, mat, [p0, p1, p2], 0.016, 0.006);
      }
      for (let i = -6; i <= 6; i++) {
        const u = i / 6;
        const phi = Math.PI - u * 1.42;
        const rnd = (((i + 7) * 37) % 11) / 10 - 0.5;
        const jitter = rnd * 0.026 * (0.5 + mess);
        const p0 = skullPoint(phi, 0.80, 0.008);
        const p1 = skullPoint(phi, 0.36, 0.020 * vol);
        p1[0] += jitter;
        const p2 = skullPoint(phi, -0.15, 0.018 * vol);
        p2[0] += jitter * 1.4;
        const p3: [number, number, number] = [p2[0] + jitter, 0.0 - 0.055 * len, p2[2] - 0.008];
        addLock(group, mat, [p0, p1, p2, p3], 0.0175, 0.0065);
      }
      break;
    }
    case 8: {
      // 8: مرفوع كثيف من الأعلى ومتراجع للخلف (Pompadour / Quiff — smooth upward wave, zero brow zigzag!)
      for (let q = -2; q <= 2; q++) {
        const startPhi = q * 0.19;
        const crestPhi = startPhi + 0.14;
        const backPhi = crestPhi < 0 ? -Math.PI + 0.45 : Math.PI - 0.45;
        const crestLift = (0.030 - Math.abs(q) * 0.004) * vol;
        const pRoot = skullPoint(startPhi, 0.62, 0.006);
        const pPeak = skullPoint(crestPhi, 0.82, crestLift);
        const pCrown = skullPoint(crestPhi * 1.15, 0.92, crestLift * 0.80);
        const pBack = skullPoint(backPhi, 0.52, 0.014 * vol);
        addLock(group, mat, [pRoot, pPeak, pCrown, pBack], 0.0245, 0.0092 * vol);
      }
      addBackStrandRing(9, 0.95, 0.045 - 0.02 * (len - 1), 0.009 * vol, 0.0155, 0.0055, 0.004);
      break;
    }
    case 9: {
      // 9: انحناء أمامي مقسوم بنسبة 6:4 (Korean Comma Hair!)
      // Deep 6:4 swooping C-comma over right eye + swept-back left temple
      addBangCurve(-0.20, 0.28, 0.18, 0.112 - 0.020 * (bLen - 1), 0.024, 0.014, 0.012);
      addBangCurve(-0.34, 0.02, 0.22, 0.122 - 0.018 * (bLen - 1), 0.020, 0.012, 0.010);
      addBangCurve(0.28, 0.72, 0.36, 0.150, 0.019, 0.010, 0.005);
      addBackStrandRing(11, 1.18, 0.01 - 0.03 * (len - 1), 0.011 * vol, 0.0165, 0.006, 0.005);
      break;
    }
    case 10: {
      // 10: تدرج ثنائي الطبقات بفرق وسطي (Two-Block 5:5 Heart Curtain)
      for (const side of [-1, 1]) {
        addBangCurve(side * 0.04, side * 0.58, 0.12, 0.108 - 0.022 * (bLen - 1), 0.023, 0.013, 0.010);
        addBangCurve(side * 0.16, side * 0.84, 0.06, 0.088 - 0.024 * (bLen - 1), 0.020, 0.011, 0.007);
      }
      addBackStrandRing(10, 1.05, 0.04 - 0.025 * (len - 1), 0.010 * vol, 0.0155, 0.0055, 0.004);
      break;
    }
    case 11:
    default: {
      // 11: ربطة خلفية مرتفعة ومنسدلة (High Side-Swept Ponytail)
      for (const side of [-1, 1]) {
        addBangCurve(side * 0.28, side * 0.86, 0.34, 0.126, 0.017, 0.008, 0.004);
      }
      addBackStrandRing(9, 1.0, 0.045, 0.009 * vol, 0.0155, 0.0055, 0.003);

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.025, 0.0065, 10, 20),
        createMat('#d4af37', 0.28, 0.8),
      );
      band.position.set(0.018, 0.198, -0.095);
      band.rotation.set(0.55, 0.22, 0);
      group.add(band);

      for (const ox of [-0.024, -0.012, 0, 0.012, 0.024]) {
        const wave = Math.sin(ox * 45) * 0.014;
        addLock(
          group,
          mat,
          [
            [0.018 + ox, 0.198, -0.095],
            [0.045 + ox * 1.5 + wave, 0.172, -0.145],
            [0.072 + ox * 1.8 - wave, 0.035 - 0.095 * len, -0.148],
            [0.062 + ox * 1.3 + wave * 0.5, -0.14 - 0.18 * len, -0.118],
          ],
          0.020 * vol,
          0.0078,
        );
      }
      break;
    }
  }

  if (showAhoge) {
    addLock(
      group,
      mat,
      [
        [0.0, 0.222, -0.006],
        [0.006, 0.250, -0.010],
        [0.015, 0.246, -0.024],
      ],
      0.007,
      0.0032,
    );
  }

  if (showFlyaways) {
    for (const side of [-1, 1]) {
      addLock(
        group,
        mat,
        [
          skullPoint(side * 0.85, 0.56, 0.005),
          skullPoint(side * 1.02, 0.34, 0.0085),
          skullPoint(side * 1.12, 0.16, 0.007),
        ],
        0.0065,
        0.003,
      );
    }
  }

  return group;
}

export interface ExternalOutfitMetrics {
  torsoSlices: TorsoSliceSample[];
  shoulderSlices?: {
    left: ShoulderSliceSample[];
    right: ShoulderSliceSample[];
  };
  hipsPos: THREE.Vector3;
  spinePos: THREE.Vector3;
  chestPos: THREE.Vector3;
  neckPos: THREE.Vector3;
  leftShoulderPos?: THREE.Vector3;
  rightShoulderPos?: THREE.Vector3;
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
}

export interface OutfitFitParams {
  weight: number;
  muscle: number;
  shoulderWidth: number;
  chestScale: number;
  waistWidth: number;
  hipsWidth: number;
  limbThickness: number;
  externalMetrics?: ExternalOutfitMetrics;
}

/**
 * Builds an anatomically contoured limb sleeve/trouser tube, optionally centered along
 * measured off-axis skin cross-section centroids (`localOffsets`) so calves & biceps never clip!
 */
export function createTaperedLimbTube(
  radii: number[],
  length: number,
  clearance: number,
  widen: number,
  radialSegs = 24,
  yOffsetTop = 0,
  localOffsets?: [number, number, number][],
): THREE.BufferGeometry {
  const bands = radii.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < bands; i++) {
    const v = bands === 1 ? 0 : i / (bands - 1);
    const y = THREE.MathUtils.lerp(yOffsetTop, -length, v);
    const r = radii[i] * widen + clearance;
    const off = localOffsets && localOffsets[i] ? localOffsets[i] : [0, 0, 0];
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      positions.push(off[0] + Math.cos(a) * r, y + off[1], off[2] + Math.sin(a) * r);
      uvs.push(u, v);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < bands - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Samples interpolated torso slice contour for snug zero-clipping garments on external meshes.
 */
export function sampleExternalTorsoSlice(
  slices: TorsoSliceSample[],
  wy: number,
): {
  cx: number;
  cz: number;
  rx: number;
  rzFront: number;
  rzBack: number;
  radiusAt: (ang: number) => number;
} {
  if (slices.length === 0) {
    return {
      cx: 0,
      cz: 0,
      rx: 0.11,
      rzFront: 0.075,
      rzBack: 0.07,
      radiusAt: (ang: number) => {
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        return Math.hypot(0.11 * ca, (sa >= 0 ? 0.075 : 0.07) * sa);
      },
    };
  }

  let s0: TorsoSliceSample;
  let s1: TorsoSliceSample;
  let t = 0;

  if (wy <= slices[0].y) {
    s0 = slices[0];
    s1 = slices[Math.min(1, slices.length - 1)];
    t = 0;
  } else if (wy >= slices[slices.length - 1].y) {
    s0 = slices[Math.max(0, slices.length - 2)];
    s1 = slices[slices.length - 1];
    t = 1;
  } else {
    let idx = 0;
    for (let k = 0; k < slices.length - 1; k++) {
      if (wy >= slices[k].y && wy <= slices[k + 1].y) {
        idx = k;
        break;
      }
    }
    s0 = slices[idx];
    s1 = slices[idx + 1];
    const dy = s1.y - s0.y;
    t = dy > 1e-5 ? (wy - s0.y) / dy : 0;
  }

  const cx = THREE.MathUtils.lerp(s0.cx, s1.cx, t);
  const cz = THREE.MathUtils.lerp(s0.cz, s1.cz, t);
  const rx = THREE.MathUtils.lerp(s0.rx, s1.rx, t);
  const rzFront = THREE.MathUtils.lerp(s0.rzFront, s1.rzFront, t);
  const rzBack = THREE.MathUtils.lerp(s0.rzBack, s1.rzBack, t);
  const n = s0.sectorRadii.length;

  const radiusAt = (ang: number) => {
    let norm = ang % (Math.PI * 2);
    if (norm < 0) norm += Math.PI * 2;
    const f = (norm / (Math.PI * 2)) * n;
    const i0 = Math.floor(f) % n;
    const i1 = (i0 + 1) % n;
    const frac = f - Math.floor(f);
    const r0 = THREE.MathUtils.lerp(s0.sectorRadii[i0], s1.sectorRadii[i0], t);
    const r1 = THREE.MathUtils.lerp(s0.sectorRadii[i1], s1.sectorRadii[i1], t);
    return THREE.MathUtils.lerp(r0, r1, frac);
  };

  return { cx, cz, rx, rzFront, rzBack, radiusAt };
}

function evalTorsoEnvelope(
  wy: number,
  gender: 'male' | 'female',
  fit: OutfitFitParams,
  clearance: number,
) {
  const m = fit.externalMetrics;
  if (m && m.torsoSlices.length >= 2) {
    const sl = sampleExternalTorsoSlice(m.torsoSlices, wy);
    return {
      rx: sl.rx + clearance,
      rzF: sl.rzFront + clearance,
      rzB: sl.rzBack + clearance,
    };
  }

  const isF = gender === 'female';
  let rx: number;
  let rzF: number;
  let rzB: number;

  if (wy < 1.10) {
    const t = THREE.MathUtils.clamp((wy - 1.01) / 0.09, 0, 1);
    rx = THREE.MathUtils.lerp(isF ? 0.088 : 0.095, isF ? 0.082 : 0.094, t);
    rzF = THREE.MathUtils.lerp(0.062, 0.060, t);
    rzB = THREE.MathUtils.lerp(0.063, 0.060, t);
  } else if (wy < 1.24) {
    const t = (wy - 1.10) / 0.14;
    rx = THREE.MathUtils.lerp(isF ? 0.082 : 0.094, isF ? 0.111 : 0.125, t);
    rzF = THREE.MathUtils.lerp(0.060, 0.077, t);
    rzB = THREE.MathUtils.lerp(0.060, 0.070, t);
  } else if (wy < 1.35) {
    const t = (wy - 1.24) / 0.11;
    rx = THREE.MathUtils.lerp(isF ? 0.111 : 0.125, isF ? 0.118 : 0.137, t);
    rzF = THREE.MathUtils.lerp(0.077, isF ? 0.084 : 0.082, t);
    rzB = THREE.MathUtils.lerp(0.070, 0.073, t);
  } else {
    const t = THREE.MathUtils.clamp((wy - 1.35) / 0.045, 0, 1);
    rx = THREE.MathUtils.lerp(isF ? 0.118 : 0.137, isF ? 0.076 : 0.086, t);
    rzF = THREE.MathUtils.lerp(isF ? 0.084 : 0.082, 0.056, t);
    rzB = THREE.MathUtils.lerp(0.073, 0.056, t);
  }

  const waistMask = Math.exp(-Math.pow((wy - 1.09) / 0.13, 2));
  const chestMask =
    THREE.MathUtils.smoothstep(wy, 1.12, 1.34) * (1 - THREE.MathUtils.smoothstep(wy, 1.37, 1.425));
  const shoulderMask =
    THREE.MathUtils.smoothstep(wy, 1.22, 1.37) * (1 - THREE.MathUtils.smoothstep(wy, 1.39, 1.43));
  const hipMask = 1 - THREE.MathUtils.smoothstep(wy, 0.88, 1.02);

  const wD = fit.weight;
  const mD = fit.muscle;
  const shD = (fit.shoulderWidth - 1) * 1.4;
  const chD = (fit.chestScale - 1) * 1.4;
  const waD = (fit.waistWidth - 1) * 1.4;
  const hiD = (fit.hipsWidth - 1) * 1.4;

  const multX =
    1 +
    wD * 0.18 * (0.35 + 0.65 * waistMask) +
    mD * 0.12 * chestMask +
    shD * 0.16 * shoulderMask +
    chD * 0.12 * chestMask +
    waD * 0.18 * waistMask +
    hiD * 0.18 * hipMask;

  const multZ =
    1 +
    wD * 0.18 * (0.35 + 0.65 * waistMask) +
    mD * 0.12 * chestMask +
    chD * 0.16 * chestMask +
    waD * 0.16 * waistMask +
    hiD * 0.15 * hipMask;

  return {
    rx: rx * Math.max(0.84, multX) + clearance,
    rzF: rzF * Math.max(0.84, multZ) + clearance,
    rzB: rzB * Math.max(0.84, multZ) + clearance,
  };
}

function createTorsoGarmentShell({
  gender,
  fit,
  yBottom = -0.21,
  yTop = 0.162,
  clearance = 0.015,
  openVNeck = false,
  vNeckDepth = 0.095,
  flareBottom = 0,
}: {
  gender: 'male' | 'female';
  fit: OutfitFitParams;
  yBottom?: number;
  yTop?: number;
  clearance?: number;
  openVNeck?: boolean;
  vNeckDepth?: number;
  flareBottom?: number;
}): THREE.BufferGeometry {
  const isF = gender === 'female';
  const ySteps = 22;
  const radialSegs = 36;
  const m = fit.externalMetrics;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= ySteps; i++) {
    const v = i / ySteps;
    let y: number;
    let wy: number;
    if (m && m.torsoSlices.length >= 2) {
      const wyBot = m.hipsPos.y - 0.015;
      const wyTop = m.neckPos.y - 0.005;
      wy = THREE.MathUtils.lerp(wyBot, wyTop, v);
      y = wy - m.chestPos.y;
    } else {
      y = THREE.MathUtils.lerp(yBottom, yTop, v);
      wy = y + 1.22;
    }

    const bottomT = Math.max(0, 1 - v / 0.35);
    const flare = flareBottom * bottomT;

    let halfGap = 0;
    const dropFromTop = m ? m.neckPos.y - 0.005 - wy : yTop - y;
    if (openVNeck && dropFromTop < vNeckDepth) {
      const openT = THREE.MathUtils.clamp(1 - dropFromTop / vNeckDepth, 0, 1);
      halfGap = Math.pow(openT, 0.78) * Math.PI * 0.14;
    }

    const startAng = Math.PI * 0.5 + halfGap;
    const sweep = Math.PI * 2 - halfGap * 2;

    if (m && m.torsoSlices.length >= 2) {
      const sample = sampleExternalTorsoSlice(m.torsoSlices, wy);
      const dx = sample.cx - m.chestPos.x;
      const dz = sample.cz - m.chestPos.z;
      const extClr = Math.max(clearance, 0.017) + flare;
      const topNapeLift = v > 0.80 ? (v - 0.80) / 0.20 : 0;
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = startAng + u * sweep;
        const r = sample.radiusAt(a) + extClr;
        const sideBackWeight = Math.max(0, 0.35 - Math.sin(a) * 0.6);
        const yLift = topNapeLift * sideBackWeight * 0.018;
        positions.push(dx + Math.cos(a) * r, y + yLift, dz + Math.sin(a) * r);
        uvs.push(u, v);
      }
    } else {
      const env = evalTorsoEnvelope(wy, gender, fit, clearance);
      const rx = env.rx + flare;
      const rzF = env.rzF + flare * 0.8;
      const rzB = env.rzB + flare * 0.8;

      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = startAng + u * sweep;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);

        const x = rx * cosA;
        let z = sinA >= 0 ? rzF * sinA : rzB * sinA;
        if (sinA > 0.15 && wy > 1.22 && wy < 1.38) {
          const chestBand = Math.exp(-Math.pow((wy - 1.30) / 0.050, 2));
          const sternumDip = Math.exp(-Math.pow(x / 0.024, 2));
          const pecSwell =
            (1 - sternumDip) * Math.exp(-Math.pow((Math.abs(x) - 0.054) / 0.038, 2));
          z += chestBand * pecSwell * (isF ? 0.017 : 0.011);
        }

        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < ySteps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Bridges fabric smoothly from upper collarbone/neck outward to both upper-arm sockets
 * so shoulders and upper back are NEVER exposed bare on external CC0 base meshes!
 */
function createShoulderYokeGeometry(
  m: ExternalOutfitMetrics,
  sideSign: 1 | -1,
  armR: number,
  clearance: number,
): THREE.BufferGeometry {
  const measured =
    sideSign > 0 ? m.shoulderSlices?.left : m.shoulderSlices?.right;

  const rings: { x: number; y: number; z: number; ry: number; rz: number; isOuter: boolean }[] =
    measured && measured.length >= 2
      ? measured.map((s, idx) => {
          const isOuter = idx === measured.length - 1;
          const ryPad = isOuter ? Math.max(0.016, clearance + 0.002) : clearance + 0.010;
          const rzPad = isOuter ? Math.max(0.016, clearance + 0.002) : clearance + 0.011;
          return {
            x: s.x - m.chestPos.x,
            y: s.cy - m.chestPos.y,
            z: s.cz - m.chestPos.z,
            ry: s.ry + ryPad,
            rz: s.rz + rzPad,
            isOuter,
          };
        })
      : (() => {
          const shWorld =
            sideSign > 0
              ? m.leftShoulderPos ?? new THREE.Vector3(0.17, m.neckPos.y - 0.092, m.chestPos.z)
              : m.rightShoulderPos ?? new THREE.Vector3(-0.17, m.neckPos.y - 0.092, m.chestPos.z);
          const topY = m.neckPos.y - 0.006;
          const topSlice = sampleExternalTorsoSlice(m.torsoSlices, topY);
          const midSlice = sampleExternalTorsoSlice(m.torsoSlices, shWorld.y + 0.032);
          return [
            {
              x: (topSlice.cx - m.chestPos.x) + sideSign * (topSlice.rx * 0.56),
              y: topY - m.chestPos.y - 0.008,
              z: topSlice.cz - m.chestPos.z + 0.010,
              ry: Math.max(0.056, topSlice.rx * 0.65 + clearance),
              rz: Math.max(topSlice.rzFront, topSlice.rzBack) * 1.15 + clearance + 0.012,
              isOuter: false,
            },
            {
              x: (midSlice.cx - m.chestPos.x) + sideSign * Math.max(midSlice.rx * 0.8, Math.abs(shWorld.x - m.chestPos.x) * 0.7),
              y: THREE.MathUtils.lerp(topY, shWorld.y + 0.01, 0.5) - m.chestPos.y,
              z: THREE.MathUtils.lerp(midSlice.cz, shWorld.z, 0.5) - m.chestPos.z,
              ry: Math.max(0.058, armR * 1.05),
              rz: Math.max(midSlice.rzFront, midSlice.rzBack) * 1.14 + clearance + 0.012,
              isOuter: false,
            },
            {
              x: shWorld.x - m.chestPos.x + sideSign * 0.012,
              y: shWorld.y - m.chestPos.y + 0.008,
              z: shWorld.z - m.chestPos.z,
              ry: armR * 1.10,
              rz: armR * 1.10,
              isOuter: true,
            },
          ];
        })();

  const radialSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const v = i / (rings.length - 1);
    const xSpread = ring.isOuter ? 0.010 : 0.007;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      positions.push(
        ring.x + sideSign * Math.cos(a) * xSpread,
        ring.y + Math.sin(a) * ring.ry,
        ring.z + Math.cos(a) * ring.rz,
      );
      uvs.push(u, v);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createFlatChestStrapBand(
  gender: 'male' | 'female',
  fit: OutfitFitParams,
  yChest: number,
  bandHeight = 0.015,
  bandThickness = 0.0032,
  clearance = 0.0185,
): THREE.BufferGeometry {
  const isF = gender === 'female';
  const m = fit.externalMetrics;
  const wy = m ? m.chestPos.y + yChest : yChest + 1.22;
  const segs = 44;
  const positions: number[] = [];
  const indices: number[] = [];

  if (m && m.torsoSlices.length >= 2) {
    const sample = sampleExternalTorsoSlice(m.torsoSlices, wy);
    const dx = sample.cx - m.chestPos.x;
    const dz = sample.cz - m.chestPos.z;
    const extClr = Math.max(clearance, 0.024);
    const hh = bandHeight * 0.5;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const baseR = sample.radiusAt(a) + extClr;
      const xo = dx + (baseR + bandThickness) * Math.cos(a);
      const zo = dz + (baseR + bandThickness) * Math.sin(a);
      const xi = dx + baseR * Math.cos(a);
      const zi = dz + baseR * Math.sin(a);
      positions.push(xo, yChest - hh, zo, xo, yChest + hh, zo, xi, yChest + hh, zi, xi, yChest - hh, zi);
    }
  } else {
    const env = evalTorsoEnvelope(wy, gender, fit, clearance);
    const evalRingPoint = (a: number, rOff: number) => {
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const x = (env.rx + rOff) * cosA;
      let z = sinA >= 0 ? (env.rzF + rOff) * sinA : (env.rzB + rOff) * sinA;
      if (sinA > 0.15 && wy > 1.22 && wy < 1.38) {
        const chestBand = Math.exp(-Math.pow((wy - 1.30) / 0.050, 2));
        const pecSwell = Math.exp(-Math.pow((Math.abs(x) - 0.054) / 0.038, 2));
        z += chestBand * pecSwell * (isF ? 0.017 : 0.011);
      }
      return [x, z];
    };

    const hh = bandHeight * 0.5;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [xo, zo] = evalRingPoint(a, bandThickness);
      const [xi, zi] = evalRingPoint(a, 0);
      positions.push(xo, yChest - hh, zo, xo, yChest + hh, zo, xi, yChest + hh, zi, xi, yChest - hh, zi);
    }
  }

  for (let i = 0; i < segs; i++) {
    const b0 = i * 4;
    const b1 = (i + 1) * 4;
    for (let f = 0; f < 4; f++) {
      const nf = (f + 1) % 4;
      indices.push(b0 + f, b1 + f, b0 + nf);
      indices.push(b0 + nf, b1 + f, b1 + nf);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createFlatRibbonCurveGeometry(
  points: [number, number, number][],
  halfWidth = 0.0085,
  halfThick = 0.0022,
  steps = 28,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const positions: number[] = [];
  const indices: number[] = [];
  const centerVec = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    centerVec.set(0, p.y, 0);
    const out = p.clone().sub(centerVec);
    out.y *= 0.25;
    if (out.lengthSq() < 0.0001) out.set(0, 0, 1);
    out.normalize();
    const side = new THREE.Vector3().crossVectors(tangent, out).normalize();

    const p0 = p.clone().addScaledVector(side, -halfWidth).addScaledVector(out, halfThick);
    const p1 = p.clone().addScaledVector(side, halfWidth).addScaledVector(out, halfThick);
    const p2 = p.clone().addScaledVector(side, halfWidth).addScaledVector(out, -halfThick);
    const p3 = p.clone().addScaledVector(side, -halfWidth).addScaledVector(out, -halfThick);

    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  }

  for (let i = 0; i < steps; i++) {
    const b0 = i * 4;
    const b1 = (i + 1) * 4;
    for (let f = 0; f < 4; f++) {
      const nf = (f + 1) % 4;
      indices.push(b0 + f, b1 + f, b0 + nf);
      indices.push(b0 + nf, b1 + f, b1 + nf);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createFlowingFlaredHem({
  fit,
  gender,
  yStart = 0.04,
  dropLen = 0.36,
  flareTop = 1.04,
  flareBot = 1.48,
  baseClr = 0.022,
  mat,
}: {
  fit: OutfitFitParams;
  gender: 'male' | 'female';
  yStart?: number;
  dropLen?: number;
  flareTop?: number;
  flareBot?: number;
  baseClr?: number;
  mat: THREE.Material;
}): THREE.Mesh {
  const m = fit.externalMetrics;
  const rows = 8;
  const radialSegs = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = yStart - v * dropLen;
    const flare = THREE.MathUtils.lerp(flareTop, flareBot, Math.pow(v, 0.85));
    if (m && m.torsoSlices.length >= 2) {
      const sl = sampleExternalTorsoSlice(m.torsoSlices, m.hipsPos.y + y);
      const dx = sl.cx - m.hipsPos.x;
      const dz = sl.cz - m.hipsPos.z;
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = u * Math.PI * 2;
        const hipThighPad = baseClr + Math.abs(Math.cos(a)) * 0.012;
        const r = (sl.radiusAt(a) + hipThighPad) * flare;
        positions.push(dx + Math.cos(a) * r, y, dz + Math.sin(a) * r);
        uvs.push(u, v);
      }
    } else {
      const env = evalTorsoEnvelope(0.95, gender, fit, 0.022);
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = u * Math.PI * 2;
        positions.push(Math.cos(a) * env.rx * flare, y, Math.sin(a) * env.rzF * flare);
        uvs.push(u, v);
      }
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.name = 'CustomFlowingCloth';
  return mesh;
}

function createFlowingCoatTail({
  fit,
  gender,
  yStart = 0.04,
  dropLen = 0.44,
  flareTop = 1.08,
  flareBot = 1.44,
  baseClr = 0.026,
  mat,
}: {
  fit: OutfitFitParams;
  gender: 'male' | 'female';
  yStart?: number;
  dropLen?: number;
  flareTop?: number;
  flareBot?: number;
  baseClr?: number;
  mat: THREE.Material;
}): THREE.Mesh {
  const m = fit.externalMetrics;
  const rows = 8;
  const radialSegs = 28;
  const startAng = Math.PI * 0.68;
  const sweep = Math.PI * 1.64; // open front slit!
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const y = yStart - v * dropLen;
    const flare = THREE.MathUtils.lerp(flareTop, flareBot, Math.pow(v, 0.85));
    if (m && m.torsoSlices.length >= 2) {
      const sl = sampleExternalTorsoSlice(m.torsoSlices, m.hipsPos.y + y);
      const dx = sl.cx - m.hipsPos.x;
      const dz = sl.cz - m.hipsPos.z;
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = startAng + u * sweep;
        const hipThighPad = baseClr + Math.abs(Math.cos(a)) * 0.014;
        const r = (sl.radiusAt(a) + hipThighPad) * flare;
        positions.push(dx + Math.cos(a) * r, y, dz + Math.sin(a) * r);
        uvs.push(u, v);
      }
    } else {
      const env = evalTorsoEnvelope(0.95, gender, fit, 0.024);
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = startAng + u * sweep;
        positions.push(Math.cos(a) * env.rx * flare, y, Math.sin(a) * env.rzF * flare);
        uvs.push(u, v);
      }
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + j + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.name = 'CustomFlowingCloth';
  return mesh;
}

export interface OutfitAttachments {
  spine: THREE.Group;
  chest: THREE.Group;
  hips: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftThigh: THREE.Group;
  rightThigh: THREE.Group;
}

/**
 * Builds zero-clipping modular Korean Manhwa outfits, shoulder yokes, contoured sleeves,
 * flat leather harness, cargo pockets & pleated skirts!
 */
export function buildOutfitGroups(options: {
  outfitId: number;
  outfitColor: string;
  accentColor: string;
  pantsColor: string;
  pantsStyle: PantsStyleId;
  sleeveStyle: SleeveStyleId;
  showHarness: boolean;
  gender: 'male' | 'female';
  fit: OutfitFitParams;
  includeTop?: boolean;
  includePants?: boolean;
}): OutfitAttachments {
  const {
    outfitId,
    outfitColor,
    accentColor,
    pantsColor,
    pantsStyle,
    sleeveStyle,
    showHarness,
    gender,
    fit,
    includeTop = true,
    includePants = true,
  } = options;

  const mainMat = createMat(outfitColor, 0.48, 0.06);
  const mainDoubleMat = createMat(outfitColor, 0.48, 0.06, true);
  const accentMat = createMat(accentColor, 0.24, 0.82);
  const leatherMat = createMat('#1b181c', 0.44, 0.2);
  const beltLeatherMat = createMat('#4a3525', 0.48, 0.16);
  const innerWhiteMat = createMat('#f4f6fa', 0.46, 0.05);
  const pantsMat = createMat(pantsColor, 0.56, 0.05, true);

  const spine = new THREE.Group();
  spine.name = 'CustomOutfitSpine';
  const chest = new THREE.Group();
  chest.name = 'CustomOutfitChest';
  const hips = new THREE.Group();
  hips.name = 'CustomOutfitHips';
  const leftArm = new THREE.Group();
  leftArm.name = 'CustomOutfitLArm';
  const rightArm = new THREE.Group();
  rightArm.name = 'CustomOutfitRArm';
  const leftForearm = new THREE.Group();
  leftForearm.name = 'CustomOutfitLForearm';
  const rightForearm = new THREE.Group();
  rightForearm.name = 'CustomOutfitRForearm';
  const leftThigh = new THREE.Group();
  leftThigh.name = 'CustomOutfitLThigh';
  const rightThigh = new THREE.Group();
  rightThigh.name = 'CustomOutfitRThigh';

  const m = fit.externalMetrics;
  const topYRel = m ? m.neckPos.y - m.chestPos.y + 0.004 : 0.162;

  // Dynamic chest-slice helper anchored to exact drop below neck_01!
  const chestAt = (dropFromNeck: number, clr = 0.015) => {
    if (m && m.torsoSlices.length >= 2) {
      const wy = m.neckPos.y - 0.005 - dropFromNeck;
      const sl = sampleExternalTorsoSlice(m.torsoSlices, wy);
      return {
        x: sl.cx - m.chestPos.x,
        y: wy - m.chestPos.y,
        z: sl.cz - m.chestPos.z,
        rx: sl.rx + clr,
        rzF: sl.rzFront + clr,
        rzB: sl.rzBack + clr,
      };
    }
    const yLocal = 0.162 - dropFromNeck;
    const env = evalTorsoEnvelope(1.22 + yLocal, gender, fit, clr);
    return { x: 0, y: yLocal, z: 0, rx: env.rx, rzF: env.rzF, rzB: env.rzB };
  };

  // Sync waist belt cleanly on spine / hips
  if (includeTop) {
    if (m && m.torsoSlices.length >= 2) {
      const beltWy = m.hipsPos.y + 0.055;
      const sample = sampleExternalTorsoSlice(m.torsoSlices, beltWy);
      const beltClr = 0.026;
      const beltThick = 0.0045;
      const hh = 0.020;
      const segs = 44;
      const bPos: number[] = [];
      const bIdx: number[] = [];
      const dx = sample.cx - m.spinePos.x;
      const dy = beltWy - m.spinePos.y;
      const dz = sample.cz - m.spinePos.z;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const rIn = sample.radiusAt(a) + beltClr;
        const rOut = rIn + beltThick;
        const xo = dx + rOut * Math.cos(a);
        const zo = dz + rOut * Math.sin(a);
        const xi = dx + rIn * Math.cos(a);
        const zi = dz + rIn * Math.sin(a);
        bPos.push(xo, dy - hh, zo, xo, dy + hh, zo, xi, dy + hh, zi, xi, dy - hh, zi);
      }
      for (let i = 0; i < segs; i++) {
        const b0 = i * 4;
        const b1 = (i + 1) * 4;
        for (let f = 0; f < 4; f++) {
          const nf = (f + 1) % 4;
          bIdx.push(b0 + f, b1 + f, b0 + nf, b0 + nf, b1 + f, b1 + nf);
        }
      }
      const beltGeom = new THREE.BufferGeometry();
      beltGeom.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      beltGeom.setIndex(bIdx);
      beltGeom.computeVertexNormals();
      const belt = new THREE.Mesh(beltGeom, outfitId === 0 ? beltLeatherMat : leatherMat);
      belt.castShadow = true;
      spine.add(belt);

      const frontR = sample.radiusAt(Math.PI * 0.5) + beltClr + beltThick;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.008), accentMat);
      buckle.position.set(dx, dy, dz + frontR + 0.003);
      spine.add(buckle);
    } else {
      const beltEnv = evalTorsoEnvelope(1.022, gender, fit, 0.020);
      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(beltEnv.rx * 0.99, beltEnv.rx * 1.04, 0.042, 32),
        outfitId === 0 ? beltLeatherMat : leatherMat,
      );
      belt.scale.set(1.0, 1.0, beltEnv.rzF / beltEnv.rx);
      belt.position.set(0, 0.012, 0);
      belt.castShadow = true;
      spine.add(belt);

      const bucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.01), accentMat);
      bucklePlate.position.set(0, 0.012, beltEnv.rzF + 0.004);
      spine.add(bucklePlate);
    }
  }

  // Cargo pockets
  if (includePants && pantsStyle === 'cargo') {
    const legScale = 1 + fit.weight * 0.14 + fit.muscle * 0.1 + (fit.limbThickness - 1) * 0.25;
    const hipOffset = (fit.hipsWidth - 1) * 0.018;
    const lPocketX = m?.limbs.leftUpperLeg
      ? m.limbs.leftUpperLeg.radii[2] * 1.15 + 0.016
      : 0.056 * legScale + hipOffset + 0.004;
    const rPocketX = m?.limbs.rightUpperLeg
      ? m.limbs.rightUpperLeg.radii[2] * 1.15 + 0.016
      : 0.056 * legScale + hipOffset + 0.004;
    for (const [thighG, side, px] of [
      [leftThigh, 1, lPocketX],
      [rightThigh, -1, rPocketX],
    ] as [THREE.Group, number, number][]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.068), pantsMat);
      pocket.position.set(side * px, -0.22, 0);
      pocket.castShadow = true;
      thighG.add(pocket);

      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.070), accentMat);
      flap.position.set(side * (px + 0.002), -0.175, 0);
      thighG.add(flap);
    }
  }

  // Pleated Skirt synced with torsoSlices or hipWidth
  const hipEnv = evalTorsoEnvelope(0.95, gender, fit, 0.024);
  if (includePants && pantsStyle === 'skirt') {
    const yStart = 0.05;
    const dropLen = 0.34;
    const rows = 8;
    const radialSegs = 40;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      const y = yStart - v * dropLen;
      const pleatAmp = 0.010 * v;
      if (m && m.torsoSlices.length >= 2) {
        const sl = sampleExternalTorsoSlice(m.torsoSlices, m.hipsPos.y + y);
        const dx = sl.cx - m.hipsPos.x;
        const dz = sl.cz - m.hipsPos.z;
        const flare = 1.04 + v * 0.56;
        for (let j = 0; j <= radialSegs; j++) {
          const u = j / radialSegs;
          const a = u * Math.PI * 2;
          const pleat = Math.sin(a * 14) * pleatAmp;
          const r = (sl.radiusAt(a) + 0.015) * flare + pleat;
          positions.push(dx + Math.cos(a) * r, y, dz + Math.sin(a) * r);
          uvs.push(u, v);
        }
      } else {
        const flare = 1.06 + v * 0.58;
        for (let j = 0; j <= radialSegs; j++) {
          const u = j / radialSegs;
          const a = u * Math.PI * 2;
          const pleat = 1 + Math.sin(a * 14) * 0.055 * v;
          positions.push(
            Math.cos(a) * hipEnv.rx * flare * pleat,
            y,
            Math.sin(a) * hipEnv.rzF * flare * pleat,
          );
          uvs.push(u, v);
        }
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = i * stride + j + 1;
        const c = (i + 1) * stride + j + 1;
        const d = (i + 1) * stride + j;
        indices.push(a, b, d, b, c, d);
      }
    }
    const skirtGeom = new THREE.BufferGeometry();
    skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    skirtGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    skirtGeom.setIndex(indices);
    skirtGeom.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(skirtGeom, pantsMat);
    skirtMesh.castShadow = true;
    skirtMesh.name = 'CustomFlowingCloth';
    hips.add(skirtMesh);
  }

  const resolveSleeveMode = (defaultRolled: boolean): SleeveStyleId => {
    if (sleeveStyle !== 'auto') return sleeveStyle;
    return defaultRolled ? 'rolled' : 'long';
  };

  // Sleeves + Shoulder Yokes + Off-Axis Contoured Deltoid & Forearm Tubes
  const addSleeves = (sMat: THREE.Material, defaultRolled = true, shellClr = 0.017) => {
    const mode = resolveSleeveMode(defaultRolled);
    if (mode === 'sleeveless') return;

    const sMatDouble = (sMat as THREE.MeshStandardMaterial).clone();
    sMatDouble.side = THREE.DoubleSide;

    const isF = gender === 'female';
    const armScale =
      1 + fit.weight * 0.12 + fit.muscle * 0.14 + Math.max(0, (fit.limbThickness - 1) * 0.32);
    const defaultArmR = (isF ? 0.039 : 0.045) * armScale + 0.008;
    const defaultForeR = (isF ? 0.033 : 0.038) * armScale + 0.0075;
    const shoulderPullX = (fit.shoulderWidth - 1) * 0.034;

    if (m && m.torsoSlices.length >= 2) {
      const lBaseR = THREE.MathUtils.clamp((m.limbs.leftUpperArm?.radii[0] ?? 0.056) + 0.013, 0.050, 0.080);
      const rBaseR = THREE.MathUtils.clamp((m.limbs.rightUpperArm?.radii[0] ?? 0.056) + 0.013, 0.050, 0.080);
      for (const [sideSign, rArm] of [
        [1, lBaseR],
        [-1, rBaseR],
      ] as [1 | -1, number][]) {
        const yokeMesh = new THREE.Mesh(
          createShoulderYokeGeometry(m, sideSign, rArm, shellClr),
          sMatDouble,
        );
        yokeMesh.castShadow = true;
        chest.add(yokeMesh);
      }
    }

    const armConfigs: [
      THREE.Group,
      THREE.Group,
      number,
      LimbProfileSample | undefined,
      LimbProfileSample | undefined,
    ][] = [
      [leftArm, leftForearm, 1, m?.limbs.leftUpperArm, m?.limbs.leftLowerArm],
      [rightArm, rightForearm, -1, m?.limbs.rightUpperArm, m?.limbs.rightLowerArm],
    ];

    for (const [upperG, lowerG, side, upperProf, lowerProf] of armConfigs) {
      const xOff = m ? 0 : side * shoulderPullX;
      const armClr = shellClr + 0.002;
      const armR = upperProf
        ? THREE.MathUtils.clamp(upperProf.radii[0] + armClr, 0.048, 0.082)
        : defaultArmR;
      const elbowR = upperProf
        ? THREE.MathUtils.clamp(upperProf.radii[upperProf.radii.length - 1] + armClr * 0.9, 0.040, 0.070)
        : armR * 0.89;
      const foreR = lowerProf
        ? THREE.MathUtils.clamp(lowerProf.radii[lowerProf.radii.length - 1] * 1.04 + armClr * 0.65, 0.032, 0.056)
        : defaultForeR * 0.78;
      const upperLenFull = upperProf?.length ?? 0.255;
      const foreLen = lowerProf?.length ?? 0.225;

      const uOff0 = upperProf?.localOffsets?.[0] ?? [0, 0, 0];
      const uOffMid = upperProf?.localOffsets?.[2] ?? uOff0;
      const deltoidCap = new THREE.Mesh(new THREE.SphereGeometry(armR * 1.05, 18, 14), sMatDouble);
      deltoidCap.scale.set(1.16, 1.15, 1.12);
      deltoidCap.position.set(xOff + uOff0[0] - side * 0.010, uOff0[1] + 0.012, uOff0[2]);
      deltoidCap.castShadow = true;
      upperG.add(deltoidCap);

      const rolledUp = mode === 'rolled';
      const upperLen = rolledUp ? upperLenFull * 0.76 : upperLenFull;

      if (upperProf?.localOffsets && upperProf.radii.length >= 3) {
        const rawRadii = rolledUp ? upperProf.radii.slice(0, 4) : [...upperProf.radii];
        const usedRadii = rawRadii.map((r, idx) => (idx === 0 ? r * 1.02 : r));
        const usedOffs = rolledUp ? upperProf.localOffsets.slice(0, 4) : upperProf.localOffsets;
        const tubeGeom = createTaperedLimbTube(
          usedRadii,
          upperLen,
          armClr,
          1.03,
          22,
          0.014,
          usedOffs,
        );
        const upperTube = new THREE.Mesh(tubeGeom, sMatDouble);
        upperTube.castShadow = true;
        upperG.add(upperTube);
      } else {
        const upperTube = new THREE.Mesh(
          new THREE.CylinderGeometry(armR * 1.04, elbowR, upperLen, 22),
          sMatDouble,
        );
        upperTube.position.set(xOff + uOffMid[0], -upperLen * 0.5, uOffMid[2]);
        upperTube.castShadow = true;
        upperG.add(upperTube);
      }

      if (rolledUp) {
        const cuffOff = upperProf?.localOffsets?.[3] ?? uOffMid;
        const rollCuff = new THREE.Mesh(new THREE.TorusGeometry(elbowR * 1.04, 0.005, 8, 22), sMat);
        rollCuff.rotation.x = Math.PI / 2;
        rollCuff.position.set(xOff + cuffOff[0], -upperLen, cuffOff[2]);
        upperG.add(rollCuff);
      } else {
        const fOff0 = lowerProf?.localOffsets?.[0] ?? [0, 0, 0];
        const fOffEnd = lowerProf?.localOffsets?.[lowerProf.localOffsets.length - 1] ?? [0, 0, 0];
        const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(elbowR * 1.02, 16, 12), sMatDouble);
        elbowJoint.position.set(xOff + fOff0[0], fOff0[1], fOff0[2]);
        lowerG.add(elbowJoint);

        if (lowerProf?.localOffsets && lowerProf.radii.length >= 3) {
          const foreGeom = createTaperedLimbTube(
            lowerProf.radii,
            foreLen * 0.95,
            armClr * 0.72,
            1.05,
            20,
            0.006,
            lowerProf.localOffsets,
          );
          const foreTube = new THREE.Mesh(foreGeom, sMatDouble);
          foreTube.castShadow = true;
          lowerG.add(foreTube);
        } else {
          const foreTube = new THREE.Mesh(
            new THREE.CylinderGeometry(elbowR, foreR, foreLen * 0.95, 20),
            sMatDouble,
          );
          foreTube.position.set(xOff, -foreLen * 0.475, 0);
          foreTube.castShadow = true;
          lowerG.add(foreTube);
        }

        const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(foreR, 0.0038, 8, 20), accentMat);
        wristCuff.rotation.x = Math.PI / 2;
        wristCuff.position.set(xOff + fOffEnd[0], -foreLen * 0.94, fOffEnd[2]);
        lowerG.add(wristCuff);
      }
    }
  };

  // Flat leather harness synced with torsoSlices / torso envelope
  const addFlatHarness = (shellClearance = 0.015) => {
    const isF = gender === 'female';
    const strapClr = Math.max(shellClearance + 0.006, 0.025);
    const lowEnv = chestAt(0.185, strapClr);
    const highEnv = chestAt(0.098, strapClr);

    const frontZFor = (env: { y: number; z: number; rzF: number }) => {
      if (m && m.torsoSlices.length >= 2) {
        const sl = sampleExternalTorsoSlice(m.torsoSlices, m.chestPos.y + env.y);
        return (sl.cz - m.chestPos.z) + sl.radiusAt(Math.PI * 0.5) + strapClr + 0.004;
      }
      return env.z + env.rzF + 0.005;
    };

    const bandSpecs = [
      { y: lowEnv.y, zFront: frontZFor(lowEnv) },
      { y: highEnv.y, zFront: frontZFor(highEnv) },
    ];

    for (const spec of bandSpecs) {
      const bandMesh = new THREE.Mesh(
        createFlatChestStrapBand(gender, fit, spec.y, 0.015, 0.0032, strapClr),
        leatherMat,
      );
      bandMesh.castShadow = true;
      chest.add(bandMesh);

      const bw = 0.022;
      const bh = 0.017;
      const bz = spec.zFront;
      const barThick = 0.0032;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(bw, barThick, barThick), accentMat);
      topBar.position.set(highEnv.x, spec.y + bh * 0.5, bz);
      const botBar = topBar.clone();
      botBar.position.set(highEnv.x, spec.y - bh * 0.5, bz);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, bh, barThick), accentMat);
      lBar.position.set(highEnv.x - bw * 0.5, spec.y, bz);
      const rBar = lBar.clone();
      rBar.position.set(highEnv.x + bw * 0.5, spec.y, bz);
      chest.add(topBar, botBar, lBar, rBar);
    }

    const shEnv = chestAt(0.036, strapClr);
    const backEnv = chestAt(0.115, strapClr);
    for (const side of [-1, 1]) {
      const shoulderRibbon = createFlatRibbonCurveGeometry(
        [
          [lowEnv.x + side * (lowEnv.rx * 0.55), lowEnv.y, lowEnv.z + lowEnv.rzF * 0.92],
          [highEnv.x + side * (highEnv.rx * 0.52), highEnv.y, highEnv.z + highEnv.rzF * 0.96],
          [shEnv.x + side * (shEnv.rx * 0.62), shEnv.y, shEnv.z + shEnv.rzF * 0.72],
          [shEnv.x + side * (shEnv.rx * 0.58), shEnv.y + 0.028, shEnv.z],
          [shEnv.x + side * (shEnv.rx * 0.50), shEnv.y, shEnv.z - shEnv.rzB * 0.78],
          [backEnv.x, backEnv.y, backEnv.z - backEnv.rzB * 1.02],
          [lowEnv.x - side * (lowEnv.rx * 0.42), lowEnv.y, lowEnv.z - lowEnv.rzB * 0.94],
        ],
        0.0075,
        0.0022,
      );
      const strapMesh = new THREE.Mesh(shoulderRibbon, leatherMat);
      strapMesh.castShadow = true;
      chest.add(strapMesh);
    }

    const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0036, 10, 24), accentMat);
    backRing.position.set(backEnv.x, backEnv.y, backEnv.z - backEnv.rzB * 1.05 - (isF ? 0.002 : 0));
    chest.add(backRing);
  };

  const addOpenCollarLapels = (lMat: THREE.Material) => {
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(0.036, 0.014);
    lapelShape.lineTo(0.020, 0.076);
    lapelShape.lineTo(-0.006, 0.060);
    lapelShape.closePath();

    const lapelGeom = new THREE.ExtrudeGeometry(lapelShape, {
      depth: 0.004,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0015,
      bevelThickness: 0.0015,
    });

    const collarEnv = chestAt(0.056, 0.012);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeom, lMat);
      lapel.position.set(collarEnv.x + side * 0.024, collarEnv.y - 0.018, collarEnv.z + collarEnv.rzF * 0.85);
      lapel.scale.set(side, 1, 1);
      lapel.rotation.set(-0.26, side * 0.42, side * -0.18);
      chest.add(lapel);
    }

    const neckBackEnv = chestAt(-0.004, 0.010);
    const backCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.070, 0.030, 22, 1, true, Math.PI * 0.52, Math.PI * 0.96),
      lMat,
    );
    backCollar.position.set(neckBackEnv.x, neckBackEnv.y, neckBackEnv.z - 0.006);
    chest.add(backCollar);
  };

  const baseClr = m ? 0.017 : 0.026;

  if (includeTop) {
    switch (outfitId) {
      case 0: {
        // 0: القميص الملكي — high tailored button shirt (subtle crisp collar opening, full shoulder yoke!)
        const shirtShell = new THREE.Mesh(
          createTorsoGarmentShell({
            gender,
            fit,
            yBottom: -0.21,
            yTop: topYRel,
            clearance: baseClr,
            openVNeck: true,
            vNeckDepth: 0.054,
          }),
          mainDoubleMat,
        );
        shirtShell.castShadow = true;
        chest.add(shirtShell);
        addOpenCollarLapels(mainDoubleMat);
        addSleeves(mainMat, true, baseClr);
        if (showHarness) addFlatHarness(baseClr);
        break;
      }
      case 1: {
        // 1: رداء هانبوك أنيق
        const top = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel, clearance: baseClr }),
          mainDoubleMat,
        );
        top.castShadow = true;
        chest.add(top);

        const cEnv = chestAt(0.012, baseClr + 0.004);
        const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.008, 12, 24, Math.PI * 1.45), accentMat);
        collarTrim.position.set(cEnv.x, cEnv.y, cEnv.z + cEnv.rzF * 0.14);
        collarTrim.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.28);
        chest.add(collarTrim);

        addSleeves(mainMat, false, baseClr);
        if (showHarness) addFlatHarness(baseClr);

        const lowerRobe = createFlowingFlaredHem({
          fit,
          gender,
          yStart: 0.04,
          dropLen: 0.38,
          flareTop: 1.04,
          flareBot: 1.44,
          mat: mainDoubleMat,
        });
        hips.add(lowerRobe);
        break;
      }
      case 2: {
        // 2: سترة سايبر — fitted cyber jacket + high collar
        const jacket = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel + 0.002, clearance: baseClr + 0.002 }),
          leatherMat,
        );
        jacket.castShadow = true;
        chest.add(jacket);

        const hcEnv = chestAt(-0.012, baseClr + 0.004);
        const highCollar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.072, 0.070, 0.056, 24, 1, true, Math.PI * 0.35, Math.PI * 1.3),
          accentMat,
        );
        highCollar.position.set(hcEnv.x, hcEnv.y, hcEnv.z - 0.008);
        chest.add(highCollar);

        addSleeves(leatherMat, false, baseClr + 0.002);
        if (showHarness) addFlatHarness(baseClr + 0.002);
        break;
      }
      case 3: {
        // 3: كيمونو ملكي — inner juban undershirt + cross-over kimono robe
        const innerJuban = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel - 0.002, clearance: baseClr }),
          innerWhiteMat,
        );
        chest.add(innerJuban);

        const wrap = new THREE.Mesh(
          createTorsoGarmentShell({
            gender,
            fit,
            yBottom: -0.21,
            yTop: topYRel,
            clearance: baseClr + 0.006,
            openVNeck: true,
            vNeckDepth: 0.088,
          }),
          mainDoubleMat,
        );
        wrap.castShadow = true;
        chest.add(wrap);
        addOpenCollarLapels(accentMat);
        addSleeves(mainMat, false, baseClr + 0.004);
        if (showHarness) addFlatHarness(baseClr + 0.004);

        const robeSkirt = createFlowingFlaredHem({
          fit,
          gender,
          yStart: 0.04,
          dropLen: 0.42,
          flareTop: 1.05,
          flareBot: 1.50,
          mat: mainDoubleMat,
        });
        hips.add(robeSkirt);
        break;
      }
      case 4: {
        // 4: زي الأكاديمية — full opaque dress shirt + blazer + necktie
        const innerShirt = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel - 0.002, clearance: baseClr }),
          innerWhiteMat,
        );
        chest.add(innerShirt);

        const blazer = new THREE.Mesh(
          createTorsoGarmentShell({
            gender,
            fit,
            yBottom: -0.21,
            yTop: topYRel + 0.002,
            clearance: baseClr + 0.006,
            openVNeck: true,
            vNeckDepth: 0.095,
          }),
          mainDoubleMat,
        );
        blazer.castShadow = true;
        chest.add(blazer);
        addOpenCollarLapels(mainDoubleMat);

        const tieEnv = chestAt(0.088, baseClr + 0.008);
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.135, 0.006), accentMat);
        tie.position.set(tieEnv.x, tieEnv.y, tieEnv.z + tieEnv.rzF + 0.004);
        chest.add(tie);

        addSleeves(mainMat, false, baseClr + 0.005);
        if (showHarness) addFlatHarness(baseClr + 0.005);
        break;
      }
      case 5: {
        // 5: معطف ملكي طويل — crisp white inner shirt + dark royal coat + collar + gold brooch + coat tail
        const innerShirt = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel - 0.002, clearance: baseClr }),
          innerWhiteMat,
        );
        chest.add(innerShirt);

        const coatTop = new THREE.Mesh(
          createTorsoGarmentShell({
            gender,
            fit,
            yBottom: -0.21,
            yTop: topYRel + 0.003,
            clearance: baseClr + 0.007,
            openVNeck: true,
            vNeckDepth: 0.092,
          }),
          mainDoubleMat,
        );
        coatTop.castShadow = true;
        chest.add(coatTop);

        const rcEnv = chestAt(-0.022, baseClr + 0.005);
        const royalCollar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.112, 0.076, 0.095, 28, 1, true, Math.PI * 0.24, Math.PI * 1.52),
          mainDoubleMat,
        );
        royalCollar.scale.set(1.02, 1, 0.80);
        royalCollar.position.set(rcEnv.x, rcEnv.y, rcEnv.z - 0.008);
        royalCollar.castShadow = true;
        chest.add(royalCollar);

        const broochEnv = chestAt(0.058, baseClr + 0.007);
        const brooch = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), accentMat);
        brooch.scale.set(1, 1.25, 0.45);
        brooch.position.set(broochEnv.x, broochEnv.y, broochEnv.z + broochEnv.rzF + 0.004);
        chest.add(brooch);

        addSleeves(mainMat, false, baseClr + 0.005);
        if (showHarness) addFlatHarness(baseClr + 0.005);

        const pantsPad = pantsStyle === 'relaxed' ? 0.034 : pantsStyle === 'cargo' ? 0.028 : 0.022;
        const coatTail = createFlowingCoatTail({
          fit,
          gender,
          yStart: 0.04,
          dropLen: 0.44,
          flareTop: pantsStyle === 'relaxed' || pantsStyle === 'cargo' ? 1.11 : 1.07,
          flareBot: pantsStyle === 'relaxed' || pantsStyle === 'cargo' ? 1.46 : 1.40,
          baseClr: pantsPad,
          mat: mainDoubleMat,
        });
        hips.add(coatTail);
        break;
      }
      case 6: {
        // 6: هودي شوارع — snug cowl hood around neck + drawstrings
        const hoodie = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel + 0.003, clearance: baseClr + 0.004 }),
          mainDoubleMat,
        );
        hoodie.castShadow = true;
        chest.add(hoodie);

        const hEnv = chestAt(-0.004, baseClr);
        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.022, 14, 24), mainMat);
        hood.position.set(hEnv.x, hEnv.y, hEnv.z - 0.016);
        hood.rotation.x = Math.PI / 2 - 0.35;
        chest.add(hood);

        const drawEnv = chestAt(0.080, baseClr + 0.006);
        for (const side of [-1, 1]) {
          const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.095, 8), accentMat);
          cord.position.set(drawEnv.x + side * 0.018, drawEnv.y, drawEnv.z + drawEnv.rzF + 0.003);
          chest.add(cord);
        }

        addSleeves(mainMat, false, baseClr + 0.004);
        if (showHarness) addFlatHarness(baseClr + 0.004);
        break;
      }
      case 7: {
        // 7: زي النبلاء الذهبي — tunic + real shoulder-anchored gold epaulets + drape
        const vest = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel, clearance: baseClr + 0.002 }),
          mainDoubleMat,
        );
        vest.castShadow = true;
        chest.add(vest);

        const shX = m
          ? Math.abs((m.leftShoulderPos?.x ?? 0.16) - m.chestPos.x) * 0.85
          : (gender === 'female' ? 0.112 : 0.124) * fit.shoulderWidth;
        const shY = m
          ? (m.leftShoulderPos?.y ?? m.neckPos.y - 0.09) - m.chestPos.y + 0.036
          : 0.148;
        const shZ = m ? (m.leftShoulderPos?.z ?? m.chestPos.z) - m.chestPos.z : 0;
        for (const side of [-1, 1]) {
          const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.009, 0.036), accentMat);
          epaulet.position.set(side * shX, shY, shZ);
          epaulet.rotation.z = side * -0.26;
          chest.add(epaulet);
        }

        addSleeves(mainMat, false, baseClr + 0.002);
        if (showHarness) addFlatHarness(baseClr + 0.002);

        const drape = createFlowingFlaredHem({
          fit,
          gender,
          yStart: 0.04,
          dropLen: 0.26,
          flareTop: 1.03,
          flareBot: 1.36,
          mat: mainDoubleMat,
        });
        hips.add(drape);
        break;
      }
      case 8: {
        // 8: عباءة النجوم — dark tunic + upper shoulder mantle + rear flowing cape
        const tunic = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel, clearance: baseClr + 0.002 }),
          leatherMat,
        );
        chest.add(tunic);

        const mantleEnv = chestAt(0.075, baseClr + 0.005);
        const mantle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.082, 0.19 * fit.shoulderWidth, 0.18, 30, 1, true),
          mainDoubleMat,
        );
        mantle.scale.set(1.04, 1, 0.78);
        mantle.position.set(mantleEnv.x, mantleEnv.y, mantleEnv.z - 0.006);
        chest.add(mantle);

        const flowingCape = new THREE.Mesh(
          new THREE.CylinderGeometry(0.110, 0.195, 0.68, 26, 1, true, Math.PI * 0.55, Math.PI * 0.9),
          mainDoubleMat,
        );
        flowingCape.name = 'CustomFlowingCloth';
        flowingCape.position.set(mantleEnv.x, mantleEnv.y - 0.25, mantleEnv.z - 0.11);
        flowingCape.rotation.x = 0.08;
        chest.add(flowingCape);

        addSleeves(leatherMat, true, baseClr + 0.002);
        if (showHarness) addFlatHarness(baseClr + 0.002);
        break;
      }
      case 9:
      default: {
        const top = new THREE.Mesh(
          createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: topYRel, clearance: baseClr }),
          mainDoubleMat,
        );
        top.castShadow = true;
        chest.add(top);

        const embEnv = chestAt(0.078, baseClr + 0.005);
        const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 10, 20), accentMat);
        emblem.position.set(embEnv.x + 0.052, embEnv.y, embEnv.z + embEnv.rzF + 0.004);
        chest.add(emblem);

        addSleeves(mainMat, true, baseClr);
        if (showHarness) addFlatHarness(baseClr);
        break;
      }
    }
  }

  return {
    spine,
    chest,
    hips,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftThigh,
    rightThigh,
  };
}

export interface AccessoryAttachments {
  headAccessories: THREE.Group;
  neckAccessories: THREE.Group;
}

/**
 * Builds sleek fitted Glasses, Hat, Headphones (head bone) and tailored cloth Scarf (neck/chest bone)
 */
export function buildAccessoryGroups(
  accessories: { glasses: boolean; hat: boolean; headphones: boolean; scarf: boolean },
  accentColor: string,
  neckYRel = 0.168,
): AccessoryAttachments {
  const headAccessories = new THREE.Group();
  headAccessories.name = 'CustomHeadAccessories';
  const neckAccessories = new THREE.Group();
  neckAccessories.name = 'CustomNeckAccessories';

  const goldMat = createMat(accentColor, 0.22, 0.85);
  const darkSoftMat = createMat('#1b1b28', 0.58, 0.12);

  if (accessories.glasses) {
    const glasses = new THREE.Group();
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1e1b4b'),
      roughness: 0.1,
      metalness: 0.12,
      transparent: true,
      opacity: 0.28,
      clearcoat: 1.0,
    });

    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0022, 10, 24), goldMat);
      frame.position.set(side * 0.032, 0.112, 0.095);
      glasses.add(frame);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 20), lensMat);
      lens.position.set(side * 0.032, 0.112, 0.095);
      glasses.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.0025, 0.082), goldMat);
      temple.position.set(side * 0.056, 0.114, 0.052);
      glasses.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.0024, 0.0024), goldMat);
    bridge.position.set(0, 0.115, 0.096);
    glasses.add(bridge);

    headAccessories.add(glasses);
  }

  if (accessories.hat) {
    const hat = new THREE.Group();
    const hatMat = createMat('#191825', 0.52, 0.14);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.104, 0.068, 28), hatMat);
    crown.scale.set(0.98, 1, 1.08);
    crown.position.set(0, 0.210, -0.014);
    crown.rotation.x = 0.18;
    crown.castShadow = true;
    hat.add(crown);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.006, 10, 28), goldMat);
    band.rotation.x = Math.PI / 2 + 0.18;
    band.scale.set(0.98, 1.08, 1);
    band.position.set(0, 0.185, -0.010);
    hat.add(band);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.148, 0.007, 30), hatMat);
    brim.scale.set(0.98, 1, 1.08);
    brim.position.set(0, 0.180, -0.006);
    brim.rotation.x = 0.18;
    brim.castShadow = true;
    hat.add(brim);

    headAccessories.add(hat);
  }

  if (accessories.headphones) {
    const hp = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.008, 10, 28, Math.PI), darkSoftMat);
    arc.position.set(0, 0.128, -0.008);
    hp.add(arc);

    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 20), darkSoftMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.102, 0.106, -0.008);
      cup.castShadow = true;
      hp.add(cup);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.003, 10, 24), goldMat);
      trim.rotation.y = Math.PI / 2;
      trim.position.set(side * 0.112, 0.106, -0.008);
      hp.add(trim);
    }
    headAccessories.add(hp);
  }

  if (accessories.scarf) {
    const scarf = new THREE.Group();
    const scarfMat = createMat(accentColor, 0.72, 0.04, true);

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.084, 0.048, 28, 2, false), scarfMat);
    wrap.position.set(0, neckYRel + 0.006, 0.002);
    wrap.scale.set(1.04, 1, 1.06);
    wrap.castShadow = true;
    scarf.add(wrap);

    const foldRim = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.013, 12, 28), scarfMat);
    foldRim.rotation.x = Math.PI / 2 + 0.08;
    foldRim.position.set(0, neckYRel + 0.002, 0.004);
    scarf.add(foldRim);

    const drapeCurve = createFlatRibbonCurveGeometry(
      [
        [0.024, neckYRel - 0.010, 0.076],
        [0.036, neckYRel - 0.056, 0.106],
        [0.040, neckYRel - 0.120, 0.114],
        [0.042, neckYRel - 0.175, 0.104],
      ],
      0.020,
      0.0045,
      18,
    );
    const tail = new THREE.Mesh(drapeCurve, scarfMat);
    tail.name = 'CustomFlowingCloth';
    tail.castShadow = true;
    scarf.add(tail);

    neckAccessories.add(scarf);
  }

  return { headAccessories, neckAccessories };
}
