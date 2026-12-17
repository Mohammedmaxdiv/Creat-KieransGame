import * as THREE from 'three';

/**
 * Generates an ultra-crisp 1024px Korean Manhwa anime eye texture with delicate sclera shading,
 * multi-tone jewel iris gradient, limbal depth ring, and specular catchlights
 * (paired with real 3D Eyelashes mesh for dimensional eyelids & lash tufts).
 */
export function createAnimeEyeTexture(eyeColorHex: string): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.54;

  const traceEyeShape = () => {
    ctx.beginPath();
    ctx.moveTo(size * 0.04, size * 0.57);
    ctx.bezierCurveTo(size * 0.22, size * 0.13, size * 0.72, size * 0.09, size * 0.96, size * 0.42);
    ctx.bezierCurveTo(size * 0.84, size * 0.84, size * 0.28, size * 0.89, size * 0.04, size * 0.57);
    ctx.closePath();
  };

  ctx.save();
  traceEyeShape();
  ctx.clip();

  // Soft natural sclera off-white
  const scleraGrad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.52);
  scleraGrad.addColorStop(0, '#ffffff');
  scleraGrad.addColorStop(0.75, '#f6f7fb');
  scleraGrad.addColorStop(1, '#dce2ed');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Crisp upper eyelid cast shadow across sclera & top of iris
  const scleraShadow = ctx.createLinearGradient(0, size * 0.12, 0, size * 0.46);
  scleraShadow.addColorStop(0, 'rgba(20, 28, 46, 0.58)');
  scleraShadow.addColorStop(0.6, 'rgba(51, 65, 85, 0.18)');
  scleraShadow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, size, size * 0.5);

  const rx = size * 0.235;
  const ry = size * 0.305;
  const baseCol = new THREE.Color(eyeColorHex);
  const darker = baseCol.clone().multiplyScalar(0.2).getStyle();
  const deep = baseCol.clone().multiplyScalar(0.46).getStyle();
  const mid = baseCol.clone().getStyle();
  const brighter = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.58).getStyle();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  irisGrad.addColorStop(0, darker);
  irisGrad.addColorStop(0.28, deep);
  irisGrad.addColorStop(0.54, mid);
  irisGrad.addColorStop(0.84, brighter);
  irisGrad.addColorStop(1, mid);
  ctx.fillStyle = irisGrad;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  // Fine radial iris striations
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rx * 0.34, cy + Math.sin(a) * ry * 0.34);
    ctx.lineTo(cx + Math.cos(a) * rx * 0.9, cy + Math.sin(a) * ry * 0.9);
    ctx.stroke();
  }

  // Deep jewel pupil + soft halo ring
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.03, rx * 0.45, ry * 0.47, 0, 0, Math.PI * 2);
  ctx.fillStyle = darker;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.03, rx * 0.33, ry * 0.35, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#07060c';
  ctx.fill();

  // Luminous crescent reflection at lower iris
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.5, rx * 0.58, ry * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.fill();

  ctx.restore();

  // Crisp limbal outer rim
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 16;
  ctx.strokeStyle = darker;
  ctx.stroke();

  // Dual anime jewel catchlights
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.44, cy - ry * 0.38, rx * 0.26, ry * 0.22, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + rx * 0.38, cy + ry * 0.34, rx * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();

  ctx.restore();

  // Sharp waterline eyeliner contour
  ctx.beginPath();
  ctx.moveTo(size * 0.04, size * 0.57);
  ctx.bezierCurveTo(size * 0.22, size * 0.13, size * 0.72, size * 0.09, size * 0.96, size * 0.42);
  ctx.lineWidth = 20;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#120f18';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(size * 0.22, size * 0.84);
  ctx.quadraticCurveTo(size * 0.62, size * 0.89, size * 0.93, size * 0.5);
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(28, 22, 34, 0.65)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const hairTextureCache = new Map<
  string,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
>();

/**
 * Generates & caches rich silky hair-strand albedo + bump maps for sculpted anime hair locks.
 * Cached textures are marked `userData.isSharedCached = true` so part rebuilds never dispose GPU textures.
 */
