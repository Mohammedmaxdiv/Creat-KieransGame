import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const outDir = path.resolve(process.cwd(), 'public/models');
fs.mkdirSync(outDir, { recursive: true });

function mergeBufferGeometries(geometries) {
  let totalVerts = 0;
  let totalIndices = 0;
  const hasColor = geometries.some((g) => Boolean(g.attributes.color));
  const hasSkin = geometries.some((g) => Boolean(g.attributes.skinIndex));

  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  const skinIndices = hasSkin ? new Uint16Array(totalVerts * 4) : null;
  const skinWeights = hasSkin ? new Float32Array(totalVerts * 4) : null;
  const indices = new Uint16Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    const sIdx = g.attributes.skinIndex;
    const sWgt = g.attributes.skinWeight;

    positions.set(pos.array, vOffset * 3);
    if (norm) normals.set(norm.array, vOffset * 3);
    if (uv) uvs.set(uv.array, vOffset * 2);

    if (colors) {
      if (col) {
        colors.set(col.array, vOffset * 3);
      } else {
        for (let i = 0; i < pos.count * 3; i++) {
          colors[vOffset * 3 + i] = 1.0;
        }
      }
    }

    if (skinIndices && skinWeights) {
      if (sIdx && sWgt) {
        skinIndices.set(sIdx.array, vOffset * 4);
        skinWeights.set(sWgt.array, vOffset * 4);
      } else {
        for (let i = 0; i < pos.count; i++) {
          skinWeights[(vOffset + i) * 4] = 1.0;
        }
      }
    }

    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.array[i] + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (skinIndices) merged.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
  if (skinWeights) merged.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildLoftGeometry({
  rings,
  radialSegs,
  capBottom = true,
  capTop = true,
  colorFn = null,
}) {
  const ringCount = rings.length;
  const ringVerts = radialSegs;
  const capVertCount = (capBottom ? 1 : 0) + (capTop ? 1 : 0);
  const totalVerts = ringCount * ringVerts + capVertCount;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  const writeWeight = (vIdx, weights) => {
    const sorted = weights
      .filter((w) => w[1] > 0.0001)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const sum = sorted.reduce((acc, w) => acc + w[1], 0);
    if (sum <= 0) {
      skinIndices[vIdx * 4] = 0;
      skinWeights[vIdx * 4] = 1;
      return;
    }
    for (let k = 0; k < 4; k++) {
      if (k < sorted.length) {
        skinIndices[vIdx * 4 + k] = sorted[k][0];
        skinWeights[vIdx * 4 + k] = sorted[k][1] / sum;
      } else {
        skinIndices[vIdx * 4 + k] = 0;
        skinWeights[vIdx * 4 + k] = 0;
      }
    }
  };

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const vCoord = r / Math.max(1, ringCount - 1);
    for (let j = 0; j < radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const vIdx = r * radialSegs + j;

      const pt = ring.pointAt(a, cosA, sinA);
      positions[vIdx * 3] = pt[0];
      positions[vIdx * 3 + 1] = pt[1];
      positions[vIdx * 3 + 2] = pt[2];

      uvs[vIdx * 2] = j / radialSegs;
      uvs[vIdx * 2 + 1] = vCoord;

      const col = colorFn ? colorFn(pt[0], pt[1], pt[2], a, r, vCoord) : [1, 1, 1];
      colors[vIdx * 3] = col[0];
      colors[vIdx * 3 + 1] = col[1];
      colors[vIdx * 3 + 2] = col[2];

      const w = typeof ring.weights === 'function' ? ring.weights(pt[0], pt[1], pt[2], a) : ring.weights;
      writeWeight(vIdx, w);
    }
  }

  let nextCapIdx = ringCount * radialSegs;
  let bottomCenterIdx = -1;
  let topCenterIdx = -1;

  if (capBottom) {
    bottomCenterIdx = nextCapIdx++;
    const first = rings[0];
    const c = first.center ? first.center() : [0, first.y ?? 0, 0];
    positions[bottomCenterIdx * 3] = c[0];
    positions[bottomCenterIdx * 3 + 1] = c[1];
    positions[bottomCenterIdx * 3 + 2] = c[2];
    uvs[bottomCenterIdx * 2] = 0.5;
    uvs[bottomCenterIdx * 2 + 1] = 0;
    const col = colorFn ? colorFn(c[0], c[1], c[2], 0, 0, 0) : [1, 1, 1];
    colors[bottomCenterIdx * 3] = col[0];
    colors[bottomCenterIdx * 3 + 1] = col[1];
    colors[bottomCenterIdx * 3 + 2] = col[2];
    const w = typeof first.weights === 'function' ? first.weights(c[0], c[1], c[2], 0) : first.weights;
    writeWeight(bottomCenterIdx, w);
  }

  if (capTop) {
    topCenterIdx = nextCapIdx++;
    const last = rings[ringCount - 1];
    const c = last.center ? last.center() : [0, last.y ?? 0, 0];
    positions[topCenterIdx * 3] = c[0];
    positions[topCenterIdx * 3 + 1] = c[1];
    positions[topCenterIdx * 3 + 2] = c[2];
    uvs[topCenterIdx * 2] = 0.5;
    uvs[topCenterIdx * 2 + 1] = 1;
    const col = colorFn ? colorFn(c[0], c[1], c[2], 0, ringCount - 1, 1) : [1, 1, 1];
    colors[topCenterIdx * 3] = col[0];
    colors[topCenterIdx * 3 + 1] = col[1];
    colors[topCenterIdx * 3 + 2] = col[2];
    const w = typeof last.weights === 'function' ? last.weights(c[0], c[1], c[2], 0) : last.weights;
    writeWeight(topCenterIdx, w);
  }

  const indices = [];
  for (let r = 0; r < ringCount - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
      const nj = (j + 1) % radialSegs;
      const a = r * radialSegs + j;
      const b = r * radialSegs + nj;
      const c = (r + 1) * radialSegs + nj;
      const d = (r + 1) * radialSegs + j;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (capBottom) {
    for (let j = 0; j < radialSegs; j++) {
      const nj = (j + 1) % radialSegs;
      indices.push(bottomCenterIdx, j, nj);
    }
  }
  if (capTop) {
    const topStart = (ringCount - 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const nj = (j + 1) % radialSegs;
      indices.push(topCenterIdx, topStart + nj, topStart + j);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function skinStaticPart(geom, boneIndex, color = [1, 1, 1]) {
  const count = geom.attributes.position.count;
  const cols = new Float32Array(count * 3);
  const sIdx = new Uint16Array(count * 4);
  const sWgt = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = color[0];
    cols[i * 3 + 1] = color[1];
    cols[i * 3 + 2] = color[2];
    sIdx[i * 4] = boneIndex;
    sWgt[i * 4] = 1.0;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geom.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
  geom.setAttribute('skinWeight', new THREE.BufferAttribute(sWgt, 4));
  return geom;
}

const J = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  lShoulder: 5,
  lUpperArm: 6,
  lLowerArm: 7,
  lHand: 8,
  rShoulder: 9,
  rUpperArm: 10,
  rLowerArm: 11,
  rHand: 12,
  lUpperLeg: 13,
  lLowerLeg: 14,
  lFoot: 15,
  rUpperLeg: 16,
  rLowerLeg: 17,
  rFoot: 18,
};

/**
 * Full Anatomical Korean Manhwa Skin Body (`TorsoMesh`):
 * - Uses morph targets for ALL body proportions (shoulderBroad, chestFull, waistSlim, hipsBroad,
 *   limbThick, neckThick, handScale, bodyWeight, bodyMuscle) so bones keep unit (1,1,1) scale ->
 *   ZERO shear distortion when exported to games!
 * - Covered ribcage/upper-arm slightly recessed where sleeves/shirts overlap so ZERO body-through-clothes clipping!
 */
function createSeamlessBodySkinGeometry(gender = 'male', dims) {
  const isF = gender === 'female';

  // Covered torso stays slimmed slightly by ~4mm underneath garment clearance while collarbone/neck stay crisp
  const torsoStops = [
    // [y, rx, rzFront, rzBack, zCenter]
    [0.86, isF ? 0.094 : 0.094, 0.060, 0.064, 0.0],
    [0.93, isF ? 0.104 : 0.102, 0.066, 0.068, 0.0],
    [1.01, isF ? 0.086 : 0.094, 0.060, 0.061, 0.001],
    [1.09, isF ? 0.080 : 0.092, 0.058, 0.058, 0.002],
    [1.16, isF ? 0.092 : 0.105, 0.065, 0.062, 0.003],
    [1.24, isF ? 0.108 : 0.122, 0.075, 0.067, 0.003],
    [1.31, isF ? 0.116 : 0.135, 0.081, 0.072, 0.002],
    [1.365, isF ? 0.113 : 0.132, 0.074, 0.069, 0.001],
    [1.395, isF ? 0.084 : 0.099, 0.060, 0.060, -0.002],
    [1.418, isF ? 0.047 : 0.054, 0.048, 0.050, -0.006],
    [1.445, isF ? 0.042 : 0.048, 0.045, 0.047, -0.008],
    [1.485, isF ? 0.042 : 0.048, 0.044, 0.047, -0.009],
  ];

  const torsoRings = [];
  for (let s = 0; s < torsoStops.length - 1; s++) {
    const aStop = torsoStops[s];
    const bStop = torsoStops[s + 1];
    const subSteps = s === torsoStops.length - 2 ? 3 : 2;
    for (let k = 0; k < subSteps; k++) {
      const t = k / 2;
      const st = t * t * (3 - 2 * t);
      const y = THREE.MathUtils.lerp(aStop[0], bStop[0], t);
      const rx = THREE.MathUtils.lerp(aStop[1], bStop[1], st);
      const rzF = THREE.MathUtils.lerp(aStop[2], bStop[2], st);
      const rzB = THREE.MathUtils.lerp(aStop[3], bStop[3], st);
      const zc = THREE.MathUtils.lerp(aStop[4], bStop[4], st);

      torsoRings.push({
        y,
        center: () => [0, y, zc],
        pointAt: (_ang, cosA, sinA) => {
          const x = rx * cosA;
          const zBase = sinA >= 0 ? rzF * sinA : rzB * sinA;
          let z = zc + zBase;

          // Center sternum / collarbone sculpting (visible cleanly inside V-neck!)
          if (sinA > 0.15 && y > 1.22 && y < 1.38) {
            const chestBand = Math.exp(-Math.pow((y - 1.30) / 0.050, 2));
            const sternumDip = Math.exp(-Math.pow(x / 0.022, 2));
            const pecSwell = (1 - sternumDip) * Math.exp(-Math.pow((Math.abs(x) - 0.052) / 0.036, 2));
            z += chestBand * (pecSwell * (isF ? 0.015 : 0.009) - sternumDip * 0.0045);
          }
          if (sinA > 0.25 && y > 1.365 && y < 1.42) {
            const clavMask =
              Math.exp(-Math.pow((y - 1.388) / 0.014, 2)) * (1 - Math.exp(-Math.pow(x / 0.022, 2)));
            z += clavMask * 0.0038;
          }
          if (sinA < -0.25 && y > 0.96 && y < 1.38) {
            const spineGroove = Math.exp(-Math.pow(x / 0.022, 2));
            z += spineGroove * 0.005;
          }
          return [x, y, z];
        },
        weights: () => {
          if (y <= 1.00) {
            const wS = smoothstep(0.90, 1.01, y);
            return [
              [J.hips, 1 - wS],
              [J.spine, wS],
            ];
          }
          if (y <= 1.22) {
            const wC = smoothstep(1.03, 1.22, y);
            return [
              [J.spine, 1 - wC],
              [J.chest, wC],
            ];
          }
          if (y <= 1.40) {
            const wN = smoothstep(1.36, 1.41, y);
            return [
              [J.chest, 1 - wN],
              [J.neck, wN],
            ];
          }
          const wH = smoothstep(1.425, 1.48, y);
          return [
            [J.neck, 1 - wH],
            [J.head, wH],
          ];
        },
      });
    }
  }

  const torsoGeom = buildLoftGeometry({
    rings: torsoRings,
    radialSegs: 32,
    capBottom: true,
    capTop: true,
    colorFn: (x, y, z) => {
      let shade = 1.0;
      if (y > 1.44) shade -= 0.08 * smoothstep(1.44, 1.485, y);
      if (z > 0.02 && y > 1.37 && y < 1.41) {
        shade -= 0.035 * Math.exp(-Math.pow((y - 1.39) / 0.013, 2));
      }
      if (z > 0.02 && y > 1.22 && y < 1.36) {
        const sternum = Math.exp(-Math.pow(x / 0.02, 2));
        shade -= 0.03 * sternum * Math.exp(-Math.pow((y - 1.29) / 0.045, 2));
      }
      return [shade, shade * 0.96, shade * 0.95];
    },
  });

  // 2. Sculpted Seamless Arms + Palms + 4 Rounded Fingers + Thumb
  const buildArmGeom = (side) => {
    const jSh = side > 0 ? J.lShoulder : J.rShoulder;
    const jUA = side > 0 ? J.lUpperArm : J.rUpperArm;
    const jLA = side > 0 ? J.lLowerArm : J.rLowerArm;
    const jHd = side > 0 ? J.lHand : J.rHand;

    const sx = side * dims.shoulderX;
    const armR = isF ? 0.033 : 0.039;
    const foreR = isF ? 0.028 : 0.033;

    const armStops = [
      [sx * 0.99, 0.805, 0.008, 0.025, 0.011],
      [sx * 0.995, 0.840, 0.005, 0.031, 0.014],
      [sx * 1.0, 0.875, 0.002, 0.023, 0.017],
      [sx * 1.0, 0.965, 0.0, foreR * 0.84, foreR * 0.78],
      [sx * 1.0, 1.045, 0.0, foreR * 1.02, foreR * 0.96],
      [sx * 1.0, 1.110, -0.002, armR * 0.84, armR * 0.82],
      [sx * 1.0, 1.200, 0.0, armR * 0.94, armR * 0.92],
      [sx * 1.0, 1.295, 0.0, armR * 1.02, armR * 0.98],
      [sx * 0.95, 1.352, 0.0, armR * 1.06, armR * 1.0],
      [sx * 0.70, 1.362, 0.0, armR * 0.94, armR * 0.92],
      [sx * 0.42, 1.355, 0.0, armR * 0.78, armR * 0.78],
    ];

    const rings = [];
    for (let s = 0; s < armStops.length - 1; s++) {
      const a = armStops[s];
      const b = armStops[s + 1];
      const steps = s === armStops.length - 2 ? 3 : 2;
      for (let k = 0; k < steps; k++) {
        const t = k / 2;
        const st = t * t * (3 - 2 * t);
        const cx = THREE.MathUtils.lerp(a[0], b[0], st);
        const cy = THREE.MathUtils.lerp(a[1], b[1], t);
        const cz = THREE.MathUtils.lerp(a[2], b[2], st);
        const rx = THREE.MathUtils.lerp(a[3], b[3], st);
        const rz = THREE.MathUtils.lerp(a[4], b[4], st);

        rings.push({
          y: cy,
          center: () => [cx, cy, cz],
          pointAt: (_ang, cosA, sinA) => [cx + rx * cosA, cy, cz + rz * sinA],
          weights: (vx, vy) => {
            if (vy > 1.31 || Math.abs(vx) < Math.abs(sx) * 0.88) {
              const wUA = smoothstep(Math.abs(sx) * 0.48, Math.abs(sx) * 0.96, Math.abs(vx));
              const wSh = smoothstep(Math.abs(sx) * 0.42, Math.abs(sx) * 0.70, Math.abs(vx)) * (1 - wUA);
              const wCh = Math.max(0, 1 - wUA - wSh);
              return [
                [J.chest, wCh],
                [jSh, wSh],
                [jUA, wUA],
              ];
            }
            if (vy > 1.07) {
              const wLA = smoothstep(1.15, 1.07, vy);
              return [
                [jUA, 1 - wLA],
                [jLA, wLA],
              ];
            }
            if (vy > 0.855) {
              const wHd = smoothstep(0.90, 0.855, vy);
              return [
                [jLA, 1 - wHd],
                [jHd, wHd],
              ];
            }
            return [[jHd, 1.0]];
          },
        });
      }
    }

    const mainArm = buildLoftGeometry({
      rings,
      radialSegs: 18,
      capBottom: true,
      capTop: true,
      colorFn: (_x, y) => {
        const tipWarm = y < 0.85 ? 0.96 : 1.0;
        return [1.0, tipWarm, tipWarm];
      },
    });

    const handParts = [mainArm];
    const fingerSpecs = [
      { zOff: 0.015, len: 0.040, r: 0.0056, xOff: -side * 0.004, tilt: 0.04 },
      { zOff: 0.005, len: 0.044, r: 0.0058, xOff: -side * 0.005, tilt: 0.02 },
      { zOff: -0.005, len: 0.040, r: 0.0054, xOff: -side * 0.004, tilt: 0.0 },
      { zOff: -0.014, len: 0.032, r: 0.0048, xOff: -side * 0.002, tilt: -0.04 },
    ];
    for (const f of fingerSpecs) {
      const fg = new THREE.CapsuleGeometry(f.r, f.len, 5, 8);
      fg.rotateX(f.tilt);
      fg.rotateZ(side * -0.06);
      fg.translate(sx * 0.99 + f.xOff, 0.805 - f.len * 0.45, 0.007 + f.zOff);
      skinStaticPart(fg, jHd, [0.98, 0.94, 0.94]);
      handParts.push(fg);
    }

    const thumb = new THREE.CapsuleGeometry(0.0068, 0.028, 5, 8);
    thumb.rotateZ(side * -0.45);
    thumb.rotateX(0.38);
    thumb.translate(sx * 0.98 - side * 0.018, 0.838, 0.022);
    skinStaticPart(thumb, jHd, [0.98, 0.94, 0.94]);
    handParts.push(thumb);

    return mergeBufferGeometries(handParts);
  };

  // 3. Bare Skinned Legs (always strictly thinner inside trouser legs!)
  const buildBareLegGeom = (side) => {
    const jUL = side > 0 ? J.lUpperLeg : J.rUpperLeg;
    const jLL = side > 0 ? J.lLowerLeg : J.rLowerLeg;
    const jFt = side > 0 ? J.lFoot : J.rFoot;

    const hx = side * dims.hipX;
    const thighR = isF ? 0.047 : 0.050;
    const calfR = isF ? 0.035 : 0.038;

    const legStops = [
      [hx, 0.02, 0.012, 0.030, 0.044],
      [hx, 0.08, 0.002, 0.029, 0.031],
      [hx, 0.17, 0.0, calfR * 0.82, calfR * 0.84],
      [hx, 0.30, -0.002, calfR * 1.0, calfR * 1.02],
      [hx, 0.47, 0.002, thighR * 0.72, thighR * 0.72],
      [hx, 0.63, 0.0, thighR * 0.88, thighR * 0.88],
      [hx, 0.78, 0.0, thighR * 1.0, thighR * 1.02],
      [hx * 0.85, 0.91, 0.0, thighR * 0.92, thighR * 0.94],
    ];

    const rings = [];
    for (let s = 0; s < legStops.length - 1; s++) {
      const a = legStops[s];
      const b = legStops[s + 1];
      const steps = s === legStops.length - 2 ? 3 : 2;
      for (let k = 0; k < steps; k++) {
        const t = k / 2;
        const st = t * t * (3 - 2 * t);
        const cx = THREE.MathUtils.lerp(a[0], b[0], st);
        const cy = THREE.MathUtils.lerp(a[1], b[1], t);
        const cz = THREE.MathUtils.lerp(a[2], b[2], st);
        const rx = THREE.MathUtils.lerp(a[3], b[3], st);
        const rz = THREE.MathUtils.lerp(a[4], b[4], st);

        rings.push({
          y: cy,
          center: () => [cx, cy, cz],
          pointAt: (_ang, cosA, sinA) => [cx + rx * cosA, cy, cz + rz * sinA],
          weights: (_vx, vy) => {
            if (vy > 0.82) {
              const wH = smoothstep(0.83, 0.92, vy);
              return [
                [J.hips, wH],
                [jUL, 1 - wH],
              ];
            }
            if (vy > 0.43) {
              const wLL = smoothstep(0.52, 0.43, vy);
              return [
                [jUL, 1 - wLL],
                [jLL, wLL],
              ];
            }
            if (vy > 0.05) {
              const wFt = smoothstep(0.11, 0.05, vy);
              return [
                [jLL, 1 - wFt],
                [jFt, wFt],
              ];
            }
            return [[jFt, 1.0]];
          },
        });
      }
    }

    return buildLoftGeometry({
      rings,
      radialSegs: 18,
      capBottom: true,
      capTop: true,
      colorFn: (_x, y) => {
        const knee = Math.exp(-Math.pow((y - 0.47) / 0.035, 2)) * 0.04;
        return [1.0 - knee * 0.2, 1.0 - knee, 1.0 - knee];
      },
    });
  };

  const fullBody = mergeBufferGeometries([
    torsoGeom,
    buildArmGeom(1),
    buildArmGeom(-1),
    buildBareLegGeom(1),
    buildBareLegGeom(-1),
  ]);

  const pos = fullBody.attributes.position;
  const nVerts = pos.count;
  const weightDeltas = new Float32Array(nVerts * 3);
  const muscleDeltas = new Float32Array(nVerts * 3);
  const shoulderDeltas = new Float32Array(nVerts * 3);
  const chestDeltas = new Float32Array(nVerts * 3);
  const waistDeltas = new Float32Array(nVerts * 3);
  const hipsDeltas = new Float32Array(nVerts * 3);
  const limbDeltas = new Float32Array(nVerts * 3);
  const neckThickDeltas = new Float32Array(nVerts * 3);
  const handScaleDeltas = new Float32Array(nVerts * 3);

  for (let i = 0; i < nVerts; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const isArm = y >= 0.72 && y < 1.385 && Math.abs(x) >= dims.shoulderX * 0.65;
    const isTorso = !isArm && y >= 0.85 && y < 1.49;
    const isLeg = y < 0.86;

    if (isTorso) {
      const waistMask = Math.exp(-Math.pow((y - 1.09) / 0.13, 2));
      const chestMask = smoothstep(1.12, 1.34, y) * (1 - smoothstep(1.37, 1.425, y));
      const hipMask = smoothstep(1.02, 0.88, y);
      const shoulderMask = smoothstep(1.22, 1.37, y) * (1 - smoothstep(1.39, 1.43, y));
      const neckMask = smoothstep(1.39, 1.43, y);

      weightDeltas[i * 3] = x * 0.18 * (0.35 + 0.65 * waistMask);
      weightDeltas[i * 3 + 2] = z * 0.18 * (0.35 + 0.65 * waistMask);

      muscleDeltas[i * 3] = x * 0.12 * chestMask;
      muscleDeltas[i * 3 + 2] = z * 0.12 * chestMask;

      shoulderDeltas[i * 3] = x * 0.16 * shoulderMask;
      chestDeltas[i * 3] = x * 0.12 * chestMask;
      chestDeltas[i * 3 + 2] = z * 0.16 * chestMask;

      waistDeltas[i * 3] = x * 0.18 * waistMask;
      waistDeltas[i * 3 + 2] = z * 0.16 * waistMask;

      hipsDeltas[i * 3] = x * 0.18 * hipMask;
      hipsDeltas[i * 3 + 2] = z * 0.15 * hipMask;

      neckThickDeltas[i * 3] = x * 0.22 * neckMask;
      neckThickDeltas[i * 3 + 2] = z * 0.22 * neckMask;
    } else if (isArm) {
      const side = Math.sign(x);
      const ax = x - side * dims.shoulderX;
      const armMask = smoothstep(0.865, 1.04, y) * (1 - smoothstep(1.34, 1.385, y));
      const shoulderPull = smoothstep(dims.shoulderX * 0.45, dims.shoulderX * 0.92, Math.abs(x));
      const handMask = 1 - smoothstep(0.84, 0.89, y);

      weightDeltas[i * 3] = ax * 0.12 * armMask;
      weightDeltas[i * 3 + 2] = z * 0.12 * armMask;
      muscleDeltas[i * 3] = ax * 0.14 * armMask;
      muscleDeltas[i * 3 + 2] = z * 0.14 * armMask;

      // Shoulder widening translates entire arm smoothly outward from shoulder socket!
      shoulderDeltas[i * 3] = side * 0.025 * shoulderPull;

      limbDeltas[i * 3] = ax * 0.24 * armMask;
      limbDeltas[i * 3 + 2] = z * 0.24 * armMask;

      handScaleDeltas[i * 3] = ax * 0.26 * handMask;
      handScaleDeltas[i * 3 + 1] = (y - 0.875) * 0.26 * handMask;
      handScaleDeltas[i * 3 + 2] = z * 0.26 * handMask;
    } else if (isLeg) {
      const side = Math.sign(x) || 1;
      const lx = x - side * dims.hipX;
      const legMask = smoothstep(0.08, 0.72, y);
      const hipPull = smoothstep(0.45, 0.88, y);

      weightDeltas[i * 3] = lx * 0.12 * legMask;
      weightDeltas[i * 3 + 2] = z * 0.12 * legMask;
      muscleDeltas[i * 3] = lx * 0.10 * legMask;
      muscleDeltas[i * 3 + 2] = z * 0.10 * legMask;

      hipsDeltas[i * 3] = side * 0.014 * hipPull + lx * 0.10 * hipPull;
      limbDeltas[i * 3] = lx * 0.22 * legMask;
      limbDeltas[i * 3 + 2] = z * 0.22 * legMask;
    }
  }

  return {
    geom: fullBody,
    morphTargets: [
      { name: 'bodyWeight', positions: weightDeltas },
      { name: 'bodyMuscle', positions: muscleDeltas },
      { name: 'shoulderBroad', positions: shoulderDeltas },
      { name: 'chestFull', positions: chestDeltas },
      { name: 'waistSlim', positions: waistDeltas },
      { name: 'hipsBroad', positions: hipsDeltas },
      { name: 'limbThick', positions: limbDeltas },
      { name: 'neckThick', positions: neckThickDeltas },
      { name: 'handScale', positions: handScaleDeltas },
    ],
  };
}

/**
 * Tailored Skinned Trousers (`TrousersMesh`) with matched proportion morphs & strict clearance
 */
function createSeamlessTrousersGeometry(gender = 'male', dims) {
  const isF = gender === 'female';

  const pelvisStops = [
    [0.84, isF ? 0.102 : 0.102, 0.068, 0.072],
    [0.89, isF ? 0.130 : 0.125, 0.083, 0.089],
    [0.95, isF ? 0.131 : 0.125, 0.084, 0.088],
    [0.995, isF ? 0.116 : 0.116, 0.076, 0.078],
    [1.035, isF ? 0.102 : 0.111, 0.071, 0.073],
  ];

  const pelvisRings = [];
  for (let s = 0; s < pelvisStops.length - 1; s++) {
    const a = pelvisStops[s];
    const b = pelvisStops[s + 1];
    const steps = s === pelvisStops.length - 2 ? 3 : 2;
    for (let k = 0; k < steps; k++) {
      const t = k / 2;
      const st = t * t * (3 - 2 * t);
      const y = THREE.MathUtils.lerp(a[0], b[0], t);
      const rx = THREE.MathUtils.lerp(a[1], b[1], st);
      const rzF = THREE.MathUtils.lerp(a[2], b[2], st);
      const rzB = THREE.MathUtils.lerp(a[3], b[3], st);

      pelvisRings.push({
        y,
        center: () => [0, y, 0],
        pointAt: (_ang, cosA, sinA) => [rx * cosA, y, sinA >= 0 ? rzF * sinA : rzB * sinA],
        weights: () => {
          const wS = smoothstep(0.97, 1.035, y);
          return [
            [J.hips, 1 - wS],
            [J.spine, wS],
          ];
        },
      });
    }
  }

  const pelvisGeom = buildLoftGeometry({
    rings: pelvisRings,
    radialSegs: 28,
    capBottom: true,
    capTop: true,
  });

  const buildPantLeg = (side) => {
    const jUL = side > 0 ? J.lUpperLeg : J.rUpperLeg;
    const jLL = side > 0 ? J.lLowerLeg : J.rLowerLeg;
    const jFt = side > 0 ? J.lFoot : J.rFoot;

    const hx = side * dims.hipX;
    const thighR = isF ? 0.062 : 0.066;
    const calfR = isF ? 0.047 : 0.052;

    const legStops = [
      [hx, 0.095, 0.0, calfR * 0.86, calfR * 0.88],
      [hx, 0.18, 0.0, calfR * 0.92, calfR * 0.94],
      [hx, 0.31, -0.002, calfR * 1.03, calfR * 1.05],
      [hx, 0.385, 0.0, calfR * 0.95, calfR * 0.96],
      [hx, 0.48, 0.002, thighR * 0.80, thighR * 0.80],
      [hx, 0.62, 0.0, thighR * 0.92, thighR * 0.92],
      [hx, 0.77, 0.0, thighR * 1.04, thighR * 1.06],
      [hx * 0.94, 0.875, 0.0, thighR * 1.08, thighR * 1.10],
      [hx * 0.82, 0.95, 0.0, thighR * 0.98, thighR * 1.02],
    ];

    const rings = [];
    for (let s = 0; s < legStops.length - 1; s++) {
      const a = legStops[s];
      const b = legStops[s + 1];
      const steps = s === legStops.length - 2 ? 3 : 2;
      for (let k = 0; k < steps; k++) {
        const t = k / 2;
        const st = t * t * (3 - 2 * t);
        const cx = THREE.MathUtils.lerp(a[0], b[0], st);
        const cy = THREE.MathUtils.lerp(a[1], b[1], t);
        const cz = THREE.MathUtils.lerp(a[2], b[2], st);
        const rx = THREE.MathUtils.lerp(a[3], b[3], st);
        const rz = THREE.MathUtils.lerp(a[4], b[4], st);

        rings.push({
          y: cy,
          center: () => [cx, cy, cz],
          pointAt: (_ang, cosA, sinA) => [cx + rx * cosA, cy, cz + rz * sinA],
          weights: (_vx, vy) => {
            if (vy > 0.82) {
              const wH = smoothstep(0.83, 0.94, vy);
              return [
                [J.hips, wH],
                [jUL, 1 - wH],
              ];
            }
            if (vy > 0.43) {
              const wLL = smoothstep(0.52, 0.43, vy);
              return [
                [jUL, 1 - wLL],
                [jLL, wLL],
              ];
            }
            const wFt = smoothstep(0.14, 0.09, vy);
            return [
              [jLL, 1 - wFt],
              [jFt, wFt],
            ];
          },
        });
      }
    }

    return buildLoftGeometry({
      rings,
      radialSegs: 20,
      capBottom: true,
      capTop: true,
      colorFn: (_x, y) => {
        const kneeFold = Math.exp(-Math.pow((y - 0.48) / 0.035, 2)) * 0.06;
        return [1.0 - kneeFold, 1.0 - kneeFold, 1.0 - kneeFold];
      },
    });
  };

  const fullPants = mergeBufferGeometries([pelvisGeom, buildPantLeg(1), buildPantLeg(-1)]);
  const pos = fullPants.attributes.position;
  const nVerts = pos.count;
  const weightDeltas = new Float32Array(nVerts * 3);
  const muscleDeltas = new Float32Array(nVerts * 3);
  const waistDeltas = new Float32Array(nVerts * 3);
  const hipsDeltas = new Float32Array(nVerts * 3);
  const limbDeltas = new Float32Array(nVerts * 3);
  const wideDeltas = new Float32Array(nVerts * 3);

  for (let i = 0; i < nVerts; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (y >= 0.84) {
      const hipMask = smoothstep(0.84, 0.98, y);
      const waistTopMask = smoothstep(0.95, 1.035, y);
      weightDeltas[i * 3] = x * 0.19 * hipMask;
      weightDeltas[i * 3 + 2] = z * 0.20 * hipMask;
      waistDeltas[i * 3] = x * 0.18 * waistTopMask;
      waistDeltas[i * 3 + 2] = z * 0.16 * waistTopMask;
      hipsDeltas[i * 3] = x * 0.20 * (1 - waistTopMask * 0.5);
      hipsDeltas[i * 3 + 2] = z * 0.16 * (1 - waistTopMask * 0.5);
    } else {
      const side = Math.sign(x) || 1;
      const lx = x - side * dims.hipX;
      const thighMask = smoothstep(0.12, 0.72, y);
      const hipPull = smoothstep(0.45, 0.84, y);
      weightDeltas[i * 3] = lx * 0.15 * thighMask;
      weightDeltas[i * 3 + 2] = z * 0.15 * thighMask;
      muscleDeltas[i * 3] = lx * 0.13 * thighMask;
      muscleDeltas[i * 3 + 2] = z * 0.13 * thighMask;
      hipsDeltas[i * 3] = side * 0.014 * hipPull + lx * 0.11 * hipPull;
      limbDeltas[i * 3] = lx * 0.24 * thighMask;
      limbDeltas[i * 3 + 2] = z * 0.24 * thighMask;

      const wideFactor = smoothstep(0.84, 0.12, y) * 0.36 + 0.14;
      wideDeltas[i * 3] = lx * wideFactor;
      wideDeltas[i * 3 + 2] = z * wideFactor;
    }
  }

  return {
    geom: fullPants,
    morphTargets: [
      { name: 'bodyWeight', positions: weightDeltas },
      { name: 'bodyMuscle', positions: muscleDeltas },
      { name: 'waistSlim', positions: waistDeltas },
      { name: 'hipsBroad', positions: hipsDeltas },
      { name: 'limbThick', positions: limbDeltas },
      { name: 'pantsWide', positions: wideDeltas },
    ],
  };
}

/**
 * Tailored Skinned Shorts (`ShortsMesh`)
 */
function createSeamlessShortsGeometry(gender = 'male', dims) {
  const isF = gender === 'female';
  const pelvisStops = [
    [0.84, isF ? 0.103 : 0.104, 0.069, 0.073],
    [0.90, isF ? 0.132 : 0.127, 0.084, 0.090],
    [0.96, isF ? 0.132 : 0.126, 0.085, 0.089],
    [1.035, isF ? 0.103 : 0.112, 0.072, 0.074],
  ];

  const pelvisRings = pelvisStops.map((s) => ({
    y: s[0],
    center: () => [0, s[0], 0],
    pointAt: (_ang, cosA, sinA) => [s[1] * cosA, s[0], sinA >= 0 ? s[2] * sinA : s[3] * sinA],
    weights: () => {
      const wS = smoothstep(0.97, 1.035, s[0]);
      return [
        [J.hips, 1 - wS],
        [J.spine, wS],
      ];
    },
  }));
  const pelvisGeom = buildLoftGeometry({ rings: pelvisRings, radialSegs: 24, capBottom: true, capTop: true });

  const buildShortLeg = (side) => {
    const jUL = side > 0 ? J.lUpperLeg : J.rUpperLeg;
    const hx = side * dims.hipX;
    const r = isF ? 0.065 : 0.069;
    const stops = [
      [hx, 0.56, 0.0, r * 0.96, r * 0.96],
      [hx, 0.68, 0.0, r * 1.0, r * 1.0],
      [hx, 0.80, 0.0, r * 1.06, r * 1.08],
      [hx * 0.86, 0.93, 0.0, r * 1.0, r * 1.04],
    ];
    const rings = stops.map((s) => ({
      y: s[1],
      center: () => [s[0], s[1], s[2]],
      pointAt: (_ang, cosA, sinA) => [s[0] + s[3] * cosA, s[1], s[2] + s[4] * sinA],
      weights: (_vx, vy) => {
        const wH = smoothstep(0.83, 0.92, vy);
        return [
          [J.hips, wH],
          [jUL, 1 - wH],
        ];
      },
    }));
    return buildLoftGeometry({ rings, radialSegs: 18, capBottom: true, capTop: true });
  };

  const fullShorts = mergeBufferGeometries([pelvisGeom, buildShortLeg(1), buildShortLeg(-1)]);
  const pos = fullShorts.attributes.position;
  const nVerts = pos.count;
  const weightDeltas = new Float32Array(nVerts * 3);
  const muscleDeltas = new Float32Array(nVerts * 3);
  const waistDeltas = new Float32Array(nVerts * 3);
  const hipsDeltas = new Float32Array(nVerts * 3);
  const limbDeltas = new Float32Array(nVerts * 3);

  for (let i = 0; i < nVerts; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y >= 0.84) {
      const m = smoothstep(0.84, 1.01, y);
      const wm = smoothstep(0.95, 1.035, y);
      weightDeltas[i * 3] = x * 0.19 * m;
      weightDeltas[i * 3 + 2] = z * 0.20 * m;
      waistDeltas[i * 3] = x * 0.18 * wm;
      waistDeltas[i * 3 + 2] = z * 0.16 * wm;
      hipsDeltas[i * 3] = x * 0.20 * (1 - wm * 0.5);
      hipsDeltas[i * 3 + 2] = z * 0.16 * (1 - wm * 0.5);
    } else {
      const side = Math.sign(x) || 1;
      const lx = x - side * dims.hipX;
      limbDeltas[i * 3] = lx * 0.24;
      limbDeltas[i * 3 + 2] = z * 0.24;
      hipsDeltas[i * 3] = side * 0.014 + lx * 0.10;
    }
  }
  return {
    geom: fullShorts,
    morphTargets: [
      { name: 'bodyWeight', positions: weightDeltas },
      { name: 'bodyMuscle', positions: muscleDeltas },
      { name: 'waistSlim', positions: waistDeltas },
      { name: 'hipsBroad', positions: hipsDeltas },
      { name: 'limbThick', positions: limbDeltas },
    ],
  };
}

/**
 * Separate Skinned Boots & Sneakers with `footScale` and `limbThick` morph targets
 */
function createSeamlessBootsGeometry(gender = 'male', dims, tall = true) {
  const isF = gender === 'female';
  const calfR = isF ? 0.050 : 0.055;

  const buildBoot = (side) => {
    const jLL = side > 0 ? J.lLowerLeg : J.rLowerLeg;
    const jFt = side > 0 ? J.lFoot : J.rFoot;
    const hx = side * dims.hipX;

    const stops = tall
      ? [
          [hx, 0.0, 0.036, 0.044, 0.092],
          [hx, 0.024, 0.034, 0.045, 0.090],
          [hx, 0.056, 0.023, 0.040, 0.070],
          [hx, 0.094, 0.004, 0.039, 0.045],
          [hx, 0.175, 0.0, calfR * 0.89, calfR * 0.91],
          [hx, 0.305, -0.002, calfR * 1.07, calfR * 1.09],
          [hx, 0.388, -0.001, calfR * 1.03, calfR * 1.05],
          [hx, 0.396, 0.0, calfR * 0.94, calfR * 0.95],
        ]
      : [
          [hx, 0.0, 0.036, 0.045, 0.092],
          [hx, 0.026, 0.034, 0.046, 0.090],
          [hx, 0.058, 0.022, 0.041, 0.070],
          [hx, 0.098, 0.003, 0.040, 0.046],
          [hx, 0.118, 0.001, 0.038, 0.042],
        ];

    const rings = [];
    for (let s = 0; s < stops.length - 1; s++) {
      const a = stops[s];
      const b = stops[s + 1];
      const steps = s === stops.length - 2 ? 3 : 2;
      for (let k = 0; k < steps; k++) {
        const t = k / 2;
        const st = t * t * (3 - 2 * t);
        const cx = THREE.MathUtils.lerp(a[0], b[0], st);
        const cy = THREE.MathUtils.lerp(a[1], b[1], t);
        const cz = THREE.MathUtils.lerp(a[2], b[2], st);
        const rx = THREE.MathUtils.lerp(a[3], b[3], st);
        const rz = THREE.MathUtils.lerp(a[4], b[4], st);

        rings.push({
          y: cy,
          center: () => [cx, cy, cz],
          pointAt: (_ang, cosA, sinA) => {
            const toeTaper = cy < 0.06 && sinA > 0 ? 1 - sinA * 0.24 : 1.0;
            return [cx + rx * toeTaper * cosA, cy, cz + rz * sinA];
          },
          weights: (_vx, vy) => {
            if (vy > 0.05) {
              const wFt = smoothstep(0.115, 0.05, vy);
              return [
                [jLL, 1 - wFt],
                [jFt, wFt],
              ];
            }
            return [[jFt, 1.0]];
          },
        });
      }
    }

    return buildLoftGeometry({
      rings,
      radialSegs: 20,
      capBottom: true,
      capTop: true,
      colorFn: (_x, y) => {
        if (y < 0.022) return [0.72, 0.72, 0.75];
        if (tall && y > 0.375) return [0.78, 0.78, 0.82];
        return [1.0, 1.0, 1.0];
      },
    });
  };

  const geom = mergeBufferGeometries([buildBoot(1), buildBoot(-1)]);
  const pos = geom.attributes.position;
  const footScaleDeltas = new Float32Array(pos.count * 3);
  const limbDeltas = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const side = Math.sign(x) || 1;
    const lx = x - side * dims.hipX;
    const footMask = 1 - smoothstep(0.06, 0.14, y);
    const calfMask = smoothstep(0.10, 0.32, y);
    footScaleDeltas[i * 3] = lx * 0.24 * footMask;
    footScaleDeltas[i * 3 + 1] = y * 0.18 * footMask;
    footScaleDeltas[i * 3 + 2] = z * 0.24 * footMask;
    limbDeltas[i * 3] = lx * 0.22 * calfMask;
    limbDeltas[i * 3 + 2] = z * 0.22 * calfMask;
  }

  return {
    geom,
    morphTargets: [
      { name: 'footScale', positions: footScaleDeltas },
      { name: 'limbThick', positions: limbDeltas },
    ],
  };
}

/**
 * Builds sculpted realistic human/anime Ears OUTSIDE the cranial temple wall (`x = ±0.092..0.106`)
 * with outer helix rim, inner concave bowl shadow, tragus, and earlobe + `earSize` morph target!
 */
function buildSculptedEarGeometry(side) {
  const earGeom = new THREE.SphereGeometry(0.022, 18, 16);
  const p = earGeom.attributes.position;
  const cols = new Float32Array(p.count * 3);

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);

    const ny = y / 0.022;
    const nz = z / 0.022;
    const nx = x / 0.022;

    // Flatten ear depth and shape upper broad helix + gentle tapered earlobe
    x *= 0.34;
    y *= 1.38;
    z *= (0.72 + Math.max(0, ny) * 0.18 - Math.max(0, -ny) * 0.24);

    // Sculpt outer concave concha hollow on the forward-facing outer face
    const radial = Math.sqrt(ny * ny * 0.8 + nz * nz);
    if (Math.sign(nx) === side && radial < 0.72 && nz > -0.45) {
      const bowl = (1 - radial / 0.72) * 0.0045;
      x -= side * bowl;
    }

    p.setXYZ(i, x, y, z);

    // Subtle warm inner ear shading
    let shade = 1.0;
    if (Math.sign(nx) === side && radial < 0.72) {
      shade = 0.80 - (1 - radial / 0.72) * 0.14;
    }
    cols[i * 3] = shade;
    cols[i * 3 + 1] = shade * 0.90;
    cols[i * 3 + 2] = shade * 0.88;
  }

  earGeom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  earGeom.rotateY(side * -0.34);
  earGeom.rotateZ(side * -0.15);
  earGeom.translate(side * 0.095, 0.105, -0.010);
  earGeom.computeVertexNormals();
  return earGeom;
}

