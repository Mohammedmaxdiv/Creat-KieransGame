import { OnlineModelOption, CachedModelMeta } from '../types/character';
import previewVrm1 from '../assets/images/model_preview_vrm1_1797070708571.jpg';
import previewSeedSan from '../assets/images/model_preview_seedsan_1797070706951.jpg';
import previewAlicia from '../assets/images/model_preview_alicia_1797070709225.jpg';

export const ONLINE_MODELS: OnlineModelOption[] = [
  {
    id: 'online_vrm1_anime',
    name: 'نموذج أنمي احترافي (VRM 1.0)',
    subtitle: 'شخصية أنمي عالية التفاصيل بحركة فيزيائية للشعر والملابس',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: previewVrm1,
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_seed_san',
    name: 'سيد-سان (VRM الرسمي)',
    subtitle: 'مجسم أنمي قياسي كامل مع تعبيرات وجه وحركة مفاصل كاملة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: previewSeedSan,
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_alicia_solid',
    name: 'أليسيا سوليد (أنمي كلاسيك)',
    subtitle: 'نموذج أنمي ثلاثي الأبعاد محبوب وخفيف مع فيزياء شعر مرنة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: previewAlicia,
    format: 'VRM',
    sizeLabel: '7.5 MB',
    defaultGender: 'female',
  },
];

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
  // Binary glTF / VRM magic header "glTF" (0x46546c67)
  if (magic === 0x46546c67) return true;
  // Also allow plain .gltf JSON if starts with '{'
  const firstByte = new Uint8Array(buffer, 0, 1)[0];
  return firstByte === 0x7b;
}

/**
 * Downloads a .vrm / .glb model from the internet ONCE, verifies it is a valid 3D model,
 * saves it permanently into IndexedDB, and never downloads it again once cached.
 */
export async function downloadAndCacheModel(
  opts: {
    id: string;
    name: string;
    url: string;
    format?: 'VRM' | 'GLB';
  },
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
): Promise<CachedModelMeta> {
  // 1. Check permanent IndexedDB cache first -> 0 network requests if already downloaded
  const existing = await getCachedModelRecord(opts.id);
  if (existing && existing.buffer?.byteLength > 20) {
    onProgress?.(100, existing.sizeBytes, existing.sizeBytes);
    return {
      id: existing.id,
      name: existing.name,
      url: existing.url,
      format: existing.format,
      sizeBytes: existing.sizeBytes,
      downloadedAt: existing.downloadedAt,
    };
  }

  // 2. Validate HTTPS URL
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(opts.url.trim());
  } catch {
    throw new Error('رابط النموذج غير صالح');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('يجب أن يبدأ الرابط بـ https://');
  }

  // 3. Download once with streaming progress
  const response = await fetch(parsedUrl.toString(), { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`فشل تنزيل النموذج (${response.status})`);
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  let buffer: ArrayBuffer;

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

  if (!isValidGlbOrVrmBuffer(buffer)) {
    throw new Error('الملف الذي تم تنزيله ليس نموذج VRM أو GLB صالح');
  }

  const inferredFormat: 'VRM' | 'GLB' =
    opts.format || (parsedUrl.pathname.toLowerCase().endsWith('.glb') ? 'GLB' : 'VRM');

  const record: StoredModelRecord = {
    id: opts.id,
    name: opts.name,
    url: parsedUrl.toString(),
    format: inferredFormat,
    sizeBytes: buffer.byteLength,
    downloadedAt: new Date().toISOString(),
    buffer,
  };

  await putCachedModel(record);
  onProgress?.(100, buffer.byteLength, buffer.byteLength);

  return {
    id: record.id,
    name: record.name,
    url: record.url,
    format: record.format,
    sizeBytes: record.sizeBytes,
    downloadedAt: record.downloadedAt,
  };
}
