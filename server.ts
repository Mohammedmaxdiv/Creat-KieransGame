import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '12mb' }));

interface KeyRotationRequest {
  prompt?: string;
  query?: string;
  geminiKeys?: string[];
  groqKeys?: string[];
  providerPriority?: 'gemini' | 'groq';
}

interface GenerationLog {
  timestamp: string;
  provider: 'gemini' | 'groq' | 'server_gemini';
  keyIndex: number;
  status: 'attempt' | 'success' | 'failed' | 'rotated';
  message: string;
}

// Helper to call Groq OpenAI-compatible API
async function callGroqChat(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.6,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API Error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('Groq returned an empty response');
  }
  return text;
}

// Safely parse JSON from LLM output that may include markdown code fences or prose
function safeParseAiJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('تعذر قراءة بيانات الذكاء الاصطناعي بصيغة JSON صالحة، يرجى المحاولة مجدداً.');
  }
}

// Multi-Key & Multi-Provider Rotation Engine
async function executeWithFailover(
  reqBody: KeyRotationRequest,
  systemInstruction: string,
  userPrompt: string,
  responseSchema?: Record<string, unknown>,
): Promise<{ text: string; successfulProvider: string; keyIndex: number; logs: GenerationLog[] }> {
  const logs: GenerationLog[] = [];
  const geminiKeys = (reqBody.geminiKeys || []).map((k) => k.trim()).filter(Boolean);
  const groqKeys = (reqBody.groqKeys || []).map((k) => k.trim()).filter(Boolean);
  const priority = reqBody.providerPriority || 'gemini';

  // Include server default Gemini key if available as ultimate fallback
  const serverGeminiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();

  type Candidate = { provider: 'gemini' | 'groq' | 'server_gemini'; key: string; index: number };
  const candidates: Candidate[] = [];

  if (priority === 'gemini') {
    geminiKeys.forEach((key, i) => candidates.push({ provider: 'gemini', key, index: i + 1 }));
    groqKeys.forEach((key, i) => candidates.push({ provider: 'groq', key, index: i + 1 }));
  } else {
    groqKeys.forEach((key, i) => candidates.push({ provider: 'groq', key, index: i + 1 }));
    geminiKeys.forEach((key, i) => candidates.push({ provider: 'gemini', key, index: i + 1 }));
  }

  if (serverGeminiKey && !candidates.some((c) => c.key === serverGeminiKey)) {
    candidates.push({ provider: 'server_gemini', key: serverGeminiKey, index: 0 });
  }

  if (candidates.length === 0) {
    throw new Error(
      'لم يتم العثور على أي مفتاح API نشط. يرجى إضافة مفتاح Gemini أو Groq في لوحة الذكاء الاصطناعي.',
    );
  }

  for (let i = 0; i < candidates.length; i++) {
    const { provider, key, index } = candidates[i];
    const logPrefix =
      provider === 'server_gemini'
        ? 'مفتاح النظام الافتراضي (Gemini)'
        : `${provider === 'gemini' ? 'Gemini' : 'Groq'} (المفتاح ${index})`;

    logs.push({
      timestamp: new Date().toLocaleTimeString('ar-EG'),
      provider,
      keyIndex: index,
      status: 'attempt',
      message: `محاولة التوليد باستخدام ${logPrefix}...`,
    });

    try {
      let outputText = '';
      if (provider === 'gemini' || provider === 'server_gemini') {
        const ai = new GoogleGenAI({
          apiKey: key,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            ...(responseSchema ? { responseSchema } : {}),
          },
        });

        outputText = response.text || '';
      } else {
        // Groq API
        outputText = await callGroqChat(key, systemInstruction, userPrompt);
      }

      if (outputText.trim()) {
        logs.push({
          timestamp: new Date().toLocaleTimeString('ar-EG'),
          provider,
          keyIndex: index,
          status: 'success',
          message: `تم التوليد بنجاح بواسطة ${logPrefix}!`,
        });
        return { text: outputText, successfulProvider: provider, keyIndex: index, logs };
      }
      throw new Error('الاستجابة كانت فارغة.');
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isQuotaOrLimit = /429|quota|rate|limit|exhausted|401|403|unauthorized/i.test(errMsg);

      logs.push({
        timestamp: new Date().toLocaleTimeString('ar-EG'),
        provider,
        keyIndex: index,
        status: 'failed',
        message: `تعذر التوليد عبر ${logPrefix}: ${errMsg}`,
      });

      if (i < candidates.length - 1) {
        logs.push({
          timestamp: new Date().toLocaleTimeString('ar-EG'),
          provider,
          keyIndex: index,
          status: 'rotated',
          message: isQuotaOrLimit
            ? `نفدت حصة ${logPrefix} أو حدث تجاوز للطلب. جاري التبديل التلقائي للمفتاح التالي...`
            : `حدث خطأ. جاري الانتقال للنموذج/المفتاح البديل تلقائياً...`,
        });
      }
    }
  }

  throw new Error(
    `فشلت جميع المحاولات عبر المفاتيح المتوفرة (${candidates.length} مفاتيح). يرجى التحقق من صحة المفاتيح وحصص الاستخدام.`,
  );
}