/**
 * Sculpted Manhwa Head with REAL visible 3D ears, refined nose & lips, orbital bowls,
 * AND granular morphs (faceRound/Sharp/Oval/Heart, headWidth, headHeight, jawSharp, noseSize, earSize)
 */
function createManhwaHeadGeometry(gender = 'male') {
  const segW = 64;
  const segH = 52;
  const radius = 0.098;
  const geom = new THREE.SphereGeometry(radius, segW, segH);
  const pos = geom.attributes.position;

  const basePositions = new Float32Array(pos.count * 3);
  const colors = new Float32Array(pos.count * 3);
  const roundDeltas = new Float32Array(pos.count * 3);
  const sharpDeltas = new Float32Array(pos.count * 3);
  const ovalDeltas = new Float32Array(pos.count * 3);
  const heartDeltas = new Float32Array(pos.count * 3);
  const headWidthDeltas = new Float32Array(pos.count * 3);
  const headHeightDeltas = new Float32Array(pos.count * 3);
  const jawSharpDeltas = new Float32Array(pos.count * 3);
  const noseSizeDeltas = new Float32Array(pos.count * 3);
  const earSizeHeadZero = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius;
    const lowBlend = smoothstep(0.15, -0.85, ny);
    const tLow = Math.max(0, -ny);
    const cheekSwell = Math.exp(-Math.pow((ny + 0.16) / 0.24, 2)) * (gender === 'female' ? 0.004 : 0.005);
    const jawTaper = 1 - Math.pow(tLow, 1.38) * (gender === 'female' ? 0.52 : 0.44);
    const craniumX = 0.94 - Math.max(0, ny) * 0.05;
    x =
      x * THREE.MathUtils.lerp(craniumX, jawTaper, smoothstep(0.18, -0.05, ny)) +
      Math.sign(x) * cheekSwell * (Math.abs(x) / radius);

    if (z > 0) {
      z *= 1 - Math.pow(tLow, 1.38) * 0.22;
      z += Math.exp(-Math.pow((ny + 0.84) / 0.18, 2)) * 0.011;
    } else {
      z *= THREE.MathUtils.lerp(1.07, 1 - Math.pow(tLow, 1.32) * 0.45, smoothstep(0.2, -0.1, ny));
    }

    y *= THREE.MathUtils.lerp(1.13, 1.19, smoothstep(0.25, -0.35, ny));

    if (z > 0.04) {
      const frontMask = smoothstep(-0.68, -0.15, ny) * (1 - smoothstep(0.22, 0.62, ny));
      const zFaceTarget = 0.076 + Math.abs(x) * 0.095;
      z = THREE.MathUtils.lerp(z, zFaceTarget, 0.28 * frontMask);
    }

    // Subtle recessed orbital sockets for 3D curved eyes
    let eyeBowlVal = 0;
    if (z > 0.048) {
      for (const side of [-1, 1]) {
        const dxEye = (x - side * 0.032) / 0.025;
        const dyEye = (ny + 0.02) / 0.16;
        const bowl = Math.exp(-(dxEye * dxEye + dyEye * dyEye));
        eyeBowlVal = Math.max(eyeBowlVal, bowl);
        z -= bowl * 0.0048;
      }
    }

    // Refined Manhwa nose bridge + tip + delicate nostril flare
    let noseTipVal = 0;
    if (z > 0.055) {
      const nx = x / 0.0095;
      const noseBand = Math.exp(-Math.pow((ny + 0.14) / 0.25, 2));
      noseTipVal = Math.exp(-Math.pow((ny + 0.34) / 0.09, 2));
      const nostrils = Math.exp(-Math.pow((Math.abs(x) - 0.008) / 0.0045, 2)) * Math.exp(-Math.pow((ny + 0.37) / 0.06, 2));
      z += Math.exp(-(nx * nx)) * (noseBand * 0.009 + noseTipVal * 0.012) + nostrils * 0.003;
    }

    // Soft sculpted upper/lower lip pillow + subtle Cupid's bow + mouth corner dimples
    let lipVal = 0;
    if (z > 0.055) {
      const lipX = Math.exp(-Math.pow(x / 0.016, 2));
      const upLip = Math.exp(-Math.pow((ny + 0.54) / 0.045, 2));
      const lowLip = Math.exp(-Math.pow((ny + 0.61) / 0.052, 2));
      lipVal = lipX * (upLip * 0.7 + lowLip);
      z += lipX * (upLip * 0.0030 + lowLip * 0.0038);
    }

    if (z > 0.05) {
      const browRidge = Math.exp(-Math.pow((ny - 0.13) / 0.08, 2)) * Math.exp(-Math.pow(x / 0.058, 2));
      z += browRidge * 0.0028;
    }

    const cy = y + 0.115;
    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = cy;
    basePositions[i * 3 + 2] = z;

    // Warm Manhwa skin vertex shading: cheek blush, subtle rose lip tint, nose warmth, jaw shadow
    let cr = 1.0;
    let cg = 1.0;
    let cb = 1.0;
    if (z > 0.04) {
      for (const side of [-1, 1]) {
        const dx = (x - side * 0.043) / 0.025;
        const dy = (ny + 0.22) / 0.16;
        const blush = Math.exp(-(dx * dx + dy * dy));
        cg -= blush * 0.082;
        cb -= blush * 0.092;
      }
      const noseWarm = Math.exp(-Math.pow(x / 0.012, 2)) * Math.exp(-Math.pow((ny + 0.34) / 0.11, 2));
      cg -= noseWarm * 0.06;
      cb -= noseWarm * 0.07;

      // Soft sculpted rosy lip blush directly on skin so MouthMesh line blends naturally!
      if (lipVal > 0.01) {
        cg -= lipVal * 0.13;
        cb -= lipVal * 0.12;
      }

      // Soft upper eyelid tint
      if (eyeBowlVal > 0.1) {
        cr -= eyeBowlVal * 0.03;
        cg -= eyeBowlVal * 0.05;
        cb -= eyeBowlVal * 0.04;
      }

      const jawShadow = smoothstep(-0.68, -0.98, ny);
      cr -= jawShadow * 0.09;
      cg -= jawShadow * 0.11;
      cb -= jawShadow * 0.11;
    }
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;

    const cheekG = Math.exp(-Math.pow((ny + 0.22) / 0.36, 2));
    const chinS = smoothstep(-0.22, -0.92, ny);
    const upperCheekG = Math.exp(-Math.pow((ny - 0.06) / 0.30, 2));

    roundDeltas[i * 3] = x * (0.13 * cheekG + 0.06 * lowBlend);
    roundDeltas[i * 3 + 1] = 0.008 * chinS;

    sharpDeltas[i * 3] = -x * (0.15 * lowBlend + 0.05 * cheekG);
    sharpDeltas[i * 3 + 1] = -0.010 * chinS;

    ovalDeltas[i * 3] = -x * (0.075 * (0.5 + 0.5 * cheekG));
    ovalDeltas[i * 3 + 1] = (cy - 0.115) * 0.055;

    heartDeltas[i * 3] = x * (0.10 * upperCheekG - 0.145 * chinS);
    heartDeltas[i * 3 + 1] = -0.006 * chinS;

    headWidthDeltas[i * 3] = x * 0.22;
    headHeightDeltas[i * 3 + 1] = (cy - 0.115) * 0.22;
    jawSharpDeltas[i * 3] = -x * 0.22 * lowBlend;
    jawSharpDeltas[i * 3 + 1] = -0.012 * chinS;

    // Nose scale morph
    if (z > 0.055) {
      const noseRegion = Math.exp(-Math.pow(x / 0.015, 2)) * Math.exp(-Math.pow((ny + 0.25) / 0.24, 2));
      noseSizeDeltas[i * 3] = x * 0.28 * noseRegion;
      noseSizeDeltas[i * 3 + 1] = -0.007 * noseTipVal;
      noseSizeDeltas[i * 3 + 2] = 0.0095 * noseRegion;
    }
  }

  pos.array.set(basePositions);
  pos.needsUpdate = true;
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const sampleFrontZ = (qx, qy) => {
    let bestZ = 0.080;
    let bestDist = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const pz = basePositions[i * 3 + 2];
      if (pz <= 0.03) continue;
      const dx = basePositions[i * 3] - qx;
      const dy = basePositions[i * 3 + 1] - qy;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestZ = pz;
      }
    }
    return bestZ;
  };

  const earL = buildSculptedEarGeometry(1);
  const earR = buildSculptedEarGeometry(-1);
  const earCount = earL.attributes.position.count + earR.attributes.position.count;
  const fullGeom = mergeBufferGeometries([geom, earL, earR]);

  const padHeadMorph = (arr) => {
    const out = new Float32Array(arr.length + earCount * 3);
    out.set(arr, 0);
    return out;
  };

  // Ear morph deltas: scale ears around their anchor sockets (±0.095, 0.105, -0.010)
  const earSizeDeltas = new Float32Array(fullGeom.attributes.position.count * 3);
  const fullPos = fullGeom.attributes.position;
  for (let i = pos.count; i < fullPos.count; i++) {
    const ex = fullPos.getX(i);
    const ey = fullPos.getY(i);
    const ez = fullPos.getZ(i);
    const side = ex >= 0 ? 1 : -1;
    earSizeDeltas[i * 3] = (ex - side * 0.092) * 0.45;
    earSizeDeltas[i * 3 + 1] = (ey - 0.105) * 0.45;
    earSizeDeltas[i * 3 + 2] = (ez + 0.010) * 0.45;
  }

  // Head width also shifts ears gently outward so ears never bury!
  const widthPlusEars = padHeadMorph(headWidthDeltas);
  for (let i = pos.count; i < fullPos.count; i++) {
    const ex = fullPos.getX(i);
    widthPlusEars[i * 3] = Math.sign(ex) * 0.016;
  }

  return {
    geom: fullGeom,
    sampleFrontZ,
    morphTargets: [
      { name: 'faceRound', positions: padHeadMorph(roundDeltas) },
      { name: 'faceSharp', positions: padHeadMorph(sharpDeltas) },
      { name: 'faceOval', positions: padHeadMorph(ovalDeltas) },
      { name: 'faceHeart', positions: padHeadMorph(heartDeltas) },
      { name: 'headWidth', positions: widthPlusEars },
      { name: 'headHeight', positions: padHeadMorph(headHeightDeltas) },
      { name: 'jawSharp', positions: padHeadMorph(jawSharpDeltas) },
      { name: 'noseSize', positions: padHeadMorph(noseSizeDeltas) },
      { name: 'earSize', positions: earSizeDeltas },
      { name: '_earZeroCheck', positions: padHeadMorph(earSizeHeadZero) },
    ].slice(0, 9),
  };
}

