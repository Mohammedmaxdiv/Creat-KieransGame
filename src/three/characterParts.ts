import * as THREE from 'three';
import { BangsStyleId, PantsStyleId, SleeveStyleId } from '../types/character';
import { createHairStrandTextures, getSharedFabricWrinklesBumpMap } from './proceduralTextures';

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
    roughness: THREE.MathUtils.clamp(0.68 - sheenIntensity * 0.24, 0.36, 0.78),
    metalness: 0.04,
    side: THREE.FrontSide,
  });
}

function createScalpRootMat(hairColor: string) {
  const rootTint = new THREE.Color(hairColor).multiplyScalar(0.72);
  return new THREE.MeshStandardMaterial({
    color: rootTint,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
}

/**
 * Exact surface point on the Manhwa cranium mesh (`HeadMesh` center at y = 0.115, r = 0.098).
 * Guarantees every individual strand sits flush on the skull without floating loops or brow clipping.
 * phi: 0 = front (+Z), Math.PI = back (-Z), ±Math.PI/2 = sides (±X)
 * ny: normalized height (-0.4 nape .. 0.0 ear level .. +1.0 crown pole)
 */
function skullPoint(phi: number, ny: number, extraOut = 0.003): [number, number, number] {
  const r0 = 0.098;
  const clampedNy = THREE.MathUtils.clamp(ny, -0.85, 0.995);
  const horiz = Math.sqrt(Math.max(0.012, 1 - clampedNy * clampedNy));
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const craniumX = 0.94 - Math.max(0, clampedNy) * 0.05;
  const rx = r0 * craniumX * horiz + extraOut;
  const rz = r0 * (cosP < 0 ? 1.07 : 0.99) * horiz + extraOut;
  const ry = clampedNy >= 0 ? r0 * 1.13 : r0 * 1.19;
  return [sinP * rx, 0.115 + clampedNy * ry, cosP * rz];
}

/**
 * Silky tapered individual hair strand with skull-radial stabilized framing
 * (eliminates Frenet 180-deg twist loops/horns completely!).
 */
function createTaperedLockGeometry(
  points: [number, number, number][],
  baseWidth: number,
  baseThickness: number,
  radialSegs = 8,
  lengthSegs = 14,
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

    // Smooth fuller belly near root -> crisp sharp needle tip at end
    const widthProfile = Math.sin(Math.pow(1 - t, 0.62) * Math.PI * 0.5) * (1 - t * 0.68) + 0.04 * (1 - t);
    const thickProfile = (1 - Math.pow(t, 1.35)) * 0.94 + 0.05;
    const w = baseWidth * Math.max(0.03, widthProfile);
    const th = baseThickness * Math.max(0.03, thickProfile);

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
 * Tight recessed hairline-respecting scalp underlay ONLY on top-back skull
 * so forehead skin & eyebrows (y = 0.132..0.168) remain 100% unobstructed and
 * zero smooth helmet/bowl shape ever protrudes over the face!
 */
function createRecessedScalpUnderlay(): THREE.BufferGeometry {
  const phiSegs = 28;
  const nySegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nySegs; i++) {
    const v = i / nySegs; // 0 = hairline rim, 1 = top crown pole
    for (let j = 0; j <= phiSegs; j++) {
      const u = j / phiSegs;
      const phi = (u - 0.5) * Math.PI * 2; // 0 = front, ±PI = back
      const frontWeight = Math.max(0, Math.cos(phi));
      const backWeight = Math.max(0, -Math.cos(phi));
      // Front stays strictly above y = 0.180 (ny = 0.59); back drops to upper nape (ny = -0.22)
      const rimNy = 0.58 * frontWeight + 0.12 * (1 - frontWeight - backWeight) - 0.22 * backWeight;
      const ny = THREE.MathUtils.lerp(rimNy, 0.985, v);
      const [x, y, z] = skullPoint(phi, ny, 0.0014);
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
 * Multi-Strand Sculpted Hair Architecture:
 * Every hairstyle is composed from clearly separated individual tapered strands
 * clinging smoothly to the skull contour—never a single smooth helmet shell.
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

  // Tight recessed scalp root liner behind hairline (never covers forehead or eyebrows)
  const scalpBase = new THREE.Mesh(createRecessedScalpUnderlay(), scalpMat);
  scalpBase.receiveShadow = true;
  group.add(scalpBase);

  const isTopDenseBackFlow = styleId === 0 || styleId === 8;
  const isShortClippedSides = styleId === 0 || styleId === 5 || styleId === 8 || styleId === 10;

  // 1. Individual Skull-Hugging Base Coverage Strands (separated radial locks all around top/back/sides)
  const crownStrandCount = isTopDenseBackFlow ? 18 : 20;
  for (let i = 0; i < crownStrandCount; i++) {
    const u = i / crownStrandCount;
    const phi = (u - 0.5) * Math.PI * 2;
    const absCos = Math.cos(phi);
    // Skip very center forehead unless bangs handle front (prevents cap dropping over brows!)
    if (absCos > 0.72) continue;

    const sideWeight = Math.abs(Math.sin(phi));
    const backWeight = Math.max(0, -absCos);
    const jitter = Math.sin(i * 2.3) * 0.05 * mess;
    const baseLift = (0.005 + (i % 3) * 0.0022) * vol;
    const sideReduce = isShortClippedSides ? 1 - sideWeight * 0.35 : 1;

    const p0 = skullPoint(phi + jitter * 0.4, 0.94, 0.003);
    const p1 = skullPoint(phi + jitter, 0.62, baseLift * sideReduce + 0.002);
    const p2 = skullPoint(
      phi + jitter * 1.4,
      backWeight > 0.3 ? 0.14 : 0.24,
      baseLift * 1.15 * sideReduce,
    );
    const endNy = backWeight > 0.35 ? -0.32 - 0.12 * (len - 1) : 0.02;
    const p3 = skullPoint(phi + jitter * 1.6, endNy, baseLift * 0.85 * sideReduce);

    addLock(
      group,
      mat,
      [p0, p1, p2, p3],
      (0.0145 + (i % 2) * 0.003) * sideReduce,
      0.0055 * vol * sideReduce,
    );
  }

  // 2. Style-Driven Crown / Top Strands
  if (isTopDenseBackFlow) {
    // Signature Style 0 & 8: Dense layered voluminous top strands, slim tight sides, ALL sweeping backward!
    const topRows = [
      { startNy: 0.64, peakLift: 0.022 * vol, count: 9, width: 0.0155, thick: 0.0068 },
      { startNy: 0.76, peakLift: 0.028 * vol, count: 7, width: 0.0145, thick: 0.0065 },
    ];
    for (let rIdx = 0; rIdx < topRows.length; rIdx++) {
      const row = topRows[rIdx];
      for (let k = 0; k < row.count; k++) {
        const s = (k / (row.count - 1)) * 2 - 1; // -1 .. +1 across forehead width
        const startPhi = s * 0.72;
        const backPhi = s < 0 ? -Math.PI + Math.abs(s) * 0.65 : Math.PI - Math.abs(s) * 0.65;
        const wave = Math.sin(k * 1.7 + rIdx) * 0.004 * mess;

        const rootPt = skullPoint(startPhi, row.startNy, 0.0035);
        const crestPt = skullPoint(startPhi * 0.85, 0.90, row.peakLift);
        crestPt[0] += wave;
        crestPt[1] += (styleId === 0 ? 0.010 : 0.006) * vol;

        const upperBackPt = skullPoint(backPhi * 0.92, 0.56, row.peakLift * 0.78);
        upperBackPt[0] += wave * 1.2;
        const midBackPt = skullPoint(backPhi, 0.10, 0.010 * vol);
        const tipBackPt = skullPoint(backPhi, -0.34 - 0.16 * (len - 1), 0.006);

        addLock(
          group,
          mat,
          [rootPt, crestPt, upperBackPt, midBackPt, tipBackPt],
          row.width,
          row.thick,
        );
      }
    }

    // Trim, tapered short side-strands ("الجوانب أقل") tucked behind/above ears
    for (const side of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        const sPhi = side * (1.28 + t * 0.24);
        addLock(
          group,
          mat,
          [
            skullPoint(sPhi - side * 0.15, 0.58, 0.0025),
            skullPoint(sPhi, 0.34, 0.0035),
            skullPoint(sPhi + side * 0.22, 0.08, 0.003),
          ],
          0.0105,
          0.004,
        );
      }
    }
  }

  // 3. Individual Sideburn / Temple Cheek-Framing Strands (cleanly ahead of ears without eye overlap)
  if (!isTopDenseBackFlow) {
    for (const side of [-1, 1]) {
      // Front slim cheek-framing lock
      addLock(
        group,
        mat,
        [
          skullPoint(side * 1.15, 0.52, 0.004),
          skullPoint(side * 1.25, 0.22, 0.006 * vol),
          [side * 0.082 * vol, 0.098 - 0.022 * (len - 1), 0.022],
          [side * 0.068 * vol, 0.048 - 0.045 * (len - 1), 0.014],
        ],
        0.014,
        0.0055,
      );
      // Secondary shorter layered temple strand
      addLock(
        group,
        mat,
        [
          skullPoint(side * 1.38, 0.54, 0.0035),
          skullPoint(side * 1.46, 0.22, 0.0055 * vol),
          [side * 0.080 * vol, 0.068 - 0.02 * (len - 1), 0.002],
        ],
        0.013,
        0.005,
      );
    }
  }

  // 4. Individual Separated Bangs Strands (ALWAYS individual slender locks, zero solid forehead dome!)
  const addIndividualBangs = () => {
    if (bangsStyle === 'open') {
      // Swept-back hairline wisps sitting strictly on upper hairline (y >= 0.180), forehead 100% open
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 0.42, 0.62, 0.003),
            skullPoint(side * 0.68, 0.72, 0.008 * vol),
            skullPoint(side * 1.18, 0.58, 0.006),
          ],
          0.013,
          0.005,
        );
      }
      return;
    }

    if (bangsStyle === 'curtain') {
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 0.12, 0.76, 0.005),
            skullPoint(side * 0.34, 0.42, 0.008 * vol),
            [side * 0.056 * vol, 0.140 - 0.018 * (bLen - 1), 0.072],
            [side * 0.070 * vol, 0.095 - 0.032 * (bLen - 1), 0.052],
          ],
          0.015,
          0.0055,
        );
        addLock(
          group,
          mat,
          [
            skullPoint(side * 0.26, 0.72, 0.005),
            skullPoint(side * 0.55, 0.38, 0.008 * vol),
            [side * 0.070 * vol, 0.125 - 0.02 * (bLen - 1), 0.055],
            [side * 0.072 * vol, 0.078 - 0.028 * (bLen - 1), 0.038],
          ],
          0.0135,
          0.005,
        );
      }
      return;
    }

    if (bangsStyle === 'sideSweep') {
      const sweepSpecs = [
        { phi0: -0.35, x1: 0.008, yEnd: 0.145, zEnd: 0.084, w: 0.015 },
        { phi0: -0.10, x1: 0.032, yEnd: 0.140, zEnd: 0.080, w: 0.014 },
        { phi0: 0.18, x1: 0.054, yEnd: 0.132, zEnd: 0.072, w: 0.014 },
        { phi0: 0.45, x1: 0.068, yEnd: 0.115, zEnd: 0.058, w: 0.013 },
      ];
      for (const sp of sweepSpecs) {
        addLock(
          group,
          mat,
          [
            skullPoint(sp.phi0, 0.78, 0.005),
            skullPoint(sp.phi0 + 0.22, 0.50, 0.008 * vol),
            [sp.x1, sp.yEnd - 0.02 * (bLen - 1), sp.zEnd],
          ],
          sp.w,
          0.0052,
        );
      }
      return;
    }

    if (bangsStyle === 'wispy') {
      const wispySpecs = [
        { phi: -0.58, endY: 0.128, w: 0.011 },
        { phi: -0.26, endY: 0.150, w: 0.010 },
        { phi: 0.04, endY: 0.154, w: 0.010 },
        { phi: 0.30, endY: 0.148, w: 0.010 },
        { phi: 0.60, endY: 0.126, w: 0.011 },
      ];
      for (const ws of wispySpecs) {
        const pMid = skullPoint(ws.phi, 0.50, 0.007);
        const pEnd = skullPoint(ws.phi * 1.05, 0.28, 0.006);
        pEnd[1] = ws.endY - 0.02 * (bLen - 1);
        addLock(group, mat, [skullPoint(ws.phi, 0.80, 0.005), pMid, pEnd], ws.w, 0.0045);
      }
      return;
    }

    // Default 'parted': 7 distinct separated strands with natural breathable forehead spacing above brows
    const partedSpecs = [
      { phi0: 0.56, phi1: 0.72, endY: 0.115, w: 0.014 },
      { phi0: 0.32, phi1: 0.44, endY: 0.144, w: 0.0135 },
      { phi0: 0.12, phi1: 0.16, endY: 0.154, w: 0.012 },
      { phi0: -0.08, phi1: -0.14, endY: 0.152, w: 0.012 },
      { phi0: -0.28, phi1: -0.40, endY: 0.142, w: 0.0135 },
      { phi0: -0.52, phi1: -0.68, endY: 0.112, w: 0.014 },
    ];
    for (const ps of partedSpecs) {
      const pMid = skullPoint(ps.phi1 * 0.9, 0.50, 0.008 * vol);
      const pEnd = skullPoint(ps.phi1, 0.26, 0.007 * vol);
      pEnd[1] = ps.endY - 0.022 * (bLen - 1);
      addLock(group, mat, [skullPoint(ps.phi0, 0.80, 0.005), pMid, pEnd], ps.w, 0.005);
    }
  };

  addIndividualBangs();

  // 5. Individual Multi-Strand Back Clusters tailored per Style (0..11)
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
      const pTop = skullPoint(phi, 0.52, 0.005 * vol);
      const pMid = skullPoint(phi, 0.04, outOffset);
      pMid[0] += wave;
      const pLow = [
        pMid[0] + wave * 1.4,
        bottomY + Math.abs(u) * 0.028,
        pMid[2] - 0.008,
      ] as [number, number, number];
      addLock(group, mat, [pTop, pMid, pLow], width, thick);
    }
  };

  switch (styleId) {
    case 0: {
      // 0: كثيف جداً من الأعلى، الجوانب أقل، ومتجه للخلف
      addBackStrandRing(7, 0.95, 0.035 - 0.03 * (len - 1), 0.010 * vol, 0.014, 0.0055, 0.005);
      break;
    }
    case 1: {
      // 1: طبقات ناعمة متدرجة متوسطة الطول
      addBackStrandRing(9, 1.35, -0.03 - 0.08 * len, 0.012 * vol, 0.016, 0.006, 0.008);
      break;
    }
    case 2: {
      // 2: تدرج كثيف علوي مع أطراف خلفية متفرعة (Wolf Cut)
      addBackStrandRing(7, 1.15, 0.05, 0.014 * vol, 0.016, 0.006, 0.008);
      for (let i = -4; i <= 4; i++) {
        const phi = Math.PI - (i / 4) * 1.15;
        const flick = (i < 0 ? -1 : 1) * (0.018 + 0.012 * mess);
        const pTop = skullPoint(phi, 0.30, 0.009 * vol);
        const pMid = skullPoint(phi, -0.15, 0.014 * vol);
        const pTip: [number, number, number] = [
          pMid[0] + flick,
          -0.065 - 0.085 * len,
          pMid[2] - 0.012,
        ];
        addLock(group, mat, [pTop, pMid, pTip], 0.0145, 0.0055);
      }
      break;
    }
    case 3: {
      // 3: طويل مستقيم بخصل جانبية محددة (Hime)
      for (const side of [-1, 1]) {
        addLock(
          group,
          mat,
          [
            skullPoint(side * 1.15, 0.56, 0.005),
            [side * 0.080 * vol, 0.142, 0.034],
            [side * 0.078 * vol, 0.072, 0.032],
            [side * 0.075 * vol, 0.035, 0.028],
          ],
          0.017,
          0.008,
        );
      }
      addBackStrandRing(11, 1.30, -0.16 - 0.18 * len, 0.012 * vol, 0.017, 0.0065, 0.003);
      break;
    }
    case 4: {
      // 4: طويل كثيف متموج الطبقات
      for (let i = -5; i <= 5; i++) {
        const u = i / 5;
        const phi = Math.PI - u * 1.35;
        const w1 = Math.sin(i * 1.4) * 0.014;
        const w2 = -Math.cos(i * 1.4) * 0.015;
        const p0 = skullPoint(phi, 0.65, 0.006 * vol);
        const p1 = skullPoint(phi, 0.10, 0.013 * vol);
        const p2: [number, number, number] = [p1[0] + w1, -0.06 - 0.10 * len, p1[2] - 0.015];
        const p3: [number, number, number] = [p1[0] + w2, -0.19 - 0.20 * len, p1[2] - 0.008];
        addLock(group, mat, [p0, p1, p2, p3], 0.0175, 0.0065);
      }
      break;
    }
    case 5: {
      // 5: قصير مرتب متدرج الجوانب
      addBackStrandRing(7, 1.05, 0.042 - 0.02 * (len - 1), 0.006 * vol, 0.013, 0.005, 0.003);
      break;
    }
    case 6: {
      // 6: خصل حادة متفرعة للأعلى بميلان
      for (let i = 0; i < 14; i++) {
        const phi = (i / 14) * Math.PI * 2;
        const leanX = 0.018;
        const pRoot = skullPoint(phi, 0.68, 0.004);
        const pMid = skullPoint(phi, 0.86, 0.016 * vol);
        const pTip = skullPoint(phi, 0.92, 0.036 * len * vol);
        pMid[0] += leanX * 0.5;
        pTip[0] += leanX;
        pTip[1] += 0.016 * len;
        addLock(group, mat, [pRoot, pMid, pTip], 0.0135, 0.005);
      }
      addBackStrandRing(6, 0.95, 0.03, 0.008 * vol, 0.013, 0.005, 0.006);
      break;
    }
    case 7: {
      // 7: كثيف مبعثر متعدد الاتجاهات
      for (let i = -5; i <= 5; i++) {
        const u = i / 5;
        const phi = Math.PI - u * 1.40;
        const rnd = (((i + 7) * 37) % 11) / 10 - 0.5;
        const jitter = rnd * 0.020 * (0.4 + mess);
        const p0 = skullPoint(phi, 0.80, 0.006);
        const p1 = skullPoint(phi, 0.36, 0.016 * vol);
        p1[0] += jitter;
        const p2 = skullPoint(phi, -0.15, 0.014 * vol);
        p2[0] += jitter * 1.4;
        const p3: [number, number, number] = [p2[0] + jitter, 0.01 - 0.05 * len, p2[2] - 0.006];
        addLock(group, mat, [p0, p1, p2, p3], 0.0155, 0.006);
      }
      break;
    }
    case 8: {
      // 8: مرفوع كثيف من الأعلى ومتراجع للخلف (handled with swept-back top above + trim nape)
      addBackStrandRing(6, 0.85, 0.05 - 0.02 * (len - 1), 0.007 * vol, 0.013, 0.005, 0.004);
      break;
    }
    case 9: {
      // 9: انحناء أمامي مقسوم بنسبة 6:4
      addLock(
        group,
        mat,
        [
          skullPoint(0.24, 0.78, 0.005),
          skullPoint(0.42, 0.44, 0.011 * vol),
          [0.024, 0.138, 0.088],
          [0.004, 0.126, 0.082],
        ],
        0.015,
        0.0055,
      );
      addLock(
        group,
        mat,
        [
          skullPoint(-0.22, 0.76, 0.005),
          skullPoint(-0.40, 0.44, 0.010 * vol),
          [-0.026, 0.142, 0.082],
        ],
        0.0135,
        0.005,
      );
      addBackStrandRing(8, 1.15, 0.02 - 0.03 * (len - 1), 0.009 * vol, 0.0145, 0.0055, 0.005);
      break;
    }
    case 10: {
      // 10: تدرج ثنائي الطبقات بفرق وسطي (Two-Block)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const phi = side * (0.28 + j * 0.24);
          addLock(
            group,
            mat,
            [
              skullPoint(phi, 0.78, 0.005),
              skullPoint(phi * 1.15, 0.42, 0.010 * vol),
              [side * (0.048 + j * 0.016), 0.115 - 0.02 * (bLen - 1), 0.068 - j * 0.012],
            ],
            0.0145,
            0.0055,
          );
        }
      }
      addBackStrandRing(7, 0.95, 0.045 - 0.025 * (len - 1), 0.008 * vol, 0.0135, 0.005, 0.004);
      break;
    }
    case 11:
    default: {
      // 11: ربطة خلفية مرتفعة ومنسدلة
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.022, 0.005, 10, 18),
        createMat('#d4af37', 0.28, 0.8),
      );
      band.position.set(0, 0.195, -0.092);
      band.rotation.x = 0.55;
      group.add(band);

      for (const ox of [-0.018, -0.009, 0, 0.009, 0.018]) {
        const wave = Math.sin(ox * 45) * 0.014;
        addLock(
          group,
          mat,
          [
            [ox, 0.195, -0.092],
            [ox * 1.4 + wave, 0.165, -0.136],
            [ox * 1.7 - wave, 0.030 - 0.09 * len, -0.150],
            [ox * 1.2 + wave * 0.5, -0.12 - 0.17 * len, -0.132],
          ],
          0.0155 * vol,
          0.0065,
        );
      }
      break;
    }
  }

  // 6. Subtle Micro Details: Delicate Ahoge & Temple Wisps (never thick protruding rings)
  if (showAhoge) {
    addLock(
      group,
      mat,
      [
        [0.0, 0.222, -0.006],
        [0.006, 0.246, -0.010],
        [0.014, 0.244, -0.022],
      ],
      0.0065,
      0.003,
    );
  }

  if (showFlyaways) {
    for (const side of [-1, 1]) {
      addLock(
        group,
        mat,
        [
          skullPoint(side * 0.85, 0.56, 0.003),
          skullPoint(side * 1.02, 0.34, 0.0065),
          skullPoint(side * 1.12, 0.16, 0.005),
        ],
        0.006,
        0.0028,
      );
    }
  }

  return group;
}

