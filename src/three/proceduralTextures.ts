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

  // Subtle upper eyelid cast shadow across sclera & top of iris
  const scleraShadow = ctx.createLinearGradient(0, size * 0.12, 0, size * 0.46);
  scleraShadow.addColorStop(0, 'rgba(30, 41, 59, 0.52)');
  scleraShadow.addColorStop(0.6, 'rgba(51, 65, 85, 0.16)');
  scleraShadow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, size, size * 0.50);

  const rx = size * 0.235;
  const ry = size * 0.305;
  const baseCol = new THREE.Color(eyeColorHex);
  const darker = baseCol.clone().multiplyScalar(0.22).getStyle();
  const deep = baseCol.clone().multiplyScalar(0.48).getStyle();
  const mid = baseCol.clone().getStyle();
  const brighter = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.54).getStyle();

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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rx * 0.34, cy + Math.sin(a) * ry * 0.34);
    ctx.lineTo(cx + Math.cos(a) * rx * 0.90, cy + Math.sin(a) * ry * 0.90);
    ctx.stroke();
  }

  // Deep jewel pupil + soft halo ring
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.03, rx * 0.45, ry * 0.47, 0, 0, Math.PI * 2);
  ctx.fillStyle = darker;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.03, rx * 0.34, ry * 0.36, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#07060c';
  ctx.fill();

  // Luminous crescent reflection at lower iris
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.49, rx * 0.58, ry * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fill();

  ctx.restore();

  // Crisp limbal outer rim
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 15;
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

  // Soft waterline eyeliner contour (real 3D thickness comes from LashesMesh!)
  ctx.beginPath();
  ctx.moveTo(size * 0.04, size * 0.57);
  ctx.bezierCurveTo(size * 0.22, size * 0.13, size * 0.72, size * 0.09, size * 0.96, size * 0.42);
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#120f18';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(size * 0.22, size * 0.84);
  ctx.quadraticCurveTo(size * 0.62, size * 0.89, size * 0.93, size * 0.50);
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(28, 22, 34, 0.62)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates both a rich silky hair-strand albedo texture (with distinct illuminated highlights
 * so even jet-black hair shows individual strands instead of a flat black blob) AND a matching
 * strand bump map for crisp 3D hair light response!
 */
export function createHairStrandTextures(
  hairColorHex: string,
  sheenIntensity = 0.65,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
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

  // Keep dark hair genuinely dark & saturated, never washed out to metallic silver
  const rootColor = base.clone().multiplyScalar(0.68).getStyle();
  const midColor = base.clone().getStyle();
  const tipColor =
    lum < 0.08
      ? base.clone().lerp(new THREE.Color('#2d3145'), 0.25).getStyle()
      : base.clone().lerp(new THREE.Color('#ffffff'), 0.14).getStyle();

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, rootColor);
  vGrad.addColorStop(0.24, midColor);
  vGrad.addColorStop(0.76, midColor);
  vGrad.addColorStop(1, tipColor);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Fine pigmented vertical hair fibers (no overpowering white overlay on dark colors)
  const fiberLightAlpha = lum < 0.08 ? 0.07 : 0.12;
  const fiberDarkAlpha = lum < 0.08 ? 0.36 : 0.24;
  for (let i = 0; i < 320; i++) {
    const x = (i / 320) * w;
    const wave = Math.sin(i * 0.57) * 0.5 + 0.5;
    const strandW = 0.9 + (i % 3) * 0.55;
    if (i % 4 === 0) {
      ctx.fillStyle = `rgba(255,255,255,${(fiberLightAlpha * (0.6 + wave * 0.5)).toFixed(3)})`;
      bCtx.fillStyle = 'rgba(230,230,230,0.72)';
    } else if (i % 2 === 0) {
      ctx.fillStyle = `rgba(0,0,0,${fiberDarkAlpha.toFixed(3)})`;
      bCtx.fillStyle = 'rgba(35,35,35,0.72)';
    } else {
      ctx.fillStyle = `rgba(255,255,255,${(fiberLightAlpha * 0.45).toFixed(3)})`;
      bCtx.fillStyle = 'rgba(165,165,165,0.48)';
    }
    ctx.fillRect(x, 0, strandW, h);
    bCtx.fillRect(x, 0, strandW, h);
  }

  // Subtle color-harmonized anisotropic highlight band along mid-strand (never silver helmet glare)
  const highlightTint =
    lum < 0.08
      ? base.clone().lerp(new THREE.Color('#64748b'), 0.42)
      : base.clone().lerp(new THREE.Color('#ffffff'), 0.55);
  const hr = Math.round(highlightTint.r * 255);
  const hg = Math.round(highlightTint.g * 255);
  const hb = Math.round(highlightTint.b * 255);

  const sheenAlpha = Math.max(0, Math.min(0.24, sheenIntensity * (lum < 0.08 ? 0.16 : 0.22)));
  const ring1 = ctx.createLinearGradient(0, h * 0.28, 0, h * 0.40);
  ring1.addColorStop(0, `rgba(${hr},${hg},${hb},0)`);
  ring1.addColorStop(0.5, `rgba(${hr},${hg},${hb},${sheenAlpha.toFixed(3)})`);
  ring1.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
  ctx.fillStyle = ring1;
  ctx.fillRect(0, h * 0.28, w, h * 0.12);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

let sharedFabricWrinklesTex: THREE.CanvasTexture | null = null;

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

  // Neutral grey baseline (flat surface)
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // 1. Diagonal soft tension folds and creases
  ctx.lineWidth = 14;
  for (let y = 30; y < size; y += 75) {
    const waveY = Math.sin(y * 0.05) * 18;
    const grad = ctx.createLinearGradient(0, y - 18, 0, y + 18);
    grad.addColorStop(0, '#808080');
    grad.addColorStop(0.35, '#b0b0b0'); // Highlight ridge
    grad.addColorStop(0.5, '#d0d0d0');  // Crest of fold
    grad.addColorStop(0.7, '#505050');  // Valley shadow
    grad.addColorStop(1, '#808080');
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, y + waveY);
    ctx.bezierCurveTo(size * 0.35, y + waveY + 22, size * 0.7, y + waveY - 16, size, y + waveY + 12);
    ctx.stroke();
  }

  // 2. Transverse micro-creases (stress wrinkles)
  ctx.lineWidth = 6;
  for (let x = 40; x < size; x += 65) {
    const gradX = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    gradX.addColorStop(0, '#808080');
    gradX.addColorStop(0.45, '#9e9e9e');
    gradX.addColorStop(0.55, '#626262');
    gradX.addColorStop(1, '#808080');
    ctx.strokeStyle = gradX;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 12, size * 0.4, x - 10, size * 0.75, x + 6, size);
    ctx.stroke();
  }

  // 3. Subtle textile weave cross-hatch
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let i = 0; i < size; i += 4) {
    ctx.fillRect(i, 0, 1.5, size);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.035)';
  for (let j = 0; j < size; j += 4) {
    ctx.fillRect(0, j, size, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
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