/**
 * Separate Left or Right 3D curved almond eye mesh so BOTH eyes can resize/scale individually!
 * (leftEyeScale vs rightEyeScale + eyeSize, eyeSpacing, eyeHeight, eyeHappy/Angry/Sad/Blink)
 */
function createSingleEyeGeometry(sampleFrontZ, side) {
  const cx = side * 0.032;
  const cy = 0.112;
  const eye = new THREE.PlaneGeometry(0.038, 0.022, 16, 12);
  if (side < 0) {
    const uv = eye.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  eye.rotateZ(side * 0.065);
  eye.translate(cx, cy, 0);

  const pos = eye.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dxNorm = (x - cx) / 0.019;
    const dyNorm = (y - cy) / 0.011;
    // Smooth 3D eyeball dome curvature projecting gently over the orbital socket
    const dome = Math.max(0, 1 - (dxNorm * dxNorm * 0.55 + dyNorm * dyNorm * 0.55)) * 0.0024;
    pos.setZ(i, sampleFrontZ(x, y) + 0.0020 + dome);
  }
  pos.needsUpdate = true;
  eye.computeVertexNormals();

  const count = pos.count;
  const sizeDeltas = new Float32Array(count * 3);
  const happyDeltas = new Float32Array(count * 3);
  const angryDeltas = new Float32Array(count * 3);
  const sadDeltas = new Float32Array(count * 3);
  const blinkDeltas = new Float32Array(count * 3);
  const spacingDeltas = new Float32Array(count * 3);
  const heightDeltas = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dx = x - cx;
    const dy = y - cy;
    const innerSign = side < 0 ? 1 : -1;

    sizeDeltas[i * 3] = dx * 0.36;
    sizeDeltas[i * 3 + 1] = dy * 0.48;
    happyDeltas[i * 3 + 1] = -dy * 0.65 + (1 - Math.abs(dx) / 0.019) * 0.006;
    angryDeltas[i * 3 + 1] = -dy * 0.24 - dx * innerSign * 0.24;
    sadDeltas[i * 3 + 1] = -dy * 0.20 + dx * innerSign * 0.24;
    blinkDeltas[i * 3 + 1] = -dy * 0.94;
    spacingDeltas[i * 3] = side * 0.0075;
    heightDeltas[i * 3 + 1] = 0.0085;
  }

  return {
    geom: eye,
    morphTargets: [
      { name: 'eyeSize', positions: sizeDeltas },
      { name: 'eyeHappy', positions: happyDeltas },
      { name: 'eyeAngry', positions: angryDeltas },
      { name: 'eyeSad', positions: sadDeltas },
      { name: 'eyeBlink', positions: blinkDeltas },
      { name: 'eyeSpacing', positions: spacingDeltas },
      { name: 'eyeHeight', positions: heightDeltas },
    ],
  };
}

