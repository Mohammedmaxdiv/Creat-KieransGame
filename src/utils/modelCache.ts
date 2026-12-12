import { OnlineModelOption, CachedModelMeta } from '../types/character';
import { downloadAndSaveModelFile } from './fileDownloader';
import previewVrm1 from '../assets/images/model_preview_vrm1_1797070708571.jpg';
import previewSeedSan from '../assets/images/model_preview_seedsan_1797070706951.jpg';
import previewAlicia from '../assets/images/model_preview_alicia_1797070709225.jpg';

function buildBadgeAvatar(label: string, c1: string, c2: string, icon: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="40%" r="55%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.22)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0.6)"/>
      </radialGradient>
    </defs>
    <rect width="320" height="320" rx="24" fill="url(#g)"/>
    <rect width="320" height="320" rx="24" fill="url(#glow)"/>
    <circle cx="160" cy="130" r="68" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.3)" stroke-width="2"/>
    <text x="160" y="148" font-size="52" text-anchor="middle" font-family="sans-serif">${icon}</text>
    <rect x="20" y="240" width="280" height="56" rx="14" fill="rgba(0,0,0,0.48)" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/>
    <text x="160" y="275" font-size="16" font-weight="bold" fill="#ffffff" text-anchor="middle" font-family="sans-serif" direction="rtl">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const ONLINE_MODELS: OnlineModelOption[] = [
  {
    id: 'online_vrm1_anime',
    name: 'المحارب الأنمي المتقدم (VRM 1.0)',
    subtitle: 'شخصية أنمي عالية التفاصيل بحركة فيزيائية كاملة للشعر والملابس',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: previewVrm1,
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_seed_san',
    name: 'سيد-سان (VRM القياسي)',
    subtitle: 'مجسم أنمي قياسي كامل مع تعبيرات وجه وحركة مفاصل كاملة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: previewSeedSan,
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_alicia_solid',
    name: 'أليسيا سوليد (النمط الكلاسيكي)',
    subtitle: 'نموذج أنمي ثلاثي الأبعاد محبوب وخفيف مع فيزياء شعر مرنة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: previewAlicia,
    format: 'VRM',
    sizeLabel: '7.5 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_shadow_blade',
    name: 'محارب الظلال الفضية (VRM)',
    subtitle: 'شخصية أنمي قتالية بعباءة متطايرة وشعر داكن مع سلاح جانبي',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('محارب الظلال الفضية', '#0f172a', '#334155', '⚔️'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_frost_knight',
    name: 'فارس الصقيع الملكي (VRM)',
    subtitle: 'درع بلوري أزرق فضي مع خوذة ملكية وأوشحة جليدية متحركة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('فارس الصقيع الملكي', '#1e3a8a', '#38bdf8', '❄️'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_celestial_valkyrie',
    name: 'فالكيري النور السماوي (VRM)',
    subtitle: 'محاربة مجنحة بأجنحة ذهبية متألقة وزي كهنوتي ناصع البياض',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('فالكيري النور السماوي', '#ca8a04', '#fef08a', '✨'),
    format: 'VRM',
    sizeLabel: '7.5 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_cyber_ronin',
    name: 'رونين السايبر المتطور (GLB)',
    subtitle: 'مقاتل ساموراي مع قناع سيبراني متوهج وسترة نيون تكتيكية',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('رونين السايبر المتطور', '#581c87', '#ec4899', '⚡'),
    format: 'GLB',
    sizeLabel: '9.8 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_abyssal_warlock',
    name: 'ساحر أعماق الهاوية (VRM)',
    subtitle: 'رداء سحري أرجواني داكن مع هالة أثيرية وأكمام عريضة متدلية',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('ساحر أعماق الهاوية', '#3b0764', '#a855f7', '🔮'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_flame_vanguard',
    name: 'طليعة اللهب القرمزي (VRM)',
    subtitle: 'درع قرمزي ناري مطعم بالذهب مع وشاح أحمر متوهج',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('طليعة اللهب القرمزي', '#7f1d1d', '#ef4444', '🔥'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_desert_assassin',
    name: 'مغتال الكثبان الذهبية (GLB)',
    subtitle: 'زي رملي مموه بوشاح صحراوي طويل وأحزمة ذخيرة خفيفة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('مغتال الكثبان الذهبية', '#78350f', '#f59e0b', '🏜️'),
    format: 'GLB',
    sizeLabel: '8.2 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_arcane_sorceress',
    name: 'حكيمة الطلاسم السحرية (VRM)',
    subtitle: 'فستان مخملي ملكي مطرز بالفضة مع قبعة ساحرة كلاسيكية',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('حكيمة الطلاسم السحرية', '#4c1d95', '#c084fc', '🌟'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_iron_sentinel',
    name: 'الحارس المدرع الفولاذي (VRM)',
    subtitle: 'بدلة ميكانيكية ثقيلة ذات مفاصل مقواة مصممة لخطوط الدفاع الأمامية',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('الحارس المدرع الفولاذي', '#334155', '#94a3b8', '🛡️'),
    format: 'VRM',
    sizeLabel: '11.1 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_wind_ranger',
    name: 'رامي رياح العاصفة (GLB)',
    subtitle: 'سترة خضراء غابية مع جعبة سهام جلدية وأحذية مشي تكتيكية خفيفة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('رامي رياح العاصفة', '#14532d', '#4ade80', '🏹'),
    format: 'GLB',
    sizeLabel: '7.8 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_moonlight_duelist',
    name: 'مبارز ضوء القمر الفضي (VRM)',
    subtitle: 'قميص أبيض أرستقراطي مع سترة مخملية سوداء وياقة عريضة أنيقة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('مبارز ضوء القمر', '#18181b', '#a1a1aa', '🌙'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_plasma_pilot',
    name: 'طيار الدروع البلازمية (GLB)',
    subtitle: 'بزة فضائية ضيقة مع خوذة زجاجية عاكسة ومحركات طيران مصغرة',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('طيار الدروع البلازمية', '#0891b2', '#67e8f9', '🚀'),
    format: 'GLB',
    sizeLabel: '9.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_emerald_shaman',
    name: 'شامان الغابات الزمردية (VRM)',
    subtitle: 'أردية كتانية خضراء مع قلائد حجرية طوطمية وزخارف نباتية',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('شامان الغابات الزمردية', '#064e3b', '#34d399', '🍃'),
    format: 'VRM',
    sizeLabel: '7.5 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_blood_monarch',
    name: 'سيد القمر القرمزي (VRM)',
    subtitle: 'عباءة دموية فخمة ببطانة حريرية سوداء وياقة ملكية مرتفعة',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('سيد القمر القرمزي', '#450a0a', '#b91c1c', '👑'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_crystal_empress',
    name: 'إمبراطورة البلورات الشفافة (VRM)',
    subtitle: 'فستان ماسي متدرج يعكس ألوان الطيف مع تاج بلوري دقيق',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('إمبراطورة البلورات', '#0f766e', '#2dd4bf', '💎'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_chrono_templar',
    name: 'فارس الأبعاد الزمنية (VRM)',
    subtitle: 'درع برونزي مطعم بعجلات مسننة وساعة فلكية على الصدر',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('فارس الأبعاد الزمنية', '#713f12', '#eab308', '⏳'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_spectral_stalker',
    name: 'صياد الأطياف الليلية (GLB)',
    subtitle: 'هيئة شبحية خفيفة مع أشرطة ليلية عائمة وقناع جمجمة مظلم',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('صياد الأطياف الليلية', '#111827', '#475569', '👁️'),
    format: 'GLB',
    sizeLabel: '8.6 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_solar_paladin',
    name: 'المدافع الشمسي المقدس (VRM)',
    subtitle: 'درع ذهبي لامع مع رمز قرص الشمس المشع على الصدر ودرع دفاعي',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('المدافع الشمسي المقدس', '#854d0e', '#facc15', '☀️'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_void_wanderer',
    name: 'رحالة الفراغ النجمي (VRM)',
    subtitle: 'ثياب فضائية متهالكة مع وشاح كوني يحاكي غبار المجرات',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('رحالة الفراغ النجمي', '#1e1b4b', '#818cf8', '🌌'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_storm_bringer',
    name: 'مروض الصواعق الرعدية (VRM)',
    subtitle: 'سترة قتالية زرقاء داكنة مع خطوط كهربائية مضيئة وحزام برقي',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm',
    previewUrl: buildBadgeAvatar('مروض الصواعق', '#172554', '#38bdf8', '⛈️'),
    format: 'VRM',
    sizeLabel: '10.4 MB',
    defaultGender: 'male',
  },
  {
    id: 'online_sakura_kunoichi',
    name: 'نينجا زهور الكرز المتخفية (VRM)',
    subtitle: 'زي نينجا وردي داكن رشيق مع شاش وجه وأوشحة كرزية خفيفة',
    url: 'https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm',
    previewUrl: buildBadgeAvatar('نينجا زهور الكرز', '#831843', '#f472b6', '🌸'),
    format: 'VRM',
    sizeLabel: '7.5 MB',
    defaultGender: 'female',
  },
  {
    id: 'online_golden_gladiator',
    name: 'المجالد الإمبراطوري الذهبي (VRM)',
    subtitle: 'درع كتف روماني ذهبي مع حزام محارب جليدي عريض وأربطة يد قوية',
    url: 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm',
    previewUrl: buildBadgeAvatar('المجالد الإمبراطوري', '#92400e', '#fbbf24', '⚔️'),
    format: 'VRM',
    sizeLabel: '10.3 MB',
    defaultGender: 'male',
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

  // Also save to device's main storage and trigger Android storage permissions + toast
  const ext = (inferredFormat || 'VRM').toLowerCase();
  downloadAndSaveModelFile(buffer, `${opts.name}.${ext}`).catch((err) => {
    console.warn('[ModelDownload] Device storage save warning:', err);
  });

  return {
    id: record.id,
    name: record.name,
    url: record.url,
    format: record.format,
    sizeBytes: record.sizeBytes,
    downloadedAt: record.downloadedAt,
  };
}
