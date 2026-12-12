import { create } from 'zustand';
import {
  ACCENT_COLORS,
  BANGS_STYLES,
  BODY_PRESETS,
  BROW_EXPRESSIONS,
  DEFAULT_JOINTS,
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
  POSE_PRESETS,
  POSES,
  SHOES_STYLES,
  SKIN_COLORS,
} from '../data/catalogs';
import {
  AppPageId,
  BodyPresetId,
  CameraPresetId,
  CharacterConfig,
  EditorTabId,
  ExternalColorOverrides,
  JointPoseConfig,
  PlayKeyAction,
  PlayKeyBindings,
  PoseId,
  SavedCharacter,
  TestMotionId,
} from '../types/character';
import { playInput, resetPlayInputState } from '../utils/playInput';

const STORAGE_KEY = 'karins_saved_characters_v1';
const DRAFT_STORAGE_KEY = 'karins_active_draft_v2';
const ALL_DESIGNED_KEY = 'karins_all_designed_v2';
const ACTIVE_ONLINE_MODEL_KEY = 'karins_active_online_model_v1';
const PLAY_KEYS_STORAGE_KEY = 'karins_play_keys_v1';

export const DEFAULT_PLAY_KEY_BINDINGS: PlayKeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
};

export const DEFAULT_EXTERNAL_COLOR_OVERRIDES: ExternalColorOverrides = {
  skin: false,
  eyes: false,
  hair: false,
  outfit: false,
  pants: false,
  shoes: false,
  accent: false,
};

function readPlayKeyBindings(): PlayKeyBindings {
  try {
    const raw = localStorage.getItem(PLAY_KEYS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PLAY_KEY_BINDINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PLAY_KEY_BINDINGS, ...parsed };
  } catch {
    return { ...DEFAULT_PLAY_KEY_BINDINGS };
  }
}

function writePlayKeyBindings(bindings: PlayKeyBindings) {
  try {
    localStorage.setItem(PLAY_KEYS_STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // ignore
  }
}

function readActiveOnlineModelId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ONLINE_MODEL_KEY) || null;
  } catch {
    return null;
  }
}

function writeActiveOnlineModelId(id: string | null) {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_ONLINE_MODEL_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_ONLINE_MODEL_KEY);
    }
  } catch {
    // ignore
  }
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  name: 'شخصية كارينز',
  baseModelId: 'shinobi',
  gender: 'male',
  bodyPreset: 'normal',
  height: 1.0,
  weight: 0.22,
  shoulderWidth: 1.0,
  chestScale: 1.0,
  waistWidth: 1.0,
  hipsWidth: 1.0,
  limbThickness: 1.0,
  handSize: 1.0,
  footSize: 1.0,
  neckLength: 1.0,
  neckThickness: 1.0,

  headSize: 1.0,
  headWidth: 1.0,
  headHeight: 1.0,
  jawWidth: 1.0,
  noseSize: 1.0,
  mouthWidth: 1.0,
  earSize: 1.0,

  eyeSize: 0.36,
  leftEyeSize: 1.0,
  rightEyeSize: 1.0,
  eyeSpacing: 0.0,
  eyeHeight: 0.0,

  skinColor: '#fce4d8',
  eyeColor: '#dc2626',

  hairStyle: 0,
  bangsStyle: 'parted',
  hairColor: '#181822',
  hairLength: 1.0,
  bangsLength: 1.0,
  hairVolume: 1.0,
  hairSheen: 0.65,
  hairMessiness: 0.25,
  showAhoge: true,
  showFlyaways: true,

  faceShape: 'classic',
  eyeExpression: 'neutral',
  eyeExpressionIntensity: 0.8,
  mouthExpression: 'smile',
  mouthExpressionIntensity: 0.35,
  browExpression: 'angry',
  browExpressionIntensity: 0.3,

  outfitId: 0,
  outfitColor: '#f4f6fa',
  outfitAccentColor: '#d4af37',
  pantsStyle: 'slim',
  pantsColor: '#181822',
  shoesStyle: 'tall',
  shoesColor: '#12121a',
  sleeveStyle: 'auto',
  showHarness: true,

  accessories: {
    glasses: false,
    hat: false,
    headphones: false,
    scarf: false,
  },

  pose: 'confident',
  joints: { ...POSE_PRESETS.confident },
};