/**
 * REAL 3D Sculpted Eyelashes + Outer Wing Lash Tufts + Upper Eyelid Crease (`LashesMesh`)
 * Syncs morph targets with BOTH eyes (including independent `leftEyeScale` / `rightEyeScale`!)
 */
function createManhwaEyelashesGeometry(sampleFrontZ) {
  const buildEyeLashes = (side) => {
    const cx = side * 0.032;
    const cy = 0.112;
    const parts = [];

    // 1. Thick curved 3D upper lash arc hugging upper eye margin
    const upperCurvePts = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10; // 0 = inner corner -> 1 = outer corner
      const lx = -side * 0.0185 + side * t * 0.039;
      const arch = Math.sin(t * Math.PI * 0.92) * 0.0088 + t * 0.0036;
      const wx = cx + lx;
      const wy = cy + 0.001 + arch;
      const wz = sampleFrontZ(wx, wy) + 0.0038 + Math.sin(t * Math.PI) * 0.0018;
      upperCurvePts.push(new THREE.Vector3(wx, wy, wz));
    }
    const upperCurve = new THREE.CatmullRomCurve3(upperCurvePts);
    const upperLash = new THREE.TubeGeometry(upperCurve, 14, 0.00145, 6, false);
    parts.push(upperLash);

    // 2. Sculpted 3D outer wing lash tufts sweeping gracefully outward/upward
    for (let w = 0; w < 5; w++) {
      const wt = 0.56 + w * 0.105;
      const basePt = upperCurve.getPointAt(Math.min(1, wt));
      const tuftPts = [
        basePt,
        new THREE.Vector3(
          basePt.x + side * (0.0032 + w * 0.0009),
          basePt.y + 0.0022 + w * 0.0006,
          basePt.z + 0.0016,
        ),
        new THREE.Vector3(
          basePt.x + side * (0.0065 + w * 0.0014),
          basePt.y + 0.0040 + w * 0.0009,
          basePt.z + 0.0008,
        ),
      ];
      const tuftCurve = new THREE.CatmullRomCurve3(tuftPts);
      const tuft = new THREE.TubeGeometry(tuftCurve, 4, 0.00065, 5, false);
      parts.push(tuft);
    }

    // 3. Delicate lower outer lash curve
    const lowerPts = [];
    for (let k = 0; k <= 6; k++) {
      const t = 0.25 + (k / 6) * 0.72;
      const lx = -side * 0.0175 + side * t * 0.036;
      const sag = -Math.sin(t * Math.PI) * 0.0072 + t * 0.0014;
      const wx = cx + lx;
      const wy = cy - 0.0015 + sag;
      const wz = sampleFrontZ(wx, wy) + 0.0034;
      lowerPts.push(new THREE.Vector3(wx, wy, wz));
    }
    const lowerLash = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerPts), 8, 0.00068, 5, false);
    parts.push(lowerLash);

    // 4. Crisp 3D double-eyelid crease arc cleanly above upper lash
    const creasePts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const lx = -side * 0.015 + side * t * 0.033;
      const arch = Math.sin(t * Math.PI) * 0.0052 + t * 0.0030;
      const wx = cx + lx;
      const wy = cy + 0.0112 + arch;
      const wz = sampleFrontZ(wx, wy) + 0.0030;
      creasePts.push(new THREE.Vector3(wx, wy, wz));
    }
    const crease = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(creasePts), 10, 0.00048, 4, false);
    parts.push(crease);

    const sideGeom = mergeBufferGeometries(parts);
    sideGeom.computeVertexNormals();
    return sideGeom;
  };

  // Note: side = 1 is character's LEFT eye (+X in VRM!), side = -1 is character's RIGHT eye (-X)
  const leftLash = buildEyeLashes(1);
  const rightLash = buildEyeLashes(-1);
  const leftCount = leftLash.attributes.position.count;
  const geom = mergeBufferGeometries([leftLash, rightLash]);
  const pos = geom.attributes.position;
  const count = pos.count;

  const eyeSizeD = new Float32Array(count * 3);
  const leftEyeScaleD = new Float32Array(count * 3);
  const rightEyeScaleD = new Float32Array(count * 3);
  const happyD = new Float32Array(count * 3);
  const angryD = new Float32Array(count * 3);
  const sadD = new Float32Array(count * 3);
  const blinkD = new Float32Array(count * 3);
  const blinkLeftD = new Float32Array(count * 3);
  const blinkRightD = new Float32Array(count * 3);
  const spacingD = new Float32Array(count * 3);
  const heightD = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const isLeft = i < leftCount;
    const side = isLeft ? 1 : -1;
    const cx = side * 0.032;
    const cy = 0.112;
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dx = x - cx;
    const dy = y - cy;
    const innerSign = side < 0 ? 1 : -1;

    eyeSizeD[i * 3] = dx * 0.36;
    eyeSizeD[i * 3 + 1] = dy * 0.48;
    if (isLeft) {
      leftEyeScaleD[i * 3] = dx * 0.42;
      leftEyeScaleD[i * 3 + 1] = dy * 0.52;
    } else {
      rightEyeScaleD[i * 3] = dx * 0.42;
      rightEyeScaleD[i * 3 + 1] = dy * 0.52;
    }

    happyD[i * 3 + 1] = -dy * 0.55 + 0.004;
    angryD[i * 3 + 1] = -dy * 0.22 - dx * innerSign * 0.24;
    sadD[i * 3 + 1] = -dy * 0.18 + dx * innerSign * 0.24;

    const blinkMove = -dy * 0.88;
    blinkD[i * 3 + 1] = blinkMove;
    if (isLeft) blinkLeftD[i * 3 + 1] = blinkMove;
    else blinkRightD[i * 3 + 1] = blinkMove;

    spacingD[i * 3] = side * 0.0075;
    heightD[i * 3 + 1] = 0.0085;
  }

  return {
    geom,
    morphTargets: [
      { name: 'eyeSize', positions: eyeSizeD },
      { name: 'leftEyeScale', positions: leftEyeScaleD },
      { name: 'rightEyeScale', positions: rightEyeScaleD },
      { name: 'eyeHappy', positions: happyD },
      { name: 'eyeAngry', positions: angryD },
      { name: 'eyeSad', positions: sadD },
      { name: 'eyeBlink', positions: blinkD },
      { name: 'eyeBlinkLeft', positions: blinkLeftD },
      { name: 'eyeBlinkRight', positions: blinkRightD },
      { name: 'eyeSpacing', positions: spacingD },
      { name: 'eyeHeight', positions: heightD },
    ],
  };
}