export interface OutfitFitParams {
  weight: number;
  muscle: number;
  shoulderWidth: number;
  chestScale: number;
  waistWidth: number;
  hipsWidth: number;
  limbThickness: number;
}

/**
 * Helper: Evaluates EXACT outer torso garment envelope dynamically accounting for
 * bodyWeight, bodyMuscle, chestScale, waistWidth, shoulderWidth, and hipsWidth
 * so skin NEVER pierces fabric under any customization!
 */
function evalTorsoEnvelope(
  wy: number,
  gender: 'male' | 'female',
  fit: OutfitFitParams,
  clearance: number,
) {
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

  // Exact match to TorsoMesh vertex morph formulas + strict outer fabric cushion
  const waistMask = Math.exp(-Math.pow((wy - 1.09) / 0.13, 2));
  const chestMask = THREE.MathUtils.smoothstep(wy, 1.12, 1.34) * (1 - THREE.MathUtils.smoothstep(wy, 1.37, 1.425));
  const shoulderMask = THREE.MathUtils.smoothstep(wy, 1.22, 1.37) * (1 - THREE.MathUtils.smoothstep(wy, 1.39, 1.43));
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
  flareBottom = 0,
}: {
  gender: 'male' | 'female';
  fit: OutfitFitParams;
  yBottom?: number;
  yTop?: number;
  clearance?: number;
  openVNeck?: boolean;
  flareBottom?: number;
}): THREE.BufferGeometry {
  const isF = gender === 'female';
  const ySteps = 18;
  const radialSegs = 36;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= ySteps; i++) {
    const v = i / ySteps;
    const y = THREE.MathUtils.lerp(yBottom, yTop, v);
    const wy = y + 1.22;
    const env = evalTorsoEnvelope(wy, gender, fit, clearance);
    const bottomT = Math.max(0, 1 - (y - yBottom) / 0.14);
    const flare = flareBottom * bottomT;
    const rx = env.rx + flare;
    const rzF = env.rzF + flare * 0.8;
    const rzB = env.rzB + flare * 0.8;

    let halfGap = 0;
    if (openVNeck && y > -0.02) {
      const openT = THREE.MathUtils.clamp((y + 0.02) / (yTop + 0.02), 0, 1);
      halfGap = Math.pow(openT, 0.72) * Math.PI * 0.24;
    }

    const startAng = Math.PI * 0.5 + halfGap;
    const sweep = Math.PI * 2 - halfGap * 2;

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
        const pecSwell = (1 - sternumDip) * Math.exp(-Math.pow((Math.abs(x) - 0.054) / 0.038, 2));
        z += chestBand * pecSwell * (isF ? 0.017 : 0.011);
      }

      positions.push(x, y, z);
      uvs.push(u, v);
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

