import React, { useState } from 'react';
import {
  X,
  FolderOpen,
  Trash2,
  Copy,
  Plus,
  Play,
  RotateCcw,
  Sparkles,
  Download,
} from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { HAIR_STYLES } from '../data/catalogs';
import { exportCharacterJson } from '../three/modelExporter';

interface SidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSaveModal: () => void;
  onOpenFullGallery: () => void;
}

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSaveModal,
  onOpenFullGallery,
}) => {
  const allDesignedCharacters = useCharacterStore((s) => s.allDesignedCharacters);
  const loadSavedCharacter = useCharacterStore((s) => s.loadSavedCharacter);
  const deleteDesignedCharacter = useCharacterStore((s) => s.deleteDesignedCharacter);
  const duplicateDesignedCharacter = useCharacterStore((s) => s.duplicateDesignedCharacter);
  const resetCharacter = useCharacterStore((s) => s.resetCharacter);
  const setIsTestingMotion = useCharacterStore((s) => s.setIsTestingMotion);
  const setTestMotion = useCharacterStore((s) => s.setTestMotion);

  const [search, setSearch] = useState('');

  if (!isOpen) return null;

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
              <h2 className="text-sm font-bold text-white">التصميمات السابقة</h2>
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
        <div className="p-3 border-b border-white/5 space-y-2 bg-[#141420]">
          <button
            type="button"
            onClick={() => {
              setTestMotion('run');
              setIsTestingMotion(true);
              onClose();
            }}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b48a1e] px-4 py-2 text-xs font-black text-[#09090e] shadow-md hover:brightness-110 active:scale-98 transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>بدء اختبار حركة الشخصية (جري، قفز...)</span>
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