// 1. AI Outfit Generator Endpoint
app.post('/api/ai/generate-outfit', async (req: Request, res: Response) => {
  try {
    const { prompt = '' } = req.body as KeyRotationRequest;
    if (!prompt.trim()) {
      res.status(400).json({ error: 'يرجى كتابة وصف للزي المطلوب' });
      return;
    }

    const systemInstruction = `You are an elite master anime & manhwa costume designer for the 3D game KARINS.
Given the user's outfit description, generate an optimal structured JSON outfit specification.
Output MUST be strict JSON matching this format:
{
  "outfitName": "اسم الزي الرسمي باللغة العربية",
  "outfitId": number (0: Formal Open-Collar Shirt, 1: Martial Robe/Overcoat, 2: Tactical Leather Jacket, 3: Traditional Flowing Kimono/Hanfu Wrap, 4: Royal School/Officer Blazer),
  "outfitColor": hex string (e.g. "#1e1b4b"),
  "accentColor": hex string (e.g. "#f59e0b"),
  "pantsColor": hex string (e.g. "#0f172a"),
  "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
  "sleeveStyle": "full" | "short" | "rolled",
  "shoesStyle": "tall" | "low",
  "shoesColor": hex string (e.g. "#18181b"),
  "showHarness": boolean,
  "fabricWrinklesIntensity": number (0.0 to 1.0),
  "description": "وصف فني للزي باللغة العربية ومميزات الحركة والأقمشة والتجعدات"
}`;

    const userPrompt = `صمم زياً أنمي ثلاثي الأبعاد وفق هذا الطلب: "${prompt}".`;

    const { text, successfulProvider, keyIndex, logs } = await executeWithFailover(
      req.body,
      systemInstruction,
      userPrompt,
    );

    const parsed = safeParseAiJson(text);
    res.json({
      success: true,
      outfit: parsed,
      meta: { successfulProvider, keyIndex, logs },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: msg });
  }
});

