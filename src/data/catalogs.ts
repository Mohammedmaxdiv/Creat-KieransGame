import {
  BangsStyleId,
  BaseModelOption,
  BodyPresetId,
  BrowExpressionId,
  EyeExpressionId,
  FaceShapeId,
  JointPoseConfig,
  MouthExpressionId,
  PantsStyleId,
  PoseId,
  ShoesStyleId,
  SleeveStyleId,
} from '../types/character';

export const BASE_MODELS: BaseModelOption[] = [
  {
    id: 'blank',
    name: 'مجسم بشري تشريحي من الإنترنت (CC0)',
    subtitle: 'جسم بشري مفتوح المصدر من الإنترنت — للإنشاء من الصفر',
    url: 'https://raw.githubusercontent.com/kblood/CharacterCreator/master/output/base_body.glb',
    format: 'GLB',
    defaultGender: 'male',
  },
];

export const BODY_PRESETS: {
  id: BodyPresetId;
  label: string;
  height: number;
  weight: number;
  headSize: number;
  muscle: number;
  shoulderScale: number;
  limbScale: number;
}[] = [
  { id: 'slim', label: 'نحيف', height: 0.98, weight: 0.12, headSize: 1.0, muscle: 0.1, shoulderScale: 0.92, limbScale: 0.9 },
  { id: 'normal', label: 'عادي', height: 1.0, weight: 0.24, headSize: 1.0, muscle: 0.3, shoulderScale: 1.0, limbScale: 1.0 },
  { id: 'muscular', label: 'رياضي', height: 1.04, weight: 0.36, headSize: 0.97, muscle: 1.0, shoulderScale: 1.14, limbScale: 1.12 },
  { id: 'tall', label: 'طويل', height: 1.15, weight: 0.22, headSize: 0.95, muscle: 0.4, shoulderScale: 1.04, limbScale: 0.98 },
  { id: 'short', label: 'قصير', height: 0.87, weight: 0.30, headSize: 1.08, muscle: 0.2, shoulderScale: 0.96, limbScale: 0.96 },
];

export const SKIN_COLORS: { name: string; hex: string }[] = [
  { name: 'أبيض خالص (مجسم من الصفر)', hex: '#ffffff' },
  { name: 'بورسلين ناصع', hex: '#fce4d8' },
  { name: 'طبيعي دافئ', hex: '#f2ccb7' },
  { name: 'قمحي ناعم', hex: '#e4b393' },
  { name: 'برونزي ذهبي', hex: '#c88d67' },
  { name: 'أسمر عميق', hex: '#8d583b' },
  { name: 'شاحب فانتازي', hex: '#e6e4f0' },
];

export const EYE_COLORS: { name: string; hex: string }[] = [
  { name: 'أحمر ياقوتي', hex: '#dc2626' },
  { name: 'بنفسجي ملكي', hex: '#7c3aed' },
  { name: 'ذهبي عنبري', hex: '#eab308' },
  { name: 'أزرق ياقوتي', hex: '#2563eb' },
  { name: 'أخضر زمردي', hex: '#10b981' },
  { name: 'فضي ثلجي', hex: '#cbd5e1' },
];

export const HAIR_STYLES: { id: number; name: string; tag: string }[] = [
  { id: 0, name: 'كثيف جداً من الأعلى، الجوانب أقل، ومتجه للخلف', tag: 'كثافة علوية وانسياب خلفي' },
  { id: 1, name: 'طبقات ناعمة متدرجة متوسطة الطول', tag: 'تدرج متوازن متعدد الخصل' },
  { id: 2, name: 'تدرج كثيف علوي مع أطراف خلفية متفرعة', tag: 'طبقات حادة متباينة الطول' },
  { id: 3, name: 'طويل مستقيم بخصل جانبية محددة', tag: 'انسدال مستقيم كامل' },
  { id: 4, name: 'طويل كثيف متموج الطبقات', tag: 'تموجات متعددة متدرجة' },
  { id: 5, name: 'قصير مرتب متدرج الجوانب', tag: 'حجم خفيف وتحديد جانبي' },
  { id: 6, name: 'خصل حادة متفرعة للأعلى بميلان', tag: 'أطراف مدببة مرتفعة' },
  { id: 7, name: 'كثيف مبعثر متعدد الاتجاهات', tag: 'خصل متداخلة عالية الكثافة' },
  { id: 8, name: 'مرفوع كثيف من الأعلى ومتراجع للخلف', tag: 'جوانب قصيرة ومقدمة مرفوعة' },
  { id: 9, name: 'انحناء أمامي مقسوم بنسبة 6:4', tag: 'فرق جانبي متدرج' },
  { id: 10, name: 'تدرج ثنائي الطبقات بفرق وسطي', tag: 'جوانب مخففة وعلو ممتلئ' },
  { id: 11, name: 'ربطة خلفية مرتفعة ومنسدلة', tag: 'خصل طويلة متفرعة للخلف' },
];

