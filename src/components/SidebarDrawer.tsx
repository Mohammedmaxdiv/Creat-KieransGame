import React, { useEffect, useState } from 'react';
import {
  X,
  FolderOpen,
  Trash2,
  Copy,
  Plus,
  Play,
  Sparkles,
  Download,
  CloudDownload,
  Check,
  HardDrive,
} from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { HAIR_STYLES } from '../data/catalogs';
import { exportCharacterJson } from '../three/modelExporter';
import {
  downloadAndCacheModel,
  getAllCachedModelMeta,
  ONLINE_MODELS,
} from '../utils/modelCache';

interface SidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSaveModal: () => void;
  onOpenFullGallery: () => void;
  onOpenAiStudio?: () => void;
}

const IDEAL_ONLINE_MODEL = ONLINE_MODELS[0];

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSaveModal: _onOpenSaveModal,
  onOpenFullGallery,
  onOpenAiStudio,
}) => {
  const allDesignedCharacters = useCharacterStore((s) => s.allDesignedCharacters);
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const customModelName = useCharacterStore((s) => s.customModelName);
  const loadSavedCharacter = useCharacterStore((s) => s.loadSavedCharacter);
  const deleteDesignedCharacter = useCharacterStore((s) => s.deleteDesignedCharacter);
  const duplicateDesignedCharacter = useCharacterStore((s) => s.duplicateDesignedCharacter);
  const resetCharacter = useCharacterStore((s) => s.resetCharacter);
  const setActivePage = useCharacterStore((s) => s.setActivePage);
  const setActiveOnlineModel = useCharacterStore((s) => s.setActiveOnlineModel);
  const setCustomModel = useCharacterStore((s) => s.setCustomModel);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const [search, setSearch] = useState('');
  const [idealCached, setIdealCached] = useState(false);
  const [downloadingIdeal, setDownloadingIdeal] = useState(false);
  const [downloadPct, setDownloadPct] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    getAllCachedModelMeta().then((meta) => {
      setIdealCached(Boolean(meta[IDEAL_ONLINE_MODEL.id]));
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const isIdealActive = activeOnlineModelId === IDEAL_ONLINE_MODEL.id && !customModelName;

  const handleIdealModelDownload = async () => {
    if (downloadingIdeal) return;
    if (idealCached) {
      setActiveOnlineModel(IDEAL_ONLINE_MODEL.id);
      setNotice('تم تفعيل المجسم المثالي المحفوظ (يعمل أوفلاين)');
      onClose();
      return;
    }
    try {
      setDownloadingIdeal(true);
      setDownloadPct(5);
      await downloadAndCacheModel(
        {
          id: IDEAL_ONLINE_MODEL.id,
          name: IDEAL_ONLINE_MODEL.name,
          url: IDEAL_ONLINE_MODEL.url,
          format: IDEAL_ONLINE_MODEL.format,
        },
        (pct) => setDownloadPct(pct),
      );
      setIdealCached(true);
      setActiveOnlineModel(IDEAL_ONLINE_MODEL.id);
      setNotice('تم تحميل المجسم المثالي من النت وحفظه للأبد على جهازك');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحميل المجسم من النت';
      setNotice(msg);
    } finally {
      setDownloadingIdeal(false);
      setDownloadPct(0);
    }
  };

  const filtered = allDesignedCharacters.filter((item) => {
    if (!search.trim()) return true;
    return item.name.toLowerCase().includes(search.trim().toLowerCase());
  });

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-start bg-black/75 animate-in fade-in duration-200"
    >
      <div
        dir="rtl"
        className="w-full max-w-[340px] sm:max-w-[380px] h-full bg-[#11111a] border-l border-[#d4af37]/30 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10 bg-[#161624]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#f3d778]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">القائمة والتصميمات</h2>
              <p className="text-[11px] text-slate-400">
                {allDesignedCharacters.length} شخصية مسجلة تلقائياً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Launch Action Tiles */}
        <div className="p-3 border-b border-white/5 space-y-2.5 bg-[#141420]">
          {/* Clear Ideal Model Download Button with Preview Portrait */}
          <div className="rounded-xl border border-[#d4af37]/45 bg-[#191928] p-2.5 space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#d4af37]/35 bg-[#0a0a12] shrink-0">
                <img
                  src={IDEAL_ONLINE_MODEL.previewUrl}
                  alt={IDEAL_ONLINE_MODEL.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white truncate">
                  {IDEAL_ONLINE_MODEL.name}
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5 flex items-center gap-1.5">
                  <span>{IDEAL_ONLINE_MODEL.format}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{IDEAL_ONLINE_MODEL.sizeLabel}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={downloadingIdeal}
              onClick={handleIdealModelDownload}
              className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-70 ${
                isIdealActive
                  ? 'bg-emerald-500 text-[#09090e] shadow-md'
                  : idealCached
                    ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-gradient-to-r from-[#f3d778] to-[#d4af37] text-[#09090e] shadow-md hover:brightness-105'
              }`}
            >
              {downloadingIdeal ? (
                <span>جاري تحميل المجسم المثالي... {downloadPct}%</span>
              ) : isIdealActive ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>المجسم المثالي مُفعّل (يعمل أوفلاين)</span>
                </>
              ) : idealCached ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>تفعيل المجسم المثالي المحفوظ (أوفلاين)</span>
                </>
              ) : (
                <>
                  <CloudDownload className="w-4 h-4 shrink-0" />
                  <span>تحميل المجسم المثالي من النت</span>
                </>
              )}
            </button>

            {downloadingIdeal && (
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#f3d778] transition-all duration-150"
                  style={{ width: `${downloadPct}%` }}
                />
              </div>
            )}

            {(isIdealActive || activeOnlineModelId || customModelName) && (
              <div className="flex justify-end px-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setCustomModel(null, null);
                    setActiveOnlineModel(null);
                    setNotice('تم الرجوع للمجسم المدمج');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-[10px] text-[#f3d778] hover:underline font-semibold cursor-pointer shrink-0"
                >
                  <HardDrive className="w-3 h-3" />
                  <span>استخدام المدمج</span>
                </button>
              </div>
            )}
          </div>

          {onOpenAiStudio && (
            <button
              type="button"
              onClick={() => {
                onOpenAiStudio();
                onClose();
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-purple-500/40 bg-gradient-to-r from-purple-900/40 to-[#d4af37]/25 px-4 py-2 text-xs font-black text-[#f3d778] hover:brightness-110 active:scale-98 transition-all cursor-pointer shadow-md"
            >
              <Sparkles className="w-4 h-4 text-purple-300 animate-pulse" />
              <span>✨ مصمم الأزياء والشخصيات بالذكاء الاصطناعي (AI)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setActivePage('play');
              onClose();
            }}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#d4af37]/50 bg-[#d4af37]/15 px-4 py-2 text-xs font-extrabold text-[#f3d778] hover:bg-[#d4af37]/25 active:scale-98 transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>فتح صفحة التشغيل والتحكم (عصاتين تحكم)</span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                resetCharacter();
                onClose();
              }}
              className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#1b1b28] px-2 text-[11px] font-semibold text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>شخصية جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullGallery();
              }}
              className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/30 bg-[#1b1b28] px-2 text-[11px] font-semibold text-[#f3d778] hover:bg-[#d4af37]/10 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>فتح قائمة شخصياتي</span>
            </button>
          </div>

          {/* Search input */}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في التصميمات السابقة..."
            className="w-full min-h-[36px] rounded-xl border border-white/10 bg-[#181824] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
          />
        </div>

        {/* Previous Designs Scrollable List */}
        <div className="flex-1 overflow-y-auto karins-scroll p-3 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs font-medium text-slate-400">لا توجد تصميمات مسجلة بعد</p>
              <p className="text-[11px] text-slate-500">
                أي تعديل تقوم به للشخصية يُحفظ تلقائياً ويظهر هنا فوراً
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const hairName =
                HAIR_STYLES.find((h) => h.id === item.config.hairStyle)?.name || 'شعر كوري';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-[#171724] p-2.5 space-y-2 hover:border-[#d4af37]/35 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-12 h-14 rounded-lg bg-[#0a0a10] border border-[#d4af37]/25 overflow-hidden shrink-0 flex items-center justify-center relative">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[9px] font-black text-[#f3d778]">KARINS</span>
                      )}
                      {item.isAutoDraft && (
                        <span className="absolute bottom-0 inset-x-0 bg-blue-600/90 text-white text-[7px] text-center font-bold">
                          مسودة
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-white truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {item.config.gender === 'female' ? 'بنت' : 'ولد'} · {hairName}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        {new Date(item.createdAt).toLocaleDateString('ar-EG', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 pt-1 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        loadSavedCharacter(item.id);
                        onClose();
                      }}
                      className="flex-1 min-h-[32px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#d4af37] text-[#09090e] text-[11px] font-bold hover:bg-[#f3d778] cursor-pointer"
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>تطبيق</span>
                    </button>
                    <button
                      type="button"
                      title="نسخ"
                      onClick={() => duplicateDesignedCharacter(item.id)}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="تصدير JSON"
                      onClick={() => exportCharacterJson(item, item.name)}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="حذف"
                      onClick={() => deleteDesignedCharacter(item.id)}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
