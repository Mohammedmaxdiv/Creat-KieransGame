import React, { useEffect, useState } from 'react';
import { X, Trash2, Download, FolderOpen, Save } from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { exportCharacterJson } from '../three/modelExporter';

interface SaveCharacterModalProps {
  isOpen: boolean;
  thumbnailPreview: string;
  onClose: () => void;
}

export const SaveCharacterModal: React.FC<SaveCharacterModalProps> = ({
  isOpen,
  thumbnailPreview,
  onClose,
}) => {
  const defaultName = useCharacterStore((s) => s.config.name);
  const saveCharacter = useCharacterStore((s) => s.saveCharacter);
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (isOpen) {
      setName(defaultName);
    }
  }, [isOpen, defaultName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveCharacter(name, thumbnailPreview);
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-2xl border border-[#d4af37]/35 bg-[#12121b] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#f3d778]">حفظ الشخصية في KARINS</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-24 h-24 rounded-xl border border-[#d4af37]/30 bg-[#09090e] overflow-hidden shrink-0 flex items-center justify-center">
            {thumbnailPreview ? (
              <img
                src={thumbnailPreview}
                alt="معاينة الشخصية"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs text-slate-500">لا توجد صورة</span>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <label className="block text-xs font-medium text-slate-300">اسم الشخصية</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: سورا كارينز"
              className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#1a1a26] px-3 py-2 text-base sm:text-sm text-white focus:border-[#d4af37] focus:outline-none"
              autoFocus
            />
            <p className="text-[11px] text-slate-400">
              تُحفظ البيانات كـ JSON مع الصورة المصغرة محلياً في جهازك.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-white/15 text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#d4af37] text-[#09090e] text-xs font-bold hover:bg-[#f3d778] transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ الآن</span>
          </button>
        </div>
      </form>
    </div>
  );
};

import { Copy, Plus } from 'lucide-react';
import { HAIR_STYLES } from '../data/catalogs';

interface SavedGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNewCharacter?: () => void;
}

export const SavedGalleryModal: React.FC<SavedGalleryModalProps> = ({
  isOpen,
  onClose,
  onNewCharacter,
}) => {
  const allDesignedCharacters = useCharacterStore((s) => s.allDesignedCharacters);
  const loadSavedCharacter = useCharacterStore((s) => s.loadSavedCharacter);
  const deleteDesignedCharacter = useCharacterStore((s) => s.deleteDesignedCharacter);
  const duplicateDesignedCharacter = useCharacterStore((s) => s.duplicateDesignedCharacter);

  const [filter, setFilter] = useState<'all' | 'saved' | 'drafts'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredItems = allDesignedCharacters.filter((item) => {
    if (filter === 'saved' && item.isAutoDraft) return false;
    if (filter === 'drafts' && !item.isAutoDraft) return false;
    if (search.trim()) {
      return item.name.toLowerCase().includes(search.trim().toLowerCase());
    }
    return true;
  });

  const savedCount = allDesignedCharacters.filter((c) => !c.isAutoDraft).length;
  const draftCount = allDesignedCharacters.filter((c) => c.isAutoDraft).length;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#d4af37]/35 bg-[#12121b] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10 bg-[#161624]">
          <div>
            <h2 className="text-base font-bold text-[#f3d778] flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-[#f3d778]" />
              <span>قائمة شخصياتي ({allDesignedCharacters.length})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              تُحفظ شخصياتك تلقائياً هنا أثناء التصميم حتى دون الضغط على زر حفظ
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onNewCharacter && (
              <button
                type="button"
                onClick={() => {
                  onNewCharacter();
                  onClose();
                }}
                className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/40 text-xs font-semibold text-[#f3d778] hover:bg-[#d4af37]/30 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>شخصية جديدة</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#141420] border-b border-white/5">
          <div className="flex items-center gap-1">
            {[
              { id: 'all' as const, label: 'الكل', count: allDesignedCharacters.length },
              { id: 'saved' as const, label: 'محفوظة', count: savedCount },
              { id: 'drafts' as const, label: 'مسودات تلقائية', count: draftCount },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#d4af37] text-[#09090e]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في الشخصيات..."
            className="min-h-[34px] flex-1 min-w-[140px] max-w-[240px] rounded-lg border border-white/15 bg-[#1b1b28] px-3 py-1 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
          />
        </div>

        {/* Characters Grid */}
        <div className="flex-1 overflow-y-auto karins-scroll p-3 sm:p-4">
          {filteredItems.length === 0 ? (
            <div className="py-14 text-center space-y-2.5">
              <p className="text-sm font-semibold text-slate-300">
                {search ? 'لا توجد نتائج مطابقة لبحثك' : 'لا توجد شخصيات في هذه القائمة بعد'}
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                كل تعديل أو شخصية تصممها تُحفظ تلقائياً في جهازك وتظهر هنا مباشرة!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const hairName =
                  HAIR_STYLES.find((h) => h.id === item.config.hairStyle)?.name || 'شعر كوري';
                return (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-2xl border border-white/10 bg-[#181824] p-3 hover:border-[#d4af37]/40 transition-colors shadow-sm"
                  >
                    <div className="w-20 h-24 rounded-xl bg-[#09090e] border border-[#d4af37]/25 overflow-hidden shrink-0 flex items-center justify-center relative">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-1 bg-gradient-to-b from-[#161622] to-[#0d0d14] text-center">
                          <span className="text-[10px] font-black text-[#f3d778]">KARINS</span>
                          <span className="text-[9px] text-slate-400 mt-1">
                            {item.config.gender === 'female' ? 'بنت' : 'ولد'}
                          </span>
                        </div>
                      )}
                      {item.isAutoDraft ? (
                        <span className="absolute top-1 right-1 px-1 py-0.5 rounded text-[8px] font-bold bg-blue-500/80 text-white">
                          مسودة
                        </span>
                      ) : (
                        <span className="absolute top-1 right-1 px-1 py-0.5 rounded text-[8px] font-bold bg-[#d4af37] text-[#09090e]">
                          محفوظة
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="text-sm font-bold text-white truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {item.config.gender === 'female' ? 'بنت' : 'ولد'} · {hairName}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {new Date(item.createdAt).toLocaleDateString('ar-EG', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 mt-2">
                        <button
                          type="button"
                          onClick={() => {
                            loadSavedCharacter(item.id);
                            onClose();
                          }}
                          className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#d4af37] text-[#09090e] text-xs font-bold hover:bg-[#f3d778] active:scale-95 transition-transform cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>تطبيق</span>
                        </button>
                        <button
                          type="button"
                          title="نسخ الشخصية"
                          onClick={() => duplicateDesignedCharacter(item.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/15 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="تصدير JSON"
                          onClick={() => exportCharacterJson(item, item.name)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/15 text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="حذف"
                          onClick={() => deleteDesignedCharacter(item.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