export const BANGS_STYLES: { id: BangsStyleId; label: string }[] = [
  { id: 'parted', label: 'فرق جانبي' },
  { id: 'curtain', label: 'فرق وسطي منسدل' },
  { id: 'sideSweep', label: 'انسدال قطري' },
  { id: 'wispy', label: 'خصل أمامية خفيفة' },
  { id: 'open', label: 'مرفوع للخلف (جبهة مكشوفة)' },
];

export const HAIR_COLORS: { name: string; hex: string }[] = [
  { name: 'أسود فحمي', hex: '#181822' },
  { name: 'أبيض ثلجي', hex: '#f1f5f9' },
  { name: 'ذهبي ملكي', hex: '#e5b842' },
  { name: 'فضي رمادي', hex: '#94a3b8' },
  { name: 'أزرق ليلي', hex: '#1e3a8a' },
  { name: 'بنفسجي غامق', hex: '#5b21b6' },
  { name: 'أحمر قرمزي', hex: '#b91c1c' },
  { name: 'بني كستنائي', hex: '#6b3e26' },
  { name: 'وردي كرزي', hex: '#ec4899' },
  { name: 'أخضر زمردي', hex: '#059669' },
];

export const FACE_SHAPES: { id: FaceShapeId; label: string }[] = [
  { id: 'classic', label: 'كلاسيك' },
  { id: 'round', label: 'دائري' },
  { id: 'sharp', label: 'حاد' },
  { id: 'oval', label: 'بيضاوي' },
  { id: 'heart', label: 'قلبي' },
];

export const EYE_EXPRESSIONS: { id: EyeExpressionId; label: string }[] = [
  { id: 'neutral', label: 'طبيعي' },
  { id: 'happy', label: 'سعيد' },
  { id: 'angry', label: 'جاد' },
  { id: 'sad', label: 'حزين' },
  { id: 'wink', label: 'مغمض' },
];

export const MOUTH_EXPRESSIONS: { id: MouthExpressionId; label: string }[] = [
  { id: 'neutral', label: 'محايد' },
  { id: 'smile', label: 'ابتسامة' },
  { id: 'open', label: 'مفتوح' },
  { id: 'frown', label: 'عبوس' },
];

export const BROW_EXPRESSIONS: { id: BrowExpressionId; label: string }[] = [
  { id: 'neutral', label: 'عادي' },
  { id: 'happy', label: 'مرح' },
  { id: 'angry', label: 'حازم' },
  { id: 'sad', label: 'متعاطف' },
  { id: 'surprised', label: 'مندهش' },
];

export const OUTFITS: { id: number; name: string; category: string }[] = [
  { id: 0, name: 'القميص الملكي', category: 'مانهوا' },
  { id: 1, name: 'رداء هانبوك أنيق', category: 'تراثي' },
  { id: 2, name: 'سترة سايبر', category: 'مستقبلي' },
  { id: 3, name: 'كيمونو ملكي', category: 'فاخر' },
  { id: 4, name: 'زي الأكاديمية', category: 'مدرسي' },
  { id: 5, name: 'معطف ملكي طويل', category: 'كلاسيك' },
  { id: 6, name: 'هودي شوارع', category: 'عصري' },
  { id: 7, name: 'زي النبلاء الذهبي', category: 'ملكي' },
  { id: 8, name: 'عباءة النجوم', category: 'فانتازي' },
  { id: 9, name: 'بدلة رياضية أنيقة', category: 'رشيق' },
];

export const PANTS_STYLES: { id: PantsStyleId; label: string }[] = [
  { id: 'slim', label: 'ضيق كلاسيك' },
  { id: 'relaxed', label: 'واسع مريح' },
  { id: 'cargo', label: 'كارجو بجيوب' },
  { id: 'shorts', label: 'شورت أنيق' },
  { id: 'skirt', label: 'تنورة مطوية' },
];

export const SHOES_STYLES: { id: ShoesStyleId; label: string }[] = [
  { id: 'tall', label: 'جزمة طويلة' },
  { id: 'low', label: 'حذاء كلاسيكي قصير' },
  { id: 'sneakers', label: 'حذاء رياضي' },
  { id: 'combat', label: 'حذاء قتالي' },
  { id: 'loafers', label: 'حذاء لوفر أنيق' },
  { id: 'sandals', label: 'صندل تقليدي' },
];

