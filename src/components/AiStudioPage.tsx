import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Key,
  User,
  Shirt,
  Plus,
  Trash2,
  RefreshCw,
  Check,
  Download,
  Sliders,
  ShieldCheck,
  Send,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import { FULL_ENABLED_PARTS, useCharacterStore } from '../store/characterStore';
import { notifyDownload } from '../utils/fileDownloader';
import { BangsStyleId, CharacterConfig, PantsStyleId, ShoesStyleId, SleeveStyleId } from '../types/character';

const VALID_PANTS: readonly PantsStyleId[] = ['slim', 'relaxed', 'cargo', 'skirt', 'shorts'];
const VALID_SHOES: readonly ShoesStyleId[] = ['tall', 'low', 'sneakers', 'combat', 'loafers', 'sandals'];

function safeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function mapPantsStyle(p?: string): PantsStyleId {
  return VALID_PANTS.includes(p as PantsStyleId) ? (p as PantsStyleId) : 'slim';
}

function mapShoesStyle(s?: string): ShoesStyleId {
  return VALID_SHOES.includes(s as ShoesStyleId) ? (s as ShoesStyleId) : 'tall';
}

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

function buildOutfitPreviewBadge(
  title: string,
  outfitColor: string,
  accentColor: string,
  pantsColor: string,
): string {
  const safeTitle = title.replace(/[<>&"']/g, '').slice(0, 12);
  const safeOutfit = safeHexColor(outfitColor, '#1b1b26');
  const safeAccent = safeHexColor(accentColor, '#d4af37');
  const safePants = safeHexColor(pantsColor, '#181822');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <rect width="96" height="96" rx="14" fill="#121320"/>
    <path d="M24 20 L38 14 L58 14 L72 20 L78 40 L65 44 L62 32 L62 56 L34 56 L34 32 L31 44 L18 40 Z" fill="${safeOutfit}" stroke="${safeAccent}" stroke-width="2"/>
    <path d="M35 56 L61 56 L64 84 L50 84 L48 68 L46 84 L32 84 Z" fill="${safePants}" stroke="#ffffff22" stroke-width="1"/>
    <text x="48" y="92" font-size="7" fill="#f3d778" text-anchor="middle">${safeTitle}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface GenerationLog {
  timestamp: string;
  provider: 'gemini' | 'groq' | 'server_gemini';
  keyIndex: number;
  status: 'attempt' | 'success' | 'failed' | 'rotated';
  message: string;
}

interface OutfitSpec {
  outfitName?: string;
  outfitId: number;
  outfitColor: string;
  accentColor: string;
  pantsColor: string;
  pantsStyle: 'slim' | 'relaxed' | 'cargo' | 'skirt' | 'shorts';
  sleeveStyle: 'full' | 'short' | 'rolled';
  shoesStyle: 'tall' | 'low';
  shoesColor: string;
  showHarness: boolean;
  description?: string;
}

interface CharacterSpec {
  characterName: string;
  characterTitle: string;
  backstory: string;
  gender: 'male' | 'female';
  hairStyle: number;
  bangsStyle: string;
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
  accessories?: {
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
  sourceLabel?: string;
  suggestedOutfit: OutfitSpec;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actionType?: 'chat' | 'apply_outfit' | 'apply_character' | 'search_results';
  outfit?: OutfitSpec;
  character?: CharacterSpec;
  searchItems?: SearchInspirationItem[];
  providerLabel?: string;
  isError?: boolean;
}

const INITIAL_WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'أهلاً بك في شاشة الذكاء الاصطناعي المتكاملة (Gemini & Groq)! أخبرني بما تريد: تصميم شخصية كاملة من الصفر، ابتكار زي بتفاصيله وألوانه، أو البحث عن أفكار أزياء وتطبيقها مباشرة على المجسم ثلاثي الأبعاد.',
  actionType: 'chat',
};

const QUICK_PROMPTS = [
  'صمم لي شخصية نينجا غامضة كاملة بشعر فضي وعيون حمراء وزي أسود وذهبي',
  'ابتكر زي سايبورغ تكتيكي بياقة عالية وأحزمة جلدية',
  'ابحث عن تصاميم ملابس مانهوا ملكية فاخرة',
  'أضف ملامح وجه وشعر كوري قصير وملابس عصرية للشخصية البيضاء',
];

export const AiStudioPage: React.FC = () => {
  const setConfig = useCharacterStore((s) => s.setConfig);
  const setEnabledParts = useCharacterStore((s) => s.setEnabledParts);
  const setActivePage = useCharacterStore((s) => s.setActivePage);
  const setNotice = useCharacterStore((s) => s.setNotice);
  const setUseExternalOriginalOutfit = useCharacterStore((s) => s.setUseExternalOriginalOutfit);
  const setUseExternalOriginalHair = useCharacterStore((s) => s.setUseExternalOriginalHair);

  const [subView, setSubView] = useState<'chat' | 'keys'>('chat');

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
  const [rotationLogs, setRotationLogs] = useState<GenerationLog[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    localStorage.setItem('karins_ai_gemini_keys', JSON.stringify(geminiKeys));
  }, [geminiKeys]);

  useEffect(() => {
    localStorage.setItem('karins_ai_groq_keys', JSON.stringify(groqKeys));
  }, [groqKeys]);

  useEffect(() => {
    localStorage.setItem('karins_ai_priority', providerPriority);
  }, [providerPriority]);

  useEffect(() => {
    if (messages.length > 1 || isSending) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending]);

  const applyOutfitSpec = (outfit: OutfitSpec, titleOverride?: string) => {
    setUseExternalOriginalOutfit(false);
    setEnabledParts({ outfit: true, pants: true, shoes: true });
    setConfig({
      outfitId: Math.round(clampNum(outfit.outfitId, 0, 0, 9)),
      outfitColor: safeHexColor(outfit.outfitColor, '#1b1b26'),
      outfitAccentColor: safeHexColor(outfit.accentColor, '#d4af37'),
      pantsColor: safeHexColor(outfit.pantsColor, '#181822'),
      pantsStyle: mapPantsStyle(outfit.pantsStyle),
      sleeveStyle: mapSleeveStyle(outfit.sleeveStyle),
      shoesStyle: mapShoesStyle(outfit.shoesStyle),
      shoesColor: safeHexColor(outfit.shoesColor, '#12121a'),
      showHarness: Boolean(outfit.showHarness),
    });
    setNotice(`تم تطبيق زي "${titleOverride || outfit.outfitName || 'الزي المبتكر'}" على الشخصية!`);
    setActivePage('studio');
  };

  const applyCharacterSpec = (char: CharacterSpec) => {
    setUseExternalOriginalOutfit(false);
    setUseExternalOriginalHair(false);
    setEnabledParts({ ...FULL_ENABLED_PARTS });

    const updates: Partial<CharacterConfig> = {
      name: (char.characterName || '').trim() || 'شخصية الذكاء الاصطناعي',
      gender: char.gender === 'female' ? 'female' : 'male',
      hairStyle: Math.round(clampNum(char.hairStyle, 0, 0, 11)),
      bangsStyle: mapBangsStyle(char.bangsStyle),
      hairColor: safeHexColor(char.hairColor, '#181822'),
      hairLength: clampNum(char.hairLength, 1.0, 0.6, 1.6),
      hairVolume: clampNum(char.hairVolume, 1.0, 0.8, 1.35),
      hairSheen: clampNum(char.hairSheen, 0.65, 0.1, 1.0),
      showAhoge: Boolean(char.showAhoge),
      eyeColor: safeHexColor(char.eyeColor, '#dc2626'),
      eyeSize: clampNum(char.eyeSize, 0.42, 0.15, 0.85),
      skinColor: safeHexColor(char.skinColor, '#f2ccb7'),
      outfitId: Math.round(clampNum(char.outfitId, 0, 0, 9)),
      outfitColor: safeHexColor(char.outfitColor, '#1b1b26'),
      outfitAccentColor: safeHexColor(char.accentColor, '#d4af37'),
      pantsStyle: mapPantsStyle(char.pantsStyle),
      pantsColor: safeHexColor(char.pantsColor, '#181822'),
      sleeveStyle: mapSleeveStyle(char.sleeveStyle),
      shoesStyle: mapShoesStyle(char.shoesStyle),
      shoesColor: safeHexColor(char.shoesColor, '#12121a'),
      showHarness: Boolean(char.showHarness),
      accessories: {
        glasses: Boolean(char.accessories?.glasses),
        hat: Boolean(char.accessories?.hat),
        headphones: Boolean(char.accessories?.headphones),
        scarf: Boolean(char.accessories?.scarf),
      },
      enabledParts: { ...FULL_ENABLED_PARTS },
    };

    if (char.proportions) {
      if (char.proportions.weight !== undefined) {
        updates.weight = clampNum(char.proportions.weight, 0.3, 0.05, 0.9);
      }
      if (char.proportions.shoulderWidth !== undefined) {
        updates.shoulderWidth = clampNum(char.proportions.shoulderWidth, 1.0, 0.78, 1.32);
      }
      if (char.proportions.chestScale !== undefined) {
        updates.chestScale = clampNum(char.proportions.chestScale, 1.0, 0.78, 1.35);
      }
      if (char.proportions.waistWidth !== undefined) {
        updates.waistWidth = clampNum(char.proportions.waistWidth, 1.0, 0.72, 1.32);
      }
      if (char.proportions.hipsWidth !== undefined) {
        updates.hipsWidth = clampNum(char.proportions.hipsWidth, 1.0, 0.78, 1.35);
      }
      if (char.proportions.limbThickness !== undefined) {
        updates.limbThickness = clampNum(char.proportions.limbThickness, 1.0, 0.78, 1.28);
      }
    }

    setConfig(updates);
    setNotice(`تم تجسيد "${updates.name}" بالكامل!`);
    setActivePage('studio');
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
    }, 800);

    notifyDownload({
      filename,
      status: 'success',
      message: 'تم حفظ ملف مواصفات الزي بنجاح',
    });
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || isSending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInputText('');
    setIsSending(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          geminiKeys,
          groqKeys,
          providerPriority,
        }),
      });

      const payload = await res.json();
      if (!res.ok || payload.error) {
        throw new Error(payload.error || 'تعذر الاتصال بنموذج الذكاء الاصطناعي');
      }

      const d = payload.data || {};
      const meta = payload.meta || {};
      if (Array.isArray(meta.logs)) {
        setRotationLogs(meta.logs);
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: d.reply || 'تم تجهيز النتيجة بالأسفل.',
        actionType: d.actionType || 'chat',
        outfit: d.outfit,
        character: d.character,
        searchItems: Array.isArray(d.searchItems) ? d.searchItems : undefined,
        providerLabel: meta.successfulProvider
          ? `${meta.successfulProvider === 'groq' ? 'Groq' : 'Gemini'} #${meta.keyIndex || 1}`
          : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: `تعذر إتمام الطلب: ${msg}. يمكنك إضافة مفاتيح Gemini أو Groq من تبويب المفاتيح بالأعلى.`,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div dir="rtl" className="w-full h-full flex flex-col bg-[#0a0b12] text-white overflow-hidden">
      {/* Top Bar of the AI Screen */}
      <div className="shrink-0 px-3 sm:px-5 py-1.5 sm:py-2.5 border-b border-[#d4af37]/25 bg-[#121320] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#d4af37] to-purple-600 flex items-center justify-center text-[#09090e] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-white truncate">
              شاشة الذكاء الاصطناعي (Gemini & Groq)
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              محادثة مباشرة · ابتكار أزياء · بناء شخصية كاملة · تدوير تلقائي للمفاتيح
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubView('chat')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer ${
              subView === 'chat'
                ? 'bg-[#d4af37] text-[#09090e]'
                : 'border border-white/15 bg-[#171828] text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>المحادثة</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('keys')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer ${
              subView === 'keys'
                ? 'bg-purple-600 text-white'
                : 'border border-purple-500/35 bg-purple-950/30 text-purple-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>المفاتيح ({geminiKeys.length + groqKeys.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('studio')}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#181926] px-3 text-xs font-bold text-[#f3d778] hover:border-[#d4af37] cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للتصميم</span>
          </button>
        </div>
      </div>

      {subView === 'chat' ? (
        <>
          {/* Chat Messages Thread */}
          <div className="flex-1 min-h-0 overflow-y-auto karins-scroll p-3 sm:p-5 space-y-4">
            <div className="max-w-3xl mx-auto space-y-4">
              {/* Quick prompt chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="rounded-xl border border-[#d4af37]/30 bg-[#151626] hover:bg-[#d4af37]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#f3d778] text-right cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-[#d4af37] text-[#09090e] font-bold rounded-tr-sm'
                        : msg.isError
                          ? 'bg-red-950/50 border border-red-500/40 text-red-200 rounded-tl-sm'
                          : 'bg-[#151624] border border-white/10 text-slate-100 rounded-tl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.providerLabel && (
                      <div className="text-[10px] font-mono text-emerald-300">
                        {msg.providerLabel}
                      </div>
                    )}

                    {/* Inline Outfit Action Card */}
                    {msg.outfit && (
                      <div className="rounded-xl border border-[#d4af37]/40 bg-[#0d0e18] p-3 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={buildOutfitPreviewBadge(
                              msg.outfit.outfitName || 'زي جديد',
                              msg.outfit.outfitColor,
                              msg.outfit.accentColor,
                              msg.outfit.pantsColor,
                            )}
                            alt={msg.outfit.outfitName || 'زي جديد'}
                            className="w-12 h-12 rounded-lg shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-extrabold text-[#f3d778] flex items-center gap-1.5">
                              <Shirt className="w-3.5 h-3.5" />
                              <span>{msg.outfit.outfitName || 'زي مبتكر'}</span>
                            </div>
                            {msg.outfit.description && (
                              <p className="text-[11px] text-slate-300 mt-0.5">
                                {msg.outfit.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => applyOutfitSpec(msg.outfit!)}
                          className="w-full min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09090e] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>تطبيق هذا الزي على الشخصية الآن</span>
                        </button>
                      </div>
                    )}

                    {/* Inline Full Character Action Card */}
                    {msg.character && (
                      <div className="rounded-xl border border-purple-500/45 bg-[#0e0d1a] p-3 space-y-2.5">
                        <div>
                          <div className="font-black text-purple-300 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5" />
                            <span>
                              {msg.character.characterName} — {msg.character.characterTitle}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1">
                            {msg.character.backstory}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {[
                            msg.character.skinColor,
                            msg.character.hairColor,
                            msg.character.eyeColor,
                            msg.character.outfitColor,
                            msg.character.accentColor,
                          ].map((hex, i) => (
                            <span
                              key={i}
                              className="w-5 h-5 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => applyCharacterSpec(msg.character!)}
                          className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-purple-500 to-[#d4af37] text-[#09090e] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>تجسيد الشخصية بالكامل في الاستوديو</span>
                        </button>
                      </div>
                    )}

                    {/* Inline Search Results Cards */}
                    {msg.searchItems && msg.searchItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {msg.searchItems.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-white/15 bg-[#0d0e18] p-2.5 space-y-2 flex flex-col justify-between"
                          >
                            <div className="flex items-start gap-2">
                              <img
                                src={buildOutfitPreviewBadge(
                                  item.title,
                                  item.suggestedOutfit.outfitColor,
                                  item.suggestedOutfit.accentColor,
                                  item.suggestedOutfit.pantsColor,
                                )}
                                alt={item.title}
                                className="w-12 h-12 rounded-lg shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-[#f3d778] truncate">
                                  {item.title}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {item.styleCategory}
                                </div>
                                <p className="text-[10px] text-slate-300 mt-0.5 line-clamp-2">
                                  {item.description}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                              <button
                                type="button"
                                onClick={() => applyOutfitSpec(item.suggestedOutfit, item.title)}
                                className="flex-1 min-h-[34px] rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Sliders className="w-3 h-3" />
                                <span>تطبيق فوري</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPreset(item)}
                                title="تنزيل المواصفات"
                                className="min-h-[34px] min-w-[34px] rounded-lg border border-white/15 bg-white/5 text-slate-200 flex items-center justify-center cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-[#f3d778] px-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>جاري التفكير والتوليد بالذكاء الاصطناعي...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Sticky Bottom Chat Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="shrink-0 p-3 border-t border-white/10 bg-[#121320]"
          >
            <div className="max-w-3xl mx-auto flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="اكتب طلبك هنا (مثلاً: صمم لي شخصية محارب بشعر أبيض وعباءة سوداء)..."
                className="flex-1 min-h-[44px] rounded-xl border border-white/15 bg-[#0a0b12] px-3.5 text-xs text-white placeholder-slate-500 focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSending || !inputText.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#f3d778] to-[#d4af37] text-[#09090e] font-black text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>إرسال</span>
              </button>
            </div>
          </form>
        </>
      ) : (
        /* Multi-Key Manager & Failover Logs */
        <div className="flex-1 min-h-0 overflow-y-auto karins-scroll p-4 sm:p-6">
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-500/30 space-y-1">
              <div className="flex items-center gap-2 text-purple-300 font-bold text-xs">
                <ShieldCheck className="w-4 h-4" />
                <span>نظام التدوير التلقائي للمفاتيح بين Gemini و Groq</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                أضف أكثر من مفتاح لـ Gemini أو Groq؛ عند انتهاء حصة مفتاح أو توقف نموذج ينتقل تلقائياً
                للمفتاح أو المزود التالي.
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#141522] border border-white/10 text-xs">
              <span className="font-bold text-slate-300">المزود الأساسي أولاً:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProviderPriority('gemini')}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${
                    providerPriority === 'gemini' ? 'bg-[#d4af37] text-black' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  Gemini أولاً
                </button>
                <button
                  type="button"
                  onClick={() => setProviderPriority('groq')}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${
                    providerPriority === 'groq' ? 'bg-purple-600 text-white' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  Groq أولاً
                </button>
              </div>
            </div>

            {/* Gemini Keys */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#141522] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#f3d778]">
                  مفاتيح Google Gemini ({geminiKeys.length})
                </span>
                <span className="text-[10px] text-slate-400">مع دعم مفتاح الخادم الاحتياطي</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  dir="ltr"
                  value={newGeminiKey}
                  onChange={(e) => setNewGeminiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="flex-1 rounded-xl border border-white/15 bg-black/40 p-2 text-xs text-white font-mono"
                />
                <button
                  type="button"
                  disabled={!newGeminiKey.trim()}
                  onClick={() => {
                    setGeminiKeys((p) => [...p, newGeminiKey.trim()]);
                    setNewGeminiKey('');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#d4af37] text-black font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
              {geminiKeys.map((key, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-black/30 border border-white/10 text-xs">
                  <span dir="ltr" className="font-mono text-slate-300">
                    #{i + 1} · {key.slice(0, 8)}••••{key.slice(-4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGeminiKeys((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-red-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Groq Keys */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#141522] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-300">
                  مفاتيح Groq ({groqKeys.length})
                </span>
                <span className="text-[10px] text-slate-400">Llama 3.3 70B</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  dir="ltr"
                  value={newGroqKey}
                  onChange={(e) => setNewGroqKey(e.target.value)}
                  placeholder="gsk_..."
                  className="flex-1 rounded-xl border border-white/15 bg-black/40 p-2 text-xs text-white font-mono"
                />
                <button
                  type="button"
                  disabled={!newGroqKey.trim()}
                  onClick={() => {
                    setGroqKeys((p) => [...p, newGroqKey.trim()]);
                    setNewGroqKey('');
                  }}
                  className="px-3 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
              {groqKeys.map((key, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-black/30 border border-white/10 text-xs">
                  <span dir="ltr" className="font-mono text-slate-300">
                    #{i + 1} · {key.slice(0, 8)}••••{key.slice(-4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroqKeys((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-red-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {rotationLogs.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-400">آخر سجل للتدوير:</span>
                <div className="p-3 rounded-xl bg-black/60 border border-white/10 text-[10px] font-mono space-y-1 max-h-40 overflow-y-auto">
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
        </div>
      )}
    </div>
  );
};
