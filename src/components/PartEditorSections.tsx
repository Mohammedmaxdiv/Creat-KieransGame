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
  RotateCcw,
  CloudDownload,
  Trash2,
  Eye,
  Plus,
  Minus,
  Footprints,
  Palette,
  Activity,
  Hand,
  Accessibility,
  Globe,
  Gem,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  BANGS_STYLES,
  BODY_PRESETS,
  BROW_EXPRESSIONS,
  CHARACTER_PRESETS,
  EYE_COLORS,
  EYE_EXPRESSIONS,
  FACE_SHAPES,
  FULL_OUTFIT_SETS,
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
import {
  getCharacterPresetPreview,
  getFullOutfitPreview,
  getHairPreview,
  getOutfitTopPreview,
  getPantsPreview,
  getShoesPreview,
} from '../utils/previewThumbnails';
import { useCharacterStore } from '../store/characterStore';
import {
  BodyPartEditorId,
  CachedModelMeta,
  EnabledCharacterParts,
} from '../types/character';
import {
  BLANK_WHITE_MODEL_ID,
  deleteCachedModel,
  downloadAndCacheModel,
  getAllCachedModelMeta,
  isInternetBaseModelId,
  ONLINE_MODELS,
} from '../utils/modelCache';

export interface BodyPartCatalogItem {
  id: BodyPartEditorId;
  label: string;
  enableKey?: keyof EnabledCharacterParts;
  icon: React.FC<{ className?: string }>;
}

export const BODY_PARTS_CATALOG: BodyPartCatalogItem[] = [
  { id: 'base', label: 'المجسم الأبيض', icon: User },
  { id: 'head', label: 'الرأس', icon: Smile },
  { id: 'eyes', label: 'العيون', enableKey: 'eyes', icon: Eye },
  { id: 'nose', label: 'الأنف', enableKey: 'nose', icon: Sparkles },
  { id: 'mouth', label: 'الفم', enableKey: 'mouth', icon: Smile },
  { id: 'brows', label: 'الحواجب', enableKey: 'brows', icon: Sparkles },
  { id: 'ears', label: 'الأذنين', enableKey: 'ears', icon: Headphones },
  { id: 'hair', label: 'الشعر', enableKey: 'hair', icon: Scissors },
  { id: 'neck', label: 'الرقبة', icon: User },
  { id: 'torso', label: 'الأكتاف والصدر', icon: Accessibility },
  { id: 'hips', label: 'الخصر والحوض', icon: Accessibility },
  { id: 'arms', label: 'الذراعين واليدين', icon: Hand },
  { id: 'legs', label: 'الساقين والقدمين', icon: Footprints },
  { id: 'outfit', label: 'الملابس العلوية', enableKey: 'outfit', icon: Shirt },
  { id: 'lower', label: 'البنطال والأحذية', enableKey: 'pants', icon: Footprints },
  { id: 'accessories', label: 'الإضافات', icon: Glasses },
  { id: 'pose', label: 'الوضعيات', icon: Activity },
  { id: 'skin', label: 'لون البشرة', icon: Palette },
];

export interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  mode?: 'percent' | 'deg' | 'cm' | 'signedPct';
  onChange: (val: number) => void;
}

export const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  mode = 'percent',
  onChange,
}) => {
  const safeVal = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  const span = max - min || 1;
  let displayVal: string;
  if (mode === 'deg') {
    displayVal = `${Math.round(safeVal * 57.3)}°`;
  } else if (mode === 'cm') {
    displayVal = `${Math.round(safeVal * 100)}cm`;
  } else if (mode === 'signedPct') {
    displayVal = `${Math.round(safeVal * 100)}%`;
  } else {
    displayVal = `${Math.round(((safeVal - min) / span) * 100)}%`;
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
        value={safeVal}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
      />
    </div>
  );
};

interface PartToggleCardProps {
  title: string;
  subtitle: string;
  enabled: boolean;
  onToggle: () => void;
}