/**
 * 3D Tapered Manhwa Eyebrows
 */
function createManhwaBrowsGeometry(sampleFrontZ) {
  const buildBrow = (side) => {
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const lx = -side * 0.017 + side * t * 0.036;
      const arch = Math.sin(t * Math.PI * 0.85) * 0.0038 + t * 0.0030;
      const wx = side * 0.032 + lx;
      const wy = 0.132 + arch;
      const wz = sampleFrontZ(wx, wy) + 0.0036;
      pts.push(new THREE.Vector3(wx, wy, wz));
    }
    const geom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.00175, 6, false);
    // Taper outer tip cleanly
    const p = geom.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const tOut = THREE.MathUtils.clamp((Math.abs(x) - 0.015) / 0.036, 0, 1);
      if (tOut > 0.6) {
        const y = p.getY(i);
        p.setY(i, 0.134 + (y - 0.134) * (1 - (tOut - 0.6) * 1.4));
      }
    }
    geom.computeVertexNormals();
    return geom;
  };

  const geom = mergeBufferGeometries([buildBrow(-1), buildBrow(1)]);
  const pos = geom.attributes.position;

  const happyDeltas = new Float32Array(pos.count * 3);
  const angryDeltas = new Float32Array(pos.count * 3);
  const sadDeltas = new Float32Array(pos.count * 3);
  const surprisedDeltas = new Float32Array(pos.count * 3);
  const heightDeltas = new Float32Array(pos.count * 3);
  const spacingDeltas = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const side = x < 0 ? -1 : 1;
    const cx = side * 0.032;
    const dx = x - cx;
    const innerSign = x < 0 ? 1 : -1;

    happyDeltas[i * 3 + 1] = 0.0065 - Math.abs(dx) * 0.14;
    angryDeltas[i * 3 + 1] = -dx * innerSign * 0.42 - 0.003;
    sadDeltas[i * 3 + 1] = dx * innerSign * 0.38;
    surprisedDeltas[i * 3 + 1] = 0.012;
    heightDeltas[i * 3 + 1] = 0.0085;
    spacingDeltas[i * 3] = side * 0.0075;
  }

  return {
    geom,
    morphTargets: [
      { name: 'browHappy', positions: happyDeltas },
      { name: 'browAngry', positions: angryDeltas },
      { name: 'browSad', positions: sadDeltas },
      { name: 'browSurprised', positions: surprisedDeltas },
      { name: 'eyeHeight', positions: heightDeltas },
      { name: 'eyeSpacing', positions: spacingDeltas },
    ],
  };
}

