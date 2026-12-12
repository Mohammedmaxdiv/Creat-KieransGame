import React, { useEffect, useRef, useState } from 'react';
import {
  Shuffle,
  Save,
  Download,
  FolderHeart,
  SlidersHorizontal,
  RotateCcw,
  Eye,
  UserCheck,
  RefreshCw,
  Menu,
  Play,
  Palette,
  Sparkles,
} from 'lucide-react';
import { Viewport3D, Viewport3DHandle } from './components/Viewport3D';
import { ControlPanel, PanelDockMode } from './components/ControlPanel';
import { LevaSlidersPanel } from './components/LevaSlidersPanel';
import { SaveCharacterModal, SavedGalleryModal } from './components/SavedGalleryModal';
import { SidebarDrawer } from './components/SidebarDrawer';
import { PlayArenaControls } from './components/PlayArenaControls';
import { DownloadToast } from './components/DownloadToast';
import { AiOutfitStudioModal } from './components/AiOutfitStudioModal';
import { useCharacterStore } from './store/characterStore';

export default function App() {
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const studioBoundsRef = useRef<HTMLDivElement | null>(null);

  const cameraPreset = useCharacterStore((s) => s.cameraPreset);
  const autoRotate = useCharacterStore((s) => s.autoRotate);
  const showLeva = useCharacterStore((s) => s.showLeva);
  const activePage = useCharacterStore((s) => s.activePage);
  const designedCount = useCharacterStore((s) => s.allDesignedCharacters.length);
  const lastNotice = useCharacterStore((s) => s.lastNotice);

  const setCameraPreset = useCharacterStore((s) => s.setCameraPreset);
  const setAutoRotate = useCharacterStore((s) => s.setAutoRotate);
  const setShowLeva = useCharacterStore((s) => s.setShowLeva);
  const setActivePage = useCharacterStore((s) => s.setActivePage);
  const randomizeCharacter = useCharacterStore((s) => s.randomizeCharacter);
  const resetCharacter = useCharacterStore((s) => s.resetCharacter);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [thumbnailPreview, setThumbnailPreview] = useState('');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(true);
  const [dockMode, setDockMode] = useState<PanelDockMode>('bottom');
  const [aiStudioOpen, setAiStudioOpen] = useState(false);

  useEffect(() => {
    if (!lastNotice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [lastNotice, setNotice]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen]);

  const handleOpenSave = () => {
    const thumb = viewportRef.current?.captureThumbnail() ?? '';
    setThumbnailPreview(thumb);
    setSaveModalOpen(true);
  };

  const handleExport = async (format: 'vrm' | 'glb') => {
    setExportMenuOpen(false);
    if (!viewportRef.current) return;
    try {
      setExporting(true);
      await viewportRef.current.exportModel(format);
      setNotice(`تم تصدير الشخصية بنجاح بصيغة ${format.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      setNotice('تعذر تصدير الملف، يرجى المحاولة مرة أخرى');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div dir="rtl" className="karins-app-shell bg-[#09090e] text-[#f8fafc] select-none">
      {/* Top Studio Header */}
      <header className="shrink-0 relative z-30 flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-5 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 sm:py-2 border-b border-[#d4af37]/20 bg-[#0e0e16]">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#f3d778] to-[#b48a1e] flex items-center justify-center text-[#09090e] font-black text-sm sm:text-base shadow-md shrink-0">
            K
          </div>
          <h1 className="hidden sm:block text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap truncate">
            KARINS <span className="hidden md:inline text-[#f3d778] font-semibold">- مصمم الشخصيات</span>
          </h1>
        </div>

        {/* Primary Page Switcher inside Navbar: Studio Design vs Play Arena */}
        <nav aria-label="التنقل الرئيسي" className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#161622] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setActivePage('studio')}
            className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'studio'
                ? 'bg-[#d4af37] text-[#09090e]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>التصميم</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('play')}
            className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'play'
                ? 'bg-[#d4af37] text-[#09090e]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>التشغيل</span>
          </button>
        </nav>

        {/* Action Toolbar */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setAiStudioOpen(true)}
            title="مصمم الأزياء والشخصيات بالذكاء الاصطناعي (Gemini & Groq)"
            className="min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-gradient-to-r from-purple-900/40 to-[#d4af37]/25 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#f3d778] hover:brightness-125 active:scale-95 transition-all shadow-md shadow-purple-900/20 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-purple-300 animate-pulse" />
            <span className="hidden sm:inline">أزياء بالذكاء الاصطناعي</span>
            <span className="sm:hidden text-[11px]">AI</span>
          </button>

          <button
            type="button"
            onClick={randomizeCharacter}
            title="توليد شخصية عشوائية"
            className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d4af37]/35 bg-[#181824] px-3 py-1.5 text-xs font-semibold text-[#f3d778] hover:bg-[#d4af37]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>عشوائي</span>
          </button>

          <button
            type="button"
            onClick={handleOpenSave}
            title="حفظ الشخصية"
            className="min-h-[36px] min-w-[36px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#d4af37] px-2.5 sm:px-3.5 py-1.5 text-xs font-bold text-[#09090e] hover:bg-[#f3d778] active:scale-95 transition-all whitespace-nowrap cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">حفظ</span>
          </button>

          {/* Export VRM / GLB */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={exporting}
              title="تصدير VRM / GLB"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#181824] px-2 sm:px-3 py-1.5 text-xs font-semibold text-white hover:border-[#d4af37]/60 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#f3d778]" />
              <span className="hidden lg:inline">{exporting ? 'جاري التصدير...' : 'تصدير VRM / GLB'}</span>
              <span className="hidden sm:inline lg:hidden">تصدير</span>
            </button>

            {exportMenuOpen && (
              <div className="absolute left-0 mt-2 w-48 rounded-xl border border-[#d4af37]/35 bg-[#141420] p-1.5 shadow-2xl z-50">
                <button
                  type="button"
                  onClick={() => handleExport('vrm')}
                  className="w-full min-h-[44px] text-right rounded-lg px-3 py-2 text-xs font-semibold text-white hover:bg-[#d4af37]/20 hover:text-[#f3d778] transition-colors cursor-pointer"
                >
                  تصدير بصيغة VRM (.vrm)
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('glb')}
                  className="w-full min-h-[44px] text-right rounded-lg px-3 py-2 text-xs font-semibold text-white hover:bg-[#d4af37]/20 hover:text-[#f3d778] transition-colors cursor-pointer"
                >
                  تصدير بصيغة GLB (.glb)
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarDrawerOpen(true)}
            title="القائمة وتحميل المجسم المثالي"
            className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#d4af37]/40 bg-[#181824] px-2 sm:px-2.5 py-1.5 text-[#f3d778] hover:bg-[#d4af37]/15 transition-colors cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            title="قائمة شخصياتي"
            className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#181824] px-2 sm:px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FolderHeart className="w-4 h-4 text-[#f3d778]" />
            <span className="hidden md:inline">شخصياتي</span>
            <span className="font-mono text-[11px] tabular-nums text-[#f3d778]">({designedCount})</span>
          </button>

          <button
            type="button"
            title="سلايدرات دقيقة (Leva)"
            onClick={() => setShowLeva(!showLeva)}
            className={`min-h-[40px] min-w-[40px] hidden md:inline-flex items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              showLeva
                ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#f3d778]'
                : 'border-white/15 bg-[#181824] text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            title="إعادة ضبط"
            onClick={resetCharacter}
            className="hidden sm:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/15 bg-[#181824] px-2.5 py-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Studio Workspace (Full-bleed 3D canvas + Movable Options Sheet + Stationary Category Bar) */}
      <main
        ref={studioBoundsRef}
        className="flex-1 w-full overflow-hidden relative min-h-[240px]"
      >
        <section className="absolute inset-0 w-full h-full overflow-hidden">
          <Viewport3D ref={viewportRef} />

          {activePage === 'studio' && (
            <>
              {/* Mobile Quick-Actions (Random & Reset) */}
              <div className="sm:hidden absolute top-2.5 left-2.5 z-10 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={randomizeCharacter}
                  title="شخصية عشوائية"
                  className="w-10 h-10 rounded-xl border border-[#d4af37]/40 bg-[#101018] flex items-center justify-center text-[#f3d778] shadow-lg active:scale-95 transition-transform cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={resetCharacter}
                  title="إعادة ضبط"
                  className="w-10 h-10 rounded-xl border border-white/15 bg-[#101018] flex items-center justify-center text-slate-300 shadow-lg active:scale-95 transition-transform cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              {/* Camera Preset Bar (positioned cleanly away from top/bottom docked sheet) */}
              <div
                className={`pointer-events-none absolute inset-x-0 flex items-center justify-center px-2 z-10 transition-all ${
                  dockMode === 'top' && mobilePanelOpen ? 'bottom-16' : 'top-2.5'
                }`}
              >
                <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-xl border border-[#d4af37]/30 bg-[#101018] p-1 shadow-xl">
                  {[
                    { id: 'full' as const, label: 'كامل الجسم', shortLabel: 'كامل', icon: UserCheck },
                    { id: 'face' as const, label: 'الوجه', shortLabel: 'الوجه', icon: Eye },
                    { id: 'back' as const, label: 'الخلف', shortLabel: 'الخلف', icon: RotateCcw },
                  ].map((cam) => {
                    const Icon = cam.icon;
                    const active = cameraPreset === cam.id;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2 sm:px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#d4af37] text-[#09090e] font-bold'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{cam.label}</span>
                        <span className="sm:hidden">{cam.shortLabel}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setAutoRotate(!autoRotate)}
                    className={`min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2 sm:px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      autoRotate
                        ? 'bg-[#7c3aed] text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>دوران</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Notification Toast */}
          {lastNotice && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 max-w-[90vw]">
              <div className="rounded-xl border border-[#d4af37]/50 bg-[#12121b] px-4 py-2 text-xs font-semibold text-[#f3d778] shadow-xl truncate">
                {lastNotice}
              </div>
            </div>
          )}
        </section>

        {activePage === 'play' ? (
          <PlayArenaControls />
        ) : (
          <ControlPanel
            mobileOpen={mobilePanelOpen}
            onMobileOpenChange={setMobilePanelOpen}
            dockMode={dockMode}
            onDockModeChange={setDockMode}
            studioBoundsRef={studioBoundsRef}
          />
        )}
      </main>

      {/* Studio Footer */}
      <footer className="shrink-0 flex items-center justify-between px-3 sm:px-4 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0b0b12] text-[10px] sm:text-[11px] text-slate-400">
        <span className="font-semibold text-[#f3d778]">المصممين: محمد عاصم</span>
        <span>KARINS Studio · يعمل أوفلاين</span>
      </footer>

      {activePage === 'studio' && <LevaSlidersPanel />}

      <SaveCharacterModal
        isOpen={saveModalOpen}
        thumbnailPreview={thumbnailPreview}
        onClose={() => setSaveModalOpen(false)}
      />

      <SavedGalleryModal
        isOpen={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        onNewCharacter={resetCharacter}
      />

      <SidebarDrawer
        isOpen={sidebarDrawerOpen}
        onClose={() => setSidebarDrawerOpen(false)}
        onOpenSaveModal={() => setSaveModalOpen(true)}
        onOpenFullGallery={() => setGalleryOpen(true)}
        onOpenAiStudio={() => setAiStudioOpen(true)}
      />

      <AiOutfitStudioModal
        isOpen={aiStudioOpen}
        onClose={() => setAiStudioOpen(false)}
      />

      <DownloadToast />
    </div>
  );
}