// 2. Full Character Designer Endpoint
app.post('/api/ai/design-character', async (req: Request, res: Response) => {
  try {
    const { prompt = '' } = req.body as KeyRotationRequest;
    if (!prompt.trim()) {
      res.status(400).json({ error: 'يرجى كتابة وصف للشخصية المطلوبة' });
      return;
    }

    const systemInstruction = `You are a legendary Anime & Manhwa 3D Character Concept Artist for KARINS Studio.
Design a complete, high-cohesion anime 3D character matching the user's vision.
Output MUST be strict JSON with exact property names:
{
  "characterName": "اسم الشخصية الفخم",
  "characterTitle": "لقب الشخصية (مثال: محارب الظلال النجمية)",
  "backstory": "قصة قصيرة من جملتين عن أصل الشخصية وقدراتها",
  "gender": "male" | "female",
  "hairStyle": 0 | 1 | 2 | 3 | 4 | 5,
  "bangsStyle": "straight" | "swept" | "curtain" | "feathered" | "swept_back" | "none",
  "hairColor": hex string (e.g. "#e2e8f0"),
  "hairLength": number (0.5 to 1.5),
  "hairVolume": number (0.8 to 1.6),
  "hairSheen": number (0.2 to 1.0),
  "showAhoge": boolean,
  "eyeColor": hex string (e.g. "#dc2626"),
  "eyeSize": number (0.8 to 1.3),
  "skinColor": hex string (e.g. "#fce8d5"),
  "outfitId": 0 | 1 | 2 | 3 | 4,
  "outfitColor": hex string,
  "accentColor": hex string,
  "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
  "pantsColor": hex string,
  "sleeveStyle": "full" | "short" | "rolled",
  "shoesStyle": "tall" | "low",
  "shoesColor": hex string,
  "showHarness": boolean,
  "accessories": {
    "glasses": boolean,
    "hat": boolean,
    "headphones": boolean,
    "scarf": boolean
  },
  "proportions": {
    "weight": number (0.1 to 0.9),
    "shoulderWidth": number (0.8 to 1.3),
    "chestScale": number (0.8 to 1.3),
    "waistWidth": number (0.8 to 1.2),
    "hipsWidth": number (0.8 to 1.3),
    "limbThickness": number (0.8 to 1.25)
  }
}`;

    const userPrompt = `صمم شخصية أنمي ثلاثية الأبعاد متكاملة بناءً على هذا الوصف: "${prompt}".`;

    const { text, successfulProvider, keyIndex, logs } = await executeWithFailover(
      req.body,
      systemInstruction,
      userPrompt,
    );

    const parsed = safeParseAiJson(text);
    res.json({
      success: true,
      character: parsed,
      meta: { successfulProvider, keyIndex, logs },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: msg });
  }
});

// 3. AI Web Search & Outfit Inspiration Tool
app.post('/api/ai/search-outfits', async (req: Request, res: Response) => {
  try {
    const { query = '' } = req.body as KeyRotationRequest;
    if (!query.trim()) {
      res.status(400).json({ error: 'يرجى كتابة كلمة البحث' });
      return;
    }

    const systemInstruction = `You are an AI Web Search Agent and Stylist for 3D Anime Outfits and Characters.
Given the search query, formulate 3 to 4 distinct curated outfit inspirations found from global anime trends, games, and manhwa fashion.
Output MUST be strict JSON matching this format:
{
  "query": "نص البحث",
  "summary": "ملخص نتائج البحث عن التصاميم المتوفرة وأحدث الصيحات",
  "results": [
    {
      "id": "search_res_1",
      "title": "عنوان التصميم",
      "styleCategory": "فئة الزي (سايبورغ، نينجا، خيال علمي، مدرسي، إمبراطوري)",
      "colorPalette": ["#hex1", "#hex2", "#hex3"],
      "description": "شرح لتفاصيل الملابس والأقمشة والإكسسوارات وطريقة حركتها",
      "suggestedOutfit": {
        "outfitId": 0 | 1 | 2 | 3 | 4,
        "outfitColor": hex string,
        "accentColor": hex string,
        "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
        "pantsColor": hex string,
        "sleeveStyle": "full" | "short" | "rolled",
        "shoesStyle": "tall" | "low",
        "shoesColor": hex string,
        "showHarness": boolean
      }
    }
  ]
}`;

    const userPrompt = `ابحث في صيحات وتصاميم الأنمي عن: "${query}" واستخرج تصاميم قابلة للتطبيق ثلاثي الأبعاد فوراً.`;

    const { text, successfulProvider, keyIndex, logs } = await executeWithFailover(
      req.body,
      systemInstruction,
      userPrompt,
    );

    const parsed = safeParseAiJson(text);
    res.json({
      success: true,
      data: parsed,
      meta: { successfulProvider, keyIndex, logs },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: msg });
  }
});