export interface FullOutfitPreset {
  id: string;
  name: string;
  subtitle: string;
  outfitId: number;
  pantsStyle: PantsStyleId;
  shoesStyle: ShoesStyleId;
  sleeveStyle: SleeveStyleId;
  showHarness: boolean;
  outfitColor: string;
  outfitAccentColor: string;
  pantsColor: string;
  shoesColor: string;
}

export const FULL_OUTFIT_SETS: FullOutfitPreset[] = [
  {
    id: 'royal-duke',
    name: 'طقم الدوق الملكي',
    subtitle: 'معطف طويل + بنطال + جزمة طويلة',
    outfitId: 5,
    pantsStyle: 'slim',
    shoesStyle: 'tall',
    sleeveStyle: 'long',
    showHarness: true,
    outfitColor: '#172554',
    outfitAccentColor: '#d4af37',
    pantsColor: '#111c36',
    shoesColor: '#12121a',
  },
  {
    id: 'academy-uniform',
    name: 'زي الأكاديمية',
    subtitle: 'بليزر + ربطة عنق + تنورة + لوفر',
    outfitId: 4,
    pantsStyle: 'skirt',
    shoesStyle: 'loafers',
    sleeveStyle: 'long',
    showHarness: false,
    outfitColor: '#1e293b',
    outfitAccentColor: '#f43f5e',
    pantsColor: '#334155',
    shoesColor: '#3b2416',
  },
  {
    id: 'cyber-runner',
    name: 'زي السايبر القتالي',
    subtitle: 'سترة مستقبلية + كارجو + بوت قتالي',
    outfitId: 2,
    pantsStyle: 'cargo',
    shoesStyle: 'combat',
    sleeveStyle: 'long',
    showHarness: true,
    outfitColor: '#181822',
    outfitAccentColor: '#38bdf8',
    pantsColor: '#2e3240',
    shoesColor: '#12121a',
  },
  {
    id: 'royal-kimono',
    name: 'كيمونو القصر',
    subtitle: 'كيمونو + بنطال واسع + صندل',
    outfitId: 3,
    pantsStyle: 'relaxed',
    shoesStyle: 'sandals',
    sleeveStyle: 'long',
    showHarness: false,
    outfitColor: '#881337',
    outfitAccentColor: '#d4af37',
    pantsColor: '#181822',
    shoesColor: '#4a3525',
  },
  {
    id: 'street-hoodie',
    name: 'إطلالة الشوارع',
    subtitle: 'هودي + بنطال جينز + سنيكرز',
    outfitId: 6,
    pantsStyle: 'slim',
    shoesStyle: 'sneakers',
    sleeveStyle: 'long',
    showHarness: false,
    outfitColor: '#334155',
    outfitAccentColor: '#f43f5e',
    pantsColor: '#1e3a5f',
    shoesColor: '#eceff4',
  },
  {
    id: 'classic-shirt',
    name: 'الإطلالة الكلاسيكية',
    subtitle: 'قميص + شورت أنيق + حذاء قصير',
    outfitId: 0,
    pantsStyle: 'shorts',
    shoesStyle: 'low',
    sleeveStyle: 'rolled',
    showHarness: false,
    outfitColor: '#f4f6fa',
    outfitAccentColor: '#d4af37',
    pantsColor: '#181822',
    shoesColor: '#3b2416',
  },
];

export const SLEEVE_STYLES: { id: SleeveStyleId; label: string }[] = [
  { id: 'auto', label: 'تلقائي' },
  { id: 'long', label: 'طويلة' },
  { id: 'rolled', label: 'مطوية' },
  { id: 'sleeveless', label: 'بدون أكمام' },
];

export const OUTFIT_COLORS: { name: string; hex: string }[] = [
  { name: 'أبيض ملكي', hex: '#f4f6fa' },
  { name: 'سبج داكن', hex: '#1b1b26' },
  { name: 'أحمر قاني', hex: '#881337' },
  { name: 'بنفسجي غامض', hex: '#3b0764' },
  { name: 'أزرق بحري', hex: '#172554' },
  { name: 'أخضر غابات', hex: '#1f3a2e' },
  { name: 'ذهبي عتيق', hex: '#854d0e' },
  { name: 'رمادي فولاذي', hex: '#334155' },
];

export const PANTS_COLORS: { name: string; hex: string }[] = [
  { name: 'أسود سبج', hex: '#181822' },
  { name: 'رمادي فحمي', hex: '#2e3240' },
  { name: 'أزرق جينز', hex: '#1e3a5f' },
  { name: 'كحلي داكن', hex: '#111c36' },
  { name: 'بني كلاسيك', hex: '#4a3525' },
  { name: 'بيج فاتح', hex: '#cfc5b4' },
  { name: 'أبيض ناصع', hex: '#eceff4' },
  { name: 'أخضر عسكري', hex: '#2b3b2c' },
];

