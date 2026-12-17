import React, { useEffect, useRef, useState } from 'react';
import {
  User,
  Scissors,
  Smile,
  Shirt,
  Sparkles,
  Check,
  ChevronDown,
  RotateCcw,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowRightToLine,
  ArrowLeftToLine,
  Move,
} from 'lucide-react';
import {
  BODY_PRESETS,
  EYE_COLORS,
  POSES,
  SKIN_COLORS,
} from '../data/catalogs';
import { useCharacterStore } from '../store/characterStore';
import { EditorTabId } from '../types/character';
import { BLANK_WHITE_MODEL_ID, isInternetBaseModelId } from '../utils/modelCache';
import {
  BODY_PARTS_CATALOG,
  BlankModelDownloaderBlock,
  CharacterPresetsGallery,
  PartEditorContent,
  PartToggleCard,
  SliderField,
} from './PartEditorSections';

const TABS: { id: EditorTabId; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'body', label: 'الجسم', icon: User },
  { id: 'hair', label: 'الشعر', icon: Scissors },
  { id: 'face', label: 'الوجه', icon: Smile },
  { id: 'outfit', label: 'اللبس', icon: Shirt },
  { id: 'accessories', label: 'الإضافات', icon: Sparkles },
];

export type PanelDockMode = 'bottom' | 'top' | 'right' | 'left' | 'floating';