/**
 * Refined delicate Manhwa Mouth Seam & Open Expressions (`MouthMesh`) + `mouthWidth` morph
 */
function createManhwaMouthGeometry(sampleFrontZ) {
  const geom = new THREE.PlaneGeometry(0.025, 0.0024, 14, 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = Math.abs(x) / 0.0125;
    const taper = Math.max(0.22, 1 - nx * 0.78);
    // Subtle Cupid's bow lip parting line
    const dip = Math.exp(-Math.pow(x / 0.004, 2)) * -0.0005;
    const wy = 0.052 + y * taper + Math.sin(nx * Math.PI) * 0.0007 + dip;
    const wz = sampleFrontZ(x, wy) + 0.0024;
    pos.setXYZ(i, x, wy, wz);
  }
  geom.computeVertexNormals();

  const smileDeltas = new Float32Array(pos.count * 3);
  const openDeltas = new Float32Array(pos.count * 3);
  const frownDeltas = new Float32Array(pos.count * 3);
  const widthDeltas = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dy = y - 0.052;

    smileDeltas[i * 3] = x * 0.22;
    smileDeltas[i * 3 + 1] = Math.pow(Math.abs(x) / 0.0125, 2) * 0.0055;

    openDeltas[i * 3] = -x * 0.14;
    openDeltas[i * 3 + 1] = dy * 3.8 - 0.003;

    frownDeltas[i * 3 + 1] = -Math.pow(Math.abs(x) / 0.0125, 2) * 0.0055;
    widthDeltas[i * 3] = x * 0.38;
  }

  return {
    geom,
    morphTargets: [
      { name: 'mouthSmile', positions: smileDeltas },
      { name: 'mouthOpen', positions: openDeltas },
      { name: 'mouthFrown', positions: frownDeltas },
      { name: 'mouthWidth', positions: widthDeltas },
    ],
  };
}

