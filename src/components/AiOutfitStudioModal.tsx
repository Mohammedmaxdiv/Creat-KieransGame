import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Key,
  Search,
  User,
  Shirt,
  X,
  Plus,
  Trash2,
  RefreshCw,
  Check,
  AlertTriangle,
  Download,
  Sliders,
  ExternalLink,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { notifyDownload } from '../utils/fileDownloader';
import { CharacterConfig, SleeveStyleId, BangsStyleId } from '../types/character';

function mapSleeveStyle(s?: string): SleeveStyleId {
  if (s === 'rolled') return 'rolled';
  if (s === 'short' || s === 'sleeveless') return 'sleeveless';
  if (s === 'long' || s === 'full') return 'long';
  return 'auto';
}

function mapBangsStyle(b?: string): BangsStyleId {
  if (b === 'curtain') return 'curtain';
  if (b === 'sideSweep' || b === 'swept' || b === 'swept_back') return 'sideSweep';
  if (b === 'wispy' || b === 'feathered') return 'wispy';
  if (b === 'open' || b === 'none') return 'open';
  return 'parted';
}

interface GenerationLog {
  timestamp: string;
  provider: 'gemini' | 'groq' | 'server_gemini';
  keyIndex: number;
  status: 'attempt' | 'success' | 'failed' | 'rotated';
  message: string;
}

interface OutfitResult {
  outfitName: string;
  outfitId: number;
  outfitColor: string;
  accentColor: string;
  pantsColor: string;
  pantsStyle: 'slim' | 'relaxed' | 'cargo' | 'skirt' | 'shorts';
  sleeveStyle: 'full' | 'short' | 'rolled';
  shoesStyle: 'tall' | 'low';
  shoesColor: string;
  showHarness: boolean;
  description: string;
}

interface FullCharacterResult {
  characterName: string;
  characterTitle: string;
  backstory: string;
  gender: 'male' | 'female';
  hairStyle: number;
  bangsStyle: 'straight' | 'swept' | 'curtain' | 'feathered' | 'swept_back' | 'none';
  hairColor: string;
  hairLength: number;
  hairVolume: number;
  hairSheen: number;
  showAhoge: boolean;
  eyeColor: string;
  eyeSize: number;
  skinColor: string;
  outfitId: number;
  outfitColor: string;
  accentColor: string;
  pantsStyle: 'slim' | 'relaxed' | 'cargo' | 'skirt' | 'shorts';
  pantsColor: string;
  sleeveStyle: 'full' | 'short' | 'rolled';
  shoesStyle: 'tall' | 'low';
  shoesColor: string;
  showHarness: boolean;
  accessories: {
    glasses?: boolean;
    hat?: boolean;
    headphones?: boolean;
    scarf?: boolean;
  };
  proportions?: {
    weight?: number;
    shoulderWidth?: number;
    chestScale?: number;
    waistWidth?: number;
    hipsWidth?: number;
    limbThickness?: number;
  };
}

interface SearchInspirationItem {
  id: string;
  title: string;
  styleCategory: string;
  colorPalette: string[];
  description: string;
  suggestedOutfit: {
    outfitId: number;
    outfitColor: string;
    accentColor: string;
    pantsStyle: 'slim' | 'relaxed' | 'cargo' | 'skirt' | 'shorts';
    pantsColor: string;
    sleeveStyle: 'full' | 'short' | 'rolled';
    shoesStyle: 'tall' | 'low';
    shoesColor: string;
    showHarness: boolean;
  };
}

