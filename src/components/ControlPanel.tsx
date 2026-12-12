import React, { useEffect, useRef, useState } from 'react';
import {
  User,
  Scissors,
  Smile,
  Shirt,
  Sparkles,
  Upload,
  Check,
  Glasses,
  Crown,
  Headphones,
  Wind,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowRightToLine,
  ArrowLeftToLine,
  Move,
  CloudDownload,
  HardDrive,
  Trash2,
  Globe,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  BANGS_STYLES,
  BASE_MODELS,
  BODY_PRESETS,
  BROW_EXPRESSIONS,
  EYE_COLORS,
  EYE_EXPRESSIONS,
  FACE_SHAPES,
  HAIR_COLORS,
  HAIR_STYLES,
  MOUTH_EXPRESSIONS,
  OUTFIT_COLORS,
  OUTFITS,
  PANTS_COLORS,
  PANTS_STYLES,
  POSES,
  SHOES_STYLES,
  SKIN_COLORS,
  SLEEVE_STYLES,
} from '../data/catalogs';
import { useCharacterStore } from '../store/characterStore';
import { CachedModelMeta, EditorTabId } from '../types/character';
import {
  deleteCachedModel,
  downloadAndCacheModel,
  getAllCachedModelMeta,
  ONLINE_MODELS,
} from '../utils/modelCache';

const TABS: { id: EditorTabId; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'body', label: 'الجسم', icon: User },
  { id: 'hair', label: 'الشعر', icon: Scissors },
  { id: 'face', label: 'الوجه', icon: Smile },
  { id: 'outfit', label: 'اللبس', icon: Shirt },
  { id: 'accessories', label: 'الإضافات', icon: Sparkles },
];

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  mode?: 'percent' | 'deg' | 'cm' | 'signedPct';
  onChange: (val: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  mode = 'percent',
  onChange,
}) => {
  let displayVal: string;
  if (mode === 'deg') {
    displayVal = `${Math.round(value * 57.3)}°`;
  } else if (mode === 'cm') {
    displayVal = `${Math.round(value * 100)}cm`;
  } else if (mode === 'signedPct') {
    displayVal = `${Math.round(value * 100)}%`;
  } else {
    displayVal = `${Math.round(((value - min) / (max - min)) * 100)}%`;
  }

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-200">{label}</span>
        <span dir="ltr" className="font-mono tabular-nums text-[#f3d778]">
          {displayVal}
        </span>
      </div>
      <input
        type="range"
        className="karins-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
};

export type PanelDockMode = 'bottom' | 'top' | 'right' | 'left' | 'floating';