export const PartToggleCard: React.FC<PartToggleCardProps> = ({
  title,
  subtitle,
  enabled,
  onToggle,
}) => (
  <button
    type="button"
    onClick={onToggle}
    className={`w-full min-h-[48px] rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-right transition-all cursor-pointer ${
      enabled
        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-100'
        : 'border-[#d4af37]/45 bg-[#d4af37]/15 text-[#f3d778] hover:bg-[#d4af37]/25'
    }`}
  >
    <div className="min-w-0">
      <div className="text-xs font-extrabold">{title}</div>
      <div className="text-[10px] opacity-80 truncate">{subtitle}</div>
    </div>
    <span
      className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black ${
        enabled ? 'bg-emerald-500 text-[#09090e]' : 'bg-[#d4af37] text-[#09090e]'
      }`}
    >
      {enabled ? (
        <>
          <Minus className="w-3.5 h-3.5" />
          <span>مُضاف (إزالة)</span>
        </>
      ) : (
        <>
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة</span>
        </>
      )}
    </span>
  </button>
);

export const BlankModelDownloaderBlock: React.FC = () => {
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const customModelName = useCharacterStore((s) => s.customModelName);
  const customModelUrl = useCharacterStore((s) => s.customModelUrl);
  const config = useCharacterStore((s) => s.config);
  const setConfig = useCharacterStore((s) => s.setConfig);
  const setCustomModel = useCharacterStore((s) => s.setCustomModel);
  const setActiveOnlineModel = useCharacterStore((s) => s.setActiveOnlineModel);
  const resetToBlankWhite = useCharacterStore((s) => s.resetToBlankWhite);
  const loadImportedDna = useCharacterStore((s) => s.loadImportedDna);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const [cachedModels, setCachedModels] = useState<Record<string, CachedModelMeta>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [customUrlInput, setCustomUrlInput] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    getAllCachedModelMeta().then(setCachedModels);
  }, []);

  const effectiveActiveId = !customModelName ? activeOnlineModelId || BLANK_WHITE_MODEL_ID : null;

  const handleDownloadAndUse = async (opts: {
    id: string;
    name: string;
    url: string;
    format: 'VRM' | 'GLB';
  }) => {
    if (downloadingId) return;
    if (cachedModels[opts.id]) {
      setActiveOnlineModel(opts.id);
      setNotice(`تم تفعيل: ${opts.name}`);
      return;
    }

    try {
      setDownloadingId(opts.id);
      setDownloadProgress(5);
      const meta = await downloadAndCacheModel(
        { ...opts, saveToDeviceStorage: true },
        (pct) => setDownloadProgress(pct),
      );
      setCachedModels((prev) => ({ ...prev, [meta.id]: meta }));
      setActiveOnlineModel(meta.id);
      setNotice(`تم تنزيل "${opts.name}" من الإنترنت وحفظه على جهازك`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'تعذر تنزيل المجسم');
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
    if (activeOnlineModelId === id && id !== BLANK_WHITE_MODEL_ID) {
      setActiveOnlineModel(BLANK_WHITE_MODEL_ID);
    }
    setNotice(`تم حذف "${name}" من التخزين المحلي`);
  };

  const handleDownloadCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = customUrlInput.trim();
    if (!cleanUrl || downloadingId) return;
    const fileName = cleanUrl.split('/').pop()?.split('?')[0] || 'نموذج مخصص';
    const cleanName =
      decodeURIComponent(fileName).replace(/\.(vrm|glb|gltf)$/i, '').slice(0, 32) || 'نموذج خارجي';
    const customId = `custom_url_${btoa(unescape(encodeURIComponent(cleanUrl)))
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 20)}`;
    const fmt: 'VRM' | 'GLB' = cleanUrl.toLowerCase().includes('.glb') ? 'GLB' : 'VRM';

    await handleDownloadAndUse({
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

  return (
    <div className="space-y-3">
      {/* Real Open-Source CC0 Internet Human Base Meshes */}
      <div className="space-y-2.5">
        {ONLINE_MODELS.map((preset) => {
          const cached = cachedModels[preset.id];
          const isDownloading = downloadingId === preset.id;
          const isActive = effectiveActiveId === preset.id;
          return (
            <div
              key={preset.id}
              className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                isActive
                  ? 'border-[#d4af37]/70 bg-[#1a1a2a]'
                  : 'border-white/12 bg-[#171725]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#d4af37]/30 bg-[#0b0b13] shrink-0">
                  <img
                    src={preset.previewUrl}
                    alt={preset.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-white">{preset.name}</div>
                  <p className="text-[10px] text-slate-300 mt-0.5 leading-relaxed">
                    {preset.subtitle}
                  </p>
                  <div className="text-[10px] text-[#f3d778] font-medium mt-1">
                    {preset.format} ·{' '}
                    {cached
                      ? `${(cached.sizeBytes / (1024 * 1024)).toFixed(1)} MB · محفوظ`
                      : preset.sizeLabel}
                  </div>
                </div>
              </div>

              {isDownloading && (
                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#d4af37] transition-all duration-150"
                      style={{ width: `${downloadProgress}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[#f3d778] font-mono text-left">
                    {downloadProgress}%
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(downloadingId)}
                  onClick={() => handleDownloadAndUse(preset)}
                  className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black transition-all cursor-pointer disabled:opacity-50 ${
                    isActive
                      ? 'bg-emerald-500 text-[#09090e]'
                      : cached
                        ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-gradient-to-r from-[#f3d778] to-[#d4af37] text-[#09090e] hover:brightness-105'
                  }`}
                >
                  {isDownloading ? (
                    <span>جاري التنزيل من الإنترنت...</span>
                  ) : isActive ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>مُفعّل حالياً</span>
                    </>
                  ) : cached ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>تفعيل المجسم</span>
                    </>
                  ) : (
                    <>
                      <CloudDownload className="w-4 h-4" />
                      <span>تنزيل واستخدام</span>
                    </>
                  )}
                </button>

                {cached && !isDownloading && (
                  <button
                    type="button"
                    title="حذف من التخزين المحلي"
                    onClick={() => handleDeleteCached(preset.id, preset.name)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={resetToBlankWhite}
          className="w-full min-h-[40px] rounded-xl border border-white/15 bg-[#101018] hover:border-[#d4af37] text-xs font-bold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#f3d778]" />
          <span>تفريغ الشخصية والبدء بجسم أبيض من الصفر</span>
        </button>
      </div>

      {/* Extra Custom Downloaded / Imported Models */}
      {Object.values(cachedModels)
        .filter((c) => !isInternetBaseModelId(c.id))
        .map((customCached) => {
          const isActive = activeOnlineModelId === customCached.id && !customModelName;
          return (
            <div
              key={customCached.id}
              className={`rounded-xl border p-2.5 space-y-2 ${
                isActive ? 'border-[#d4af37] bg-[#d4af37]/10' : 'border-white/10 bg-[#151520]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{customCached.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {customCached.format} · {(customCached.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveOnlineModel(customCached.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                      isActive
                        ? 'bg-[#d4af37] text-[#09090e]'
                        : 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                    }`}
                  >
                    {isActive ? 'مُفعّل' : 'تفعيل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCached(customCached.id, customCached.name)}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-red-500/25 text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

      {/* Direct Import / Custom URL */}
      <div className="rounded-xl border border-white/10 bg-[#151520] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#f3d778]">استيراد ملف VRM / GLB / JSON</span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#101018] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#d4af37] hover:text-[#f3d778] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>اختيار ملف</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".vrm,.glb,.gltf,.json,.karins.json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>

        <form onSubmit={handleDownloadCustomUrl} className="space-y-1.5 pt-2 border-t border-white/5">
          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-300">
            <Globe className="w-3.5 h-3.5 text-[#f3d778]" />
            <span>أو رابط مباشر لمجسم (.glb / .vrm)</span>
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              dir="ltr"
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              placeholder="https://.../model.glb"
              className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-white/10 bg-[#101018] px-2.5 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
            />
            <button
              type="submit"
              disabled={Boolean(downloadingId) || !customUrlInput.trim()}
              className="min-h-[38px] shrink-0 rounded-xl bg-[#d4af37] px-3 text-xs font-bold text-[#09090e] disabled:opacity-50 cursor-pointer"
            >
              تنزيل
            </button>
          </div>
        </form>
      </div>

      <section className="space-y-1.5">
        <label className="block text-xs font-semibold text-[#f3d778]">اسم الشخصية</label>
        <input
          type="text"
          value={config.name}
          onChange={(e) => setConfig({ name: e.target.value })}
          placeholder="أدخل اسم الشخصية..."
          className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#151520] px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
        />
      </section>
    </div>
  );
};

interface PartEditorContentProps {
  partId: BodyPartEditorId;
}

export const CharacterPresetsGallery: React.FC = () => {
  const config = useCharacterStore((s) => s.config);
  const applyCharacterPreset = useCharacterStore((s) => s.applyCharacterPreset);

  return (
    <section className="space-y-2 rounded-xl border border-[#d4af37]/30 bg-[#151521] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold text-[#f3d778]">شخصيات جاهزة متكاملة (8 أنماط)</h3>
        <span className="text-[10px] text-slate-400">قابلة للتعديل الكامل</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {CHARACTER_PRESETS.map((preset) => {
          const active =
            config.enabledParts.outfit &&
            config.name === preset.name &&
            config.outfitId === preset.outfitId &&
            config.hairStyle === preset.hairStyle;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyCharacterPreset(preset.id)}
              className={`rounded-xl border p-1.5 text-right flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#d4af37] bg-[#d4af37]/20 text-white'
                  : 'border-white/10 bg-[#101019] text-slate-200 hover:border-[#d4af37]/50'
              }`}
            >
              <img
                src={getCharacterPresetPreview(preset)}
                alt={preset.name}
                className="w-10 h-10 rounded-lg border border-white/10 bg-[#0b0b12] shrink-0 object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-bold leading-tight truncate">{preset.name}</div>
                <div className="text-[9px] text-slate-400 truncate mt-0.5">{preset.role}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export const PartEditorContent: React.FC<PartEditorContentProps> = ({ partId }) => {
  const config = useCharacterStore((s) => s.config);
  const customModelName = useCharacterStore((s) => s.customModelName);
  const activeOnlineModelId = useCharacterStore((s) => s.activeOnlineModelId);
  const useExternalOriginalHair = useCharacterStore((s) => s.useExternalOriginalHair);
  const useExternalOriginalOutfit = useCharacterStore((s) => s.useExternalOriginalOutfit);
  const externalColorOverrides = useCharacterStore((s) => s.externalColorOverrides);

  const setConfig = useCharacterStore((s) => s.setConfig);
  const setJoint = useCharacterStore((s) => s.setJoint);
  const applyPosePreset = useCharacterStore((s) => s.applyPosePreset);
  const resetJoints = useCharacterStore((s) => s.resetJoints);
  const resetPartScales = useCharacterStore((s) => s.resetPartScales);
  const setAccessories = useCharacterStore((s) => s.setAccessories);
  const applyBodyPreset = useCharacterStore((s) => s.applyBodyPreset);
  const toggleEnabledPart = useCharacterStore((s) => s.toggleEnabledPart);
  const setEnabledParts = useCharacterStore((s) => s.setEnabledParts);
  const setUseExternalOriginalHair = useCharacterStore((s) => s.setUseExternalOriginalHair);
  const setUseExternalOriginalOutfit = useCharacterStore((s) => s.setUseExternalOriginalOutfit);
  const resetExternalColorOverride = useCharacterStore((s) => s.resetExternalColorOverride);

  const isBlankInternetBase = Boolean(
    !customModelName && isInternetBaseModelId(activeOnlineModelId || BLANK_WHITE_MODEL_ID),
  );
  const isExternalModelActive = Boolean(
    customModelName ||
      (activeOnlineModelId && !isInternetBaseModelId(activeOnlineModelId)),
  );

  switch (partId) {
    case 'base':
      return (
        <div className="space-y-3">
          <CharacterPresetsGallery />
          <BlankModelDownloaderBlock />

          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold text-[#f3d778]">هيكل المجسم الأساسي</h3>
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
                      : 'border-white/10 bg-[#151520] text-slate-300'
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
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151520] px-2 py-1 text-[11px] text-slate-300 hover:text-[#f3d778] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>تصفير</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {BODY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyBodyPreset(preset.id)}
                  className={`min-h-[38px] rounded-lg border px-1 text-[11px] font-medium cursor-pointer ${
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
        </div>
      );

    case 'head':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#f3d778]">شكل الوجه</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {FACE_SHAPES.map((shape) => (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() => setConfig({ faceShape: shape.id })}
                    className={`min-h-[40px] rounded-lg border px-1 text-[11px] font-medium cursor-pointer ${
                      config.faceShape === shape.id
                        ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                        : 'border-white/10 bg-[#151520] text-slate-300'
                    }`}
                  >
                    {shape.label}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">أبعاد الرأس والفك</h3>
            <SliderField label="حجم الرأس الكلي" value={config.headSize} min={0.78} max={1.3} onChange={(headSize) => setConfig({ headSize })} />
            <SliderField label="عرض الرأس" value={config.headWidth} min={0.8} max={1.25} onChange={(headWidth) => setConfig({ headWidth })} />
            <SliderField label="طول الرأس" value={config.headHeight} min={0.82} max={1.25} onChange={(headHeight) => setConfig({ headHeight })} />
            <SliderField label="عرض / حدة الفك" value={config.jawWidth} min={0.72} max={1.32} onChange={(jawWidth) => setConfig({ jawWidth })} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">حركة والتفات الرأس</h3>
            <SliderField label="التفات الرأس" value={config.joints.headYaw} min={-0.75} max={0.75} mode="deg" onChange={(v) => setJoint('headYaw', v)} />
            <SliderField label="ميلان الرأس للأعلى/للأسفل" value={config.joints.headPitch} min={-0.5} max={0.5} mode="deg" onChange={(v) => setJoint('headPitch', v)} />
            <SliderField label="إمالة الرأس جانبياً" value={config.joints.headRoll} min={-0.45} max={0.45} mode="deg" onChange={(v) => setJoint('headRoll', v)} />
          </section>
        </div>
      );

    case 'eyes':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <PartToggleCard
              title="إضافة / إزالة العيون"
              subtitle="أضف العيون للمجسم الأبيض أو أزلها"
              enabled={config.enabledParts.eyes}
              onToggle={() => toggleEnabledPart('eyes')}
            />
          )}

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#f3d778]">لون العيون</h3>
              <div className="flex items-center gap-1.5">
                {isExternalModelActive && externalColorOverrides.eyes && (
                  <button
                    type="button"
                    onClick={() => resetExternalColorOverride(['eyes'])}
                    className="rounded-lg border border-white/15 bg-[#101018] px-2 py-1 text-[10px] text-slate-300 cursor-pointer"
                  >
                    الأصلي
                  </button>
                )}
                <input
                  type="color"
                  aria-label="لون العيون المخصص"
                  value={config.eyeColor}
                  onChange={(e) => {
                    if (!isExternalModelActive && !config.enabledParts.eyes) {
                      setEnabledParts({ eyes: true });
                    }
                    setConfig({ eyeColor: e.target.value });
                  }}
                  className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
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
                      if (!isExternalModelActive && !config.enabledParts.eyes) {
                        setEnabledParts({ eyes: true });
                      }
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
          </section>

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">مقاسات وموضع العينين</h3>
            <SliderField label="حجم العينين معاً" value={config.eyeSize} min={0} max={1} onChange={(eyeSize) => setConfig({ eyeSize })} />
            <SliderField label="العين اليمنى" value={config.rightEyeSize} min={0.55} max={1.45} onChange={(rightEyeSize) => setConfig({ rightEyeSize })} />
            <SliderField label="العين اليسرى" value={config.leftEyeSize} min={0.55} max={1.45} onChange={(leftEyeSize) => setConfig({ leftEyeSize })} />
            {!isExternalModelActive && (
              <>
                <SliderField label="تباعد العينين" value={config.eyeSpacing} min={-0.6} max={0.8} mode="signedPct" onChange={(eyeSpacing) => setConfig({ eyeSpacing })} />
                <SliderField label="ارتفاع العينين" value={config.eyeHeight} min={-0.6} max={0.8} mode="signedPct" onChange={(eyeHeight) => setConfig({ eyeHeight })} />
              </>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">تعبير العيون</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {EYE_EXPRESSIONS.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.eyes) {
                      setEnabledParts({ eyes: true });
                    }
                    setConfig({ eyeExpression: exp.id });
                  }}
                  className={`min-h-[38px] rounded-lg border text-xs font-medium cursor-pointer ${
                    config.eyeExpression === exp.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  {exp.label}
                </button>
              ))}
            </div>
            <SliderField label="شدة التعبير" value={config.eyeExpressionIntensity} min={0} max={1} onChange={(eyeExpressionIntensity) => setConfig({ eyeExpressionIntensity })} />
          </section>
        </div>
      );

    case 'nose':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <PartToggleCard
              title="إضافة / إزالة الأنف"
              subtitle="أظهر الأنف أو اجعل الوجه أملس بدون ملامح"
              enabled={config.enabledParts.nose}
              onToggle={() => toggleEnabledPart('nose')}
            />
          )}
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">حجم الأنف</h3>
            <SliderField
              label="حجم وبروز الأنف"
              value={config.noseSize}
              min={0.65}
              max={1.45}
              onChange={(noseSize) => {
                if (!isExternalModelActive && !config.enabledParts.nose) {
                  setEnabledParts({ nose: true });
                }
                setConfig({ noseSize });
              }}
            />
          </section>
        </div>
      );

    case 'mouth':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <PartToggleCard
              title="إضافة / إزالة الفم"
              subtitle="أضف الفم والشفتين أو أزلهما بالكامل"
              enabled={config.enabledParts.mouth}
              onToggle={() => toggleEnabledPart('mouth')}
            />
          )}
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">شكل وتعبير الفم</h3>
            <SliderField
              label="عرض الفم والشفاه"
              value={config.mouthWidth}
              min={0.65}
              max={1.45}
              onChange={(mouthWidth) => {
                if (!isExternalModelActive && !config.enabledParts.mouth) {
                  setEnabledParts({ mouth: true });
                }
                setConfig({ mouthWidth });
              }}
            />
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {MOUTH_EXPRESSIONS.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.mouth) {
                      setEnabledParts({ mouth: true });
                    }
                    setConfig({ mouthExpression: exp.id });
                  }}
                  className={`min-h-[38px] rounded-lg border text-xs font-medium cursor-pointer ${
                    config.mouthExpression === exp.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  {exp.label}
                </button>
              ))}
            </div>
            <SliderField label="شدة التعبير" value={config.mouthExpressionIntensity} min={0} max={1} onChange={(mouthExpressionIntensity) => setConfig({ mouthExpressionIntensity })} />
          </section>
        </div>
      );

    case 'brows':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <PartToggleCard
              title="إضافة / إزالة الحواجب"
              subtitle="إظهار الحواجب فوق العيون أو إخفاؤها"
              enabled={config.enabledParts.brows}
              onToggle={() => toggleEnabledPart('brows')}
            />
          )}
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">تعبير الحواجب</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {BROW_EXPRESSIONS.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.brows) {
                      setEnabledParts({ brows: true });
                    }
                    setConfig({ browExpression: exp.id });
                  }}
                  className={`min-h-[38px] rounded-lg border text-xs font-medium cursor-pointer ${
                    config.browExpression === exp.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  {exp.label}
                </button>
              ))}
            </div>
            <SliderField label="شدة الحاجب" value={config.browExpressionIntensity} min={0} max={1} onChange={(browExpressionIntensity) => setConfig({ browExpressionIntensity })} />
          </section>
        </div>
      );

    case 'ears':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <PartToggleCard
              title="إضافة / إزالة الأذنين"
              subtitle="أضف الأذنين لجانبي الرأس أو اجعله أملس"
              enabled={config.enabledParts.ears}
              onToggle={() => toggleEnabledPart('ears')}
            />
          )}
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">حجم الأذنين</h3>
            <SliderField
              label="حجم الأذنين"
              value={config.earSize}
              min={0.55}
              max={1.5}
              onChange={(earSize) => {
                if (!isExternalModelActive && !config.enabledParts.ears) {
                  setEnabledParts({ ears: true });
                }
                setConfig({ earSize });
              }}
            />
          </section>
        </div>
      );

    case 'hair':
      return (
        <div className="space-y-3">
          {!isExternalModelActive ? (
            <PartToggleCard
              title="إضافة / إزالة الشعر"
              subtitle="تركيب خصل الشعر والغرة أو إزالتها"
              enabled={config.enabledParts.hair}
              onToggle={() => toggleEnabledPart('hair')}
            />
          ) : (
            <button
              type="button"
              onClick={() => setUseExternalOriginalHair(true)}
              className={`w-full min-h-[42px] rounded-xl border px-3 py-2 text-right flex items-center justify-between cursor-pointer ${
                useExternalOriginalHair
                  ? 'border-[#d4af37] bg-[#d4af37]/20 text-white font-bold'
                  : 'border-white/10 bg-[#151520] text-slate-300'
              }`}
            >
              <span className="text-xs">الشعر الأصلي للنموذج</span>
              {useExternalOriginalHair && <Check className="w-4 h-4 text-[#f3d778]" />}
            </button>
          )}

          {(!isExternalModelActive || !useExternalOriginalHair) && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#f3d778]">نمط الغرة</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {BANGS_STYLES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      if (!isExternalModelActive && !config.enabledParts.hair) {
                        setEnabledParts({ hair: true });
                      }
                      setConfig({ bangsStyle: b.id });
                    }}
                    className={`min-h-[38px] rounded-lg border px-2 text-[11px] font-medium cursor-pointer ${
                      config.bangsStyle === b.id
                        ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold'
                        : 'border-white/10 bg-[#151520] text-slate-300'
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
            <div className="grid grid-cols-2 gap-1.5">
              {HAIR_STYLES.map((style) => {
                const selected =
                  (isExternalModelActive ? !useExternalOriginalHair : config.enabledParts.hair) &&
                  config.hairStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      if (isExternalModelActive) {
                        setUseExternalOriginalHair(false);
                      } else if (!config.enabledParts.hair) {
                        setEnabledParts({ hair: true });
                      }
                      setConfig({ hairStyle: style.id });
                    }}
                    className={`rounded-xl border p-1.5 text-right flex items-center gap-2 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                        : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <img
                      src={getHairPreview(style.id, config.hairColor)}
                      alt={style.name}
                      className="w-11 h-11 rounded-lg border border-white/10 bg-[#0d0d16] shrink-0 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold leading-tight truncate">{style.name}</div>
                      <div className="text-[9.5px] text-slate-400 truncate mt-0.5">{style.tag}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">لون وخصائص الشعر</h3>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">اللون المخصص</span>
              <input
                type="color"
                aria-label="لون شعر مخصص"
                value={config.hairColor}
                onChange={(e) => {
                  if (!isExternalModelActive && !config.enabledParts.hair) {
                    setEnabledParts({ hair: true });
                  }
                  setConfig({ hairColor: e.target.value });
                }}
                className="w-8 h-8 rounded-md bg-transparent border border-white/20 cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {HAIR_COLORS.map((c) => {
                const selected = config.hairColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => {
                      if (!isExternalModelActive && !config.enabledParts.hair) {
                        setEnabledParts({ hair: true });
                      }
                      setConfig({ hairColor: c.hex });
                    }}
                    className={`h-9 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
                      selected ? 'border-[#d4af37] scale-105' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
            <SliderField label="طول الشعر" value={config.hairLength} min={0.6} max={1.6} onChange={(hairLength) => setConfig({ hairLength })} />
            <SliderField label="كثافة الشعر" value={config.hairVolume ?? 1.0} min={0.8} max={1.35} onChange={(hairVolume) => setConfig({ hairVolume })} />
            <SliderField label="لمعة الشعر" value={config.hairSheen ?? 0.65} min={0} max={1} onChange={(hairSheen) => setConfig({ hairSheen })} />
            <SliderField label="طول الغرة" value={config.bangsLength ?? 1.0} min={0.6} max={1.5} onChange={(bangsLength) => setConfig({ bangsLength })} />
            <SliderField label="تموج الخصل" value={config.hairMessiness ?? 0.25} min={0} max={0.8} onChange={(hairMessiness) => setConfig({ hairMessiness })} />
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setConfig({ showAhoge: !config.showAhoge })}
                className={`min-h-[34px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  config.showAhoge ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]' : 'border-white/10 bg-[#101018] text-slate-400'
                }`}
              >
                خصلة علوية: {config.showAhoge ? 'نعم' : 'لا'}
              </button>
              <button
                type="button"
                onClick={() => setConfig({ showFlyaways: !config.showFlyaways })}
                className={`min-h-[34px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  config.showFlyaways ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778]' : 'border-white/10 bg-[#101018] text-slate-400'
                }`}
              >
                خصل متطايرة: {config.showFlyaways ? 'نعم' : 'لا'}
              </button>
            </div>
          </section>
        </div>
      );

    case 'neck':
      return (
        <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
          <h3 className="text-xs font-semibold text-[#f3d778]">مقاسات الرقبة</h3>
          <SliderField label="طول الرقبة" value={config.neckLength} min={0.75} max={1.25} onChange={(neckLength) => setConfig({ neckLength })} />
          <SliderField label="سُمك الرقبة" value={config.neckThickness} min={0.75} max={1.35} onChange={(neckThickness) => setConfig({ neckThickness })} />
        </section>
      );

    case 'torso':
      return (
        <div className="space-y-3">
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">مقاييس الأكتاف والصدر والجسم</h3>
            <SliderField label="الطول الكلي" value={config.height} min={0.78} max={1.28} onChange={(height) => setConfig({ height })} />
            <SliderField label="الوزن والامتلاء" value={config.weight} min={0} max={1} onChange={(weight) => setConfig({ weight })} />
            <SliderField label="عرض الأكتاف" value={config.shoulderWidth} min={0.78} max={1.28} onChange={(shoulderWidth) => setConfig({ shoulderWidth })} />
            <SliderField label="حجم الصدر" value={config.chestScale} min={0.8} max={1.3} onChange={(chestScale) => setConfig({ chestScale })} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">حركة الجذع</h3>
            <SliderField label="دوران الجذع" value={config.joints.spineYaw} min={-0.65} max={0.65} mode="deg" onChange={(v) => setJoint('spineYaw', v)} />
            <SliderField label="انحناء الجذع" value={config.joints.spinePitch} min={-0.45} max={0.55} mode="deg" onChange={(v) => setJoint('spinePitch', v)} />
            <SliderField label="ميلان الجذع جانبياً" value={config.joints.spineRoll} min={-0.4} max={0.4} mode="deg" onChange={(v) => setJoint('spineRoll', v)} />
          </section>
        </div>
      );

    case 'hips':
      return (
        <div className="space-y-3">
          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">مقاييس الخصر والأرداف</h3>
            <SliderField label="عرض الخصر" value={config.waistWidth} min={0.75} max={1.3} onChange={(waistWidth) => setConfig({ waistWidth })} />
            <SliderField label="عرض الأرداف" value={config.hipsWidth} min={0.78} max={1.32} onChange={(hipsWidth) => setConfig({ hipsWidth })} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">حركة الحوض</h3>
            <SliderField label="ارتفاع/انخفاض الحوض" value={config.joints.hipsLift} min={-0.25} max={0.18} mode="cm" onChange={(v) => setJoint('hipsLift', v)} />
            <SliderField label="دوران الحوض" value={config.joints.hipsYaw} min={-0.7} max={0.7} mode="deg" onChange={(v) => setJoint('hipsYaw', v)} />
            <SliderField label="ميلان الحوض أمام/خلف" value={config.joints.hipsPitch} min={-0.45} max={0.45} mode="deg" onChange={(v) => setJoint('hipsPitch', v)} />
          </section>
        </div>
      );

    case 'arms':
      return (
        <div className="space-y-3">
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">أحجام الذراعين واليدين</h3>
            <SliderField label="سُمك الأطراف" value={config.limbThickness} min={0.75} max={1.32} onChange={(limbThickness) => setConfig({ limbThickness })} />
            <SliderField label="حجم اليدين" value={config.handSize} min={0.75} max={1.35} onChange={(handSize) => setConfig({ handSize })} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">الذراع واليد اليمنى</h3>
            <SliderField label="رفع الذراع الأيمن" value={config.joints.rightArmRaise} min={-0.6} max={2.8} mode="deg" onChange={(v) => setJoint('rightArmRaise', v)} />
            <SliderField label="فتح الذراع الأيمن" value={config.joints.rightArmSpread} min={-0.2} max={1.55} mode="deg" onChange={(v) => setJoint('rightArmSpread', v)} />
            <SliderField label="لف الذراع الأيمن" value={config.joints.rightArmTwist} min={-1.2} max={1.2} mode="deg" onChange={(v) => setJoint('rightArmTwist', v)} />
            <SliderField label="ثني المرفق الأيمن" value={config.joints.rightElbowBend} min={0} max={2.25} mode="deg" onChange={(v) => setJoint('rightElbowBend', v)} />
            <SliderField label="ثني المعصم الأيمن" value={config.joints.rightWristPitch} min={-0.9} max={0.9} mode="deg" onChange={(v) => setJoint('rightWristPitch', v)} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">الذراع واليد اليسرى</h3>
            <SliderField label="رفع الذراع الأيسر" value={config.joints.leftArmRaise} min={-0.6} max={2.8} mode="deg" onChange={(v) => setJoint('leftArmRaise', v)} />
            <SliderField label="فتح الذراع الأيسر" value={config.joints.leftArmSpread} min={-0.2} max={1.55} mode="deg" onChange={(v) => setJoint('leftArmSpread', v)} />
            <SliderField label="لف الذراع الأيسر" value={config.joints.leftArmTwist} min={-1.2} max={1.2} mode="deg" onChange={(v) => setJoint('leftArmTwist', v)} />
            <SliderField label="ثني المرفق الأيسر" value={config.joints.leftElbowBend} min={0} max={2.25} mode="deg" onChange={(v) => setJoint('leftElbowBend', v)} />
            <SliderField label="ثني المعصم الأيسر" value={config.joints.leftWristPitch} min={-0.9} max={0.9} mode="deg" onChange={(v) => setJoint('leftWristPitch', v)} />
          </section>
        </div>
      );

    case 'legs':
      return (
        <div className="space-y-3">
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">أحجام الساقين والقدمين</h3>
            <SliderField label="سُمك الساقين" value={config.limbThickness} min={0.75} max={1.32} onChange={(limbThickness) => setConfig({ limbThickness })} />
            <SliderField label="حجم القدمين" value={config.footSize} min={0.75} max={1.35} onChange={(footSize) => setConfig({ footSize })} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">الساق والقدم اليمنى</h3>
            <SliderField label="رفع الفخذ الأيمن" value={config.joints.rightLegRaise} min={-0.75} max={1.35} mode="deg" onChange={(v) => setJoint('rightLegRaise', v)} />
            <SliderField label="فتح الساق اليمنى" value={config.joints.rightLegSpread} min={-0.1} max={0.85} mode="deg" onChange={(v) => setJoint('rightLegSpread', v)} />
            <SliderField label="لف الساق اليمنى" value={config.joints.rightLegTwist} min={-0.8} max={0.8} mode="deg" onChange={(v) => setJoint('rightLegTwist', v)} />
            <SliderField label="ثني الركبة اليمنى" value={config.joints.rightKneeBend} min={0} max={1.75} mode="deg" onChange={(v) => setJoint('rightKneeBend', v)} />
            <SliderField label="ميلان القدم اليمنى" value={config.joints.rightFootPitch} min={-0.65} max={0.65} mode="deg" onChange={(v) => setJoint('rightFootPitch', v)} />
          </section>
          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">الساق والقدم اليسرى</h3>
            <SliderField label="رفع الفخذ الأيسر" value={config.joints.leftLegRaise} min={-0.75} max={1.35} mode="deg" onChange={(v) => setJoint('leftLegRaise', v)} />
            <SliderField label="فتح الساق اليسرى" value={config.joints.leftLegSpread} min={-0.1} max={0.85} mode="deg" onChange={(v) => setJoint('leftLegSpread', v)} />
            <SliderField label="لف الساق اليسرى" value={config.joints.leftLegTwist} min={-0.8} max={0.8} mode="deg" onChange={(v) => setJoint('leftLegTwist', v)} />
            <SliderField label="ثني الركبة اليسرى" value={config.joints.leftKneeBend} min={0} max={1.75} mode="deg" onChange={(v) => setJoint('leftKneeBend', v)} />
            <SliderField label="ميلان القدم اليسرى" value={config.joints.leftFootPitch} min={-0.65} max={0.65} mode="deg" onChange={(v) => setJoint('leftFootPitch', v)} />
          </section>
        </div>
      );

    case 'outfit':
      return (
        <div className="space-y-3">
          {!isExternalModelActive ? (
            <PartToggleCard
              title="إضافة / إزالة الملابس العلوية"
              subtitle="تركيب قميص أو معطف وأحزمة على الجزء العلوي"
              enabled={config.enabledParts.outfit}
              onToggle={() => toggleEnabledPart('outfit')}
            />
          ) : (
            <button
              type="button"
              onClick={() => setUseExternalOriginalOutfit(true)}
              className={`w-full min-h-[42px] rounded-xl border px-3 py-2 text-right flex items-center justify-between cursor-pointer ${
                useExternalOriginalOutfit
                  ? 'border-[#d4af37] bg-[#d4af37]/20 text-white font-bold'
                  : 'border-white/10 bg-[#151520] text-slate-300'
              }`}
            >
              <span className="text-xs">الملابس الأصلية للنموذج</span>
              {useExternalOriginalOutfit && <Check className="w-4 h-4 text-[#f3d778]" />}
            </button>
          )}

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#f3d778]">أطقم ملابس كاملة منسقة</h3>
              <span className="text-[10px] font-medium text-slate-400">طقم كامل بضغطة زر</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {FULL_OUTFIT_SETS.map((preset) => {
                const active =
                  (isExternalModelActive ? !useExternalOriginalOutfit : config.enabledParts.outfit) &&
                  config.outfitId === preset.outfitId &&
                  config.pantsStyle === preset.pantsStyle &&
                  config.shoesStyle === preset.shoesStyle &&
                  config.outfitColor.toLowerCase() === preset.outfitColor.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (isExternalModelActive) {
                        setUseExternalOriginalOutfit(false);
                      } else {
                        setEnabledParts({ outfit: true, pants: true, shoes: true });
                      }
                      setConfig({
                        outfitId: preset.outfitId,
                        outfitColor: preset.outfitColor,
                        outfitAccentColor: preset.outfitAccentColor,
                        pantsStyle: preset.pantsStyle,
                        pantsColor: preset.pantsColor,
                        shoesStyle: preset.shoesStyle,
                        shoesColor: preset.shoesColor,
                        sleeveStyle: preset.sleeveStyle,
                        showHarness: preset.showHarness,
                      });
                    }}
                    className={`rounded-xl border p-1.5 text-right flex items-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                        : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <img
                      src={getFullOutfitPreview(preset)}
                      alt={preset.name}
                      className="w-11 h-12 rounded-lg border border-white/10 bg-[#0d0d16] shrink-0 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold leading-tight truncate">{preset.name}</div>
                      <div className="text-[9.5px] text-slate-400 truncate mt-0.5">{preset.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[#f3d778]">تصميم الزي العلوي</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {OUTFITS.map((outfit) => {
                const selected =
                  (isExternalModelActive ? !useExternalOriginalOutfit : config.enabledParts.outfit) &&
                  config.outfitId === outfit.id;
                return (
                  <button
                    key={outfit.id}
                    type="button"
                    onClick={() => {
                      if (isExternalModelActive) {
                        setUseExternalOriginalOutfit(false);
                      } else if (!config.enabledParts.outfit) {
                        setEnabledParts({ outfit: true });
                      }
                      setConfig({ outfitId: outfit.id });
                    }}
                    className={`rounded-xl border p-1.5 text-right flex items-center gap-2 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#d4af37] bg-[#d4af37]/15 text-white'
                        : 'border-white/10 bg-[#151520] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <img
                      src={getOutfitTopPreview(outfit.id, config.outfitColor, config.outfitAccentColor)}
                      alt={outfit.name}
                      className="w-10 h-11 rounded-lg border border-white/10 bg-[#0d0d16] shrink-0 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold leading-tight truncate">{outfit.name}</div>
                      <div className="text-[9.5px] text-slate-400 truncate mt-0.5">{outfit.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">الأكمام والأحزمة</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {SLEEVE_STYLES.map((sl) => (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.outfit) {
                      setEnabledParts({ outfit: true });
                    }
                    setConfig({ sleeveStyle: sl.id });
                  }}
                  className={`min-h-[36px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                    config.sleeveStyle === sl.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  {sl.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isExternalModelActive && !config.enabledParts.outfit) {
                  setEnabledParts({ outfit: true });
                }
                setConfig({ showHarness: !config.showHarness });
              }}
              className={`w-full min-h-[38px] rounded-lg border text-xs font-bold cursor-pointer ${
                config.showHarness
                  ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e]'
                  : 'border-white/10 bg-[#101018] text-slate-300'
              }`}
            >
              أحزمة الصدر الجلدية: {config.showHarness ? 'مفعّلة' : 'مخفية'}
            </button>
          </section>

          <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#f3d778]">لون القميص والزخارف</h3>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label="لون اللبس"
                  value={config.outfitColor}
                  onChange={(e) => {
                    if (!isExternalModelActive && !config.enabledParts.outfit) setEnabledParts({ outfit: true });
                    setConfig({ outfitColor: e.target.value });
                  }}
                  className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer"
                />
                <input
                  type="color"
                  aria-label="لون الزخرفة"
                  value={config.outfitAccentColor}
                  onChange={(e) => {
                    if (!isExternalModelActive && !config.enabledParts.outfit) setEnabledParts({ outfit: true });
                    setConfig({ outfitAccentColor: e.target.value });
                  }}
                  className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {OUTFIT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.outfit) setEnabledParts({ outfit: true });
                    setConfig({ outfitColor: c.hex });
                  }}
                  className={`h-9 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
                    config.outfitColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-[#d4af37] scale-105'
                      : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => setConfig({ outfitAccentColor: c.hex })}
                  className={`h-8 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
                    config.outfitAccentColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-white scale-105'
                      : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </section>
        </div>
      );

    case 'lower':
      return (
        <div className="space-y-3">
          {!isExternalModelActive && (
            <div className="space-y-2">
              <PartToggleCard
                title="إضافة / إزالة البنطال"
                subtitle="تركيب البنطال أو الشورت أو التنورة"
                enabled={config.enabledParts.pants}
                onToggle={() => toggleEnabledPart('pants')}
              />
              <PartToggleCard
                title="إضافة / إزالة الحذاء"
                subtitle="تركيب الجزمة أو الحذاء على القدمين"
                enabled={config.enabledParts.shoes}
                onToggle={() => toggleEnabledPart('shoes')}
              />
            </div>
          )}

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <h3 className="text-xs font-semibold text-[#f3d778]">تصميم البنطال / السفلي</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {PANTS_STYLES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (isExternalModelActive) {
                      setUseExternalOriginalOutfit(false);
                    } else if (!config.enabledParts.pants) {
                      setEnabledParts({ pants: true });
                    }
                    setConfig({ pantsStyle: p.id });
                  }}
                  className={`rounded-lg border p-1.5 text-right flex items-center gap-2 text-[11px] font-medium cursor-pointer ${
                    config.pantsStyle === p.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  <img
                    src={getPantsPreview(p.id, config.pantsColor, config.outfitAccentColor)}
                    alt={p.label}
                    className="w-8 h-9 rounded border border-white/10 bg-[#0d0d16] shrink-0 object-cover"
                  />
                  <span className="truncate">{p.label}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {PANTS_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.pants) {
                      setEnabledParts({ pants: true });
                    }
                    setConfig({ pantsColor: c.hex });
                  }}
                  className={`h-9 rounded-lg border-2 cursor-pointer ${
                    config.pantsColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-[#d4af37] scale-105'
                      : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-white/10 bg-[#151520] p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#f3d778]">شكل ولون الحذاء</h3>
              <input
                type="color"
                aria-label="لون الحذاء"
                value={config.shoesColor}
                onChange={(e) => {
                  if (!isExternalModelActive && !config.enabledParts.shoes) setEnabledParts({ shoes: true });
                  setConfig({ shoesColor: e.target.value });
                }}
                className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SHOES_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (isExternalModelActive) {
                      setUseExternalOriginalOutfit(false);
                    } else if (!config.enabledParts.shoes) {
                      setEnabledParts({ shoes: true });
                    }
                    setConfig({ shoesStyle: s.id });
                  }}
                  className={`rounded-lg border p-1.5 text-right flex items-center gap-2 text-[11px] font-medium cursor-pointer ${
                    config.shoesStyle === s.id
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f3d778] font-bold'
                      : 'border-white/10 bg-[#101018] text-slate-300'
                  }`}
                >
                  <img
                    src={getShoesPreview(s.id, config.shoesColor, config.outfitAccentColor)}
                    alt={s.label}
                    className="w-8 h-8 rounded border border-white/10 bg-[#0d0d16] shrink-0 object-cover"
                  />
                  <span className="truncate">{s.label}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {['#12121a', '#3b2416', '#334155', '#eceff4', '#581c87'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    if (!isExternalModelActive && !config.enabledParts.shoes) setEnabledParts({ shoes: true });
                    setConfig({ shoesColor: hex });
                  }}
                  className={`h-8 rounded-lg border-2 cursor-pointer ${
                    config.shoesColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-[#d4af37] scale-105'
                      : 'border-white/15'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </section>
        </div>
      );

    case 'accessories':
      return (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-[#f3d778]">الإضافات الشخصية</h3>
          {[
            { key: 'glasses' as const, title: 'نظارة أنيقة', icon: Glasses },
            { key: 'hat' as const, title: 'قبعة عصرية', icon: Crown },
            { key: 'headphones' as const, title: 'سماعات رأس', icon: Headphones },
            { key: 'scarf' as const, title: 'وشاح عنق', icon: Wind },
            { key: 'earrings' as const, title: 'أقراط أذن ألماسية', icon: Gem },
          ].map((item) => {
            const Icon = item.icon;
            const enabled = config.accessories[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setAccessories({ [item.key]: !enabled })}
                className={`w-full min-h-[48px] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right cursor-pointer ${
                  enabled ? 'border-[#d4af37] bg-[#d4af37]/15' : 'border-white/10 bg-[#151520]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${enabled ? 'text-[#f3d778]' : 'text-slate-300'}`} />
                  <span className="text-xs font-semibold text-white">{item.title}</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                    enabled ? 'bg-[#d4af37] text-[#09090e]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {enabled ? 'مُضاف' : 'إضافة'}
                </span>
              </button>
            );
          })}
        </section>
      );

    case 'pose':
      return (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#f3d778]">الوضعيات الجاهزة</h3>
            <button
              type="button"
              onClick={resetJoints}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#151520] px-2.5 py-1 text-[11px] text-slate-300 hover:text-[#f3d778] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>تصفير المفاصل</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {POSES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPosePreset(p.id)}
                className={`min-h-[42px] rounded-xl border text-[11px] font-medium cursor-pointer ${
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
      );

    case 'skin':
    default:
      return (
        <section className="space-y-2.5 rounded-xl border border-white/10 bg-[#151520] p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#f3d778]">لون البشرة / المجسم</h3>
            <div className="flex items-center gap-1.5">
              {(isExternalModelActive || isBlankInternetBase) && externalColorOverrides.skin && (
                <button
                  type="button"
                  onClick={() => resetExternalColorOverride(['skin'])}
                  className="rounded-lg border border-white/15 bg-[#101018] px-2 py-1 text-[10px] text-slate-300 hover:text-[#f3d778] cursor-pointer"
                >
                  {isBlankInternetBase ? 'أبيض قياسي' : 'الأصلي'}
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
          <div className="grid grid-cols-2 gap-2">
            {SKIN_COLORS.map((c) => {
              const selected = config.skinColor.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setConfig({ skinColor: c.hex })}
                  className={`min-h-[42px] rounded-xl border-2 px-2 flex items-center gap-2 text-right cursor-pointer ${
                    selected ? 'border-[#d4af37] bg-[#d4af37]/15' : 'border-white/15 bg-[#101018]'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span className="text-[11px] font-medium text-white truncate">{c.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      );
  }
};