export function sanitizeCharacterConfig(
  raw: Partial<CharacterConfig> & {
    accessories?: Record<string, boolean>;
    pose?: string;
    joints?: Partial<JointPoseConfig>;
  },
): CharacterConfig {
  const validPoses: PoseId[] = ['idle', 'confident', 'victory', 'wave', 'heroic', 'custom'];
  const pose = validPoses.includes(raw.pose as PoseId) ? (raw.pose as PoseId) : 'idle';
  const presetJoints = pose !== 'custom' ? POSE_PRESETS[pose] : DEFAULT_JOINTS;

  return {
    ...DEFAULT_CHARACTER_CONFIG,
    ...raw,
    hairStyle: typeof raw.hairStyle === 'number' && raw.hairStyle >= 0 && raw.hairStyle <= 11 ? raw.hairStyle : 0,
    bangsLength: typeof raw.bangsLength === 'number' ? raw.bangsLength : 1.0,
    hairVolume: typeof raw.hairVolume === 'number' ? raw.hairVolume : 1.0,
    hairSheen: typeof raw.hairSheen === 'number' ? raw.hairSheen : 0.65,
    hairMessiness: typeof raw.hairMessiness === 'number' ? raw.hairMessiness : 0.25,
    showAhoge: raw.showAhoge !== undefined ? Boolean(raw.showAhoge) : true,
    showFlyaways: raw.showFlyaways !== undefined ? Boolean(raw.showFlyaways) : true,
    pose,
    joints: {
      ...presetJoints,
      ...(raw.joints || {}),
    },
    accessories: {
      glasses: Boolean(raw.accessories?.glasses),
      hat: Boolean(raw.accessories?.hat),
      headphones: Boolean(raw.accessories?.headphones),
      scarf: Boolean(raw.accessories?.scarf),
    },
  };
}

function readActiveDraft(): CharacterConfig {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return sanitizeCharacterConfig(parsed);
    }
  } catch {
    // fallback
  }
  return { ...DEFAULT_CHARACTER_CONFIG, joints: { ...POSE_PRESETS.confident } };
}

function writeActiveDraft(cfg: CharacterConfig) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // quota
  }
}

function readSavedCharacters(): SavedCharacter[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      config: sanitizeCharacterConfig(item.config || {}),
    }));
  } catch {
    return [];
  }
}

function writeSavedCharacters(items: SavedCharacter[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function readAllDesignedCharacters(): SavedCharacter[] {
  try {
    const raw = localStorage.getItem(ALL_DESIGNED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item) => ({
          ...item,
          config: sanitizeCharacterConfig(item.config || {}),
        }));
      }
    }
    // Seed with existing saved characters if available
    const saved = readSavedCharacters();
    if (saved.length > 0) return saved;
  } catch {
    // ignore
  }
  return [];
}

export function writeAllDesignedCharacters(items: SavedCharacter[]) {
  try {
    localStorage.setItem(ALL_DESIGNED_KEY, JSON.stringify(items.slice(0, 48)));
  } catch {
    // ignore
  }
}

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

interface CharacterStoreState {
  config: CharacterConfig;
  savedCharacters: SavedCharacter[];
  allDesignedCharacters: SavedCharacter[];
  activeTab: EditorTabId;
  cameraPreset: CameraPresetId;
  autoRotate: boolean;
  showLeva: boolean;
  customModelUrl: string | null;
  customModelName: string | null;
  activeOnlineModelId: string | null;
  useExternalOriginalHair: boolean;
  useExternalOriginalOutfit: boolean;
  externalColorOverrides: ExternalColorOverrides;
  lastNotice: string | null;
  activePage: AppPageId;
  isTestingMotion: boolean;
  testMotion: TestMotionId;
  playSprintMode: boolean;
  playKeyBindings: PlayKeyBindings;