interface ControlPanelProps {
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  dockMode: PanelDockMode;
  onDockModeChange: (mode: PanelDockMode) => void;
  studioBoundsRef: React.RefObject<HTMLDivElement | null>;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  mobileOpen,
  onMobileOpenChange,
  dockMode,
  onDockModeChange,
  studioBoundsRef,
}) => {
  const config = useCharacterStore((s) => s.config);
  const activeTab = useCharacterStore((s) => s.activeTab);
  const customModelName = useCharacterStore((s) => s.customModelName);
  const customModelUrl = useCharacterStore((s) => s.customModelUrl);
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const useExternalOriginalHair = useCharacterStore((s) => s.useExternalOriginalHair);
  const useExternalOriginalOutfit = useCharacterStore((s) => s.useExternalOriginalOutfit);
  const externalColorOverrides = useCharacterStore((s) => s.externalColorOverrides);
  const setActiveTab = useCharacterStore((s) => s.setActiveTab);
  const setConfig = useCharacterStore((s) => s.setConfig);
  const setJoint = useCharacterStore((s) => s.setJoint);
  const applyPosePreset = useCharacterStore((s) => s.applyPosePreset);
  const resetJoints = useCharacterStore((s) => s.resetJoints);
  const resetPartScales = useCharacterStore((s) => s.resetPartScales);
  const setAccessories = useCharacterStore((s) => s.setAccessories);
  const applyBodyPreset = useCharacterStore((s) => s.applyBodyPreset);
  const setCustomModel = useCharacterStore((s) => s.setCustomModel);
  const setActiveOnlineModel = useCharacterStore((s) => s.setActiveOnlineModel);
  const setUseExternalOriginalHair = useCharacterStore((s) => s.setUseExternalOriginalHair);
  const setUseExternalOriginalOutfit = useCharacterStore((s) => s.setUseExternalOriginalOutfit);
  const resetExternalColorOverride = useCharacterStore((s) => s.resetExternalColorOverride);
  const resetExternalToDefault = useCharacterStore((s) => s.resetExternalToDefault);
  const loadImportedDna = useCharacterStore((s) => s.loadImportedDna);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const isExternalModelActive = Boolean(activeOnlineModelId || customModelName);

  const [bodySubTab, setBodySubTab] = useState<'shape' | 'pose' | 'model'>('shape');
  const [scaleGroup, setScaleGroup] = useState<'all' | 'head' | 'torso' | 'limbs'>('all');
  const [poseGroup, setPoseGroup] = useState<'all' | 'core' | 'arms' | 'legs'>('all');
  const [outfitSubTab, setOutfitSubTab] = useState<'pieces' | 'colors'>('pieces');
  const [cachedModels, setCachedModels] = useState<Record<string, CachedModelMeta>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [customUrlInput, setCustomUrlInput] = useState<string>('');
  const [visibleOnlineModelsCount, setVisibleOnlineModelsCount] = useState<number>(5);

  // Interactive movable & resizable panel geometry state
  const [sheetHeightPct, setSheetHeightPct] = useState<number>(42); // 16..84% of studio area
  const [sideWidthPx, setSideWidthPx] = useState<number>(320); // 200..440px
  const [floatRect, setFloatRect] = useState<{ x: number; y: number; w: number; h: number }>({
    x: 16,
    y: 48,
    w: 320,
    h: 340,
  });
  const [isDraggingEdge, setIsDraggingEdge] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getAllCachedModelMeta().then(setCachedModels);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeTab, bodySubTab, outfitSubTab]);

  const handleDownloadAndUseModel = async (opts: {
    id: string;
    name: string;
    url: string;
    format: 'VRM' | 'GLB';
  }) => {
    if (downloadingId) return;
    const alreadySaved = Boolean(cachedModels[opts.id]);
    if (alreadySaved) {
      setActiveOnlineModel(opts.id);
      setNotice(`تم تفعيل النموذج المحفوظ: ${opts.name}`);
      return;
    }

    try {
      setDownloadingId(opts.id);
      setDownloadProgress(5);
      const meta = await downloadAndCacheModel(opts, (pct) => {
        setDownloadProgress(pct);
      });
      setCachedModels((prev) => ({ ...prev, [meta.id]: meta }));
      setActiveOnlineModel(meta.id);
      setNotice(`تم تنزيل وحفظ "${opts.name}" على جهازك ويعمل الآن بدون إنترنت`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنزيل النموذج من الإنترنت';
      setNotice(msg);
    } finally {
      setDownloadingId(null);
      setDownloadProgress(0);
    }
  };

  const handleDeleteCached = async (id: string, name: string) => {
    await deleteCachedModel(id);
    setCachedModels((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (activeOnlineModelId === id) {
      setActiveOnlineModel(null);
    }
    setNotice(`تم حذف "${name}" من التخزين المحلي`);
  };

  const handleDownloadCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = customUrlInput.trim();
    if (!cleanUrl || downloadingId) return;
    const fileName = cleanUrl.split('/').pop()?.split('?')[0] || 'نموذج مخصص';
    const cleanName = decodeURIComponent(fileName).replace(/\.(vrm|glb|gltf)$/i, '').slice(0, 32) || 'نموذج خارجي';
    const customId = `custom_url_${btoa(unescape(encodeURIComponent(cleanUrl))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`;
    const fmt: 'VRM' | 'GLB' = cleanUrl.toLowerCase().includes('.glb') ? 'GLB' : 'VRM';

    await handleDownloadAndUseModel({
      id: customId,
      name: cleanName,
      url: cleanUrl,
      format: fmt,
    });
    setCustomUrlInput('');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const dna = parsed.config || parsed;
        setCustomModel(null, null);
        loadImportedDna(dna);
        setNotice(`تم تحميل إعدادات الشخصية: ${file.name}`);
      } catch {
        setNotice('ملف JSON غير صالح');
      }
      e.target.value = '';
      return;
    }
    if (customModelUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(customModelUrl);
    }
    const url = URL.createObjectURL(file);
    setCustomModel(url, file.name);
    setNotice(`تم تحميل النموذج المحلي: ${file.name}`);
    e.target.value = '';
  };

  const handleTabClick = (tabId: EditorTabId) => {
    if (!mobileOpen) {
      setActiveTab(tabId);
      onMobileOpenChange(true);
      if (sheetHeightPct < 24) setSheetHeightPct(42);
    } else if (activeTab === tabId) {
      onMobileOpenChange(false);
    } else {
      setActiveTab(tabId);
    }
  };

  // Drag handler for the edge handle bar ("الخط الفي حافتو")
  const startEdgeDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const boundsEl = studioBoundsRef.current;
    if (!boundsEl) return;

    const bounds = boundsEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startHeightPct = sheetHeightPct;
    const startWidthPx = sideWidthPx;
    const startFloat = { ...floatRect };
    const startMode = dockMode;
    let currentMode = dockMode;

    setIsDraggingEdge(true);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const relX = ev.clientX - bounds.left;
      const relY = ev.clientY - bounds.top;

      if (currentMode === 'floating') {
        const maxX = Math.max(8, bounds.width - startFloat.w - 8);
        const maxY = Math.max(8, bounds.height - 120);
        setFloatRect((prev) => ({
          ...prev,
          x: Math.max(8, Math.min(maxX, startFloat.x + dx)),
          y: Math.max(8, Math.min(maxY, startFloat.y + dy)),
        }));
        return;
      }

      // Snap dock mode smoothly if user drags handle near an opposite edge
      if (currentMode === 'bottom') {
        const nextPct = startHeightPct - (dy / Math.max(240, bounds.height)) * 100;
        if (relY < 48 && nextPct > 72) {
          currentMode = 'top';
          onDockModeChange('top');
          setSheetHeightPct(42);
          return;
        }
        if (relX < 42) {
          currentMode = 'left';
          onDockModeChange('left');
          return;
        }
        if (relX > bounds.width - 42) {
          currentMode = 'right';
          onDockModeChange('right');
          return;
        }
        setSheetHeightPct(Math.max(14, Math.min(84, nextPct)));
      } else if (currentMode === 'top') {
        const nextPct = startHeightPct + (dy / Math.max(240, bounds.height)) * 100;
        if (relY > bounds.height - 64 && nextPct > 72) {
          currentMode = 'bottom';
          onDockModeChange('bottom');
          setSheetHeightPct(42);
          return;
        }
        if (relX < 42) {
          currentMode = 'left';
          onDockModeChange('left');
          return;
        }
        if (relX > bounds.width - 42) {
          currentMode = 'right';
          onDockModeChange('right');
          return;
        }
        setSheetHeightPct(Math.max(14, Math.min(84, nextPct)));
      } else if (currentMode === 'right') {
        if (relY < 48) {
          currentMode = 'top';
          onDockModeChange('top');
          return;
        }
        if (relY > bounds.height - 64) {
          currentMode = 'bottom';
          onDockModeChange('bottom');
          return;
        }
        const nextW = startWidthPx - dx;
        setSideWidthPx(Math.max(190, Math.min(Math.min(440, bounds.width - 40), nextW)));
      } else if (currentMode === 'left') {
        if (relY < 48) {
          currentMode = 'top';
          onDockModeChange('top');
          return;
        }
        if (relY > bounds.height - 64) {
          currentMode = 'bottom';
          onDockModeChange('bottom');
          return;
        }
        const nextW = startWidthPx + dx;
        setSideWidthPx(Math.max(190, Math.min(Math.min(440, bounds.width - 40), nextW)));
      }
    };

    const onUp = (ev: PointerEvent) => {
      setIsDraggingEdge(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      // Collapse only if dragged very low on bottom or very high on top when starting there
      if (startMode === currentMode) {
        if (currentMode === 'bottom' && ev.clientY > bounds.bottom - 38) {
          onMobileOpenChange(false);
        } else if (currentMode === 'top' && ev.clientY < bounds.top + 28) {
          onMobileOpenChange(false);
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Drag corner resize in floating mode
  const startFloatResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const boundsEl = studioBoundsRef.current;
    if (!boundsEl) return;
    const bounds = boundsEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = { ...floatRect };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      setFloatRect({
        ...startRect,
        w: Math.max(220, Math.min(bounds.width - startRect.x - 8, startRect.w - dx)),
        h: Math.max(180, Math.min(bounds.height - startRect.y - 68, startRect.h + dy)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const dockOptions: { id: PanelDockMode; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'bottom', label: 'أسفل', icon: ArrowDownToLine },
    { id: 'top', label: 'أعلى', icon: ArrowUpToLine },
    { id: 'right', label: 'يمين', icon: ArrowRightToLine },
    { id: 'left', label: 'يسار', icon: ArrowLeftToLine },
    { id: 'floating', label: 'حر', icon: Move },
  ];

  // Dynamic positioning styles for the independently movable Options Panel (excluding Category Bar)
  const getOptionsSheetStyle = (): React.CSSProperties => {
    const tabBarOffset = 60; // Keep clear of bottom category bar
    if (dockMode === 'bottom') {
      return {
        left: 0,
        right: 0,
        bottom: `${tabBarOffset}px`,
        height: `${sheetHeightPct}%`,
      };
    }
    if (dockMode === 'top') {
      return {
        left: 0,
        right: 0,
        top: 0,
        height: `${sheetHeightPct}%`,
      };
    }
    if (dockMode === 'right') {
      return {
        right: 0,
        top: 0,
        bottom: `${tabBarOffset}px`,
        width: `${sideWidthPx}px`,
        maxWidth: '90vw',
      };
    }
    if (dockMode === 'left') {
      return {
        left: 0,
        top: 0,
        bottom: `${tabBarOffset}px`,
        width: `${sideWidthPx}px`,
        maxWidth: '90vw',
      };
    }
    return {
      left: `${floatRect.x}px`,
      top: `${floatRect.y}px`,
      width: `${floatRect.w}px`,
      height: `${floatRect.h}px`,
      maxWidth: 'calc(100vw - 16px)',
    };
  };

  const isHorizontalDock = dockMode === 'bottom' || dockMode === 'top' || dockMode === 'floating';

  const edgeBarContent = (
    <div
      onPointerDown={startEdgeDrag}
      title="اسحب هذا الخط لتحريك أو تغيير حجم لوحة التعديلات"
      style={{ touchAction: 'none' }}
      className={`shrink-0 flex items-center justify-between gap-2 px-2.5 select-none bg-[#151521] border-[#d4af37]/30 ${
        isHorizontalDock
          ? `h-9 cursor-ns-resize ${dockMode === 'top' ? 'border-b' : 'border-t border-b border-white/5'} ${
              dockMode === 'floating' ? 'cursor-move rounded-t-2xl' : ''
            }`
          : 'h-9 border-b cursor-ew-resize'
      }`}
    >
      {/* Quick dock mode buttons */}
      <div
        className="flex items-center gap-0.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {dockOptions.map((opt) => {
          const Icon = opt.icon;
          const active = dockMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={`تثبيت: ${opt.label}`}
              onClick={() => onDockModeChange(opt.id)}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-[#d4af37] text-[#09090e]'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      {/* Prominent Edge Handle Line ("الخط الفي حافتو") */}
      <div className="flex-1 flex items-center justify-center py-2">
        <span
          className={`h-1.5 rounded-full transition-all ${
            isDraggingEdge ? 'w-16 bg-[#f3d778]' : 'w-11 bg-[#d4af37]/65'
          }`}
          aria-hidden="true"
        />
      </div>

      {/* Collapse button */}
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => onMobileOpenChange(false)}
        title="إخفاء لوحة الخيارات"
        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:text-[#f3d778] hover:bg-white/10 cursor-pointer"
      >
        <ChevronDown className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <>
      {/* Separate Stationary Category Tabs Bar ("الشريط الذي تحدد من جزء الجسم المطلوب") */}
      <nav className="absolute bottom-0 inset-x-0 z-20 h-[60px] grid grid-cols-5 gap-1 px-2 py-1.5 border-t border-[#d4af37]/25 bg-[#12121c]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id && mobileOpen;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#d4af37] text-[#09090e] font-bold shadow-sm'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Movable / Resizable / Dockable Options & Controls Sheet ("الآخر غير الشريط الذي تحدد من جزء الجسم") */}
      {mobileOpen && (
        <aside
          style={getOptionsSheetStyle()}
          className={`absolute z-20 flex bg-[#101018]/95 border-[#d4af37]/30 shadow-2xl overflow-hidden ${
            dockMode === 'top'
              ? 'flex-col-reverse border-b rounded-b-2xl'
              : dockMode === 'bottom'
                ? 'flex-col border-t rounded-t-2xl'
                : dockMode === 'right'
                  ? 'flex-col border-l'
                  : dockMode === 'left'
                    ? 'flex-col border-r'
                    : 'flex-col border rounded-2xl'
          }`}
        >
          {/* Side edge thin resize bar when docked left/right so user can drag inner vertical edge too */}
          {(dockMode === 'right' || dockMode === 'left') && (
            <div
              onPointerDown={startEdgeDrag}
              style={{ touchAction: 'none' }}
              title="اسحب الحافة لتغيير العرض أو الموقع"
              className={`absolute top-9 bottom-0 w-3 z-30 flex items-center justify-center cursor-ew-resize hover:bg-[#d4af37]/15 ${
                dockMode === 'right' ? 'left-0' : 'right-0'
              }`}
            >
              <span className="w-1 h-14 rounded-full bg-[#d4af37]/60" />
            </div>
          )}

          {edgeBarContent}

          <div
            ref={scrollContainerRef}
            className="flex-1 min-h-0 overflow-y-auto karins-scroll p-3 sm:p-4 space-y-4"
          >
          {activeTab === 'body' && (
            <>
              {/* Clean Sub-navigation inside Body Tab */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#161622] p-1 border border-white/10">
                {[
                  { id: 'shape' as const, label: 'الأحجام والأجزاء' },
                  { id: 'pose' as const, label: 'تحريك الأعضاء' },
                  { id: 'model' as const, label: 'النموذج والملف' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setBodySubTab(sub.id)}
                    className={`min-h-[38px] rounded-lg px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                      bodySubTab === sub.id
                        ? 'bg-[#d4af37] text-[#09090e]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {bodySubTab === 'shape' && (
                <>
                  {/* Gender Selector */}
                  <section className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#f3d778]">الجنس</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'male' as const, label: 'ولد' },
                        { id: 'female' as const, label: 'بنت' },
                      ].map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            isExternalModelActive
                              ? setConfig({ gender: g.id })
                              : setConfig({
                                  gender: g.id,
                                  baseModelId: g.id === 'female' ? 'valkyrie' : 'shinobi',
                                })
                          }
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                            config.gender === g.id
                              ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#f3d778]'
                              : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Body Presets */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">بنية الجسم</h3>
                      <button
                        type="button"
                        onClick={resetPartScales}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151520] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-[#f3d778] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>إرجاع المقاسات</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {BODY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyBodyPreset(preset.id)}
                          className={`min-h-[42px] rounded-lg border px-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                            config.bodyPreset === preset.id
                              ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                              : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Region filter chips */}
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'all' as const, label: 'الكل' },
                      { id: 'head' as const, label: 'العيون والوجه' },
                      { id: 'torso' as const, label: 'الجذع والرقبة' },
                      { id: 'limbs' as const, label: 'الأطراف واليدين' },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setScaleGroup(chip.id)}
                        className={`min-h-[34px] rounded-lg border px-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                          scaleGroup === chip.id
                            ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                            : 'border-white/10 bg-[#151520] text-slate-400'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  {/* Head, Eyes & Face Part Sizes */}
                  {(scaleGroup === 'all' || scaleGroup === 'head') && (
                    <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                        {isExternalModelActive ? 'مقاسات الرأس والفك والعيون' : 'تكبير وتصغير العيون والوجه والأذن'}
                      </h3>
                      <SliderField
                        label="حجم العينين معاً"
                        value={config.eyeSize}
                        min={0}
                        max={1}
                        onChange={(eyeSize) => setConfig({ eyeSize })}
                      />
                      <SliderField
                        label="حجم العين اليمنى (منفردة)"
                        value={config.rightEyeSize}
                        min={0.55}
                        max={1.45}
                        onChange={(rightEyeSize) => setConfig({ rightEyeSize })}
                      />
                      <SliderField
                        label="حجم العين اليسرى (منفردة)"
                        value={config.leftEyeSize}
                        min={0.55}
                        max={1.45}
                        onChange={(leftEyeSize) => setConfig({ leftEyeSize })}
                      />
                      {!isExternalModelActive && (
                        <>
                          <SliderField
                            label="تباعد العينين"
                            value={config.eyeSpacing}
                            min={-0.6}
                            max={0.8}
                            mode="signedPct"
                            onChange={(eyeSpacing) => setConfig({ eyeSpacing })}
                          />
                          <SliderField
                            label="ارتفاع العينين والحواجب"
                            value={config.eyeHeight}
                            min={-0.6}
                            max={0.8}
                            mode="signedPct"
                            onChange={(eyeHeight) => setConfig({ eyeHeight })}
                          />
                          <SliderField
                            label="حجم الأنف"
                            value={config.noseSize}
                            min={0.65}
                            max={1.45}
                            onChange={(noseSize) => setConfig({ noseSize })}
                          />
                          <SliderField
                            label="عرض الفم والشفاه"
                            value={config.mouthWidth}
                            min={0.65}
                            max={1.45}
                            onChange={(mouthWidth) => setConfig({ mouthWidth })}
                          />
                          <SliderField
                            label="حجم الأذنين"
                            value={config.earSize}
                            min={0.55}
                            max={1.50}
                            onChange={(earSize) => setConfig({ earSize })}
                          />
                        </>
                      )}
                      <SliderField
                        label="حجم الرأس الكلي"
                        value={config.headSize}
                        min={0.78}
                        max={1.30}
                        onChange={(headSize) => setConfig({ headSize })}
                      />
                      <SliderField
                        label="عرض الرأس"
                        value={config.headWidth}
                        min={0.80}
                        max={1.25}
                        onChange={(headWidth) => setConfig({ headWidth })}
                      />
                      <SliderField
                        label="طول الرأس"
                        value={config.headHeight}
                        min={0.82}
                        max={1.25}
                        onChange={(headHeight) => setConfig({ headHeight })}
                      />
                      <SliderField
                        label="عرض / حدة الفك"
                        value={config.jawWidth}
                        min={0.72}
                        max={1.32}
                        onChange={(jawWidth) => setConfig({ jawWidth })}
                      />
                    </section>
                  )}

                  {/* Torso & Neck Part Sizes */}
                  {(scaleGroup === 'all' || scaleGroup === 'torso') && (
                    <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                        مقاييس الجسم والجذع والرقبة
                      </h3>
                      <SliderField
                        label="الطول الكلي"
                        value={config.height}
                        min={0.78}
                        max={1.28}
                        onChange={(height) => setConfig({ height })}
                      />
                      <SliderField
                        label="الوزن والامتلاء"
                        value={config.weight}
                        min={0}
                        max={1}
                        onChange={(weight) => setConfig({ weight })}
                      />
                      <SliderField
                        label="عرض الأكتاف"
                        value={config.shoulderWidth}
                        min={0.78}
                        max={1.28}
                        onChange={(shoulderWidth) => setConfig({ shoulderWidth })}
                      />
                      <SliderField
                        label="حجم الصدر"
                        value={config.chestScale}
                        min={0.80}
                        max={1.30}
                        onChange={(chestScale) => setConfig({ chestScale })}
                      />
                      <SliderField
                        label="عرض الخصر"
                        value={config.waistWidth}
                        min={0.75}
                        max={1.30}
                        onChange={(waistWidth) => setConfig({ waistWidth })}
                      />
                      <SliderField
                        label="عرض الأرداف"
                        value={config.hipsWidth}
                        min={0.78}
                        max={1.32}
                        onChange={(hipsWidth) => setConfig({ hipsWidth })}
                      />
                      <SliderField
                        label="طول الرقبة"
                        value={config.neckLength}
                        min={0.75}
                        max={1.25}
                        onChange={(neckLength) => setConfig({ neckLength })}
                      />
                      <SliderField
                        label="سُمك الرقبة"
                        value={config.neckThickness}
                        min={0.75}
                        max={1.35}
                        onChange={(neckThickness) => setConfig({ neckThickness })}
                      />
                    </section>
                  )}

                  {/* Limbs, Hands & Feet Sizes */}
                  {(scaleGroup === 'all' || scaleGroup === 'limbs') && (
                    <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                        أحجام الأطراف واليدين والقدمين
                      </h3>
                      <SliderField
                        label="سُمك الذراعين والساقين"
                        value={config.limbThickness}
                        min={0.75}
                        max={1.32}
                        onChange={(limbThickness) => setConfig({ limbThickness })}
                      />
                      <SliderField
                        label="حجم اليدين"
                        value={config.handSize}
                        min={0.75}
                        max={1.35}
                        onChange={(handSize) => setConfig({ handSize })}
                      />
                      <SliderField
                        label="حجم القدمين والحذاء"
                        value={config.footSize}
                        min={0.75}
                        max={1.35}
                        onChange={(footSize) => setConfig({ footSize })}
                      />
                    </section>
                  )}

                  {/* Skin & Eye Colors */}
                  <section className="space-y-3 rounded-xl border border-white/10 bg-[#151520] p-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#f3d778]">لون البشرة</h3>
                        <div className="flex items-center gap-1.5">
                          {isExternalModelActive && externalColorOverrides.skin && (
                            <button
                              type="button"
                              onClick={() => resetExternalColorOverride(['skin'])}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#101018] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-[#f3d778] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>الأصلي</span>
                            </button>
                          )}
                          <input
                            type="color"
                            aria-label="لون البشرة المخصص"
                            value={config.skinColor}
                            onChange={(e) => setConfig({ skinColor: e.target.value })}
                            className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-6 gap-2">
                        {SKIN_COLORS.map((c) => {
                          const selected =
                            (!isExternalModelActive || externalColorOverrides.skin) &&
                            config.skinColor.toLowerCase() === c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              title={c.name}
                              onClick={() => setConfig({ skinColor: c.hex })}
                              className={`h-11 rounded-lg border-2 flex items-center justify-center transition-transform cursor-pointer ${
                                selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            >
                              {selected && <Check className="w-4 h-4 text-[#09090e]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-white/5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#f3d778]">لون العيون</h3>
                        <div className="flex items-center gap-1.5">
                          {isExternalModelActive && externalColorOverrides.eyes && (
                            <button
                              type="button"
                              onClick={() => resetExternalColorOverride(['eyes'])}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#101018] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-[#f3d778] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>الأصلي</span>
                            </button>
                          )}
                          <input
                            type="color"
                            aria-label="لون العيون المخصص"
                            value={config.eyeColor}
                            onChange={(e) => setConfig({ eyeColor: e.target.value })}
                            className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-6 gap-2">
                        {EYE_COLORS.map((c) => {
                          const selected =
                            (!isExternalModelActive || externalColorOverrides.eyes) &&
                            config.eyeColor.toLowerCase() === c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              title={c.name}
                              onClick={() => setConfig({ eyeColor: c.hex })}
                              className={`h-11 rounded-lg border-2 flex items-center justify-center transition-transform cursor-pointer ${
                                selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            >
                              {selected && <Check className="w-4 h-4 text-white" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                </>
              )}

              {bodySubTab === 'pose' && (
                <>
                  {/* Pose Presets */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">الوضعيات الجاهزة</h3>
                      <button
                        type="button"
                        onClick={resetJoints}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151520] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-[#f3d778] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>تصفير المفاصل</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {POSES.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPosePreset(p.id)}
                          className={`min-h-[42px] rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                            config.pose === p.id
                              ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                              : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Pose Joint Region Filter Chips */}
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'all' as const, label: 'الكل' },
                      { id: 'core' as const, label: 'الرأس والجذع' },
                      { id: 'arms' as const, label: 'الذراعان واليدين' },
                      { id: 'legs' as const, label: 'الساقان والقدمين' },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setPoseGroup(chip.id)}
                        className={`min-h-[34px] rounded-lg border px-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                          poseGroup === chip.id
                            ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                            : 'border-white/10 bg-[#151520] text-slate-400'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  {/* Hips, Spine & Head 3-Axis Articulation */}
                  {(poseGroup === 'all' || poseGroup === 'core') && (
                    <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778]">تحريك الحوض والجذع والرأس</h3>
                      <SliderField
                        label="ارتفاع/انخفاض الحوض"
                        value={config.joints.hipsLift}
                        min={-0.25}
                        max={0.18}
                        mode="cm"
                        onChange={(v) => setJoint('hipsLift', v)}
                      />
                      <SliderField
                        label="دوران الحوض يمين/يسار"
                        value={config.joints.hipsYaw}
                        min={-0.7}
                        max={0.7}
                        mode="deg"
                        onChange={(v) => setJoint('hipsYaw', v)}
                      />
                      <SliderField
                        label="ميلان الحوض أمام/خلف"
                        value={config.joints.hipsPitch}
                        min={-0.45}
                        max={0.45}
                        mode="deg"
                        onChange={(v) => setJoint('hipsPitch', v)}
                      />
                      <SliderField
                        label="دوران الجذع"
                        value={config.joints.spineYaw}
                        min={-0.65}
                        max={0.65}
                        mode="deg"
                        onChange={(v) => setJoint('spineYaw', v)}
                      />
                      <SliderField
                        label="انحناء الجذع"
                        value={config.joints.spinePitch}
                        min={-0.45}
                        max={0.55}
                        mode="deg"
                        onChange={(v) => setJoint('spinePitch', v)}
                      />
                      <SliderField
                        label="ميلان الجذع جانبياً"
                        value={config.joints.spineRoll}
                        min={-0.4}
                        max={0.4}
                        mode="deg"
                        onChange={(v) => setJoint('spineRoll', v)}
                      />
                      <SliderField
                        label="التفات الرأس"
                        value={config.joints.headYaw}
                        min={-0.75}
                        max={0.75}
                        mode="deg"
                        onChange={(v) => setJoint('headYaw', v)}
                      />
                      <SliderField
                        label="ميلان الرأس للأعلى/للأسفل"
                        value={config.joints.headPitch}
                        min={-0.5}
                        max={0.5}
                        mode="deg"
                        onChange={(v) => setJoint('headPitch', v)}
                      />
                      <SliderField
                        label="إمالة الرأس جانبياً"
                        value={config.joints.headRoll}
                        min={-0.45}
                        max={0.45}
                        mode="deg"
                        onChange={(v) => setJoint('headRoll', v)}
                      />
                    </section>
                  )}

                  {/* Full 5-DOF Left & Right Arms Articulation */}
                  {(poseGroup === 'all' || poseGroup === 'arms') && (
                    <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778]">تحريك الذراعين والمرفقين واليدين</h3>
                      <SliderField
                        label="رفع الذراع الأيمن"
                        value={config.joints.rightArmRaise}
                        min={-0.6}
                        max={2.8}
                        mode="deg"
                        onChange={(v) => setJoint('rightArmRaise', v)}
                      />
                      <SliderField
                        label="فتح الذراع الأيمن"
                        value={config.joints.rightArmSpread}
                        min={-0.2}
                        max={1.55}
                        mode="deg"
                        onChange={(v) => setJoint('rightArmSpread', v)}
                      />
                      <SliderField
                        label="لف الذراع الأيمن"
                        value={config.joints.rightArmTwist}
                        min={-1.2}
                        max={1.2}
                        mode="deg"
                        onChange={(v) => setJoint('rightArmTwist', v)}
                      />
                      <SliderField
                        label="ثني المرفق الأيمن"
                        value={config.joints.rightElbowBend}
                        min={0}
                        max={2.25}
                        mode="deg"
                        onChange={(v) => setJoint('rightElbowBend', v)}
                      />
                      <SliderField
                        label="ثني المعصم واليد اليمنى"
                        value={config.joints.rightWristPitch}
                        min={-0.9}
                        max={0.9}
                        mode="deg"
                        onChange={(v) => setJoint('rightWristPitch', v)}
                      />

                      <div className="pt-2 border-t border-white/5 space-y-2">
                        <SliderField
                          label="رفع الذراع الأيسر"
                          value={config.joints.leftArmRaise}
                          min={-0.6}
                          max={2.8}
                          mode="deg"
                          onChange={(v) => setJoint('leftArmRaise', v)}
                        />
                        <SliderField
                          label="فتح الذراع الأيسر"
                          value={config.joints.leftArmSpread}
                          min={-0.2}
                          max={1.55}
                          mode="deg"
                          onChange={(v) => setJoint('leftArmSpread', v)}
                        />
                        <SliderField
                          label="لف الذراع الأيسر"
                          value={config.joints.leftArmTwist}
                          min={-1.2}
                          max={1.2}
                          mode="deg"
                          onChange={(v) => setJoint('leftArmTwist', v)}
                        />
                        <SliderField
                          label="ثني المرفق الأيسر"
                          value={config.joints.leftElbowBend}
                          min={0}
                          max={2.25}
                          mode="deg"
                          onChange={(v) => setJoint('leftElbowBend', v)}
                        />
                        <SliderField
                          label="ثني المعصم واليد اليسرى"
                          value={config.joints.leftWristPitch}
                          min={-0.9}
                          max={0.9}
                          mode="deg"
                          onChange={(v) => setJoint('leftWristPitch', v)}
                        />
                      </div>
                    </section>
                  )}

                  {/* Full 5-DOF Left & Right Legs Articulation */}
                  {(poseGroup === 'all' || poseGroup === 'legs') && (
                    <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <h3 className="text-xs font-semibold text-[#f3d778]">تحريك الساقين والركبتين والقدمين</h3>
                      <SliderField
                        label="رفع الفخذ الأيمن"
                        value={config.joints.rightLegRaise}
                        min={-0.75}
                        max={1.35}
                        mode="deg"
                        onChange={(v) => setJoint('rightLegRaise', v)}
                      />
                      <SliderField
                        label="فتح الساق اليمنى"
                        value={config.joints.rightLegSpread}
                        min={-0.1}
                        max={0.85}
                        mode="deg"
                        onChange={(v) => setJoint('rightLegSpread', v)}
                      />
                      <SliderField
                        label="لف الساق اليمنى"
                        value={config.joints.rightLegTwist}
                        min={-0.8}
                        max={0.8}
                        mode="deg"
                        onChange={(v) => setJoint('rightLegTwist', v)}
                      />
                      <SliderField
                        label="ثني الركبة اليمنى"
                        value={config.joints.rightKneeBend}
                        min={0}
                        max={1.75}
                        mode="deg"
                        onChange={(v) => setJoint('rightKneeBend', v)}
                      />
                      <SliderField
                        label="ميلان القدم اليمنى"
                        value={config.joints.rightFootPitch}
                        min={-0.65}
                        max={0.65}
                        mode="deg"
                        onChange={(v) => setJoint('rightFootPitch', v)}
                      />

                      <div className="pt-2 border-t border-white/5 space-y-2">
                        <SliderField
                          label="رفع الفخذ الأيسر"
                          value={config.joints.leftLegRaise}
                          min={-0.75}
                          max={1.35}
                          mode="deg"
                          onChange={(v) => setJoint('leftLegRaise', v)}
                        />
                        <SliderField
                          label="فتح الساق اليسرى"
                          value={config.joints.leftLegSpread}
                          min={-0.1}
                          max={0.85}
                          mode="deg"
                          onChange={(v) => setJoint('leftLegSpread', v)}
                        />
                        <SliderField
                          label="لف الساق اليسرى"
                          value={config.joints.leftLegTwist}
                          min={-0.8}
                          max={0.8}
                          mode="deg"
                          onChange={(v) => setJoint('leftLegTwist', v)}
                        />
                        <SliderField
                          label="ثني الركبة اليسرى"
                          value={config.joints.leftKneeBend}
                          min={0}
                          max={1.75}
                          mode="deg"
                          onChange={(v) => setJoint('leftKneeBend', v)}
                        />
                        <SliderField
                          label="ميلان القدم اليسرى"
                          value={config.joints.leftFootPitch}
                          min={-0.65}
                          max={0.65}
                          mode="deg"
                          onChange={(v) => setJoint('leftFootPitch', v)}
                        />
                      </div>
                    </section>
                  )}
                </>
              )}

              {bodySubTab === 'model' && (
                <>
                  {/* Active External Model Banner with 1-tap return to built-in model */}
                  {(activeOnlineModelId || customModelName) && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-300 truncate">
                          النموذج المُفعّل:{' '}
                          {customModelName ||
                            ONLINE_MODELS.find((m) => m.id === activeOnlineModelId)?.name ||
                            cachedModels[activeOnlineModelId || '']?.name ||
                            'نموذج محفوظ'}
                        </div>
                        <p className="text-[10px] text-slate-300 mt-0.5">
                          تحكم كامل: الجسم، المفاصل، الشعر، العيون، الملابس، والألوان · يعمل أوفلاين.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={resetExternalToDefault}
                          className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg border border-white/20 bg-[#151520] px-2.5 text-[11px] font-bold text-slate-100 hover:border-[#d4af37] hover:text-[#f3d778] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>إرجاع للافتراضي</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomModel(null, null);
                            setActiveOnlineModel(null);
                            setNotice('تم التبديل إلى المجسم المدمج');
                          }}
                          className="shrink-0 min-h-[34px] rounded-lg bg-[#d4af37] px-3 text-[11px] font-bold text-[#09090e] cursor-pointer"
                        >
                          المجسم المدمج
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Built-in Bundled Offline Models (always available, never removed) */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5 text-[#f3d778]" />
                        <h3 className="text-xs font-semibold text-[#f3d778]">
                          المجسمات المدمجة (تعديل كامل)
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-[#f3d778] transition-colors cursor-pointer py-1"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>استيراد VRM/GLB</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".vrm,.glb,.gltf,.json,.karins.json"
                        className="hidden"
                        onChange={handleImportFile}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {BASE_MODELS.map((m) => {
                        const selected =
                          !customModelName && !activeOnlineModelId && config.baseModelId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setCustomModel(null, null);
                              setActiveOnlineModel(null);
                              setConfig({ baseModelId: m.id, gender: m.defaultGender });
                            }}
                            className={`min-h-[54px] rounded-xl border p-2 text-right transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                                : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{m.name}</div>
                            <div className="text-[10px] text-[#f3d778]/85 mt-0.5">
                              مدمج · {m.format}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Online Anime VRM Models: Download Once & Save Permanently Offline */}
                  <section className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <CloudDownload className="w-3.5 h-3.5 text-[#f3d778]" />
                        <h3 className="text-xs font-semibold text-[#f3d778]">
                          نماذج أنمي من الإنترنت (تنزيل مرة واحدة)
                        </h3>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      يتم تنزيل النموذج من الإنترنت مرة واحدة فقط ويُحفظ دائماً على جهازك لتستخدمه بدون إنترنت لاحقاً.
                    </p>

                    <div className="space-y-2">
                      {ONLINE_MODELS.slice(0, visibleOnlineModelsCount).map((model) => {
                        const cached = cachedModels[model.id];
                        const isDownloading = downloadingId === model.id;
                        const isActive = activeOnlineModelId === model.id && !customModelName;
                        const sizeDisplay = cached
                          ? `${(cached.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                          : model.sizeLabel;

                        return (
                          <div
                            key={model.id}
                            className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                              isActive
                                ? 'border-[#d4af37] bg-[#d4af37]/10'
                                : 'border-white/10 bg-[#151520]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#d4af37]/30 bg-[#0b0b13] shrink-0">
                                <img
                                  src={model.previewUrl}
                                  alt={model.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="text-xs font-bold text-white truncate">
                                    {model.name}
                                  </div>
                                  {cached && (
                                    <span className="shrink-0 text-[10px] font-bold text-emerald-300">
                                      محفوظ
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-300 font-mono tabular-nums mt-0.5 flex items-center gap-1.5">
                                  <span>{model.format}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{sizeDisplay}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                                  {model.subtitle}
                                </div>
                              </div>
                            </div>

                            {isDownloading && (
                              <div className="space-y-1">
                                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full bg-[#d4af37] transition-all duration-200"
                                    style={{ width: `${downloadProgress}%` }}
                                  />
                                </div>
                                <div className="text-[10px] text-[#f3d778] text-left font-mono">
                                  {downloadProgress}%
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(downloadingId)}
                                onClick={() => handleDownloadAndUseModel(model)}
                                className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                  isActive
                                    ? 'bg-[#d4af37] text-[#09090e]'
                                    : cached
                                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/30'
                                      : 'bg-[#d4af37]/20 border border-[#d4af37]/45 text-[#f3d778] hover:bg-[#d4af37]/30'
                                }`}
                              >
                                {isDownloading ? (
                                  <span>جاري التنزيل والحفظ...</span>
                                ) : isActive ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>مُفعّل الآن (يعمل أوفلاين)</span>
                                  </>
                                ) : cached ? (
                                  <span>استخدام النموذج المحفوظ</span>
                                ) : (
                                  <>
                                    <CloudDownload className="w-3.5 h-3.5" />
                                    <span>تنزيل وحفظ مرة واحدة</span>
                                  </>
                                )}
                              </button>

                              {cached && !isDownloading && (
                                <button
                                  type="button"
                                  title="حذف من التخزين المحلي"
                                  onClick={() => handleDeleteCached(model.id, model.name)}
                                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-red-500/25 text-red-400 hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* Pagination Controls: Show 5 at a time */}
                      {visibleOnlineModelsCount < ONLINE_MODELS.length && (
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleOnlineModelsCount((prev) =>
                              Math.min(prev + 5, ONLINE_MODELS.length),
                            )
                          }
                          className="w-full py-2.5 px-3 rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/10 hover:bg-[#d4af37]/20 text-[#f3d778] font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.99] cursor-pointer"
                        >
                          <ChevronDown className="w-4 h-4" />
                          <span>
                            عرض المزيد (+5 نماذج) — معروض {visibleOnlineModelsCount} من {ONLINE_MODELS.length}
                          </span>
                        </button>
                      )}

                      {visibleOnlineModelsCount > 5 && (
                        <button
                          type="button"
                          onClick={() => setVisibleOnlineModelsCount(5)}
                          className="w-full py-2 px-3 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>طي القائمة (عرض أول 5 نماذج فقط)</span>
                        </button>
                      )}

                      {/* Extra user-downloaded custom URL models saved in IndexedDB */}
                      {Object.values(cachedModels)
                        .filter((c) => !ONLINE_MODELS.some((m) => m.id === c.id))
                        .map((customCached) => {
                          const isActive =
                            activeOnlineModelId === customCached.id && !customModelName;
                          return (
                            <div
                              key={customCached.id}
                              className={`rounded-xl border p-2.5 space-y-2 ${
                                isActive
                                  ? 'border-[#d4af37] bg-[#d4af37]/10'
                                  : 'border-white/10 bg-[#151520]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">
                                    {customCached.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {customCached.format} ·{' '}
                                    {(customCached.sizeBytes / (1024 * 1024)).toFixed(1)} MB · محفوظ
                                  </div>
                                </div>
                                <span className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/35 text-[9px] font-bold text-emerald-300">
                                  محفوظ
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveOnlineModel(customCached.id)}
                                  className={`flex-1 min-h-[36px] rounded-lg px-3 text-xs font-bold cursor-pointer ${
                                    isActive
                                      ? 'bg-[#d4af37] text-[#09090e]'
                                      : 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200'
                                  }`}
                                >
                                  {isActive ? 'مُفعّل الآن' : 'استخدام النموذج المحفوظ'}
                                </button>
                                <button
                                  type="button"
                                  title="حذف"
                                  onClick={() =>
                                    handleDeleteCached(customCached.id, customCached.name)
                                  }
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-red-500/25 text-red-400 hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Direct custom HTTPS VRM/GLB link downloader */}
                    <form onSubmit={handleDownloadCustomUrl} className="space-y-1.5 pt-1">
                      <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-300">
                        <Globe className="w-3.5 h-3.5 text-[#f3d778]" />
                        <span>أو تنزيل نموذج مباشر من رابط (.vrm / .glb)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          dir="ltr"
                          value={customUrlInput}
                          onChange={(e) => setCustomUrlInput(e.target.value)}
                          placeholder="https://.../model.vrm"
                          className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-white/10 bg-[#151520] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={Boolean(downloadingId) || !customUrlInput.trim()}
                          className="min-h-[40px] shrink-0 rounded-xl bg-[#d4af37] px-3 text-xs font-bold text-[#09090e] hover:bg-[#f3d778] disabled:opacity-50 cursor-pointer"
                        >
                          تنزيل
                        </button>
                      </div>
                    </form>
                  </section>

                  <section className="space-y-1.5 pt-1 border-t border-white/10">
                    <label className="block text-xs font-semibold text-[#f3d778]">اسم الشخصية</label>
                    <input
                      type="text"
                      value={config.name}
                      onChange={(e) => setConfig({ name: e.target.value })}
                      placeholder="أدخل اسم الشخصية..."
                      className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#151520] px-3 py-2 text-base sm:text-xs text-white focus:border-[#d4af37] focus:outline-none"
                    />
                  </section>
                </>
              )}
            </>
          )}

          {activeTab === 'hair' && (
            <>
              {isExternalModelActive && (
                <section className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setUseExternalOriginalHair(true)}
                    className={`w-full min-h-[44px] rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer flex items-center justify-between ${
                      useExternalOriginalHair
                        ? 'border-[#d4af37] bg-[#d4af37]/20 text-white font-bold'
                        : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">الشعر الأصلي للنموذج المُنزّل</div>
                      <div className="text-[10px] text-slate-400">
                        أو اختر أي تسريحة بالأسفل لاستبداله فوراً
                      </div>
                    </div>
                    {useExternalOriginalHair && <Check className="w-4 h-4 text-[#f3d778]" />}
                  </button>
                </section>
              )}

              {(!isExternalModelActive || !useExternalOriginalHair) && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#f3d778]">نمط الغرة (مقدمة الشعر)</h3>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BANGS_STYLES.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setConfig({ bangsStyle: b.id })}
                        className={`min-h-[42px] rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                          config.bangsStyle === b.id
                            ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                            : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#f3d778]">تسريحة الشعر</h3>
                <div className="grid grid-cols-2 gap-2">
                  {HAIR_STYLES.map((style) => {
                    const selected =
                      (!isExternalModelActive || !useExternalOriginalHair) &&
                      config.hairStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => {
                          if (isExternalModelActive) {
                            setUseExternalOriginalHair(false);
                          }
                          setConfig({ hairStyle: style.id });
                        }}
                        className={`min-h-[48px] rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                            : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold">{style.name}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{style.tag}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 rounded-xl border border-white/10 bg-[#151520] p-3">
                <h3 className="text-xs font-semibold text-[#f3d778]">تخصيص مقاسات ولمعة الشعر</h3>
                <SliderField
                  label="طول الشعر الكلي"
                  value={config.hairLength}
                  min={0.6}
                  max={1.6}
                  onChange={(hairLength) => setConfig({ hairLength })}
                />
                <SliderField
                  label="كثافة ونفخة الشعر (Puff & Volume)"
                  value={config.hairVolume ?? 1.0}
                  min={0.8}
                  max={1.35}
                  onChange={(hairVolume) => setConfig({ hairVolume })}
                />
                <SliderField
                  label="لمعة الشعر (Webtoon Sheen)"
                  value={config.hairSheen ?? 0.65}
                  min={0.0}
                  max={1.0}
                  onChange={(hairSheen) => setConfig({ hairSheen })}
                />
                {(!isExternalModelActive || !useExternalOriginalHair) && (
                  <>
                    <SliderField
                      label="طول الغرة الكورية"
                      value={config.bangsLength ?? 1.0}
                      min={0.6}
                      max={1.5}
                      onChange={(bangsLength) => setConfig({ bangsLength })}
                    />
                    <SliderField
                      label="تموج وعفوية الخصل (Messiness)"
                      value={config.hairMessiness ?? 0.25}
                      min={0.0}
                      max={0.8}
                      onChange={(hairMessiness) => setConfig({ hairMessiness })}
                    />

                    <div className="pt-2 border-t border-white/5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfig({ showAhoge: !config.showAhoge })}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          config.showAhoge
                            ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                            : 'border-white/10 bg-[#11111a] text-slate-400'
                        }`}
                      >
                        خصلة الأنمي العلوية: {config.showAhoge ? 'مفعلة' : 'معطلة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfig({ showFlyaways: !config.showFlyaways })}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          config.showFlyaways
                            ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                            : 'border-white/10 bg-[#11111a] text-slate-400'
                        }`}
                      >
                        خصلات ناعمة متطايرة: {config.showFlyaways ? 'مفعلة' : 'معطلة'}
                      </button>
                    </div>
                  </>
                )}
              </section>

              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#f3d778]">لون الشعر</h3>
                  <div className="flex items-center gap-1.5">
                    {isExternalModelActive && externalColorOverrides.hair && (
                      <button
                        type="button"
                        onClick={() => resetExternalColorOverride(['hair'])}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151520] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-[#f3d778] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>الأصلي</span>
                      </button>
                    )}
                    <input
                      type="color"
                      aria-label="لون شعر مخصص"
                      value={config.hairColor}
                      onChange={(e) => setConfig({ hairColor: e.target.value })}
                      className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {HAIR_COLORS.map((c) => {
                    const selected =
                      (!isExternalModelActive || !useExternalOriginalHair || externalColorOverrides.hair) &&
                      config.hairColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => setConfig({ hairColor: c.hex })}
                        className={`h-11 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                          selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {selected && (
                          <Check
                            className={`w-4 h-4 ${
                              c.hex === '#f1f5f9' || c.hex === '#e5b842'
                                ? 'text-[#09090e]'
                                : 'text-white'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'face' && (
            <>
              {!isExternalModelActive && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#f3d778]">شكل الوجه</h3>
                  <div className="grid grid-cols-5 gap-1.5">
                    {FACE_SHAPES.map((shape) => (
                      <button
                        key={shape.id}
                        type="button"
                        onClick={() => setConfig({ faceShape: shape.id })}
                        className={`min-h-[44px] rounded-lg border px-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                          config.faceShape === shape.id
                            ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                            : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {shape.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                <h3 className="text-xs font-semibold text-[#f3d778]">تعبير العيون</h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {EYE_EXPRESSIONS.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setConfig({ eyeExpression: exp.id })}
                      className={`min-h-[44px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        config.eyeExpression === exp.id
                          ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                          : 'border-white/10 bg-[#101018] text-slate-300'
                      }`}
                    >
                      {exp.label}
                    </button>
                  ))}
                </div>
                <SliderField
                  label="الشدة"
                  value={config.eyeExpressionIntensity}
                  min={0}
                  max={1}
                  onChange={(eyeExpressionIntensity) => setConfig({ eyeExpressionIntensity })}
                />
              </section>

              <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                <h3 className="text-xs font-semibold text-[#f3d778]">تعبير الفم</h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOUTH_EXPRESSIONS.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setConfig({ mouthExpression: exp.id })}
                      className={`min-h-[44px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        config.mouthExpression === exp.id
                          ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                          : 'border-white/10 bg-[#101018] text-slate-300'
                      }`}
                    >
                      {exp.label}
                    </button>
                  ))}
                </div>
                <SliderField
                  label="الشدة"
                  value={config.mouthExpressionIntensity}
                  min={0}
                  max={1}
                  onChange={(mouthExpressionIntensity) => setConfig({ mouthExpressionIntensity })}
                />
              </section>

              <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                <h3 className="text-xs font-semibold text-[#f3d778]">تعبير الحواجب</h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {BROW_EXPRESSIONS.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setConfig({ browExpression: exp.id })}
                      className={`min-h-[44px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        config.browExpression === exp.id
                          ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                          : 'border-white/10 bg-[#101018] text-slate-300'
                      }`}
                    >
                      {exp.label}
                    </button>
                  ))}
                </div>
                <SliderField
                  label="الشدة"
                  value={config.browExpressionIntensity}
                  min={0}
                  max={1}
                  onChange={(browExpressionIntensity) => setConfig({ browExpressionIntensity })}
                />
              </section>
            </>
          )}

          {activeTab === 'outfit' && (
            <>
              {isExternalModelActive && (
                <section className="space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUseExternalOriginalOutfit(true)}
                      className={`flex-1 min-h-[44px] rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer flex items-center justify-between ${
                        useExternalOriginalOutfit
                          ? 'border-[#d4af37] bg-[#d4af37]/20 text-white font-bold'
                          : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold">الملابس الأصلية للنموذج</div>
                        <div className="text-[10px] text-slate-400">
                          أو اختر أي زي بالأسفل لاستبدالها فوراً
                        </div>
                      </div>
                      {useExternalOriginalOutfit && <Check className="w-4 h-4 text-[#f3d778]" />}
                    </button>
                    <button
                      type="button"
                      onClick={resetExternalToDefault}
                      title="إرجاع للافتراضي"
                      className="min-h-[44px] shrink-0 rounded-xl border border-white/15 bg-[#151520] px-3 text-[11px] font-bold text-slate-200 hover:border-[#d4af37] hover:text-[#f3d778] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>الافتراضي</span>
                    </button>
                  </div>
                </section>
              )}

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#161622] p-1 border border-white/10">
                {[
                  { id: 'pieces' as const, label: 'القطع والتفاصيل' },
                  { id: 'colors' as const, label: 'ألوان اللبس والبنطال' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setOutfitSubTab(sub.id)}
                    className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer ${
                      outfitSubTab === sub.id
                        ? 'bg-[#d4af37] text-[#09090e]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {outfitSubTab === 'pieces' && (
                <>
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#f3d778]">الزي العلوي</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {OUTFITS.map((outfit) => {
                        const selected =
                          (!isExternalModelActive || !useExternalOriginalOutfit) &&
                          config.outfitId === outfit.id;
                        return (
                          <button
                            key={outfit.id}
                            type="button"
                            onClick={() => setConfig({ outfitId: outfit.id })}
                            className={`min-h-[50px] rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                                : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-semibold">{outfit.name}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{outfit.category}</div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="space-y-3 rounded-xl border border-white/10 bg-[#151520] p-3">
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-[#f3d778]">تصميم البنطال / السفلي</h3>
                      <div className="grid grid-cols-3 gap-1.5">
                        {PANTS_STYLES.map((p) => {
                          const selected =
                            (!isExternalModelActive || !useExternalOriginalOutfit) &&
                            config.pantsStyle === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setConfig({ pantsStyle: p.id })}
                              className={`min-h-[40px] rounded-lg border px-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                                  : 'border-white/10 bg-[#101018] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                      <h3 className="text-xs font-semibold text-[#f3d778]">شكل الحذاء</h3>
                      <div className="grid grid-cols-2 gap-2">
                        {SHOES_STYLES.map((s) => {
                          const selected =
                            (!isExternalModelActive || !useExternalOriginalOutfit) &&
                            config.shoesStyle === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setConfig({ shoesStyle: s.id })}
                              className={`min-h-[40px] rounded-lg border px-2 text-xs font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                                  : 'border-white/10 bg-[#101018] text-slate-300'
                              }`}
                            >
                              {s.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                      <h3 className="text-xs font-semibold text-[#f3d778]">طول الأكمام</h3>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SLEEVE_STYLES.map((sl) => (
                          <button
                            key={sl.id}
                            type="button"
                            onClick={() => setConfig({ sleeveStyle: sl.id })}
                            className={`min-h-[38px] rounded-lg border px-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              config.sleeveStyle === sl.id
                                ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                                : 'border-white/10 bg-[#101018] text-slate-300'
                            }`}
                          >
                            {sl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/5">
                      <div>
                        <div className="text-xs font-semibold text-[#f3d778]">أحزمة الصدر الجلدية</div>
                        <div className="text-[10px] text-slate-400">إضافة أو إزالة أحزمة الأناقة على الصدر</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfig({ showHarness: !config.showHarness })}
                        className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                          config.showHarness
                            ? 'bg-[#d4af37] text-[#09090e]'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {config.showHarness ? 'مفعّل' : 'مخفي'}
                      </button>
                    </div>
                  </section>
                </>
              )}

              {outfitSubTab === 'colors' && (
                <section className="space-y-3 rounded-xl border border-white/10 bg-[#151520] p-3">
                  {isExternalModelActive &&
                    (externalColorOverrides.outfit ||
                      externalColorOverrides.pants ||
                      externalColorOverrides.shoes ||
                      externalColorOverrides.accent) && (
                      <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <span className="text-[11px] text-slate-300">إعادة ألوان الملابس الأصلية</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetExternalColorOverride(['outfit', 'pants', 'shoes', 'accent'])
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#101018] px-2.5 py-1 text-[10px] font-bold text-[#f3d778] hover:border-[#d4af37] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>الألوان الأصلية</span>
                        </button>
                      </div>
                    )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">لون القميص / المعطف</h3>
                      <input
                        type="color"
                        aria-label="لون اللبس المخصص"
                        value={config.outfitColor}
                        onChange={(e) => setConfig({ outfitColor: e.target.value })}
                        className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {OUTFIT_COLORS.map((c) => {
                        const selected =
                          (!isExternalModelActive || !useExternalOriginalOutfit || externalColorOverrides.outfit) &&
                          config.outfitColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.name}
                            onClick={() => setConfig({ outfitColor: c.hex })}
                            className={`h-11 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                              selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {selected && (
                              <Check
                                className={`w-4 h-4 ${
                                  c.hex === '#f4f6fa' ? 'text-[#09090e]' : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">لون البنطال / التنورة</h3>
                      <input
                        type="color"
                        aria-label="لون البنطال المخصص"
                        value={config.pantsColor}
                        onChange={(e) => setConfig({ pantsColor: e.target.value })}
                        className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {PANTS_COLORS.map((c) => {
                        const selected =
                          (!isExternalModelActive || !useExternalOriginalOutfit || externalColorOverrides.pants) &&
                          config.pantsColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.name}
                            onClick={() => setConfig({ pantsColor: c.hex })}
                            className={`h-11 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                              selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {selected && (
                              <Check
                                className={`w-4 h-4 ${
                                  c.hex === '#eceff4' || c.hex === '#cfc5b4'
                                    ? 'text-[#09090e]'
                                    : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">لون الحذاء</h3>
                      <input
                        type="color"
                        aria-label="لون الحذاء المخصص"
                        value={config.shoesColor}
                        onChange={(e) => setConfig({ shoesColor: e.target.value })}
                        className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {['#12121a', '#3b2416', '#334155', '#eceff4', '#581c87'].map((hex) => {
                        const selected =
                          (!isExternalModelActive || !useExternalOriginalOutfit || externalColorOverrides.shoes) &&
                          config.shoesColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setConfig({ shoesColor: hex })}
                            className={`h-11 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                              selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: hex }}
                          >
                            {selected && (
                              <Check
                                className={`w-4 h-4 ${
                                  hex === '#eceff4' ? 'text-[#09090e]' : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f3d778]">لون التفاصيل والزخرفة</h3>
                      <input
                        type="color"
                        aria-label="لون الزخرفة المخصص"
                        value={config.outfitAccentColor}
                        onChange={(e) => setConfig({ outfitAccentColor: e.target.value })}
                        className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {ACCENT_COLORS.map((c) => {
                        const selected =
                          (!isExternalModelActive || !useExternalOriginalOutfit || externalColorOverrides.accent) &&
                          config.outfitAccentColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.name}
                            onClick={() => setConfig({ outfitAccentColor: c.hex })}
                            className={`h-11 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                              selected ? 'border-white scale-105' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {selected && <Check className="w-4 h-4 text-[#09090e]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </>
          )}

          {activeTab === 'accessories' && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#f3d778]">الإضافات الشخصية</h3>

              {[
                {
                  key: 'glasses' as const,
                  title: 'نظارة أنيقة',
                  desc: 'عدسات خفيفة بإطار ذهبي متوازن على الأنف',
                  icon: Glasses,
                },
                {
                  key: 'hat' as const,
                  title: 'قبعة عصرية',
                  desc: 'قبعة ثابتة ومتناسقة مع تسريحة الشعر',
                  icon: Crown,
                },
                {
                  key: 'headphones' as const,
                  title: 'سماعات رأس',
                  desc: 'سماعات موسيقية متمركزة بدقة على الأذنين',
                  icon: Headphones,
                },
                {
                  key: 'scarf' as const,
                  title: 'وشاح عنق',
                  desc: 'وشاح ناعم يلتف بتناسق حول الياقة والصدر',
                  icon: Wind,
                },
              ].map((item) => {
                const Icon = item.icon;
                const enabled = config.accessories[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAccessories({ [item.key]: !enabled })}
                    className={`w-full min-h-[60px] flex items-center justify-between gap-3 rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                      enabled
                        ? 'border-[#d4af37] bg-[#d4af37]/15'
                        : 'border-white/10 bg-[#151520] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                          enabled ? 'bg-[#d4af37] text-[#09090e]' : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white">{item.title}</div>
                        <div className="text-xs text-slate-400">{item.desc}</div>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                        enabled ? 'bg-[#d4af37] text-[#09090e]' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {enabled ? 'مفعّل' : 'إضافة'}
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          </div>

          {dockMode === 'floating' && (
            <div
              onPointerDown={startFloatResize}
              style={{ touchAction: 'none' }}
              title="تغيير حجم النافذة"
              className="absolute bottom-1 left-1 w-5 h-5 flex items-end justify-start cursor-nwse-resize p-1"
            >
              <span className="w-2.5 h-2.5 border-b-2 border-l-2 border-[#d4af37]/70 rounded-bl-sm" />
            </div>
          )}
        </aside>
      )}
    </>
  );
};
