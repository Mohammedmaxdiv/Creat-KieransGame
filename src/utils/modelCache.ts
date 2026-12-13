import { OnlineModelOption, CachedModelMeta } from '../types/character';
import { downloadAndSaveModelFile } from './fileDownloader';

function buildInternetBasePreview(label: string, accent: string, isWireStyle = false): string {
  const strokeAttr = isWireStyle ? `stroke="#94a3b8" stroke-width="1.2"` : `stroke="rgba(255,255,255,0.22)" stroke-width="1"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
    <defs>
      <radialGradient id="bg" cx="50%" cy="42%" r="60%">
        <stop offset="0%" stop-color="#272c3a"/>
        <stop offset="100%" stop-color="#0b0d14"/>
      </radialGradient>
      <linearGradient id="fig" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f1f5f9"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
    </defs>
    <rect width="320" height="320" rx="24" fill="url(#bg)"/>
    <ellipse cx="160" cy="285" rx="68" ry="12" fill="rgba(0,0,0,0.4)" stroke="${accent}" stroke-opacity="0.35"/>
    <circle cx="160" cy="64" r="24" fill="url(#fig)" ${strokeAttr}/>
    <rect x="152" y="86" width="16" height="14" rx="5" fill="url(#fig)" ${strokeAttr}/>
    <path d="M126 102 Q160 94 194 102 L226 178 L210 184 L188 130 L182 192 L138 192 L132 130 L110 184 L94 178 Z" fill="url(#fig)" ${strokeAttr}/>
    <path d="M140 192 L156 192 L154 280 L138 280 Z" fill="url(#fig)" ${strokeAttr}/>
    <path d="M164 192 L180 192 L182 280 L166 280 Z" fill="url(#fig)" ${strokeAttr}/>
    <rect x="20" y="256" width="280" height="44" rx="12" fill="rgba(9,9,14,0.82)" stroke="${accent}" stroke-width="1.5"/>
    <text x="160" y="283" font-size="13" font-weight="bold" fill="#f3d778" text-anchor="middle" font-family="sans-serif">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BLANK_WHITE_MODEL_ID = 'internet_base_body_cc0';

export const ONLINE_MODELS: OnlineModelOption[] = [
  {
    id: 'internet_base_body_cc0',
    name: 'مجسم بشري تشريحي من الإنترنت (MakeHuman CC0)',
    subtitle: 'نموذج بشري قياسي مفتوح المصدر من GitHub (بوضع A-Pose وأصابع كاملة و92 ميزة تشكيلية)',
    url: 'https://raw.githubusercontent.com/kblood/CharacterCreator/master/output/base_body.glb',
    previewUrl: buildInternetBasePreview('MakeHuman Base Body · GitHub', '#d4af37', true),
    format: 'GLB',
    sizeLabel: '6.9 MB',
    defaultGender: 'male',
  },
  {
    id: 'internet_male_base_cc0',
    name: 'مجسم بشري نقي خفيف الوزن (Male Base Mesh CC0)',
    subtitle: 'مجسم بشري أبيض بدون ملامح أو خامات من GitHub مع هيكل مفاصل وأصابع كاملة',
    url: 'https://raw.githubusercontent.com/BoQsc/Godot-3D-Male-Base-Mesh/main/Original/male_base_mesh.glb',
    previewUrl: buildInternetBasePreview('CC0 Male Base Mesh · GitHub', '#38bdf8', true),
    format: 'GLB',
    sizeLabel: '92 KB',
    defaultGender: 'male',
  },
  {
    id: 'internet_xbot_threejs',
    name: 'مجسم مفاصل قياسي من الإنترنت (Three.js Xbot)',
    subtitle: 'مجسم بشري مفصلي قياسي من مستودع Three.js الرسمي جاهز للحركة والملابس',
    url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Xbot.glb',
    previewUrl: buildInternetBasePreview('Three.js Xbot Rig · GitHub', '#a78bfa', false),
    format: 'GLB',
    sizeLabel: '2.4 MB',
    defaultGender: 'male',
  },
];

export function isInternetBaseModelId(id: string | null | undefined): boolean {
  if (!id) return false;
  return ONLINE_MODELS.some((m) => m.id === id);
}

const DB_NAME = 'karins_downloaded_models_db';
const DB_VERSION = 1;
const STORE_NAME = 'models';

interface StoredModelRecord extends CachedModelMeta {
  buffer: ArrayBuffer;
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('التخزين المحلي غير مدعوم في هذا المتصفح'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('تعذر فتح قاعدة بيانات النماذج'));
  });
}

export async function getAllCachedModelMeta(): Promise<Record<string, CachedModelMeta>> {
  try {
    const db = await openModelDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result: Record<string, CachedModelMeta> = {};
        const items = (req.result || []) as StoredModelRecord[];
        for (const item of items) {
          if (item.id.startsWith('online_') || item.id === 'blank_white_mannequin') {
            continue;
          }
          result[item.id] = {
            id: item.id,
            name: item.name,
            url: item.url,
            format: item.format,
            sizeBytes: item.sizeBytes,
            downloadedAt: item.downloadedAt,
          };
        }
        resolve(result);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return {};
  }
}

export async function getCachedModelRecord(id: string): Promise<StoredModelRecord | null> {
  try {
    const db = await openModelDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredModelRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getCachedModelBuffer(id: string): Promise<ArrayBuffer | null> {
  const record = await getCachedModelRecord(id);
  return record ? record.buffer : null;
}

export async function putCachedModel(record: StoredModelRecord): Promise<void> {
  const db = await openModelDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('تعذر حفظ النموذج على الجهاز'));
  });
}

export async function deleteCachedModel(id: string): Promise<void> {
  const db = await openModelDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function isValidGlbOrVrmBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 20) return false;
  const magic = new DataView(buffer).getUint32(0, true);
  if (magic === 0x46546c67) return true;
  const firstByte = new Uint8Array(buffer, 0, 1)[0];
  return firstByte === 0x7b;
}

/**
 * Downloads a 3D model from an internet URL, verifies its binary header,
 * caches it permanently in IndexedDB, and optionally saves it to phone storage.
 */
export async function downloadAndCacheModel(
  opts: {
    id: string;
    name: string;
    url: string;
    format?: 'VRM' | 'GLB';
    saveToDeviceStorage?: boolean;
  },
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
): Promise<CachedModelMeta> {
  const shouldSaveToDevice = opts.saveToDeviceStorage !== false;
  const existing = await getCachedModelRecord(opts.id);
  if (existing && existing.buffer?.byteLength > 20) {
    onProgress?.(100, existing.sizeBytes, existing.sizeBytes);
    if (shouldSaveToDevice) {
      const ext = (existing.format || 'GLB').toLowerCase();
      downloadAndSaveModelFile(existing.buffer, `${opts.name}.${ext}`).catch((err) => {
        console.warn('[ModelDownload] Device storage save warning:', err);
      });
    }
    return {
      id: existing.id,
      name: existing.name,
      url: existing.url,
      format: existing.format,
      sizeBytes: existing.sizeBytes,
      downloadedAt: existing.downloadedAt,
    };
  }

  let parsedUrl: URL;
  try {
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    parsedUrl = new URL(opts.url.trim(), baseOrigin);
  } catch {
    throw new Error('رابط النموذج غير صالح');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('يجب أن يبدأ الرابط بـ https://');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  let buffer: ArrayBuffer;
  let parsedFormatUrl = parsedUrl;
  try {
    const response = await fetch(parsedUrl.toString(), { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`فشل تنزيل النموذج (${response.status})`);
    }
    parsedFormatUrl = new URL(response.url || parsedUrl.toString(), parsedUrl);

    const totalBytes = Number(response.headers.get('content-length') || 0);

    if (response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          const pct = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 50;
          onProgress?.(pct, loaded, totalBytes);
        }
      }

      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      buffer = merged.buffer;
    } else {
      buffer = await response.arrayBuffer();
    }
  } finally {
    clearTimeout(timeoutId);
  }

  if (!isValidGlbOrVrmBuffer(buffer)) {
    throw new Error('الملف الذي تم تنزيله ليس نموذج VRM أو GLB صالح');
  }

  const inferredFormat: 'VRM' | 'GLB' =
    opts.format || (parsedFormatUrl.pathname.toLowerCase().endsWith('.vrm') ? 'VRM' : 'GLB');

  const record: StoredModelRecord = {
    id: opts.id,
    name: opts.name,
    url: opts.url,
    format: inferredFormat,
    sizeBytes: buffer.byteLength,
    downloadedAt: new Date().toISOString(),
    buffer,
  };

  await putCachedModel(record);
  onProgress?.(100, buffer.byteLength, buffer.byteLength);

  if (shouldSaveToDevice) {
    const ext = (inferredFormat || 'GLB').toLowerCase();
    const safeFile =
      opts.id === BLANK_WHITE_MODEL_ID ? `KARINS_Internet_Base_Body.${ext}` : `${opts.name}.${ext}`;
    downloadAndSaveModelFile(buffer, safeFile).catch((err) => {
      console.warn('[ModelDownload] Device storage save warning:', err);
    });
  }

  return {
    id: record.id,
    name: record.name,
    url: record.url,
    format: record.format,
    sizeBytes: record.sizeBytes,
    downloadedAt: record.downloadedAt,
  };
}