function buildModelFile({ name, gender, skinColor, eyeColor, outfitColor, accentColor, isVrm }) {
  const binChunks = [];
  let binLength = 0;

  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const materials = [
    {
      name: 'SkinMat',
      pbrMetallicRoughness: {
        baseColorFactor: [...skinColor, 1.0],
        metallicFactor: 0.02,
        roughnessFactor: 0.56,
      },
    },
    {
      name: 'EyeMat',
      alphaMode: 'MASK',
      alphaCutoff: 0.16,
      pbrMetallicRoughness: {
        baseColorFactor: [...eyeColor, 1.0],
        metallicFactor: 0.05,
        roughnessFactor: 0.14,
      },
    },
    {
      name: 'BrowMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.1, 0.09, 0.13, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.62,
      },
    },
    {
      name: 'MouthMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.58, 0.28, 0.30, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.44,
      },
    },
    {
      name: 'LashMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.06, 0.05, 0.08, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.48,
      },
    },
    {
      name: 'OutfitMat',
      pbrMetallicRoughness: {
        baseColorFactor: [...outfitColor, 1.0],
        metallicFactor: 0.08,
        roughnessFactor: 0.5,
      },
    },
    {
      name: 'AccentMat',
      pbrMetallicRoughness: {
        baseColorFactor: [...accentColor, 1.0],
        metallicFactor: 0.82,
        roughnessFactor: 0.24,
      },
    },
    {
      name: 'TrousersMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.12, 0.13, 0.18, 1.0],
        metallicFactor: 0.06,
        roughnessFactor: 0.62,
      },
    },
    {
      name: 'BootsMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.09, 0.09, 0.12, 1.0],
        metallicFactor: 0.18,
        roughnessFactor: 0.42,
      },
    },
  ];

  function appendData(typedArray, target) {
    const bytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (bytes.byteLength % 4)) % 4;
    const padded = new Uint8Array(bytes.byteLength + pad);
    padded.set(bytes);
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: binLength,
      byteLength: bytes.byteLength,
      ...(target ? { target } : {}),
    });
    binChunks.push(padded);
    binLength += padded.byteLength;
    return viewIndex;
  }

  function addAccessor(typedArray, componentType, type, count, target, computeMinMax = false) {
    const bufferView = appendData(typedArray, target);
    const acc = { bufferView, componentType, count, type };
    if (computeMinMax && type === 'VEC3') {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 3; k++) {
          const v = typedArray[i * 3 + k];
          if (v < min[k]) min[k] = v;
          if (v > max[k]) max[k] = v;
        }
      }
      acc.min = min;
      acc.max = max;
    }
    const idx = accessors.length;
    accessors.push(acc);
    return idx;
  }

  function addMesh(meshName, geom, materialIndex, morphTargets = []) {
    const pos = geom.attributes.position.array;
    const norm = geom.attributes.normal.array;
    const uv = geom.attributes.uv ? geom.attributes.uv.array : new Float32Array((pos.length / 3) * 2);
    const col = geom.attributes.color?.array;
    const sIdx = geom.attributes.skinIndex?.array;
    const sWgt = geom.attributes.skinWeight?.array;

    const attributes = {
      POSITION: addAccessor(new Float32Array(pos), 5126, 'VEC3', pos.length / 3, 34962, true),
      NORMAL: addAccessor(new Float32Array(norm), 5126, 'VEC3', norm.length / 3, 34962, false),
      TEXCOORD_0: addAccessor(new Float32Array(uv), 5126, 'VEC2', uv.length / 2, 34962, false),
    };

    if (col) {
      attributes.COLOR_0 = addAccessor(new Float32Array(col), 5126, 'VEC3', col.length / 3, 34962, false);
    }
    if (sIdx && sWgt) {
      attributes.JOINTS_0 = addAccessor(new Uint16Array(sIdx), 5123, 'VEC4', sIdx.length / 4, 34962, false);
      attributes.WEIGHTS_0 = addAccessor(new Float32Array(sWgt), 5126, 'VEC4', sWgt.length / 4, 34962, false);
    }

    let indexAcc;
    if (geom.index) {
      const idxArr = new Uint16Array(geom.index.array);
      indexAcc = addAccessor(idxArr, 5123, 'SCALAR', idxArr.length, 34963, false);
    }

    const targets = morphTargets.map((mt) => ({
      POSITION: addAccessor(mt.positions, 5126, 'VEC3', mt.positions.length / 3, 34962, true),
    }));

    const primitive = {
      attributes,
      material: materialIndex,
      ...(indexAcc !== undefined ? { indices: indexAcc } : {}),
      ...(targets.length > 0 ? { targets } : {}),
    };

    const meshDef = {
      name: meshName,
      primitives: [primitive],
      ...(morphTargets.length > 0
        ? {
            weights: morphTargets.map(() => 0),
            extras: { targetNames: morphTargets.map((m) => m.name) },
          }
        : {}),
    };
    const idx = meshes.length;
    meshes.push(meshDef);
    return idx;
  }

  const dims = {
    shoulderX: gender === 'female' ? 0.140 : 0.168,
    hipX: gender === 'female' ? 0.081 : 0.083,
  };

  // Materials index:
  // 0:SkinMat, 1:EyeMat, 2:BrowMat, 3:MouthMat, 4:LashMat, 5:OutfitMat, 6:AccentMat, 7:TrousersMat, 8:BootsMat
  const bodySkinData = createSeamlessBodySkinGeometry(gender, dims);
  const bodySkinMeshIdx = addMesh('TorsoMesh', bodySkinData.geom, 0, bodySkinData.morphTargets);

  const trousersData = createSeamlessTrousersGeometry(gender, dims);
  const trousersMeshIdx = addMesh('TrousersMesh', trousersData.geom, 7, trousersData.morphTargets);

  const shortsData = createSeamlessShortsGeometry(gender, dims);
  const shortsMeshIdx = addMesh('ShortsMesh', shortsData.geom, 7, shortsData.morphTargets);

  const tallBootsData = createSeamlessBootsGeometry(gender, dims, true);
  const tallBootsMeshIdx = addMesh('TallBootsMesh', tallBootsData.geom, 8, tallBootsData.morphTargets);

  const lowShoesData = createSeamlessBootsGeometry(gender, dims, false);
  const lowShoesMeshIdx = addMesh('LowShoesMesh', lowShoesData.geom, 8, lowShoesData.morphTargets);

  const headData = createManhwaHeadGeometry(gender);
  const headMeshIdx = addMesh('HeadMesh', headData.geom, 0, headData.morphTargets);

  const leftEyeData = createSingleEyeGeometry(headData.sampleFrontZ, 1);
  const leftEyeMeshIdx = addMesh('LeftEyeMesh', leftEyeData.geom, 1, leftEyeData.morphTargets);

  const rightEyeData = createSingleEyeGeometry(headData.sampleFrontZ, -1);
  const rightEyeMeshIdx = addMesh('RightEyeMesh', rightEyeData.geom, 1, rightEyeData.morphTargets);

  const lashesData = createManhwaEyelashesGeometry(headData.sampleFrontZ);
  const lashesMeshIdx = addMesh('LashesMesh', lashesData.geom, 4, lashesData.morphTargets);

  const browsData = createManhwaBrowsGeometry(headData.sampleFrontZ);
  const browsMeshIdx = addMesh('BrowsMesh', browsData.geom, 2, browsData.morphTargets);

  const mouthData = createManhwaMouthGeometry(headData.sampleFrontZ);
  const mouthMeshIdx = addMesh('MouthMesh', mouthData.geom, 3, mouthData.morphTargets);

  const nodes = [];
  const addNode = (nodeDef) => {
    const idx = nodes.length;
    nodes.push(nodeDef);
    return idx;
  };

  const rootIdx = addNode({ name: 'CharacterRoot', children: [] });
  const bodySkinNodeIdx = addNode({ name: 'BodySkinNode', mesh: bodySkinMeshIdx, skin: 0 });
  const trousersNodeIdx = addNode({ name: 'TrousersNode', mesh: trousersMeshIdx, skin: 0 });
  const shortsNodeIdx = addNode({ name: 'ShortsNode', mesh: shortsMeshIdx, skin: 0 });
  const tallBootsNodeIdx = addNode({ name: 'TallBootsNode', mesh: tallBootsMeshIdx, skin: 0 });
  const lowShoesNodeIdx = addNode({ name: 'LowShoesNode', mesh: lowShoesMeshIdx, skin: 0 });

  const hipsIdx = addNode({ name: 'hips', translation: [0, 0.925, 0], children: [] });
  const spineIdx = addNode({ name: 'spine', translation: [0, 0.085, 0], children: [] });
  const chestIdx = addNode({ name: 'chest', translation: [0, 0.21, 0], children: [] });
  const neckIdx = addNode({ name: 'neck', translation: [0, 0.17, 0], children: [] });
  const headIdx = addNode({ name: 'head', translation: [0, 0.065, 0], mesh: headMeshIdx, children: [] });

  const leftEyeNodeIdx = addNode({ name: 'leftEye', mesh: leftEyeMeshIdx });
  const rightEyeNodeIdx = addNode({ name: 'rightEye', mesh: rightEyeMeshIdx });
  const lashesNodeIdx = addNode({ name: 'lashes', mesh: lashesMeshIdx });
  const browsIdx = addNode({ name: 'brows', mesh: browsMeshIdx });
  const mouthIdx = addNode({ name: 'mouth', mesh: mouthMeshIdx });

  const lShoulderIdx = addNode({ name: 'leftShoulder', translation: [dims.shoulderX * 0.5, 0.135, 0], children: [] });
  const lUpperArmIdx = addNode({ name: 'leftUpperArm', translation: [dims.shoulderX * 0.5, 0, 0], children: [] });
  const lLowerArmIdx = addNode({ name: 'leftLowerArm', translation: [0, -0.245, 0], children: [] });
  const lHandIdx = addNode({ name: 'leftHand', translation: [0, -0.235, 0] });

  const rShoulderIdx = addNode({ name: 'rightShoulder', translation: [-dims.shoulderX * 0.5, 0.135, 0], children: [] });
  const rUpperArmIdx = addNode({ name: 'rightUpperArm', translation: [-dims.shoulderX * 0.5, 0, 0], children: [] });
  const rLowerArmIdx = addNode({ name: 'rightLowerArm', translation: [0, -0.245, 0], children: [] });
  const rHandIdx = addNode({ name: 'rightHand', translation: [0, -0.235, 0] });

  const lUpperLegIdx = addNode({ name: 'leftUpperLeg', translation: [dims.hipX, -0.025, 0], children: [] });
  const lLowerLegIdx = addNode({ name: 'leftLowerLeg', translation: [0, -0.42, 0], children: [] });
  const lFootIdx = addNode({ name: 'leftFoot', translation: [0, -0.415, 0] });

  const rUpperLegIdx = addNode({ name: 'rightUpperLeg', translation: [-dims.hipX, -0.025, 0], children: [] });
  const rLowerLegIdx = addNode({ name: 'rightLowerLeg', translation: [0, -0.42, 0], children: [] });
  const rFootIdx = addNode({ name: 'rightFoot', translation: [0, -0.415, 0] });

  nodes[rootIdx].children.push(
    hipsIdx,
    bodySkinNodeIdx,
    trousersNodeIdx,
    shortsNodeIdx,
    tallBootsNodeIdx,
    lowShoesNodeIdx,
  );
  nodes[hipsIdx].children.push(spineIdx, lUpperLegIdx, rUpperLegIdx);
  nodes[spineIdx].children.push(chestIdx);
  nodes[chestIdx].children.push(neckIdx, lShoulderIdx, rShoulderIdx);
  nodes[neckIdx].children.push(headIdx);
  nodes[headIdx].children.push(leftEyeNodeIdx, rightEyeNodeIdx, lashesNodeIdx, browsIdx, mouthIdx);

  nodes[lShoulderIdx].children.push(lUpperArmIdx);
  nodes[lUpperArmIdx].children.push(lLowerArmIdx);
  nodes[lLowerArmIdx].children.push(lHandIdx);

  nodes[rShoulderIdx].children.push(rUpperArmIdx);
  nodes[rUpperArmIdx].children.push(rLowerArmIdx);
  nodes[rLowerArmIdx].children.push(rHandIdx);

  nodes[lUpperLegIdx].children.push(lLowerLegIdx);
  nodes[lLowerLegIdx].children.push(lFootIdx);

  nodes[rUpperLegIdx].children.push(rLowerLegIdx);
  nodes[rLowerLegIdx].children.push(rFootIdx);

  const skinJoints = [
    hipsIdx,
    spineIdx,
    chestIdx,
    neckIdx,
    headIdx,
    lShoulderIdx,
    lUpperArmIdx,
    lLowerArmIdx,
    lHandIdx,
    rShoulderIdx,
    rUpperArmIdx,
    rLowerArmIdx,
    rHandIdx,
    lUpperLegIdx,
    lLowerLegIdx,
    lFootIdx,
    rUpperLegIdx,
    rLowerLegIdx,
    rFootIdx,
  ];

  const sx = dims.shoulderX;
  const hx = dims.hipX;
  const jointWorldPositions = [
    [0, 0.925, 0],
    [0, 1.01, 0],
    [0, 1.22, 0],
    [0, 1.39, 0],
    [0, 1.455, 0],
    [sx * 0.5, 1.355, 0],
    [sx, 1.355, 0],
    [sx, 1.11, 0],
    [sx, 0.875, 0],
    [-sx * 0.5, 1.355, 0],
    [-sx, 1.355, 0],
    [-sx, 1.11, 0],
    [-sx, 0.875, 0],
    [hx, 0.90, 0],
    [hx, 0.48, 0],
    [hx, 0.065, 0],
    [-hx, 0.90, 0],
    [-hx, 0.48, 0],
    [-hx, 0.065, 0],
  ];

  const ibm = new Float32Array(skinJoints.length * 16);
  for (let i = 0; i < skinJoints.length; i++) {
    const [wx, wy, wz] = jointWorldPositions[i];
    const base = i * 16;
    ibm[base + 0] = 1;
    ibm[base + 5] = 1;
    ibm[base + 10] = 1;
    ibm[base + 12] = -wx;
    ibm[base + 13] = -wy;
    ibm[base + 14] = -wz;
    ibm[base + 15] = 1;
  }

  const ibmAccessor = addAccessor(ibm, 5126, 'MAT4', skinJoints.length, undefined, false);

  const gltf = {
    asset: {
      version: '2.0',
      generator: 'KARINS Manhwa Studio Exporter',
    },
    scene: 0,
    scenes: [{ name: 'Scene', nodes: [rootIdx] }],
    nodes,
    skins: [
      {
        name: 'KARINSSkeleton',
        inverseBindMatrices: ibmAccessor,
        joints: skinJoints,
        skeleton: hipsIdx,
      },
    ],
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binLength }],
  };

  if (isVrm) {
    gltf.extensionsUsed = ['VRMC_vrm'];
    gltf.extensions = {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          name,
          version: '1.0',
          authors: ['محمد عاصم'],
          licenseUrl: 'https://vrm.dev/licenses/1.0/',
          avatarPermission: 'everyone',
          commercialUsage: 'personalNonProfit',
          creditNotation: 'unnecessary',
          modification: 'allowModificationRedistribution',
        },
        humanoid: {
          humanBones: {
            hips: { node: hipsIdx },
            spine: { node: spineIdx },
            chest: { node: chestIdx },
            neck: { node: neckIdx },
            head: { node: headIdx },
            leftEye: { node: leftEyeNodeIdx },
            rightEye: { node: rightEyeNodeIdx },
            leftShoulder: { node: lShoulderIdx },
            leftUpperArm: { node: lUpperArmIdx },
            leftLowerArm: { node: lLowerArmIdx },
            leftHand: { node: lHandIdx },
            rightShoulder: { node: rShoulderIdx },
            rightUpperArm: { node: rUpperArmIdx },
            rightLowerArm: { node: rLowerArmIdx },
            rightHand: { node: rHandIdx },
            leftUpperLeg: { node: lUpperLegIdx },
            leftLowerLeg: { node: lLowerLegIdx },
            leftFoot: { node: lFootIdx },
            rightUpperLeg: { node: rUpperLegIdx },
            rightLowerLeg: { node: rLowerLegIdx },
            rightFoot: { node: rFootIdx },
          },
        },
        expressions: {
          preset: {
            happy: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 1, weight: 1.0 },
                { node: rightEyeNodeIdx, index: 1, weight: 1.0 },
                { node: lashesNodeIdx, index: 3, weight: 1.0 },
                { node: browsIdx, index: 0, weight: 1.0 },
                { node: mouthIdx, index: 0, weight: 1.0 },
              ],
            },
            angry: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 2, weight: 1.0 },
                { node: rightEyeNodeIdx, index: 2, weight: 1.0 },
                { node: lashesNodeIdx, index: 4, weight: 1.0 },
                { node: browsIdx, index: 1, weight: 1.0 },
                { node: mouthIdx, index: 2, weight: 0.8 },
              ],
            },
            sad: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 3, weight: 1.0 },
                { node: rightEyeNodeIdx, index: 3, weight: 1.0 },
                { node: lashesNodeIdx, index: 5, weight: 1.0 },
                { node: browsIdx, index: 2, weight: 1.0 },
                { node: mouthIdx, index: 2, weight: 1.0 },
              ],
            },
            surprised: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 0, weight: 0.9 },
                { node: rightEyeNodeIdx, index: 0, weight: 0.9 },
                { node: lashesNodeIdx, index: 0, weight: 0.9 },
                { node: browsIdx, index: 3, weight: 1.0 },
                { node: mouthIdx, index: 1, weight: 0.85 },
              ],
            },
            blink: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 4, weight: 1.0 },
                { node: rightEyeNodeIdx, index: 4, weight: 1.0 },
                { node: lashesNodeIdx, index: 6, weight: 1.0 },
              ],
            },
            blinkLeft: {
              morphTargetBinds: [
                { node: leftEyeNodeIdx, index: 4, weight: 1.0 },
                { node: lashesNodeIdx, index: 7, weight: 1.0 },
              ],
            },
            blinkRight: {
              morphTargetBinds: [
                { node: rightEyeNodeIdx, index: 4, weight: 1.0 },
                { node: lashesNodeIdx, index: 8, weight: 1.0 },
              ],
            },
            aa: {
              morphTargetBinds: [{ node: mouthIdx, index: 1, weight: 1.0 }],
            },
            neutral: {
              morphTargetBinds: [],
            },
          },
        },
      },
    };
  }

  const jsonStr = JSON.stringify(gltf);
  const jsonBytes = new TextEncoder().encode(jsonStr);
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const jsonChunkLen = jsonBytes.byteLength + jsonPad;

  const totalLen = 12 + 8 + jsonChunkLen + 8 + binLength;
  const out = new ArrayBuffer(totalLen);
  const view = new DataView(out);
  const uint8 = new Uint8Array(out);

  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  view.setUint32(12, jsonChunkLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  uint8.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) uint8[20 + jsonBytes.byteLength + i] = 0x20;

  const binHeaderOffset = 20 + jsonChunkLen;
  view.setUint32(binHeaderOffset, binLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true);

  let cursor = binHeaderOffset + 8;
  for (const chunk of binChunks) {
    uint8.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  return Buffer.from(out);
}