export const AiOutfitStudioModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const setConfig = useCharacterStore((s) => s.setConfig);
  const setNotice = useCharacterStore((s) => s.setNotice);
  const setUseExternalOriginalOutfit = useCharacterStore((s) => s.setUseExternalOriginalOutfit);

  const [activeTab, setActiveTab] = useState<'outfit' | 'character' | 'search' | 'keys'>('outfit');

  // Multi-API Key Manager state (stored in localStorage)
  const [geminiKeys, setGeminiKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('karins_ai_gemini_keys');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [groqKeys, setGroqKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('karins_ai_groq_keys');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [providerPriority, setProviderPriority] = useState<'gemini' | 'groq'>(() => {
    return (localStorage.getItem('karins_ai_priority') as 'gemini' | 'groq') || 'gemini';
  });

  const [newGeminiKey, setNewGeminiKey] = useState('');
  const [newGroqKey, setNewGroqKey] = useState('');

  // Outfit generator state
  const [outfitPrompt, setOutfitPrompt] = useState('');
  const [isGeneratingOutfit, setIsGeneratingOutfit] = useState(false);
  const [outfitResult, setOutfitResult] = useState<OutfitResult | null>(null);

  // Full character designer state
  const [characterPrompt, setCharacterPrompt] = useState('');
  const [isDesigningCharacter, setIsDesigningCharacter] = useState(false);
  const [characterResult, setCharacterResult] = useState<FullCharacterResult | null>(null);

  // Web search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{ summary: string; results: SearchInspirationItem[] } | null>(null);

  // Rotation logs
  const [rotationLogs, setRotationLogs] = useState<GenerationLog[]>([]);
  const [lastMeta, setLastMeta] = useState<{ successfulProvider: string; keyIndex: number } | null>(null);

  useEffect(() => {
    localStorage.setItem('karins_ai_gemini_keys', JSON.stringify(geminiKeys));
  }, [geminiKeys]);

  useEffect(() => {
    localStorage.setItem('karins_ai_groq_keys', JSON.stringify(groqKeys));
  }, [groqKeys]);

  useEffect(() => {
    localStorage.setItem('karins_ai_priority', providerPriority);
  }, [providerPriority]);

  if (!isOpen) return null;

  const handleAddGeminiKey = () => {
    if (!newGeminiKey.trim()) return;
    setGeminiKeys((prev) => [...prev, newGeminiKey.trim()]);
    setNewGeminiKey('');
  };

  const handleAddGroqKey = () => {
    if (!newGroqKey.trim()) return;
    setGroqKeys((prev) => [...prev, newGroqKey.trim()]);
    setNewGroqKey('');
  };

  const handleGenerateOutfit = async (customText?: string) => {
    const textToUse = customText || outfitPrompt;
    if (!textToUse.trim()) return;

    setIsGeneratingOutfit(true);
    setOutfitResult(null);

    try {
      const res = await fetch('/api/ai/generate-outfit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToUse,
          geminiKeys,
          groqKeys,
          providerPriority,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'فشل التوليد');
      }

      setOutfitResult(data.outfit);
      setLastMeta(data.meta);
      setRotationLogs(data.meta.logs || []);
      setNotice(`تم توليد الزي بنجاح عبر ${data.meta.successfulProvider === 'groq' ? 'Groq' : 'Gemini'}!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`خطأ: ${msg}`);
    } finally {
      setIsGeneratingOutfit(false);
    }
  };

  const handleApplyOutfit = (outfit: OutfitResult) => {
    setUseExternalOriginalOutfit(false);
    setConfig({
      outfitId: outfit.outfitId,
      outfitColor: outfit.outfitColor,
      outfitAccentColor: outfit.accentColor,
      pantsColor: outfit.pantsColor,
      pantsStyle: outfit.pantsStyle,
      sleeveStyle: mapSleeveStyle(outfit.sleeveStyle),
      shoesStyle: outfit.shoesStyle,
      shoesColor: outfit.shoesColor,
      showHarness: outfit.showHarness,
    });
    setNotice(`تم تطبيق زي "${outfit.outfitName}" على الشخصية بنجاح!`);
  };

  const handleDesignFullCharacter = async () => {
    if (!characterPrompt.trim()) return;

    setIsDesigningCharacter(true);
    setCharacterResult(null);

    try {
      const res = await fetch('/api/ai/design-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: characterPrompt,
          geminiKeys,
          groqKeys,
          providerPriority,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'فشل تصميم الشخصية');
      }

      setCharacterResult(data.character);
      setLastMeta(data.meta);
      setRotationLogs(data.meta.logs || []);
      setNotice(`تم تصميم الشخصية "${data.character.characterName}" بنجاح!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`خطأ: ${msg}`);
    } finally {
      setIsDesigningCharacter(false);
    }
  };

  const handleApplyFullCharacter = (char: FullCharacterResult) => {
    setUseExternalOriginalOutfit(false);
    const updates: Partial<CharacterConfig> = {
      gender: char.gender,
      hairStyle: char.hairStyle,
      bangsStyle: mapBangsStyle(char.bangsStyle),
      hairColor: char.hairColor,
      hairLength: char.hairLength,
      hairVolume: char.hairVolume,
      hairSheen: char.hairSheen,
      showAhoge: char.showAhoge,
      eyeColor: char.eyeColor,
      eyeSize: char.eyeSize,
      skinColor: char.skinColor,
      outfitId: char.outfitId,
      outfitColor: char.outfitColor,
      outfitAccentColor: char.accentColor,
      pantsStyle: char.pantsStyle,
      pantsColor: char.pantsColor,
      sleeveStyle: mapSleeveStyle(char.sleeveStyle),
      shoesStyle: char.shoesStyle,
      shoesColor: char.shoesColor,
      showHarness: char.showHarness,
      accessories: {
        glasses: Boolean(char.accessories?.glasses),
        hat: Boolean(char.accessories?.hat),
        headphones: Boolean(char.accessories?.headphones),
        scarf: Boolean(char.accessories?.scarf),
      },
    };

    if (char.proportions) {
      if (char.proportions.weight !== undefined) updates.weight = char.proportions.weight;
      if (char.proportions.shoulderWidth !== undefined) updates.shoulderWidth = char.proportions.shoulderWidth;
      if (char.proportions.chestScale !== undefined) updates.chestScale = char.proportions.chestScale;
      if (char.proportions.waistWidth !== undefined) updates.waistWidth = char.proportions.waistWidth;
      if (char.proportions.hipsWidth !== undefined) updates.hipsWidth = char.proportions.hipsWidth;
      if (char.proportions.limbThickness !== undefined) updates.limbThickness = char.proportions.limbThickness;
    }

    setConfig(updates);
    setNotice(`تم تجسيد شخصية "${char.characterName} - ${char.characterTitle}" بالكامل!`);
  };

  const handleSearchOutfits = async (queryToUse?: string) => {
    const q = queryToUse || searchQuery;
    if (!q.trim()) return;

    setIsSearching(true);
    setSearchResults(null);

    try {
      const res = await fetch('/api/ai/search-outfits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          geminiKeys,
          groqKeys,
          providerPriority,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'فشل البحث');
      }

      setSearchResults(data.data);
      setLastMeta(data.meta);
      setRotationLogs(data.meta.logs || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`خطأ: ${msg}`);
    } finally {
      setIsSearching(false);
    }
  };

  const handleDownloadPreset = (item: SearchInspirationItem) => {
    const jsonStr = JSON.stringify(item, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const filename = `KARINS_${item.title.replace(/\s+/g, '_')}_Preset.json`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);

    notifyDownload({
      filename,
      status: 'success',
      message: 'تم حفظ مواصفات تصميم الزي بنجاح!',
    });
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in"
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col rounded-3xl border border-[#d4af37]/40 bg-[#0c0d16] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-[#d4af37]/15 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#996515] flex items-center justify-center text-[#09090e] shadow-lg shadow-[#d4af37]/20">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                مصمم الأزياء والشخصيات بالذكاء الاصطناعي
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#d4af37]/20 text-[#f3d778] border border-[#d4af37]/40 font-mono">
                  Gemini & Groq AI
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                تدوير تلقائي للمفاتيح عند نفاد الحصة، بحث ويب فوري، وتصميم شخصيات كاملة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-2 px-4 border-b border-white/10 bg-[#121320] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('outfit')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === 'outfit'
                ? 'bg-[#d4af37] text-[#09090e] shadow-md shadow-[#d4af37]/20'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Shirt className="w-4 h-4" />
            <span>ابتكار زي جديد</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('character')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === 'character'
                ? 'bg-[#d4af37] text-[#09090e] shadow-md shadow-[#d4af37]/20'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <User className="w-4 h-4" />
            <span>تصميم شخصية كاملة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === 'search'
                ? 'bg-[#d4af37] text-[#09090e] shadow-md shadow-[#d4af37]/20'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>بحث الويب وملء الخانات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('keys')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer mr-auto ${
              activeTab === 'keys'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                : 'text-purple-300 hover:bg-purple-900/20 border border-purple-500/30'
            }`}
          >
            <Key className="w-4 h-4" />
            <span>إدارة المفاتيح والتدوير ({geminiKeys.length + groqKeys.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* TAB 1: OUTFIT GENERATOR */}
          {activeTab === 'outfit' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  اكتب وصف الزي المطلوب، أو اختر من الاقتراحات السريعة:
                </label>
                <div className="flex gap-2 mb-3 flex-wrap">
                  {[
                    'زي سايبورغ تكتيكي أسود بخطوط نيون ذهبية وياقة عالية',
                    'عباءة محارب ظل فضي بوشاح مموج ودرع صدري خفيف',
                    'زي كيمونو ساموراي ملكي قرمزي بأكمام عريضة متطايرة',
                    'بدلة مدرعة لفارس الصقيع مع قفازات جلدية وأحذية طويلة',
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setOutfitPrompt(preset);
                        handleGenerateOutfit(preset);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-[#d4af37]/15 text-[11px] text-slate-300 hover:text-[#f3d778] transition-all cursor-pointer"
                    >
                      {preset.slice(0, 32)}...
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <textarea
                    rows={3}
                    value={outfitPrompt}
                    onChange={(e) => setOutfitPrompt(e.target.value)}
                    placeholder="مثال: زي محارب فضاء مستقبلي بدرع رمادي داكن، وشاح أرجواني متطاير، حزام جلدي متعدد الجيوب، وتجعدات واقعية في الأكمام..."
                    className="w-full rounded-2xl border border-white/15 bg-black/40 p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37] transition-all resize-none"
                  />
                  <button
                    type="button"
                    disabled={isGeneratingOutfit || !outfitPrompt.trim()}
                    onClick={() => handleGenerateOutfit()}
                    className="mt-2.5 w-full py-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#f59e0b] text-[#09090e] font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:brightness-110 active:scale-[0.99] disabled:opacity-40 cursor-pointer"
                  >
                    {isGeneratingOutfit ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>جاري التحليل والتوليد بالذكاء الاصطناعي...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>توليد وتجسيم الزي</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Outfit Result Display */}
              {outfitResult && (
                <div className="rounded-2xl border border-[#d4af37]/40 bg-[#161726] p-4 space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div>
                      <h3 className="text-sm font-black text-[#f3d778]">
                        {outfitResult.outfitName}
                      </h3>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        {outfitResult.description}
                      </p>
                    </div>
                    {lastMeta && (
                      <span className="text-[10px] px-2 py-1 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                        نجح عبر: {lastMeta.successfulProvider} (مفتاح {lastMeta.keyIndex || 1})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2 rounded-xl bg-black/40 border border-white/5 flex items-center gap-2">
                      <div
                        className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                        style={{ backgroundColor: outfitResult.outfitColor }}
                      />
                      <div>
                        <div className="text-[9px] text-slate-400">لون الزي</div>
                        <div className="font-mono text-white text-[10px]">{outfitResult.outfitColor}</div>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-white/5 flex items-center gap-2">
                      <div
                        className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                        style={{ backgroundColor: outfitResult.accentColor }}
                      />
                      <div>
                        <div className="text-[9px] text-slate-400">لون الزخارف</div>
                        <div className="font-mono text-white text-[10px]">{outfitResult.accentColor}</div>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-white/5 flex items-center gap-2">
                      <div
                        className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                        style={{ backgroundColor: outfitResult.pantsColor }}
                      />
                      <div>
                        <div className="text-[9px] text-slate-400">السروال / التنورة</div>
                        <div className="font-bold text-white text-[10px]">{outfitResult.pantsStyle}</div>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-white/5 flex items-center gap-2">
                      <div
                        className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                        style={{ backgroundColor: outfitResult.shoesColor }}
                      />
                      <div>
                        <div className="text-[9px] text-slate-400">الحذاء والأكمام</div>
                        <div className="font-bold text-white text-[10px]">{outfitResult.sleeveStyle}</div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyOutfit(outfitResult)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>تطبيق هذا الزي فوراً على الشخصية ثلاثية الأبعاد</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FULL CHARACTER DESIGNER */}
          {activeTab === 'character' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  اكتب قصة أو فكرة الشخصية الكاملة (الشعر، العيون، الثياب، التعبير، الجسم):
                </label>
                <textarea
                  rows={3}
                  value={characterPrompt}
                  onChange={(e) => setCharacterPrompt(e.target.value)}
                  placeholder="مثال: فتاة أنمي ساحرة من أكاديمية النجوم بشعر فضي طويل منسدل للأكتاف، عيون بنفسجية متوهجة، زي رسمي أنيق مطعم بالذهب مع وشاح أرجواني وقبعة ساحرة..."
                  className="w-full rounded-2xl border border-white/15 bg-black/40 p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37] transition-all resize-none"
                />
                <button
                  type="button"
                  disabled={isDesigningCharacter || !characterPrompt.trim()}
                  onClick={handleDesignFullCharacter}
                  className="mt-2.5 w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-[#d4af37] text-[#09090e] font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 hover:brightness-110 active:scale-[0.99] disabled:opacity-40 cursor-pointer"
                >
                  {isDesigningCharacter ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري تصميم وبرمجة الشخصية بالكامل...</span>
                    </>
                  ) : (
                    <>
                      <User className="w-4 h-4" />
                      <span>ابتكار وتصميم الشخصية كاملة</span>
                    </>
                  )}
                </button>
              </div>

              {characterResult && (
                <div className="rounded-2xl border border-purple-500/40 bg-[#161426] p-4 space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div>
                      <h3 className="text-sm font-black text-purple-300">
                        {characterResult.characterName} - {characterResult.characterTitle}
                      </h3>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        {characterResult.backstory}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2 rounded-xl bg-black/40 border border-white/5">
                      <div className="text-[9px] text-slate-400">لون الشعر والقصة</div>
                      <div className="flex items-center gap-2 mt-1">
                        <div
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: characterResult.hairColor }}
                        />
                        <span className="font-bold text-white text-[10px]">{characterResult.bangsStyle}</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-white/5">
                      <div className="text-[9px] text-slate-400">لون العينين والتعبير</div>
                      <div className="flex items-center gap-2 mt-1">
                        <div
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: characterResult.eyeColor }}
                        />
                        <span className="font-bold text-white text-[10px]">حجم: {characterResult.eyeSize}</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 border border-white/5">
                      <div className="text-[9px] text-slate-400">الزي والألوان</div>
                      <div className="flex items-center gap-2 mt-1">
                        <div
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: characterResult.outfitColor }}
                        />
                        <span className="font-bold text-white text-[10px]">{characterResult.pantsStyle}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyFullCharacter(characterResult)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-500 hover:brightness-110 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>تطبيق وتجسيد الشخصية بالكامل في التطبيق الآن</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: WEB SEARCH & AUTO-FILLER */}
          {activeTab === 'search' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  ابحث في الويب عن أزياء أنمي وصيحات معينة لتنزيلها أو تطبيقها تلقائياً:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchOutfits()}
                    placeholder="مثال: أزياء نينجا خرافية، cyberpunk warrior، فستان أميرة الظلام..."
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]"
                  />
                  <button
                    type="button"
                    disabled={isSearching || !searchQuery.trim()}
                    onClick={() => handleSearchOutfits()}
                    className="px-4 py-2.5 rounded-xl bg-[#d4af37] text-[#09090e] font-bold text-xs flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {isSearching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    <span>بحث</span>
                  </button>
                </div>
              </div>

              {searchResults && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300">
                    {searchResults.summary}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {searchResults.results.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-white/10 bg-[#141522] p-3.5 space-y-2.5 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-black text-[#f3d778]">{item.title}</h4>
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-mono">
                              {item.styleCategory}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
                            {item.description}
                          </p>

                          <div className="flex items-center gap-1.5 mt-2">
                            {item.colorPalette.map((col, idx) => (
                              <div
                                key={idx}
                                className="w-4 h-4 rounded-full border border-white/20"
                                style={{ backgroundColor: col }}
                                title={col}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() => {
                              handleApplyOutfit({
                                outfitName: item.title,
                                outfitId: item.suggestedOutfit.outfitId,
                                outfitColor: item.suggestedOutfit.outfitColor,
                                accentColor: item.suggestedOutfit.accentColor,
                                pantsColor: item.suggestedOutfit.pantsColor,
                                pantsStyle: item.suggestedOutfit.pantsStyle,
                                sleeveStyle: item.suggestedOutfit.sleeveStyle,
                                shoesStyle: item.suggestedOutfit.shoesStyle,
                                shoesColor: item.suggestedOutfit.shoesColor,
                                showHarness: item.suggestedOutfit.showHarness,
                                description: item.description,
                              });
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>ملء الخانات وتطبيق</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadPreset(item)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
                            title="تنزيل مواصفات الزي كملف"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: API KEY & FAILOVER ROTATION MANAGER */}
          {activeTab === 'keys' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-500/30 space-y-1">
                <div className="flex items-center gap-2 text-purple-300 font-bold text-xs">
                  <ShieldCheck className="w-4 h-4" />
                  <span>نظام التدوير الذاتي والانتقال عند انتهاء المفاتيح:</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  يمكنك إضافة أكثر من مفتاح API لـ <strong>Gemini</strong> و <strong>Groq</strong>.
                  في حال واجه أي مفتاح انتهاءً للحصة (Rate Limit 429) أو توقف، سينتقل التطبيق فوراً وتلقائياً
                  للمفتاح التالي أو للنموذج البديل دون مقاطعة استخدامك.
                </p>
              </div>

              {/* Priority Toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 border border-white/10 text-xs">
                <span className="font-bold text-slate-300">أولوية البدء بالنماذج:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProviderPriority('gemini')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      providerPriority === 'gemini'
                        ? 'bg-[#d4af37] text-black shadow'
                        : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    Gemini أولاً
                  </button>
                  <button
                    type="button"
                    onClick={() => setProviderPriority('groq')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      providerPriority === 'groq'
                        ? 'bg-purple-600 text-white shadow'
                        : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    Groq أولاً
                  </button>
                </div>
              </div>

              {/* Gemini Keys Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#f3d778]">
                    مفاتيح Google Gemini ({geminiKeys.length}):
                  </span>
                  <span className="text-[10px] text-slate-400">
                    (يوجد مفتاح خادم احتياطي مدمج تلقائياً)
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newGeminiKey}
                    onChange={(e) => setNewGeminiKey(e.target.value)}
                    placeholder="أدخل مفتاح Gemini API جديد (AIzaSy...)"
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 p-2 text-xs text-white placeholder-slate-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={!newGeminiKey.trim()}
                    onClick={handleAddGeminiKey}
                    className="px-3 py-2 rounded-xl bg-[#d4af37] text-black font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة</span>
                  </button>
                </div>

                {geminiKeys.map((key, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#d4af37]/20 text-[#f3d778] text-[10px] flex items-center justify-center font-bold">
                        {i + 1}
                      </span>
                      <span className="font-mono text-slate-300">
                        {key.slice(0, 8)}••••••••{key.slice(-4)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGeminiKeys((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Groq Keys Section */}
              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-300">
                    مفاتيح Groq API ({groqKeys.length}):
                  </span>
                  <span className="text-[10px] text-slate-400">
                    (يدعم Llama 3.3 70B فائق السرعة)
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newGroqKey}
                    onChange={(e) => setNewGroqKey(e.target.value)}
                    placeholder="أدخل مفتاح Groq API جديد (gsk_...)"
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 p-2 text-xs text-white placeholder-slate-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={!newGroqKey.trim()}
                    onClick={handleAddGroqKey}
                    className="px-3 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة</span>
                  </button>
                </div>

                {groqKeys.map((key, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] flex items-center justify-center font-bold">
                        {i + 1}
                      </span>
                      <span className="font-mono text-slate-300">
                        {key.slice(0, 8)}••••••••{key.slice(-4)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGroqKeys((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Failover / Rotation Logs */}
              {rotationLogs.length > 0 && (
                <div className="space-y-1.5 pt-3 border-t border-white/10">
                  <span className="text-[11px] font-bold text-slate-400">
                    سجل الانتقال والتدوير التلقائي الأخير:
                  </span>
                  <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 text-[10px] font-mono space-y-1 max-h-36 overflow-y-auto">
                    {rotationLogs.map((log, idx) => (
                      <div
                        key={idx}
                        className={
                          log.status === 'success'
                            ? 'text-emerald-400'
                            : log.status === 'rotated'
                              ? 'text-[#f3d778]'
                              : log.status === 'failed'
                                ? 'text-red-400'
                                : 'text-slate-400'
                        }
                      >
                        [{log.timestamp}] {log.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