export const ACCENT_COLORS: { name: string; hex: string }[] = [
  { name: 'ذهب خالص', hex: '#d4af37' },
  { name: 'فضة مصقولة', hex: '#cbd5e1' },
  { name: 'بنفسجي أنيق', hex: '#8b5cf6' },
  { name: 'مرجاني دافئ', hex: '#f43f5e' },
  { name: 'سماوي ثلجي', hex: '#38bdf8' },
];

export const DEFAULT_JOINTS: JointPoseConfig = {
  hipsYaw: 0,
  hipsPitch: 0,
  hipsLift: 0,
  spineYaw: 0,
  spinePitch: 0,
  spineRoll: 0,
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  leftArmRaise: 0.04,
  leftArmSpread: 0.09,
  leftArmTwist: 0,
  leftElbowBend: 0.12,
  leftWristPitch: 0,
  rightArmRaise: 0.04,
  rightArmSpread: 0.09,
  rightArmTwist: 0,
  rightElbowBend: 0.12,
  rightWristPitch: 0,
  leftLegRaise: 0,
  leftLegSpread: 0.03,
  leftLegTwist: 0,
  leftKneeBend: 0,
  leftFootPitch: 0,
  rightLegRaise: 0,
  rightLegSpread: 0.03,
  rightLegTwist: 0,
  rightKneeBend: 0,
  rightFootPitch: 0,
};

export const POSE_PRESETS: Record<Exclude<PoseId, 'custom'>, JointPoseConfig> = {
  idle: { ...DEFAULT_JOINTS },
  confident: {
    ...DEFAULT_JOINTS,
    headYaw: -0.1,
    headPitch: 0.03,
    spineYaw: -0.12,
    spinePitch: -0.03,
    leftArmRaise: 0.18,
    leftArmSpread: 0.14,
    leftElbowBend: 0.42,
    rightArmRaise: 0.05,
    rightArmSpread: 0.12,
    rightElbowBend: 0.22,
    leftLegRaise: -0.06,
    leftLegSpread: 0.08,
    leftKneeBend: 0.08,
    rightLegRaise: 0.1,
    rightLegSpread: 0.07,
    rightKneeBend: 0.04,
  },
  victory: {
    ...DEFAULT_JOINTS,
    headYaw: 0.08,
    headPitch: -0.06,
    spineYaw: 0.08,
    spinePitch: -0.05,
    leftArmRaise: 0.1,
    leftArmSpread: 0.15,
    leftElbowBend: 0.22,
    rightArmRaise: 2.35,
    rightArmSpread: 0.32,
    rightElbowBend: 0.3,
    leftLegRaise: -0.08,
    leftLegSpread: 0.09,
    leftKneeBend: 0.1,
    rightLegRaise: 0.14,
    rightLegSpread: 0.08,
    rightKneeBend: 0.12,
  },
  wave: {
    ...DEFAULT_JOINTS,
    headYaw: 0.12,
    headPitch: -0.04,
    spineYaw: 0.06,
    spinePitch: 0,
    leftArmRaise: 0.06,
    leftArmSpread: 0.12,
    leftElbowBend: 0.18,
    rightArmRaise: 2.15,
    rightArmSpread: 0.36,
    rightElbowBend: 0.55,
    leftLegRaise: 0,
    leftLegSpread: 0.06,
    leftKneeBend: 0.04,
    rightLegRaise: 0.06,
    rightLegSpread: 0.06,
    rightKneeBend: 0.04,
  },
  heroic: {
    ...DEFAULT_JOINTS,
    headYaw: -0.16,
    headPitch: 0.05,
    spineYaw: -0.22,
    spinePitch: 0.08,
    leftArmRaise: 0.72,
    leftArmSpread: 0.35,
    leftElbowBend: 0.85,
    rightArmRaise: -0.25,
    rightArmSpread: 0.24,
    rightElbowBend: 0.45,
    leftLegRaise: 0.42,
    leftLegSpread: 0.14,
    leftKneeBend: 0.52,
    rightLegRaise: -0.22,
    rightLegSpread: 0.12,
    rightKneeBend: 0.18,
  },
};

export const POSES: { id: PoseId; label: string }[] = [
  { id: 'idle', label: 'وقفة طبيعية' },
  { id: 'confident', label: 'وقفة واثقة' },
  { id: 'victory', label: 'تحية النصر' },
  { id: 'wave', label: 'ترحيب' },
  { id: 'heroic', label: 'وقفة حركية' },
  { id: 'custom', label: 'تخصيص حر' },
];