  setActivePage: (page: AppPageId) => void;
  setIsTestingMotion: (val: boolean) => void;
  setTestMotion: (motion: TestMotionId) => void;
  setPlaySprintMode: (val: boolean) => void;
  setPlayKeyBinding: (action: PlayKeyAction, code: string) => void;
  resetPlayKeyBindings: () => void;

  setConfig: (partial: Partial<CharacterConfig>) => void;
  setJoint: <K extends keyof JointPoseConfig>(key: K, value: number) => void;
  applyPosePreset: (poseId: PoseId) => void;
  resetJoints: () => void;
  resetPartScales: () => void;
  setAccessories: (partial: Partial<CharacterConfig['accessories']>) => void;
  applyBodyPreset: (presetId: BodyPresetId) => void;
  setActiveTab: (tab: EditorTabId) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  setAutoRotate: (value: boolean) => void;
  setShowLeva: (value: boolean) => void;
  setCustomModel: (url: string | null, name: string | null) => void;
  setActiveOnlineModel: (id: string | null) => void;
  setUseExternalOriginalHair: (val: boolean) => void;
  setUseExternalOriginalOutfit: (val: boolean) => void;
  resetExternalColorOverride: (keys: (keyof ExternalColorOverrides)[]) => void;
  resetExternalToDefault: () => void;
  loadImportedDna: (dna: Partial<CharacterConfig>) => void;
  setNotice: (msg: string | null) => void;

  randomizeCharacter: () => void;
  resetCharacter: () => void;
  saveCharacter: (name: string, thumbnail: string) => SavedCharacter;
  loadSavedCharacter: (id: string) => void;
  deleteSavedCharacter: (id: string) => void;
  loadDesignedCharacter: (id: string) => void;
  deleteDesignedCharacter: (id: string) => void;
  duplicateDesignedCharacter: (id: string) => void;
}

let autoDraftTimer: ReturnType<typeof setTimeout> | null = null;
function queueAutoDraftSave(cfg: CharacterConfig, set: any, get: any) {
  writeActiveDraft(cfg);
  if (autoDraftTimer) clearTimeout(autoDraftTimer);
  autoDraftTimer = setTimeout(() => {
    const list: SavedCharacter[] = get().allDesignedCharacters || [];
    const draftName = cfg.name?.trim() || 'شخصية KARINS';
    const existingIdx = list.findIndex((c) => c.isAutoDraft && c.name === draftName);
    let nextList: SavedCharacter[];
    if (existingIdx >= 0) {
      nextList = [...list];
      nextList[existingIdx] = {
        ...nextList[existingIdx],
        config: { ...cfg },
        createdAt: new Date().toISOString(),
      };
    } else {
      const draftEntry: SavedCharacter = {
        id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: draftName,
        createdAt: new Date().toISOString(),
        config: { ...cfg },
        isAutoDraft: true,
      };
      nextList = [draftEntry, ...list].slice(0, 48);
    }
    writeAllDesignedCharacters(nextList);
    set({ allDesignedCharacters: nextList });
  }, 350);
}

