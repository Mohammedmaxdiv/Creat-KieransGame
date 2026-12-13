import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';

export interface DownloadNotificationState {
  id: string;
  filename: string;
  status: 'downloading' | 'success' | 'error';
  message: string;
  storagePath?: string;
  progress?: number;
  timestamp: number;
}

type NotificationListener = (state: DownloadNotificationState | null) => void;
const listeners = new Set<NotificationListener>();
let currentNotification: DownloadNotificationState | null = null;
let dismissTimer: ReturnType<typeof setTimeout> | null = null;

export function subscribeDownloadNotification(fn: NotificationListener): () => void {
  listeners.add(fn);
  fn(currentNotification);
  return () => {
    listeners.delete(fn);
  };
}

export function notifyDownload(state: Partial<DownloadNotificationState> & { filename: string; status: DownloadNotificationState['status']; message: string }) {
  if (dismissTimer) clearTimeout(dismissTimer);
  const fullState: DownloadNotificationState = {
    id: `dl_${Date.now()}`,
    filename: state.filename,
    status: state.status,
    message: state.message,
    storagePath: state.storagePath,
    progress: state.progress,
    timestamp: Date.now(),
  };
  currentNotification = fullState;
  listeners.forEach((l) => l(currentNotification));

  if (state.status === 'success' || state.status === 'error') {
    dismissTimer = setTimeout(() => {
      currentNotification = null;
      listeners.forEach((l) => l(null));
    }, 5500);
  }
}

export function dismissDownloadNotification() {
  if (dismissTimer) clearTimeout(dismissTimer);
  currentNotification = null;
  listeners.forEach((l) => l(null));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x2000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

/**
 * Downloads and saves a 3D model buffer or blob into the device's main storage,
 * requesting Android storage permissions immediately if needed, with a clear download toast notification.
 */
export async function downloadAndSaveModelFile(
  buffer: ArrayBuffer,
  filename: string,
  mimeType = 'application/octet-stream',
): Promise<{ success: boolean; storageLocation: string }> {
  notifyDownload({
    filename,
    status: 'downloading',
    message: 'جاري تنزيل وحفظ النموذج في ذاكرة الهاتف الرئيسية...',
    progress: 35,
  });

  const isNative = Capacitor.isNativePlatform();
  let storageLocation = 'مجلد التنزيلات بالمتصفح (Downloads)';

  try {
    if (isNative) {
      // 1. Check and request storage permissions immediately on Android
      try {
        const permStatus = await Filesystem.checkPermissions();
        if (permStatus.publicStorage !== 'granted') {
          notifyDownload({
            filename,
            status: 'downloading',
            message: 'طلب إذن الوصول للتخزين لحفظ النموذج في الهاتف...',
            progress: 50,
          });
          const req = await Filesystem.requestPermissions();
          if (req.publicStorage === 'denied') {
            console.warn('[Storage] Permission denied by user, attempting Documents directory fallback');
          }
        }
      } catch (pErr) {
        console.warn('[Storage] Permission check bypassed:', pErr);
      }

      // 2. Save directly into phone's main Documents / Downloads folder
      const base64Data = arrayBufferToBase64(buffer);
      const safeFilename = /\.(vrm|glb|gltf|json)$/i.test(filename) ? filename : `${filename}.vrm`;
      const savePath = `KARINS/${safeFilename}`;

      await Filesystem.writeFile({
        path: savePath,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });

      storageLocation = `المجلد الرئيسي / Documents / ${savePath}`;
    }

    // 3. Also trigger browser blob anchor download for immediate direct access
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const blob = new Blob([buffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
    }

    notifyDownload({
      filename,
      status: 'success',
      message: 'تم تنزيل النموذج بنجاح وحفظه في مجلد التخزين بالهاتف!',
      storagePath: storageLocation,
      progress: 100,
    });

    return { success: true, storageLocation };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    notifyDownload({
      filename,
      status: 'error',
      message: `فشل الحفظ في التخزين: ${msg}`,
    });
    return { success: false, storageLocation: 'تعذر الحفظ' };
  }
}
