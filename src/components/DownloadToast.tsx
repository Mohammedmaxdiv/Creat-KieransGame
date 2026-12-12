import React, { useEffect, useState } from 'react';
import { DownloadCloud, CheckCircle2, AlertCircle, X, HardDrive } from 'lucide-react';
import {
  DownloadNotificationState,
  subscribeDownloadNotification,
  dismissDownloadNotification,
} from '../utils/fileDownloader';

export const DownloadToast: React.FC = () => {
  const [notif, setNotif] = useState<DownloadNotificationState | null>(null);

  useEffect(() => {
    return subscribeDownloadNotification((state) => {
      setNotif(state);
    });
  }, []);

  if (!notif) return null;

  return (
    <div
      dir="rtl"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] max-w-md w-[92vw] sm:w-[420px] pointer-events-auto transition-all duration-300 animate-in fade-in slide-in-from-bottom-4"
    >
      <div
        className={`rounded-2xl border p-4 shadow-2xl backdrop-blur-xl transition-all ${
          notif.status === 'downloading'
            ? 'bg-[#0f111a]/95 border-[#d4af37]/50 shadow-[#d4af37]/10'
            : notif.status === 'success'
              ? 'bg-[#061e14]/95 border-emerald-500/60 shadow-emerald-500/20'
              : 'bg-[#200808]/95 border-red-500/60 shadow-red-500/20'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="shrink-0 mt-0.5">
            {notif.status === 'downloading' ? (
              <div className="w-9 h-9 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#f3d778] animate-pulse">
                <DownloadCloud className="w-5 h-5 animate-bounce" />
              </div>
            ) : notif.status === 'success' ? (
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
                <AlertCircle className="w-5 h-5" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-white truncate">
                {notif.status === 'downloading'
                  ? 'إشعار التنزيل: جاري الحفظ...'
                  : notif.status === 'success'
                    ? 'اكتمل التنزيل بنجاح!'
                    : 'تنبيه التنزيل'}
              </h4>
              <button
                type="button"
                onClick={dismissDownloadNotification}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
              {notif.message}
            </p>

            <div className="mt-2 text-[10px] text-slate-400 font-mono flex items-center gap-1.5 truncate">
              <HardDrive className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <span className="truncate">{notif.filename}</span>
            </div>

            {notif.storagePath && (
              <div className="mt-1.5 p-2 rounded-lg bg-black/40 border border-white/10 text-[10px] text-emerald-300 font-mono break-all">
                المسار: {notif.storagePath}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