function createFlatChestStrapBand(
  gender: 'male' | 'female',
  fit: OutfitFitParams,
  yChest: number,
  bandHeight = 0.015,
  bandThickness = 0.0032,
  clearance = 0.0185,
): THREE.BufferGeometry {
  const isF = gender === 'female';
  const wy = yChest + 1.22;
  const env = evalTorsoEnvelope(wy, gender, fit, clearance);

  const segs = 44;
  const positions: number[] = [];
  const indices: number[] = [];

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
    positions.push(xo, yChest - hh, zo);
    positions.push(xo, yChest + hh, zo);
    positions.push(xi, yChest + hh, zi);
    positions.push(xi, yChest - hh, zi);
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
 * Builds zero-clipping modular Korean Manhwa outfits, sleeves, flat leather harness,
 * cargo pockets & pleated skirts that follow ALL body morphs cleanly!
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

  // Sync waist belt radius cleanly outside trousers/torso morphs (only when top outfit is enabled)
  if (includeTop) {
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

  // Thigh-rigged cargo pockets synced with leg limbThickness & hipsBroad
  const legScale = 1 + fit.weight * 0.14 + fit.muscle * 0.1 + (fit.limbThickness - 1) * 0.25;
  const hipOffset = (fit.hipsWidth - 1) * 0.018;
  if (includePants && pantsStyle === 'cargo') {
    for (const [thighG, side] of [
      [leftThigh, 1],
      [rightThigh, -1],
    ] as [THREE.Group, number][]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.068), pantsMat);
      pocket.position.set(side * (0.056 * legScale + hipOffset + 0.004), -0.22, 0);
      pocket.castShadow = true;
      thighG.add(pocket);

      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.070), accentMat);
      flap.position.set(side * (0.057 * legScale + hipOffset + 0.004), -0.175, 0);
      thighG.add(flap);
    }
  }

  // Modular Pleated Skirt synced with hipWidth & weight
  const hipEnv = evalTorsoEnvelope(0.95, gender, fit, 0.024);
  if (includePants && pantsStyle === 'skirt') {
    const radialSegs = 40;
    const pleatGeom = new THREE.CylinderGeometry(hipEnv.rx * 1.06, hipEnv.rx * 1.65, 0.31, radialSegs, 4, true);
    const pPos = pleatGeom.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const x = pPos.getX(i);
      const y = pPos.getY(i);
      const z = pPos.getZ(i);
      const ang = Math.atan2(z, x);
      const flareT = THREE.MathUtils.clamp((0.155 - y) / 0.31, 0, 1);
      const pleatWave = 1 + Math.sin(ang * 14) * 0.055 * flareT;
      pPos.setXYZ(i, x * pleatWave, y, z * (hipEnv.rzF / hipEnv.rx + 0.08) * pleatWave);
    }
    pleatGeom.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(pleatGeom, pantsMat);
    skirtMesh.position.set(0, -0.10, 0);
    skirtMesh.castShadow = true;
    hips.add(skirtMesh);
  }

  const resolveSleeveMode = (defaultRolled: boolean): SleeveStyleId => {
    if (sleeveStyle !== 'auto') return sleeveStyle;
    return defaultRolled ? 'rolled' : 'long';
  };

  // Sleeves synced cleanly with shoulderBroad + limbThick + bodyWeight + bodyMuscle!
  const addSleeves = (mat: THREE.Material, defaultRolled = true) => {
    const mode = resolveSleeveMode(defaultRolled);
    if (mode === 'sleeveless') return;

    const isF = gender === 'female';
    const armScale =
      1 + fit.weight * 0.12 + fit.muscle * 0.14 + Math.max(0, (fit.limbThickness - 1) * 0.32);
    const armR = (isF ? 0.039 : 0.045) * armScale + 0.0075;
    const foreR = (isF ? 0.033 : 0.038) * armScale + 0.007;
    const shoulderPullX = (fit.shoulderWidth - 1) * 0.034;

    const armConfigs: [THREE.Group, THREE.Group, number][] = [
      [leftArm, leftForearm, 1],
      [rightArm, rightForearm, -1],
    ];

    for (const [upperG, lowerG, side] of armConfigs) {
      const xOff = side * shoulderPullX;

      const capGeom = new THREE.CylinderGeometry(armR * 0.90, armR * 1.02, 0.06, 22);
      const capMesh = new THREE.Mesh(capGeom, mat);
      capMesh.rotation.z = side * 0.42;
      capMesh.position.set(xOff - side * 0.022, -0.008, 0);
      capMesh.castShadow = true;
      upperG.add(capMesh);

      const rolledUp = mode === 'rolled';
      const upperLen = rolledUp ? 0.21 : 0.255;
      const upperTube = new THREE.Mesh(
        new THREE.CylinderGeometry(armR * 1.0, armR * 0.89, upperLen, 22),
        mat,
      );
      upperTube.position.set(xOff, -upperLen * 0.5 - 0.004, 0);
      upperTube.castShadow = true;
      upperG.add(upperTube);

      if (rolledUp) {
        const rollCuff = new THREE.Mesh(
          new THREE.TorusGeometry(armR * 0.88, 0.0055, 8, 22),
          mat,
        );
        rollCuff.rotation.x = Math.PI / 2;
        rollCuff.position.set(xOff, -0.215, 0);
        upperG.add(rollCuff);
      } else {
        const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.88, 16, 12), mat);
        elbowJoint.position.set(xOff, 0, 0);
        lowerG.add(elbowJoint);

        const foreTube = new THREE.Mesh(
          new THREE.CylinderGeometry(armR * 0.88, foreR * 0.78, 0.225, 20),
          mat,
        );
        foreTube.position.set(xOff, -0.112, 0);
        foreTube.castShadow = true;
        lowerG.add(foreTube);

        const wristCuff = new THREE.Mesh(
          new THREE.TorusGeometry(foreR * 0.78, 0.0045, 8, 20),
          accentMat,
        );
        wristCuff.rotation.x = Math.PI / 2;
        wristCuff.position.set(xOff, -0.222, 0);
        lowerG.add(wristCuff);
      }
    }
  };

  // Flat leather harness synced with torso garment shell so straps never clip!
  const addFlatHarness = (shellClearance = 0.015) => {
    const isF = gender === 'female';
    const strapClr = shellClearance + 0.0045;
    const envBot = evalTorsoEnvelope(1.18, gender, fit, strapClr);
    const envTop = evalTorsoEnvelope(1.268, gender, fit, strapClr);

    const bandSpecs = [
      { y: -0.04, zFront: envBot.rzF + (isF ? 0.012 : 0.008) },
      { y: 0.048, zFront: envTop.rzF + (isF ? 0.016 : 0.010) },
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
      topBar.position.set(0, spec.y + bh * 0.5, bz);
      const botBar = topBar.clone();
      botBar.position.set(0, spec.y - bh * 0.5, bz);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, bh, barThick), accentMat);
      lBar.position.set(-bw * 0.5, spec.y, bz);
      const rBar = lBar.clone();
      rBar.position.set(bw * 0.5, spec.y, bz);
      chest.add(topBar, botBar, lBar, rBar);
    }

    const xScale = envTop.rx / 0.138;
    const zScaleF = envTop.rzF / 0.095;
    const zScaleB = envTop.rzB / 0.088;

    for (const side of [-1, 1]) {
      const shoulderRibbon = createFlatRibbonCurveGeometry(
        [
          [side * 0.068 * xScale, -0.04, 0.084 * zScaleF],
          [side * 0.072 * xScale, 0.05, 0.098 * zScaleF],
          [side * 0.070 * xScale, 0.125, 0.066 * zScaleF],
          [side * 0.066 * xScale, 0.160, 0.002],
          [side * 0.054 * xScale, 0.122, -0.072 * zScaleB],
          [0, 0.052, -0.092 * zScaleB],
          [-side * 0.050 * xScale, -0.04, -0.086 * zScaleB],
        ],
        0.0075,
        0.0022,
      );
      const strapMesh = new THREE.Mesh(shoulderRibbon, leatherMat);
      strapMesh.castShadow = true;
      chest.add(strapMesh);
    }

    const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0036, 10, 24), accentMat);
    backRing.position.set(0, 0.052, -0.095 * zScaleB);
    chest.add(backRing);
  };

  const addOpenCollarLapels = (mat: THREE.Material) => {
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(0.038, 0.016);
    lapelShape.lineTo(0.022, 0.082);
    lapelShape.lineTo(-0.006, 0.065);
    lapelShape.closePath();

    const lapelGeom = new THREE.ExtrudeGeometry(lapelShape, {
      depth: 0.004,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0015,
      bevelThickness: 0.0015,
    });

    const collarEnv = evalTorsoEnvelope(1.34, gender, fit, 0.012);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeom, mat);
      lapel.position.set(side * 0.028, 0.115, collarEnv.rzF * 0.72);
      lapel.scale.set(side, 1, 1);
      lapel.rotation.set(-0.28, side * 0.45, side * -0.18);
      chest.add(lapel);
    }

    const backCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.072, 0.032, 22, 1, true, Math.PI * 0.52, Math.PI * 0.96),
      mat,
    );
    backCollar.position.set(0, 0.165, -0.008);
    chest.add(backCollar);
  };

  const baseClr = 0.026;

  if (includeTop) {
    switch (outfitId) {
    case 0: {
      const shirtShell = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr, openVNeck: true }),
        mainDoubleMat,
      );
      shirtShell.castShadow = true;
      chest.add(shirtShell);
      addOpenCollarLapels(mainDoubleMat);
      addSleeves(mainMat, true);
      if (showHarness) addFlatHarness(baseClr);
      break;
    }
    case 1: {
      const top = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr }),
        mainDoubleMat,
      );
      top.castShadow = true;
      chest.add(top);

      const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.009, 12, 24, Math.PI * 1.45), accentMat);
      collarTrim.position.set(0, 0.158, 0.01);
      collarTrim.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.28);
      chest.add(collarTrim);

      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr);

      const lowerRobe = new THREE.Mesh(
        new THREE.CylinderGeometry(hipEnv.rx * 1.05, hipEnv.rx * 1.55, 0.40, 30, 1, true),
        mainDoubleMat,
      );
      lowerRobe.scale.set(1.0, 1, 0.78);
      lowerRobe.position.set(0, -0.14, 0);
      hips.add(lowerRobe);
      break;
    }
    case 2: {
      const jacket = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.164, clearance: baseClr + 0.002 }),
        leatherMat,
      );
      jacket.castShadow = true;
      chest.add(jacket);

      const highCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.070, 0.062, 24, 1, true, Math.PI * 0.35, Math.PI * 1.3),
        accentMat,
      );
      highCollar.position.set(0, 0.175, -0.008);
      chest.add(highCollar);

      addSleeves(leatherMat, false);
      if (showHarness) addFlatHarness(baseClr + 0.002);
      break;
    }
    case 3: {
      const wrap = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr, openVNeck: true }),
        mainDoubleMat,
      );
      wrap.castShadow = true;
      chest.add(wrap);
      addOpenCollarLapels(accentMat);
      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr);

      const robeSkirt = new THREE.Mesh(
        new THREE.CylinderGeometry(hipEnv.rx * 1.05, hipEnv.rx * 1.60, 0.44, 30, 1, true),
        mainDoubleMat,
      );
      robeSkirt.scale.set(1.0, 1, 0.78);
      robeSkirt.position.set(0, -0.16, 0);
      hips.add(robeSkirt);

      const hem = new THREE.Mesh(new THREE.TorusGeometry(hipEnv.rx * 1.59, 0.007, 10, 30), accentMat);
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(1, 0.78, 1);
      hem.position.set(0, -0.37, 0);
      hips.add(hem);
      break;
    }
    case 4: {
      const innerShirt = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.160, clearance: baseClr - 0.002 }),
        innerWhiteMat,
      );
      chest.add(innerShirt);

      const blazer = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.163, clearance: baseClr + 0.004, openVNeck: true }),
        mainDoubleMat,
      );
      blazer.castShadow = true;
      chest.add(blazer);
      addOpenCollarLapels(mainDoubleMat);

      const tieEnv = evalTorsoEnvelope(1.288, gender, fit, baseClr + 0.006);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.135, 0.006), accentMat);
      tie.position.set(0, 0.068, tieEnv.rzF);
      chest.add(tie);

      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr + 0.004);
      break;
    }
    case 5: {
      const innerShirt = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.160, clearance: baseClr - 0.002 }),
        innerWhiteMat,
      );
      chest.add(innerShirt);

      const coatTop = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.165, clearance: baseClr + 0.006, openVNeck: true }),
        mainDoubleMat,
      );
      coatTop.castShadow = true;
      chest.add(coatTop);

      const royalCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.080, 0.11, 28, 1, true, Math.PI * 0.2, Math.PI * 1.6),
        mainDoubleMat,
      );
      royalCollar.scale.set(1.02, 1, 0.78);
      royalCollar.position.set(0, 0.195, -0.012);
      royalCollar.castShadow = true;
      chest.add(royalCollar);

      const broochEnv = evalTorsoEnvelope(1.325, gender, fit, baseClr + 0.008);
      const brooch = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), accentMat);
      brooch.scale.set(1, 1.25, 0.45);
      brooch.position.set(0, 0.105, broochEnv.rzF);
      chest.add(brooch);

      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr + 0.006);

      const coatTail = new THREE.Mesh(
        new THREE.CylinderGeometry(hipEnv.rx * 1.08, hipEnv.rx * 1.65, 0.50, 28, 1, true, Math.PI * 0.24, Math.PI * 1.52),
        mainDoubleMat,
      );
      coatTail.scale.set(1.02, 1, 0.80);
      coatTail.position.set(0, -0.18, -0.012);
      hips.add(coatTail);
      break;
    }
    case 6: {
      const hoodie = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.164, clearance: baseClr + 0.004 }),
        mainDoubleMat,
      );
      hoodie.castShadow = true;
      chest.add(hoodie);

      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.022, 14, 24), mainMat);
      hood.position.set(0, 0.168, -0.020);
      hood.rotation.x = Math.PI / 2 - 0.35;
      chest.add(hood);

      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr + 0.004);
      break;
    }
    case 7: {
      const vest = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr + 0.002 }),
        mainDoubleMat,
      );
      vest.castShadow = true;
      chest.add(vest);

      const shX = (gender === 'female' ? 0.112 : 0.124) * fit.shoulderWidth;
      for (const side of [-1, 1]) {
        const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.032), accentMat);
        epaulet.position.set(side * shX, 0.148, 0);
        epaulet.rotation.z = side * -0.26;
        chest.add(epaulet);
      }

      addSleeves(mainMat, false);
      if (showHarness) addFlatHarness(baseClr + 0.002);

      const drape = new THREE.Mesh(
        new THREE.CylinderGeometry(hipEnv.rx * 1.05, hipEnv.rx * 1.48, 0.26, 28, 1, true),
        mainDoubleMat,
      );
      drape.scale.set(1, 1, 0.78);
      drape.position.set(0, -0.08, 0);
      hips.add(drape);
      break;
    }
    case 8: {
      const tunic = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr + 0.002 }),
        leatherMat,
      );
      chest.add(tunic);

      const mantle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.084, 0.195 * fit.shoulderWidth, 0.19, 30, 1, true),
        mainDoubleMat,
      );
      mantle.scale.set(1.04, 1, 0.78);
      mantle.position.set(0, 0.082, -0.01);
      chest.add(mantle);

      const flowingCape = new THREE.Mesh(
        new THREE.CylinderGeometry(0.110, 0.195, 0.68, 26, 1, true, Math.PI * 0.55, Math.PI * 0.9),
        mainDoubleMat,
      );
      flowingCape.position.set(0, -0.17, -(hipEnv.rzB * 0.55 + 0.02));
      flowingCape.rotation.x = 0.08;
      chest.add(flowingCape);

      addSleeves(leatherMat, true);
      if (showHarness) addFlatHarness(baseClr + 0.002);
      break;
    }
    case 9:
    default: {
      const top = new THREE.Mesh(
        createTorsoGarmentShell({ gender, fit, yBottom: -0.21, yTop: 0.162, clearance: baseClr }),
        mainDoubleMat,
      );
      top.castShadow = true;
      chest.add(top);

      const embEnv = evalTorsoEnvelope(1.302, gender, fit, baseClr + 0.006);
      const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 10, 20), accentMat);
      emblem.position.set(0.052, 0.082, embEnv.rzF);
      chest.add(emblem);

      addSleeves(mainMat, true);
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
 * Builds sleek fitted Glasses, Hat, Headphones (head bone) and tailored cloth Scarf (chest bone)
 */