export function getCachedHairStrandTextures(
  hairColorHex: string,
  sheenIntensity = 0.65,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const sheenBucket = Math.round(THREE.MathUtils.clamp(sheenIntensity, 0, 1) * 10);
  const key = `${hairColorHex.toLowerCase()}:${sheenBucket}`;
  const existing = hairTextureCache.get(key);
  if (existing) {
    // Refresh insertion order for bounded LRU cache
    hairTextureCache.delete(key);
    hairTextureCache.set(key, existing);
    return existing;
  }

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const base = new THREE.Color(hairColorHex);
  const lum = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b;

  const rootColor = base.clone().multiplyScalar(0.64).getStyle();
  const midColor = base.clone().getStyle();
  const tipColor =
    lum < 0.08
      ? base.clone().lerp(new THREE.Color('#2d3145'), 0.24).getStyle()
      : base.clone().lerp(new THREE.Color('#ffffff'), 0.16).getStyle();

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, rootColor);
  vGrad.addColorStop(0.22, midColor);
  vGrad.addColorStop(0.78, midColor);
  vGrad.addColorStop(1, tipColor);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Fine high-definition vertical hair fiber striations matching Blender ribbon UVs
  const fiberLightAlpha = lum < 0.08 ? 0.09 : 0.16;
  const fiberDarkAlpha = lum < 0.08 ? 0.42 : 0.28;
  for (let i = 0; i < 384; i++) {
    const x = (i / 384) * w;
    const wave = Math.sin(i * 0.57) * 0.5 + 0.5;
    const strandW = 0.85 + (i % 3) * 0.45;
    if (i % 5 === 0) {
      ctx.fillStyle = `rgba(255,255,255,${(fiberLightAlpha * (0.65 + wave * 0.55)).toFixed(3)})`;
      bCtx.fillStyle = 'rgba(238,238,238,0.78)';
    } else if (i % 2 === 0) {
      ctx.fillStyle = `rgba(0,0,0,${fiberDarkAlpha.toFixed(3)})`;
      bCtx.fillStyle = 'rgba(28,28,28,0.76)';
    } else {
      ctx.fillStyle = `rgba(255,255,255,${(fiberLightAlpha * 0.45).toFixed(3)})`;
      bCtx.fillStyle = 'rgba(170,170,170,0.52)';
    }
    ctx.fillRect(x, 0, strandW, h);
    bCtx.fillRect(x, 0, strandW, h);
  }

  // Dual subtle anime silk highlight band along sculpted strand length
  const highlightTint =
    lum < 0.08
      ? base.clone().lerp(new THREE.Color('#64748b'), 0.42)
      : base.clone().lerp(new THREE.Color('#ffffff'), 0.62);
  const hr = Math.round(highlightTint.r * 255);
  const hg = Math.round(highlightTint.g * 255);
  const hb = Math.round(highlightTint.b * 255);

  const sheenAlpha = Math.max(0, Math.min(0.28, (sheenBucket / 10) * (lum < 0.08 ? 0.18 : 0.25)));
  const ring1 = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.42);
  ring1.addColorStop(0, `rgba(${hr},${hg},${hb},0)`);
  ring1.addColorStop(0.5, `rgba(${hr},${hg},${hb},${sheenAlpha.toFixed(3)})`);
  ring1.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
  ctx.fillStyle = ring1;
  ctx.fillRect(0, h * 0.25, w, h * 0.17);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;
  map.userData.isSharedCached = true;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.userData.isSharedCached = true;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  hairTextureCache.set(key, pair);

  if (hairTextureCache.size > 24) {
    const oldestKey = hairTextureCache.keys().next().value;
    if (oldestKey) {
      const oldest = hairTextureCache.get(oldestKey);
      hairTextureCache.delete(oldestKey);
      if (oldest) {
        oldest.map.userData.isSharedCached = false;
        oldest.bumpMap.userData.isSharedCached = false;
        oldest.map.dispose();
        oldest.bumpMap.dispose();
      }
    }
  }

  return pair;
}

export function createHairStrandTextures(
  hairColorHex: string,
  sheenIntensity = 0.65,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  return getCachedHairStrandTextures(hairColorHex, sheenIntensity);
}

