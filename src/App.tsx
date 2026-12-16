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
import {
  ControlPanel,
  LandscapeEditorPanel,
  LandscapePartsSidebar,
  PanelDockMode,
} from './components/ControlPanel';
import { LevaSlidersPanel } from './components/LevaSlidersPanel';
import { SaveCharacterModal, SavedGalleryModal } from './components/SavedGalleryModal';
import { TopMenuDrawer } from './components/TopMenuDrawer';
import { PlayArenaControls } from './components/PlayArenaControls';
import { DownloadToast } from './components/DownloadToast';
import { AiStudioPage } from './components/AiStudioPage';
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
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [thumbnailPreview, setThumbnailPreview] = useState('');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(true);
  const [dockMode, setDockMode] = useState<PanelDockMode>('bottom');
  const [isLandscape, setIsLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerWidth >= 480;
  });

  useEffect(() => {
    const updateOrientation = () => {
      setIsLandscape(window.innerWidth > window.innerHeight && window.innerWidth >= 480);
    };
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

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

  useEffect(() => {
    (window as unknown as { __KARINS__?: unknown }).__KARINS__ = {
      store: useCharacterStore,
      viewportRef,
      handleExport,
    };
  });

  return (
    <div dir="rtl" className="karins-app-shell bg-[#09090e] text-[#f8fafc] select-none">
      {/* Top Studio Header */}
      <header className="shrink-0 relative z-30 flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-5 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 sm:py-2 border-b border-[#d4af37]/20 bg-[#0e0e16]">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#f3d778] to-[#b48a1e] flex items-center justify-center text-[#09090e] font-black text-sm sm:text-base shadow-md shrink-0">
            K
          </div>
          <h1 className="hidden lg:block text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap truncate">
            KARINS <span className="hidden xl:inline text-[#f3d778] font-semibold">- مصمم الشخصيات</span>
          </h1>
        </div>

        {/* Primary Page Switcher inside Navbar: Studio Design, Play Arena, Full-Screen AI Chat */}
        <nav aria-label="التنقل الرئيسي" className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#161622] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setActivePage('studio')}
            className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'play'
                ? 'bg-[#d4af37] text-[#09090e]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>التشغيل</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('ai')}
            title="شاشة الذكاء الاصطناعي (Gemini & Groq)"
            className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'ai'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-900/30'
                : 'text-purple-200 hover:bg-purple-900/30 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">الذكاء الاصطناعي</span>
            <span className="lg:hidden">AI</span>
          </button>
        </nav>

        {/* Action Toolbar */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={randomizeCharacter}
            title="توليد شخصية عشوائية"
            className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#d4af37]/35 bg-[#181824] px-3 py-1.5 text-xs font-semibold text-[#f3d778] hover:bg-[#d4af37]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>عشوائي</span>
          </button>

          <button
            type="button"
            disabled={activePage === 'ai'}
            onClick={handleOpenSave}
            title="حفظ الشخصية"
            className="min-h-[34px] min-w-[34px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#d4af37] px-2.5 sm:px-3.5 py-1.5 text-xs font-bold text-[#09090e] hover:bg-[#f3d778] active:scale-95 transition-all whitespace-nowrap cursor-pointer disabled:opacity-40"
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">حفظ</span>
          </button>

          {/* Export VRM / GLB */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={exporting || activePage === 'ai'}
              title="تصدير VRM / GLB"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#181824] px-2 sm:px-3 py-1.5 text-xs font-semibold text-white hover:border-[#d4af37]/60 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Download className="w-4 h-4 text-[#f3d778]" />
              <span className="hidden xl:inline">{exporting ? 'جاري التصدير...' : 'تصدير VRM / GLB'}</span>
              <span className="hidden sm:inline xl:hidden">تصدير</span>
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
            onClick={() => setGalleryOpen(true)}
            title="قائمة شخصياتي"
            className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#181824] px-2 sm:px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FolderHeart className="w-4 h-4 text-[#f3d778]" />
            <span className="hidden lg:inline">شخصياتي</span>
            <span className="font-mono text-[11px] tabular-nums text-[#f3d778]">({designedCount})</span>
          </button>

          <button
            type="button"
            title="سلايدرات دقيقة (Leva)"
            onClick={() => setShowLeva(!showLeva)}
            className={`min-h-[38px] min-w-[38px] hidden lg:inline-flex items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              showLeva
                ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#f3d778]'
                : 'border-white/15 bg-[#181824] text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            title="مجسم أبيض جديد"
            onClick={resetCharacter}
            className="hidden lg:inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/15 bg-[#181824] px-2.5 py-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        ref={studioBoundsRef}
        className="flex-1 w-full overflow-hidden relative min-h-[140px] flex flex-col"
      >
        {activePage === 'ai' ? (
          <AiStudioPage />
        ) : activePage === 'studio' && isLandscape ? (
          /* Phone Landscape Split View: Physical Left (All Body Parts) | Center (3D Character) | Physical Right (Edit Controls) */
          <div dir="ltr" className="w-full h-full flex flex-row min-h-0 overflow-hidden">
            <LandscapePartsSidebar />

            <section dir="rtl" className="flex-1 min-w-0 relative h-full overflow-hidden">
              <Viewport3D ref={viewportRef} />

              {/* Quick Random & Reset */}
              <div className="sm:hidden absolute top-2.5 left-2.5 z-10 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={randomizeCharacter}
                  title="شخصية عشوائية"
                  className="w-9 h-9 rounded-xl border border-[#d4af37]/40 bg-[#101018] flex items-center justify-center text-[#f3d778] shadow-lg active:scale-95 transition-transform cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={resetCharacter}
                  title="مجسم أبيض جديد"
                  className="w-9 h-9 rounded-xl border border-white/15 bg-[#101018] flex items-center justify-center text-slate-300 shadow-lg active:scale-95 transition-transform cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              {/* Camera Preset Bar */}
              <div className="pointer-events-none absolute top-2 inset-x-0 flex items-center justify-center px-2 z-10">
                <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-[#d4af37]/30 bg-[#101018]/90 p-1 shadow-xl">
                  {[
                    { id: 'full' as const, label: 'كامل', icon: UserCheck },
                    { id: 'face' as const, label: 'الوجه', icon: Eye },
                    { id: 'back' as const, label: 'الخلف', icon: RotateCcw },
                  ].map((cam) => {
                    const Icon = cam.icon;
                    const active = cameraPreset === cam.id;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`min-h-[30px] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#d4af37] text-[#09090e] font-bold'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{cam.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setAutoRotate(!autoRotate)}
                    className={`min-h-[30px] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      autoRotate
                        ? 'bg-[#7c3aed] text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>دوران</span>
                  </button>
                </div>
              </div>

              {lastNotice && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[90%]">
                  <div className="rounded-xl border border-[#d4af37]/50 bg-[#12121b] px-3 py-1.5 text-[11px] font-semibold text-[#f3d778] shadow-xl truncate">
                    {lastNotice}
                  </div>
                </div>
              )}
            </section>

            <LandscapeEditorPanel />
          </div>
        ) : (
          /* Portrait Studio & Play Arena */
          <>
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
                      title="مجسم أبيض جديد"
                      className="w-10 h-10 rounded-xl border border-white/15 bg-[#101018] flex items-center justify-center text-slate-300 shadow-lg active:scale-95 transition-transform cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Camera Preset Bar */}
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
          </>
        )}
      </main>

      {/* Bottom Studio Bar with Three-Bars Menu Button */}
      <footer className="shrink-0 relative z-30 flex items-center justify-between gap-2 px-3 sm:px-4 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] border-t border-[#d4af37]/25 bg-[#0b0b12] text-[10px] sm:text-[11px] text-slate-400">
        <span className="font-semibold text-[#f3d778] truncate">المصممين: محمد عاصم</span>

        <button
          type="button"
          onClick={() => setTopMenuOpen((prev) => !prev)}
          aria-label="فتح القائمة الرئيسية من الأعلى"
          title="القائمة"
          className="min-h-[38px] px-4 rounded-xl border border-[#d4af37]/55 bg-[#171726] text-[#f3d778] font-bold inline-flex items-center gap-2 hover:bg-[#d4af37]/20 active:scale-95 transition-all shadow-md cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
          <span className="text-xs">القائمة</span>
        </button>

        <span className="hidden sm:inline truncate">KARINS Studio · يعمل أوفلاين</span>
        <span className="sm:hidden text-[10px] text-slate-500">KARINS</span>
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

      <TopMenuDrawer
        isOpen={topMenuOpen}
        onClose={() => setTopMenuOpen(false)}
        onOpenSaveModal={handleOpenSave}
        onOpenFullGallery={() => setGalleryOpen(true)}
      />

      <DownloadToast />
    </div>
  );
}

