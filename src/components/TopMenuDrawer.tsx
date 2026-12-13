import React, { useEffect, useState } from 'react';
import {
  X,
  FolderOpen,
  Trash2,
  Copy,
  Play,
  Sparkles,
  Download,
  CloudDownload,
  Check,
  Palette,
  RotateCcw,
  Save,
  Shuffle,
} from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { HAIR_STYLES } from '../data/catalogs';
import { exportCharacterJson } from '../three/modelExporter';
import {
  downloadAndCacheModel,
  getAllCachedModelMeta,
  ONLINE_MODELS,
} from '../utils/modelCache';

interface TopMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSaveModal: () => void;
  onOpenFullGallery: () => void;
}

const BLANK_WHITE_PRESET = ONLINE_MODELS[0];

export const TopMenuDrawer: React.FC<TopMenuDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSaveModal,
  onOpenFullGallery,
}) => {
  const allDesignedCharacters = useCharacterStore((s) => s.allDesignedCharacters);
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const customModelName = useCharacterStore((s) => s.customModelName);
  const activePage = useCharacterStore((s) => s.activePage);
  const loadSavedCharacter = useCharacterStore((s) => s.loadSavedCharacter);
  const deleteDesignedCharacter = useCharacterStore((s) => s.deleteDesignedCharacter);
  const duplicateDesignedCharacter = useCharacterStore((s) => s.duplicateDesignedCharacter);
  const resetToBlankWhite = useCharacterStore((s) => s.resetToBlankWhite);
  const randomizeCharacter = useCharacterStore((s) => s.randomizeCharacter);
  const setActivePage = useCharacterStore((s) => s.setActivePage);
  const setActiveOnlineModel = useCharacterStore((s) => s.setActiveOnlineModel);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const [search, setSearch] = useState('');
  const [blankCached, setBlankCached] = useState(false);
  const [downloadingBlank, setDownloadingBlank] = useState(false);
  const [downloadPct, setDownloadPct] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    getAllCachedModelMeta().then((meta) => {
      setBlankCached(Boolean(meta[BLANK_WHITE_PRESET.id]));
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const isBlankActive = activeOnlineModelId === BLANK_WHITE_PRESET.id && !customModelName;

  const handleBlankModelDownload = async () => {
    if (downloadingBlank) return;
    if (blankCached) {
      resetToBlankWhite();
      setActiveOnlineModel(BLANK_WHITE_PRESET.id);
      setNotice('تم تفعيل المجسم الأبيض بدون ملامح (يعمل أوفلاين)');
      onClose();
      return;
    }
    try {
      setDownloadingBlank(true);
      setDownloadPct(5);
      await downloadAndCacheModel(
        {
          id: BLANK_WHITE_PRESET.id,
          name: BLANK_WHITE_PRESET.name,
          url: BLANK_WHITE_PRESET.url,
          format: BLANK_WHITE_PRESET.format,
        },
        (pct) => setDownloadPct(pct),
      );
      setBlankCached(true);
      resetToBlankWhite();
      setActiveOnlineModel(BLANK_WHITE_PRESET.id);
      setNotice('تم تنزيل المجسم الأبيض وحفظه على جهازك للإنشاء من الصفر');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنزيل المجسم من النت';
      setNotice(msg);
    } finally {
      setDownloadingBlank(false);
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
      className="fixed inset-0 z-50 flex flex-col justify-start bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        dir="rtl"
        className="w-full max-h-[88dvh] bg-[#101018] border-b-2 border-[#d4af37]/40 rounded-b-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-top duration-200"
      >
        {/* Top Drawer Header with explicit Close Button */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#161624]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#f3d778] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white truncate">القائمة الرئيسية</h2>
              <p className="text-[11px] text-slate-400">
                {allDesignedCharacters.length} تصميم مسجل · المجسم الأبيض للإنشاء من الصفر
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-3 py-1.5 text-xs font-extrabold text-red-200 hover:bg-red-500/25 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Scrollable Top Drawer Body */}
        <div className="flex-1 min-h-0 overflow-y-auto karins-scroll p-3 sm:p-4 space-y-3">
          {/* Primary Pages Navigation & Full-Screen AI Button */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setActivePage('ai');
                onClose();
              }}
              className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-black transition-all cursor-pointer shadow-md ${
                activePage === 'ai'
                  ? 'border-[#d4af37] bg-gradient-to-r from-[#d4af37] to-purple-500 text-[#09090e]'
                  : 'border-purple-500/45 bg-gradient-to-r from-purple-900/50 to-[#d4af37]/25 text-[#f3d778] hover:brightness-110'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>شاشة الذكاء الاصطناعي (محادثة وتصميم)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePage('studio');
                onClose();
              }}
              className={`min-h-[46px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                activePage === 'studio'
                  ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e]'
                  : 'border-white/15 bg-[#171724] text-slate-200 hover:border-[#d4af37]/40'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>صفحة تصميم الشخصية</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePage('play');
                onClose();
              }}
              className={`min-h-[46px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                activePage === 'play'
                  ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e]'
                  : 'border-[#d4af37]/35 bg-[#d4af37]/15 text-[#f3d778] hover:bg-[#d4af37]/25'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>صفحة التشغيل والتحكم</span>
            </button>
          </div>

          {/* Single Blank White Featureless Body Download Card */}
          <div className="rounded-2xl border border-[#d4af37]/40 bg-[#171726] p-3 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#d4af37]/35 bg-[#0a0a12] shrink-0">
                <img
                  src={BLANK_WHITE_PRESET.previewUrl}
                  alt={BLANK_WHITE_PRESET.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-white truncate">
                  {BLANK_WHITE_PRESET.name}
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5">
                  جسم أبيض بالكامل بدون ملامح أو ملابس — يُبنى من الصفر · {BLANK_WHITE_PRESET.format}{' '}
                  ({BLANK_WHITE_PRESET.sizeLabel})
                </div>
              </div>
            </div>

            {downloadingBlank && (
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#f3d778] transition-all duration-150"
                  style={{ width: `${downloadPct}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={downloadingBlank}
                onClick={handleBlankModelDownload}
                className={`min-h-[42px] flex items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold cursor-pointer disabled:opacity-70 ${
                  isBlankActive
                    ? 'bg-emerald-500 text-[#09090e]'
                    : blankCached
                      ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-200'
                      : 'bg-gradient-to-r from-[#f3d778] to-[#d4af37] text-[#09090e]'
                }`}
              >
                {downloadingBlank ? (
                  <span>جاري تنزيل المجسم الأبيض... {downloadPct}%</span>
                ) : isBlankActive ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>المجسم الأبيض مُفعّل</span>
                  </>
                ) : blankCached ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>تفعيل المجسم الأبيض المحفوظ</span>
                  </>
                ) : (
                  <>
                    <CloudDownload className="w-4 h-4 shrink-0" />
                    <span>تنزيل المجسم الأبيض بدون ملامح</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  resetToBlankWhite();
                  onClose();
                }}
                className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#101018] px-3 text-xs font-bold text-slate-200 hover:border-[#d4af37] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#f3d778]" />
                <span>بدء شخصية بيضاء من الصفر</span>
              </button>
            </div>
          </div>

          {/* Quick Studio Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                randomizeCharacter();
                onClose();
              }}
              className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#181824] px-2 text-xs font-semibold text-[#f3d778] hover:border-[#d4af37]/50 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>عشوائي</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSaveModal();
              }}
              className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#181824] px-2 text-xs font-semibold text-white hover:border-[#d4af37]/50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#f3d778]" />
              <span>حفظ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullGallery();
              }}
              className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/30 bg-[#181824] px-2 text-xs font-semibold text-[#f3d778] cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>شخصياتي</span>
            </button>
          </div>

          {/* Search & Saved List */}
          <div className="space-y-2 pt-1 border-t border-white/10">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في التصميمات المحفوظة..."
              className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#181824] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
            />

            {filtered.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-400">
                لا توجد تصميمات مسجلة بعد — أي تعديل تحفظه سيظهر هنا.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filtered.map((item) => {
                  const hairName = item.config.enabledParts?.hair
                    ? HAIR_STYLES.find((h) => h.id === item.config.hairStyle)?.name || 'شعر'
                    : 'مجسم أبيض بدون شعر';
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/10 bg-[#171724] p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-11 h-12 rounded-lg bg-[#0a0a10] border border-[#d4af37]/25 overflow-hidden shrink-0 flex items-center justify-center relative">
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
                          <div className="text-[10px] text-slate-400 truncate">
                            {item.config.gender === 'female' ? 'بنت' : 'ولد'} · {hairName}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 pt-1 border-t border-white/5">
                        <button
                          type="button"
                          onClick={() => {
                            loadSavedCharacter(item.id);
                            setActivePage('studio');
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
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