// 4. Conversational Full-Page AI Chat & Action Endpoint
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  try {
    const {
      message = '',
      history = [],
    } = req.body as KeyRotationRequest & {
      message?: string;
      history?: Array<{ role: string; content: string }>;
    };

    if (!message.trim()) {
      res.status(400).json({ error: 'يرجى كتابة رسالة للذكاء الاصطناعي' });
      return;
    }

    const systemInstruction = `You are the conversational AI Fashion & 3D Character Assistant inside KARINS Studio (Arabic-first).
Respond strictly as valid JSON matching this schema:
{
  "reply": "رد عربي ودود ومباشر يشرح ما تم تنفيذه أو يقترح فكرة",
  "actionType": "chat" | "apply_outfit" | "apply_character" | "search_results",
  "outfit": {
    "outfitName": "string",
    "outfitId": 0..9,
    "outfitColor": "#hex",
    "accentColor": "#hex",
    "pantsColor": "#hex",
    "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
    "sleeveStyle": "full" | "short" | "rolled",
    "shoesStyle": "tall" | "low",
    "shoesColor": "#hex",
    "showHarness": boolean,
    "description": "string"
  },
  "character": {
    "characterName": "string",
    "characterTitle": "string",
    "backstory": "string",
    "gender": "male" | "female",
    "hairStyle": 0..11,
    "bangsStyle": "parted" | "curtain" | "sideSweep" | "wispy" | "open",
    "hairColor": "#hex",
    "hairLength": 0.6..1.5,
    "hairVolume": 0.8..1.35,
    "hairSheen": 0.3..1.0,
    "showAhoge": boolean,
    "eyeColor": "#hex",
    "eyeSize": 0.3..0.8,
    "skinColor": "#hex (realistic skin hex like #fce4d8 or #f2ccb7, not #ffffff unless ghostly)",
    "outfitId": 0..9,
    "outfitColor": "#hex",
    "accentColor": "#hex",
    "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
    "pantsColor": "#hex",
    "sleeveStyle": "full" | "short" | "rolled",
    "shoesStyle": "tall" | "low",
    "shoesColor": "#hex",
    "showHarness": boolean,
    "accessories": { "glasses": boolean, "hat": boolean, "headphones": boolean, "scarf": boolean },
    "proportions": { "weight": 0.1..0.8, "shoulderWidth": 0.85..1.25, "chestScale": 0.85..1.25, "waistWidth": 0.8..1.2, "hipsWidth": 0.85..1.25, "limbThickness": 0.85..1.2 }
  },
  "searchItems": [
    {
      "id": "string",
      "title": "string",
      "styleCategory": "string",
      "colorPalette": ["#hex1", "#hex2", "#hex3"],
      "description": "string",
      "sourceLabel": "اسم المصدر أو الموقع الإلهامي",
      "suggestedOutfit": {
        "outfitId": 0..9,
        "outfitColor": "#hex",
        "accentColor": "#hex",
        "pantsStyle": "slim" | "relaxed" | "cargo" | "skirt" | "shorts",
        "pantsColor": "#hex",
        "sleeveStyle": "full" | "short" | "rolled",
        "shoesStyle": "tall" | "low",
        "shoesColor": "#hex",
        "showHarness": boolean
      }
    }
  ]
}
Only include "outfit" when actionType === "apply_outfit", "character" when actionType === "apply_character", and "searchItems" when actionType === "search_results".`;

    const historyText = history
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'المستخدم' : 'المساعد'}: ${h.content}`)
      .join('\n');

    const userPrompt = historyText
      ? `سجل المحادثة السابق:\n${historyText}\n\nالطلب الحالي من المستخدم: "${message}"`
      : `الطلب الحالي من المستخدم: "${message}"`;

    const { text, successfulProvider, keyIndex, logs } = await executeWithFailover(
      req.body,
      systemInstruction,
      userPrompt,
    );

    const parsed = safeParseAiJson(text);
    res.json({
      success: true,
      data: parsed,
      meta: { successfulProvider, keyIndex, logs },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: msg });
  }
});

// Setup Vite dev server or serve production build
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[KARINS Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[KARINS Server] Failed to start:', err);
  process.exit(1);
});