const models = [
  {
    filename: 'karins_shinobi.vrm',
    name: 'KARINS Sora (VRM)',
    gender: 'male',
    skinColor: [0.99, 0.9, 0.85],
    eyeColor: [0.78, 0.14, 0.16],
    outfitColor: [0.95, 0.96, 0.98],
    accentColor: [0.84, 0.68, 0.24],
    isVrm: true,
  },
  {
    filename: 'karins_valkyrie.vrm',
    name: 'KARINS Aria (VRM)',
    gender: 'female',
    skinColor: [0.99, 0.91, 0.87],
    eyeColor: [0.85, 0.62, 0.2],
    outfitColor: [0.95, 0.96, 0.98],
    accentColor: [0.84, 0.68, 0.24],
    isVrm: true,
  },
  {
    filename: 'karins_ronin.glb',
    name: 'KARINS Kain (GLB)',
    gender: 'male',
    skinColor: [0.92, 0.78, 0.68],
    eyeColor: [0.46, 0.24, 0.82],
    outfitColor: [0.16, 0.16, 0.22],
    accentColor: [0.88, 0.72, 0.28],
    isVrm: false,
  },
];

for (const cfg of models) {
  const buf = buildModelFile(cfg);
  const filePath = path.join(outDir, cfg.filename);
  fs.writeFileSync(filePath, buf);
  console.log(`Generated ${cfg.filename} (${(buf.byteLength / 1024).toFixed(1)} KB)`);
}