export const LandscapePartsSidebar: React.FC = () => {
  const selectedBodyPart = useCharacterStore((s) => s.selectedBodyPart);
  const setSelectedBodyPart = useCharacterStore((s) => s.setSelectedBodyPart);
  const enabledParts = useCharacterStore((s) => s.config.enabledParts);

  return (
    <aside
      dir="rtl"
      aria-label="أجزاء الجسم"
      className="w-[156px] sm:w-[190px] md:w-[215px] shrink-0 h-full bg-[#0f0f17] border-r border-[#d4af37]/25 flex flex-col overflow-hidden"
    >
      <div className="shrink-0 px-3 py-2 border-b border-white/10 bg-[#151521]">
        <h2 className="text-xs font-extrabold text-[#f3d778]">أجزاء الشخصية</h2>
        <p className="text-[10px] text-slate-400">اختر الجزء للتعديل أو الإضافة</p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto karins-scroll p-1.5 space-y-1">
        {BODY_PARTS_CATALOG.map((part) => {
          const Icon = part.icon;
          const active = selectedBodyPart === part.id;
          const hasToggle = Boolean(part.enableKey);
          const isPartOn = part.enableKey ? enabledParts[part.enableKey] : true;

          return (
            <button
              key={part.id}
              type="button"
              onClick={() => setSelectedBodyPart(part.id)}
              className={`w-full min-h-[42px] rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-right transition-colors cursor-pointer ${
                active
                  ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-black shadow-sm'
                  : 'border-white/10 bg-[#161622] text-slate-200 hover:border-[#d4af37]/40 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#09090e]' : 'text-[#f3d778]'}`}
                />
                <span className="text-[11px] sm:text-xs truncate">{part.label}</span>
              </div>
              {hasToggle && (
                <span
                  className={`shrink-0 text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
                    active
                      ? isPartOn
                        ? 'bg-[#09090e]/20 text-[#09090e]'
                        : 'bg-[#09090e]/10 text-[#09090e]/75'
                      : isPartOn
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/5 text-slate-500'
                  }`}
                >
                  {isPartOn ? 'مضاف' : 'فارغ'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
};

export const LandscapeEditorPanel: React.FC = () => {
  const selectedBodyPart = useCharacterStore((s) => s.selectedBodyPart);
  const resetToBlankWhite = useCharacterStore((s) => s.resetToBlankWhite);
  const partMeta =
    BODY_PARTS_CATALOG.find((p) => p.id === selectedBodyPart) || BODY_PARTS_CATALOG[0];
  const PartIcon = partMeta.icon;

  return (
    <aside
      dir="rtl"
      aria-label="لوحة تعديل الجزء"
      className="w-[228px] sm:w-[275px] md:w-[320px] shrink-0 h-full bg-[#0f0f17] border-l border-[#d4af37]/25 flex flex-col overflow-hidden"
    >
      <div className="shrink-0 px-3 py-2 border-b border-white/10 bg-[#151521] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#f3d778] shrink-0">
            <PartIcon className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold text-white truncate">{partMeta.label}</h2>
            <p className="text-[10px] text-slate-400">تعديل الجزء المحدد</p>
          </div>
        </div>
        <button
          type="button"
          onClick={resetToBlankWhite}
          title="تفريغ إلى مجسم أبيض"
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#101018] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-[#f3d778] cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>من الصفر</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto karins-scroll p-3 space-y-3">
        <PartEditorContent partId={selectedBodyPart} />
      </div>
    </aside>
  );
};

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
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const setActiveTab = useCharacterStore((s) => s.setActiveTab);
  const setConfig = useCharacterStore((s) => s.setConfig);
  const setJoint = useCharacterStore((s) => s.setJoint);
  const applyPosePreset = useCharacterStore((s) => s.applyPosePreset);
  const resetJoints = useCharacterStore((s) => s.resetJoints);
  const resetPartScales = useCharacterStore((s) => s.resetPartScales);
  const applyBodyPreset = useCharacterStore((s) => s.applyBodyPreset);
  const toggleEnabledPart = useCharacterStore((s) => s.toggleEnabledPart);
  const setEnabledParts = useCharacterStore((s) => s.setEnabledParts);
  const resetExternalToDefault = useCharacterStore((s) => s.resetExternalToDefault);
  const setCustomModel = useCharacterStore((s) => s.setCustomModel);
  const setActiveOnlineModel = useCharacterStore((s) => s.setActiveOnlineModel);
  const resetToBlankWhite = useCharacterStore((s) => s.resetToBlankWhite);

  const isExternalModelActive = Boolean(
    customModelName ||
      (activeOnlineModelId && !isInternetBaseModelId(activeOnlineModelId)),
  );

  const [bodySubTab, setBodySubTab] = useState<'shape' | 'pose' | 'model'>('shape');
  const [scaleGroup, setScaleGroup] = useState<'all' | 'head' | 'torso' | 'limbs'>('all');
  const [poseGroup, setPoseGroup] = useState<'all' | 'core' | 'arms' | 'legs'>('all');

  const [sheetHeightPct, setSheetHeightPct] = useState<number>(42);
  const [sideWidthPx, setSideWidthPx] = useState<number>(320);
  const [floatRect, setFloatRect] = useState<{ x: number; y: number; w: number; h: number }>({
    x: 16,
    y: 48,
    w: 320,
    h: 340,
  });
  const [isDraggingEdge, setIsDraggingEdge] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeTab, bodySubTab]);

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

  const getOptionsSheetStyle = (): React.CSSProperties => {
    const tabBarOffset = 58;
    if (dockMode === 'bottom') {
      return { left: 0, right: 0, bottom: `${tabBarOffset}px`, height: `${sheetHeightPct}%` };
    }
    if (dockMode === 'top') {
      return { left: 0, right: 0, top: 0, height: `${sheetHeightPct}%` };
    }
    if (dockMode === 'right') {
      return { right: 0, top: 0, bottom: `${tabBarOffset}px`, width: `${sideWidthPx}px`, maxWidth: '90vw' };
    }
    if (dockMode === 'left') {
      return { left: 0, top: 0, bottom: `${tabBarOffset}px`, width: `${sideWidthPx}px`, maxWidth: '90vw' };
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
      <div className="flex items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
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

      <div className="flex-1 flex items-center justify-center py-2">
        <span
          className={`h-1.5 rounded-full transition-all ${
            isDraggingEdge ? 'w-16 bg-[#f3d778]' : 'w-11 bg-[#d4af37]/65'
          }`}
          aria-hidden="true"
        />
      </div>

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
      <nav className="absolute bottom-0 inset-x-0 z-20 h-[58px] grid grid-cols-5 gap-1 px-2 py-1 border-t border-[#d4af37]/25 bg-[#12121c]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id && mobileOpen;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className={`min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#161622] p-1 border border-white/10">
                  {[
                    { id: 'shape' as const, label: 'الأحجام والأجزاء' },
                    { id: 'pose' as const, label: 'تحريك الأعضاء' },
                    { id: 'model' as const, label: 'المجسم الأبيض' },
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
                    <CharacterPresetsGallery />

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
                            onClick={() => setConfig({ gender: g.id })}
                            className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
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
                            className={`min-h-[40px] rounded-lg border px-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              config.bodyPreset === preset.id
                                ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                                : 'border-white/10 bg-[#151520] text-slate-300'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </section>

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { id: 'all' as const, label: 'الكل' },
                        { id: 'head' as const, label: 'العيون والوجه' },
                        { id: 'torso' as const, label: 'الجذع والرقبة' },
                        { id: 'limbs' as const, label: 'الأطراف' },
                      ].map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setScaleGroup(chip.id)}
                          className={`min-h-[34px] rounded-lg border px-1 text-[10px] font-semibold cursor-pointer ${
                            scaleGroup === chip.id
                              ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                              : 'border-white/10 bg-[#151520] text-slate-400'
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {(scaleGroup === 'all' || scaleGroup === 'head') && (
                      <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                        <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                          الرأس والعيون والأنف والفم والأذن
                        </h3>
                        <SliderField label="حجم العينين معاً" value={config.eyeSize} min={0} max={1} onChange={(eyeSize) => setConfig({ eyeSize })} />
                        <SliderField label="العين اليمنى" value={config.rightEyeSize} min={0.55} max={1.45} onChange={(rightEyeSize) => setConfig({ rightEyeSize })} />
                        <SliderField label="العين اليسرى" value={config.leftEyeSize} min={0.55} max={1.45} onChange={(leftEyeSize) => setConfig({ leftEyeSize })} />
                        {!isExternalModelActive && (
                          <>
                            <SliderField label="تباعد العينين" value={config.eyeSpacing} min={-0.6} max={0.8} mode="signedPct" onChange={(eyeSpacing) => setConfig({ eyeSpacing })} />
                            <SliderField label="ارتفاع العينين" value={config.eyeHeight} min={-0.6} max={0.8} mode="signedPct" onChange={(eyeHeight) => setConfig({ eyeHeight })} />
                            <SliderField label="حجم الأنف" value={config.noseSize} min={0.65} max={1.45} onChange={(noseSize) => setConfig({ noseSize })} />
                            <SliderField label="عرض الفم" value={config.mouthWidth} min={0.65} max={1.45} onChange={(mouthWidth) => setConfig({ mouthWidth })} />
                            <SliderField label="حجم الأذنين" value={config.earSize} min={0.55} max={1.5} onChange={(earSize) => setConfig({ earSize })} />
                          </>
                        )}
                        <SliderField label="حجم الرأس الكلي" value={config.headSize} min={0.78} max={1.3} onChange={(headSize) => setConfig({ headSize })} />
                        <SliderField label="عرض الرأس" value={config.headWidth} min={0.8} max={1.25} onChange={(headWidth) => setConfig({ headWidth })} />
                        <SliderField label="طول الرأس" value={config.headHeight} min={0.82} max={1.25} onChange={(headHeight) => setConfig({ headHeight })} />
                        <SliderField label="حدة الفك" value={config.jawWidth} min={0.72} max={1.32} onChange={(jawWidth) => setConfig({ jawWidth })} />
                      </section>
                    )}

                    {(scaleGroup === 'all' || scaleGroup === 'torso') && (
                      <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                        <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                          الجسم والجذع والرقبة
                        </h3>
                        <SliderField label="الطول الكلي" value={config.height} min={0.78} max={1.28} onChange={(height) => setConfig({ height })} />
                        <SliderField label="الوزن والامتلاء" value={config.weight} min={0} max={1} onChange={(weight) => setConfig({ weight })} />
                        <SliderField label="عرض الأكتاف" value={config.shoulderWidth} min={0.78} max={1.28} onChange={(shoulderWidth) => setConfig({ shoulderWidth })} />
                        <SliderField label="حجم الصدر" value={config.chestScale} min={0.8} max={1.3} onChange={(chestScale) => setConfig({ chestScale })} />
                        <SliderField label="عرض الخصر" value={config.waistWidth} min={0.75} max={1.3} onChange={(waistWidth) => setConfig({ waistWidth })} />
                        <SliderField label="عرض الأرداف" value={config.hipsWidth} min={0.78} max={1.32} onChange={(hipsWidth) => setConfig({ hipsWidth })} />
                        <SliderField label="طول الرقبة" value={config.neckLength} min={0.75} max={1.25} onChange={(neckLength) => setConfig({ neckLength })} />
                        <SliderField label="سُمك الرقبة" value={config.neckThickness} min={0.75} max={1.35} onChange={(neckThickness) => setConfig({ neckThickness })} />
                      </section>
                    )}

                    {(scaleGroup === 'all' || scaleGroup === 'limbs') && (
                      <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
                        <h3 className="text-xs font-semibold text-[#f3d778] pb-1 border-b border-white/5">
                          الأطراف واليدين والقدمين
                        </h3>
                        <SliderField label="سُمك الذراعين والساقين" value={config.limbThickness} min={0.75} max={1.32} onChange={(limbThickness) => setConfig({ limbThickness })} />
                        <SliderField label="حجم اليدين" value={config.handSize} min={0.75} max={1.35} onChange={(handSize) => setConfig({ handSize })} />
                        <SliderField label="حجم القدمين" value={config.footSize} min={0.75} max={1.35} onChange={(footSize) => setConfig({ footSize })} />
                      </section>
                    )}

                    <section className="space-y-3 rounded-xl border border-white/10 bg-[#151520] p-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-[#f3d778]">لون البشرة / المجسم</h3>
                          <input
                            type="color"
                            aria-label="لون البشرة المخصص"
                            value={config.skinColor}
                            onChange={(e) => setConfig({ skinColor: e.target.value })}
                            className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                          />
                        </div>
                        <div className="grid grid-cols-7 gap-1.5">
                          {SKIN_COLORS.map((c) => {
                            const selected = config.skinColor.toLowerCase() === c.hex.toLowerCase();
                            return (
                              <button
                                key={c.hex}
                                type="button"
                                title={c.name}
                                onClick={() => setConfig({ skinColor: c.hex })}
                                className={`h-10 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
                                  selected ? 'border-[#d4af37] scale-105' : 'border-white/20'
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
                          <input
                            type="color"
                            aria-label="لون العيون المخصص"
                            value={config.eyeColor}
                            onChange={(e) => {
                              if (!isExternalModelActive) setEnabledParts({ eyes: true });
                              setConfig({ eyeColor: e.target.value });
                            }}
                            className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                          />
                        </div>
                        <div className="grid grid-cols-6 gap-1.5">
                          {EYE_COLORS.map((c) => {
                            const selected = config.eyeColor.toLowerCase() === c.hex.toLowerCase();
                            return (
                              <button
                                key={c.hex}
                                type="button"
                                title={c.name}
                                onClick={() => {
                                  if (!isExternalModelActive) setEnabledParts({ eyes: true });
                                  setConfig({ eyeColor: c.hex });
                                }}
                                className={`h-10 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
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
                            className={`min-h-[40px] rounded-xl border text-[11px] font-medium cursor-pointer ${
                              config.pose === p.id
                                ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                                : 'border-white/10 bg-[#151520] text-slate-300'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </section>

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { id: 'all' as const, label: 'الكل' },
                        { id: 'core' as const, label: 'الرأس والجذع' },
                        { id: 'arms' as const, label: 'الذراعان' },
                        { id: 'legs' as const, label: 'الساقان' },
                      ].map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setPoseGroup(chip.id)}
                          className={`min-h-[34px] rounded-lg border px-1 text-[10px] font-semibold cursor-pointer ${
                            poseGroup === chip.id
                              ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                              : 'border-white/10 bg-[#151520] text-slate-400'
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {(poseGroup === 'all' || poseGroup === 'core') && (
                      <>
                        <PartEditorContent partId="hips" />
                        <PartEditorContent partId="torso" />
                        <PartEditorContent partId="head" />
                      </>
                    )}
                    {(poseGroup === 'all' || poseGroup === 'arms') && <PartEditorContent partId="arms" />}
                    {(poseGroup === 'all' || poseGroup === 'legs') && <PartEditorContent partId="legs" />}
                  </>
                )}

                {bodySubTab === 'model' && (
                  <div className="space-y-3">
                    {isExternalModelActive && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-300 truncate">
                          مُفعّل: {customModelName || 'نموذج مخصص'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={resetExternalToDefault}
                            className="min-h-[32px] rounded-lg border border-white/20 bg-[#151520] px-2 text-[11px] font-bold text-slate-100 cursor-pointer"
                          >
                            الافتراضي
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomModel(null, null);
                              setActiveOnlineModel(BLANK_WHITE_MODEL_ID);
                              resetToBlankWhite();
                            }}
                            className="min-h-[32px] rounded-lg bg-[#d4af37] px-2.5 text-[11px] font-bold text-[#09090e] cursor-pointer"
                          >
                            الأبيض
                          </button>
                        </div>
                      </div>
                    )}
                    <BlankModelDownloaderBlock />
                  </div>
                )}
              </>
            )}

            {activeTab === 'hair' && <PartEditorContent partId="hair" />}

            {activeTab === 'face' && (
              <div className="space-y-3">
                {!isExternalModelActive && (
                  <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
                    <h3 className="text-xs font-semibold text-[#f3d778]">إضافة وإزالة ملامح الوجه من الصفر</h3>
                    <div className="space-y-1.5">
                      <PartToggleCard
                        title="العيون"
                        subtitle="إضافة أو إزالة العيون"
                        enabled={config.enabledParts.eyes}
                        onToggle={() => toggleEnabledPart('eyes')}
                      />
                      <PartToggleCard
                        title="الأنف"
                        subtitle="إضافة أو إزالة الأنف"
                        enabled={config.enabledParts.nose}
                        onToggle={() => toggleEnabledPart('nose')}
                      />
                      <PartToggleCard
                        title="الفم"
                        subtitle="إضافة أو إزالة الفم"
                        enabled={config.enabledParts.mouth}
                        onToggle={() => toggleEnabledPart('mouth')}
                      />
                      <PartToggleCard
                        title="الحواجب"
                        subtitle="إضافة أو إزالة الحواجب"
                        enabled={config.enabledParts.brows}
                        onToggle={() => toggleEnabledPart('brows')}
                      />
                      <PartToggleCard
                        title="الأذنين"
                        subtitle="إضافة أو إزالة الأذنين"
                        enabled={config.enabledParts.ears}
                        onToggle={() => toggleEnabledPart('ears')}
                      />
                    </div>
                  </section>
                )}
                <PartEditorContent partId="head" />
                <PartEditorContent partId="eyes" />
                <PartEditorContent partId="mouth" />
                <PartEditorContent partId="brows" />
              </div>
            )}

            {activeTab === 'outfit' && (
              <div className="space-y-4">
                <PartEditorContent partId="outfit" />
                <div className="pt-2 border-t border-white/10">
                  <PartEditorContent partId="lower" />
                </div>
              </div>
            )}

            {activeTab === 'accessories' && <PartEditorContent partId="accessories" />}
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