export function buildAccessoryGroups(
  accessories: { glasses: boolean; hat: boolean; headphones: boolean; scarf: boolean },
  accentColor: string,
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
    crown.position.set(0, 0.205, -0.016);
    crown.rotation.x = 0.18;
    crown.castShadow = true;
    hat.add(crown);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.006, 10, 28), goldMat);
    band.rotation.x = Math.PI / 2 + 0.18;
    band.scale.set(0.98, 1.08, 1);
    band.position.set(0, 0.180, -0.012);
    hat.add(band);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.148, 0.007, 30), hatMat);
    brim.scale.set(0.98, 1, 1.08);
    brim.position.set(0, 0.175, -0.008);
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

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.046, 28, 2, false), scarfMat);
    wrap.position.set(0, 0.168, -0.003);
    wrap.scale.set(1.02, 1, 1.04);
    wrap.castShadow = true;
    scarf.add(wrap);

    const foldRim = new THREE.Mesh(new THREE.TorusGeometry(0.061, 0.011, 10, 26), scarfMat);
    foldRim.rotation.x = Math.PI / 2 + 0.1;
    foldRim.position.set(0, 0.166, 0.0);
    scarf.add(foldRim);

    const drapeCurve = createFlatRibbonCurveGeometry(
      [
        [0.022, 0.155, 0.058],
        [0.032, 0.115, 0.086],
        [0.036, 0.055, 0.094],
        [0.038, 0.005, 0.088],
      ],
      0.018,
      0.004,
      18,
    );
    const tail = new THREE.Mesh(drapeCurve, scarfMat);
    tail.castShadow = true;
    scarf.add(tail);

    neckAccessories.add(scarf);
  }

  return { headAccessories, neckAccessories };
}