let sharedFabricWrinklesTex: THREE.CanvasTexture | null = null;
let sharedFabricNormalTex: THREE.DataTexture | null = null;
let sharedBrushedMetalRoughTex: THREE.CanvasTexture | null = null;
let sharedLeatherMaps: { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null =
  null;
let sharedFurBumpTex: THREE.CanvasTexture | null = null;

/**
 * Generates an ultra-fine procedural cloth wrinkle and tension crease bump map
 * for dynamic textile folds across jackets, shirts, pants, skirts, and cloaks.
 */
export function createFabricWrinklesBumpMap(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Diagonal soft tension folds and creases
  ctx.lineWidth = 14;
  for (let y = 30; y < size; y += 75) {
    const waveY = Math.sin(y * 0.05) * 18;
    const grad = ctx.createLinearGradient(0, y - 18, 0, y + 18);
    grad.addColorStop(0, '#808080');
    grad.addColorStop(0.35, '#b4b4b4');
    grad.addColorStop(0.5, '#d4d4d4');
    grad.addColorStop(0.7, '#4c4c4c');
    grad.addColorStop(1, '#808080');
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, y + waveY);
    ctx.bezierCurveTo(
      size * 0.35,
      y + waveY + 22,
      size * 0.7,
      y + waveY - 16,
      size,
      y + waveY + 12,
    );
    ctx.stroke();
  }

  // Transverse micro-creases
  ctx.lineWidth = 6;
  for (let x = 40; x < size; x += 65) {
    const gradX = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    gradX.addColorStop(0, '#808080');
    gradX.addColorStop(0.45, '#a2a2a2');
    gradX.addColorStop(0.55, '#5e5e5e');
    gradX.addColorStop(1, '#808080');
    ctx.strokeStyle = gradX;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 12, size * 0.4, x - 10, size * 0.75, x + 6, size);
    ctx.stroke();
  }

  // Crisp woven linen cross-hatch
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let i = 0; i < size; i += 4) {
    ctx.fillRect(i, 0, 1.5, size);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let j = 0; j < size; j += 4) {
    ctx.fillRect(0, j, size, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.isSharedCached = true;
  tex.needsUpdate = true;
  return tex;
}

export function getSharedFabricWrinklesBumpMap(): THREE.CanvasTexture {
  if (!sharedFabricWrinklesTex && typeof document !== 'undefined') {
    sharedFabricWrinklesTex = createFabricWrinklesBumpMap();
  }
  return sharedFabricWrinklesTex!;
}

/**
 * Tangent-space micro-weave normal map for tailored garments (`MeshPhysicalMaterial` + `sheen`).
 */
export function getSharedFabricNormalMap(): THREE.DataTexture {
  if (!sharedFabricNormalTex && typeof document !== 'undefined') {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const wx = Math.sin((x / 4) * Math.PI * 2);
        const wy = Math.cos((y / 4) * Math.PI * 2);
        const nx = wx * 0.14;
        const ny = wy * 0.14;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = 248;
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.anisotropy = 4;
    tex.userData.isSharedCached = true;
    tex.needsUpdate = true;
    sharedFabricNormalTex = tex;
  }
  return sharedFabricNormalTex!;
}

/**
 * Directional brushed steel/gold roughness map for armored cuirasses, pauldrons, buckles & stars.
 */
export function getSharedBrushedMetalRoughnessMap(): THREE.CanvasTexture {
  if (!sharedBrushedMetalRoughTex && typeof document !== 'undefined') {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const shade = 65 + Math.round(Math.sin(y * 0.73) * 22 + Math.cos(y * 1.91) * 14);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1.4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    tex.userData.isSharedCached = true;
    tex.needsUpdate = true;
    sharedBrushedMetalRoughTex = tex;
  }
  return sharedBrushedMetalRoughTex!;
}

/**
 * Micro-pebbled leather bump + roughness maps for belts, harnesses, cyber jackets & combat boots.
 */
export function getSharedLeatherMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (!sharedLeatherMaps && typeof document !== 'undefined') {
    const size = 256;
    const bumpC = document.createElement('canvas');
    bumpC.width = size;
    bumpC.height = size;
    const bCtx = bumpC.getContext('2d')!;

    const roughC = document.createElement('canvas');
    roughC.width = size;
    roughC.height = size;
    const rCtx = roughC.getContext('2d')!;

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#787878';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const px = ((i * 97) % 251) + 2;
      const py = ((i * 151) % 251) + 2;
      const r = 1.5 + (i % 4) * 0.9;
      bCtx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.45)' : 'rgba(72,72,72,0.45)';
      bCtx.beginPath();
      bCtx.arc(px, py, r, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = i % 2 === 0 ? 'rgba(105,105,105,0.42)' : 'rgba(148,148,148,0.42)';
      rCtx.beginPath();
      rCtx.arc(px, py, r, 0, Math.PI * 2);
      rCtx.fill();
    }

    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(3, 3);
    bumpMap.anisotropy = 4;
    bumpMap.userData.isSharedCached = true;
    bumpMap.needsUpdate = true;

    const roughnessMap = new THREE.CanvasTexture(roughC);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(3, 3);
    roughnessMap.anisotropy = 4;
    roughnessMap.userData.isSharedCached = true;
    roughnessMap.needsUpdate = true;

    sharedLeatherMaps = { bumpMap, roughnessMap };
  }
  return sharedLeatherMaps!;
}

/**
 * Directional layered fur grain bump map for Knight shoulder fur mantle & collars.
 */
export function getSharedFurBumpMap(): THREE.CanvasTexture {
  if (!sharedFurBumpTex && typeof document !== 'undefined') {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 320; i++) {
      const x = ((i * 73) % (size - 8)) + 4;
      const y = ((i * 119) % (size - 24)) + 4;
      const len = 18 + (i % 14);
      const grad = ctx.createLinearGradient(x, y, x + 3, y + len);
      grad.addColorStop(0, '#505050');
      grad.addColorStop(0.45, '#d6d6d6');
      grad.addColorStop(1, '#383838');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 3) - 1) * 3, y + len);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    tex.userData.isSharedCached = true;
    tex.needsUpdate = true;
    sharedFurBumpTex = tex;
  }
  return sharedFurBumpTex!;
}

/**
 * Generates an obsidian & brushed gold rune pedestal disc texture for the studio floor.
 */
export function createPedestalTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const bg = ctx.createRadialGradient(c, c, 20, c, c, c);
  bg.addColorStop(0, '#191628');
  bg.addColorStop(0.65, '#100f18');
  bg.addColorStop(1, '#09090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(c, c, c - 14, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.75)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, c - 36, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, c * 0.56, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.3)';
  ctx.stroke();

  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 36; i++) {
    ctx.rotate((Math.PI * 2) / 36);
    ctx.beginPath();
    ctx.moveTo(0, -(c - 18));
    ctx.lineTo(0, -(c - (i % 3 === 0 ? 32 : 24)));
    ctx.lineWidth = i % 3 === 0 ? 2 : 1;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(212, 175, 55, 0.75)' : 'rgba(255, 255, 255, 0.2)';
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