export const useCharacterStore = create<CharacterStoreState>((set, get) => ({
  config: readActiveDraft(),
  savedCharacters: readSavedCharacters(),
  allDesignedCharacters: readAllDesignedCharacters(),
  activeTab: 'body',
  cameraPreset: 'full',
  autoRotate: false,
  showLeva: false,
  customModelUrl: null,
  customModelName: null,
  activeOnlineModelId: readActiveOnlineModelId(),
  useExternalOriginalHair: true,
  useExternalOriginalOutfit: true,
  externalColorOverrides: { ...DEFAULT_EXTERNAL_COLOR_OVERRIDES },
  lastNotice: null,
  activePage: 'studio',
  isTestingMotion: false,
  testMotion: 'idle',
  playSprintMode: false,
  playKeyBindings: readPlayKeyBindings(),

  setActivePage: (activePage) => {
    resetPlayInputState();
    set({
      activePage,
      playSprintMode: false,
      isTestingMotion: activePage === 'play',
      testMotion: 'idle',
    });
  },
  setIsTestingMotion: (isTestingMotion) =>
    set({
      isTestingMotion,
      activePage: isTestingMotion ? 'play' : 'studio',
    }),
  setTestMotion: (testMotion) => set({ testMotion, isTestingMotion: true }),
  setPlaySprintMode: (playSprintMode) => {
    playInput.sprintEnabled = playSprintMode;
    set({ playSprintMode });
  },
  setPlayKeyBinding: (action, code) =>
    set((state) => {
      const next = { ...state.playKeyBindings, [action]: code };
      writePlayKeyBindings(next);
      return { playKeyBindings: next };
    }),
  resetPlayKeyBindings: () => {
    const next = { ...DEFAULT_PLAY_KEY_BINDINGS };
    writePlayKeyBindings(next);
    set({ playKeyBindings: next });
  },

  setConfig: (partial) => {
    set((state) => {
      const nextConfig = { ...state.config, ...partial };
      queueAutoDraftSave(nextConfig, set, get);
      if (partial.baseModelId !== undefined && state.activeOnlineModelId !== null) {
        writeActiveOnlineModelId(null);
        return { config: nextConfig, activeOnlineModelId: null };
      }

      const isExt = Boolean(state.activeOnlineModelId || state.customModelUrl);
      if (!isExt) {
        return { config: nextConfig };
      }

      const nextOverrides = { ...state.externalColorOverrides };
      if (partial.skinColor !== undefined) nextOverrides.skin = true;
      if (partial.eyeColor !== undefined) nextOverrides.eyes = true;
      if (partial.hairColor !== undefined) nextOverrides.hair = true;
      if (partial.outfitColor !== undefined) nextOverrides.outfit = true;
      if (partial.pantsColor !== undefined) nextOverrides.pants = true;
      if (partial.shoesColor !== undefined) nextOverrides.shoes = true;
      if (partial.outfitAccentColor !== undefined) nextOverrides.accent = true;

      const nextOriginalOutfit =
        partial.outfitId !== undefined ||
        partial.pantsStyle !== undefined ||
        partial.shoesStyle !== undefined ||
        partial.sleeveStyle !== undefined ||
        partial.showHarness !== undefined
          ? false
          : state.useExternalOriginalOutfit;

      return {
        config: nextConfig,
        externalColorOverrides: nextOverrides,
        useExternalOriginalOutfit: nextOriginalOutfit,
      };
    });
  },

  setJoint: (key, value) => {
    set((state) => {
      const nextConfig = {
        ...state.config,
        pose: 'custom' as const,
        joints: {
          ...state.config.joints,
          [key]: value,
        },
      };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  applyPosePreset: (poseId) => {
    set((state) => {
      const nextConfig: CharacterConfig =
        poseId === 'custom'
          ? { ...state.config, pose: 'custom' }
          : {
              ...state.config,
              pose: poseId,
              joints: { ...POSE_PRESETS[poseId] },
            };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  resetJoints: () => {
    set((state) => {
      const nextConfig: CharacterConfig = {
        ...state.config,
        pose: 'idle',
        joints: { ...DEFAULT_JOINTS },
      };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  resetPartScales: () => {
    set((state) => {
      const nextConfig: CharacterConfig = {
        ...state.config,
        height: 1.0,
        weight: 0.22,
        shoulderWidth: 1.0,
        chestScale: 1.0,
        waistWidth: 1.0,
        hipsWidth: 1.0,
        limbThickness: 1.0,
        handSize: 1.0,
        footSize: 1.0,
        neckLength: 1.0,
        neckThickness: 1.0,
        headSize: 1.0,
        headWidth: 1.0,
        headHeight: 1.0,
        jawWidth: 1.0,
        noseSize: 1.0,
        mouthWidth: 1.0,
        earSize: 1.0,
        eyeSize: 0.36,
        leftEyeSize: 1.0,
        rightEyeSize: 1.0,
        eyeSpacing: 0,
        eyeHeight: 0,
      };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  setAccessories: (partial) => {
    set((state) => {
      const nextConfig: CharacterConfig = {
        ...state.config,
        accessories: { ...state.config.accessories, ...partial },
      };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  applyBodyPreset: (presetId) => {
    const preset = BODY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    set((state) => {
      const nextConfig: CharacterConfig = {
        ...state.config,
        bodyPreset: presetId,
        height: preset.height,
        weight: preset.weight,
        headSize: preset.headSize,
        shoulderWidth: preset.shoulderScale,
        limbThickness: preset.limbScale,
        chestScale: 1 + preset.muscle * 0.08,
        waistWidth: presetId === 'slim' ? 0.92 : presetId === 'muscular' ? 0.96 : 1.0,
        hipsWidth: presetId === 'slim' ? 0.94 : 1.0,
      };
      queueAutoDraftSave(nextConfig, set, get);
      return { config: nextConfig };
    });
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setCameraPreset: (cameraPreset) => set({ cameraPreset }),
  setAutoRotate: (autoRotate) => set({ autoRotate }),
  setShowLeva: (showLeva) => set({ showLeva }),
  setCustomModel: (customModelUrl, customModelName) => {
    if (customModelUrl) {
      writeActiveOnlineModelId(null);
      set({
        customModelUrl,
        customModelName,
        activeOnlineModelId: null,
        useExternalOriginalHair: true,
        useExternalOriginalOutfit: true,
        externalColorOverrides: { ...DEFAULT_EXTERNAL_COLOR_OVERRIDES },
      });
    } else {
      set({ customModelUrl, customModelName });
    }
  },
  setActiveOnlineModel: (activeOnlineModelId) => {
    writeActiveOnlineModelId(activeOnlineModelId);
    set({
      activeOnlineModelId,
      useExternalOriginalHair: true,
      useExternalOriginalOutfit: true,
      externalColorOverrides: { ...DEFAULT_EXTERNAL_COLOR_OVERRIDES },
      ...(activeOnlineModelId ? { customModelUrl: null, customModelName: null } : {}),
    });
  },
  setUseExternalOriginalHair: (useExternalOriginalHair) => set({ useExternalOriginalHair }),
  setUseExternalOriginalOutfit: (useExternalOriginalOutfit) => set({ useExternalOriginalOutfit }),
  resetExternalColorOverride: (keys) =>
    set((state) => {
      const next = { ...state.externalColorOverrides };
      for (const k of keys) next[k] = false;
      return { externalColorOverrides: next };
    }),
  resetExternalToDefault: () => {
    const nextConfig: CharacterConfig = {
      ...DEFAULT_CHARACTER_CONFIG,
      eyeExpression: 'neutral',
      mouthExpression: 'neutral',
      browExpression: 'neutral',
      pose: 'idle',
      joints: { ...DEFAULT_JOINTS },
    };
    queueAutoDraftSave(nextConfig, set, get);
    set({
      config: nextConfig,
      useExternalOriginalHair: true,
      useExternalOriginalOutfit: true,
      externalColorOverrides: { ...DEFAULT_EXTERNAL_COLOR_OVERRIDES },
      lastNotice: 'تم إرجاع الشخصية المُنزّلة إلى حالتها الافتراضية الأصلية',
    });
  },

  loadImportedDna: (dna) => {
    const nextConfig = sanitizeCharacterConfig(dna);
    writeActiveDraft(nextConfig);
    set({ config: nextConfig });
  },

  setNotice: (lastNotice) => set({ lastNotice }),

  randomizeCharacter: () => {
    const gender = Math.random() > 0.5 ? 'male' : 'female';
    const preset = pick(BODY_PRESETS);
    const baseModelId =
      gender === 'female' ? 'valkyrie' : Math.random() > 0.5 ? 'shinobi' : 'ronin';
    const posePool = POSES.filter((p) => p.id !== 'custom').map((p) => p.id);
    const pose = pick(posePool) as Exclude<PoseId, 'custom'>;

    const nextConfig: CharacterConfig = {
      ...DEFAULT_CHARACTER_CONFIG,
      name: `شخصية ${Math.floor(100 + Math.random() * 899)}`,
      baseModelId,
      gender,
      bodyPreset: preset.id,
      height: Number((preset.height + (Math.random() - 0.5) * 0.06).toFixed(2)),
      weight: Number(Math.min(1, Math.max(0, preset.weight + (Math.random() - 0.5) * 0.2)).toFixed(2)),
      shoulderWidth: Number((preset.shoulderScale + (Math.random() - 0.5) * 0.08).toFixed(2)),
      chestScale: Number((1 + preset.muscle * 0.08).toFixed(2)),
      waistWidth: Number((0.92 + Math.random() * 0.14).toFixed(2)),
      hipsWidth: Number((0.94 + Math.random() * 0.12).toFixed(2)),
      limbThickness: Number((preset.limbScale + (Math.random() - 0.5) * 0.08).toFixed(2)),
      neckLength: Number((0.92 + Math.random() * 0.14).toFixed(2)),
      headSize: Number((preset.headSize + (Math.random() - 0.5) * 0.06).toFixed(2)),
      eyeSize: Number((0.25 + Math.random() * 0.50).toFixed(2)),
      skinColor: pick(SKIN_COLORS).hex,
      eyeColor: pick(EYE_COLORS).hex,

      hairStyle: pick(HAIR_STYLES).id,
      bangsStyle: pick(BANGS_STYLES).id,
      hairColor: pick(HAIR_COLORS).hex,
      hairLength: Number((0.8 + Math.random() * 0.55).toFixed(2)),
      bangsLength: Number((0.85 + Math.random() * 0.35).toFixed(2)),
      hairVolume: Number((0.90 + Math.random() * 0.25).toFixed(2)),
      hairSheen: Number((0.45 + Math.random() * 0.45).toFixed(2)),
      hairMessiness: Number((0.15 + Math.random() * 0.35).toFixed(2)),
      showAhoge: Math.random() > 0.4,
      showFlyaways: Math.random() > 0.3,

      faceShape: pick(FACE_SHAPES).id,
      eyeExpression: pick(EYE_EXPRESSIONS.filter((e) => e.id !== 'wink')).id,
      eyeExpressionIntensity: Number((0.55 + Math.random() * 0.45).toFixed(2)),
      mouthExpression: pick(MOUTH_EXPRESSIONS).id,
      mouthExpressionIntensity: Number((0.35 + Math.random() * 0.5).toFixed(2)),
      browExpression: pick(BROW_EXPRESSIONS).id,
      browExpressionIntensity: Number((0.4 + Math.random() * 0.5).toFixed(2)),

      outfitId: pick(OUTFITS).id,
      outfitColor: pick(OUTFIT_COLORS).hex,
      outfitAccentColor: pick(ACCENT_COLORS).hex,
      pantsStyle: pick(PANTS_STYLES).id,
      pantsColor: pick(PANTS_COLORS).hex,
      shoesStyle: pick(SHOES_STYLES).id,
      shoesColor: pick(['#12121a', '#2b1d14', '#2d3340', '#eceff4']),
      sleeveStyle: 'auto',
      showHarness: Math.random() > 0.4,

      accessories: {
        glasses: Math.random() > 0.72,
        hat: Math.random() > 0.78,
        headphones: Math.random() > 0.74,
        scarf: Math.random() > 0.7,
      },
      pose,
      joints: { ...POSE_PRESETS[pose] },
    };

    const state = get();
    const isExt = Boolean(state.activeOnlineModelId || state.customModelUrl);
    queueAutoDraftSave(nextConfig, set, get);
    if (isExt) {
      set({
        config: nextConfig,
        useExternalOriginalHair: Math.random() > 0.35,
        useExternalOriginalOutfit: Math.random() > 0.35,
        externalColorOverrides: {
          skin: Math.random() > 0.5,
          eyes: true,
          hair: true,
          outfit: true,
          pants: true,
          shoes: true,
          accent: true,
        },
      });
      return;
    }

    writeActiveOnlineModelId(null);
    set({
      customModelUrl: null,
      customModelName: null,
      activeOnlineModelId: null,
      config: nextConfig,
    });
  },

  resetCharacter: () => {
    const state = get();
    if (state.activeOnlineModelId || state.customModelUrl) {
      state.resetExternalToDefault();
      return;
    }
    const nextConfig: CharacterConfig = {
      ...DEFAULT_CHARACTER_CONFIG,
      joints: { ...POSE_PRESETS.confident },
    };
    queueAutoDraftSave(nextConfig, set, get);
    writeActiveOnlineModelId(null);
    set({
      customModelUrl: null,
      customModelName: null,
      activeOnlineModelId: null,
      config: nextConfig,
    });
  },

  saveCharacter: (name, thumbnail) => {
    const state = get();
    const cleanName = name.trim() || state.config.name || 'شخصية KARINS';
    const nextConfig = { ...state.config, name: cleanName };
    const entry: SavedCharacter = {
      id: `karins_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      createdAt: new Date().toISOString(),
      thumbnail,
      config: nextConfig,
      isAutoDraft: false,
    };
    const nextSaved = [entry, ...state.savedCharacters].slice(0, 24);
    writeSavedCharacters(nextSaved);

    // Also update in allDesignedCharacters
    const list = state.allDesignedCharacters;
    const filtered = list.filter((c) => c.name !== cleanName);
    const nextAll = [entry, ...filtered].slice(0, 48);
    writeAllDesignedCharacters(nextAll);

    writeActiveDraft(nextConfig);

    set({
      config: nextConfig,
      savedCharacters: nextSaved,
      allDesignedCharacters: nextAll,
      lastNotice: `تم حفظ "${cleanName}" في شخصياتي`,
    });
    return entry;
  },

  loadSavedCharacter: (id) => {
    const found =
      get().savedCharacters.find((c) => c.id === id) ||
      get().allDesignedCharacters.find((c) => c.id === id);
    if (!found) return;
    const cleanConfig = sanitizeCharacterConfig(JSON.parse(JSON.stringify(found.config)));
    writeActiveDraft(cleanConfig);
    writeActiveOnlineModelId(null);
    set({
      customModelUrl: null,
      customModelName: null,
      activeOnlineModelId: null,
      config: cleanConfig,
      lastNotice: `تم تحميل "${found.name}"`,
    });
  },

  deleteSavedCharacter: (id) => {
    const nextSaved = get().savedCharacters.filter((c) => c.id !== id);
    const nextAll = get().allDesignedCharacters.filter((c) => c.id !== id);
    writeSavedCharacters(nextSaved);
    writeAllDesignedCharacters(nextAll);
    set({ savedCharacters: nextSaved, allDesignedCharacters: nextAll });
  },

  loadDesignedCharacter: (id) => {
    get().loadSavedCharacter(id);
  },

  deleteDesignedCharacter: (id) => {
    get().deleteSavedCharacter(id);
  },

  duplicateDesignedCharacter: (id) => {
    const found = get().allDesignedCharacters.find((c) => c.id === id);
    if (!found) return;
    const copy: SavedCharacter = {
      ...found,
      id: `karins_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${found.name} (نسخة)`,
      createdAt: new Date().toISOString(),
      isAutoDraft: false,
    };
    const nextAll = [copy, ...get().allDesignedCharacters].slice(0, 48);
    writeAllDesignedCharacters(nextAll);
    set({
      allDesignedCharacters: nextAll,
      lastNotice: `تم إنشاء نسخة من "${found.name}"`,
    });
  },
}));
