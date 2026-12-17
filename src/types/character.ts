export type Gender = 'male' | 'female';

export type BodyPresetId = 'slim' | 'normal' | 'muscular' | 'tall' | 'short';

export type FaceShapeId = 'classic' | 'round' | 'sharp' | 'oval' | 'heart';

export type EyeExpressionId = 'neutral' | 'happy' | 'angry' | 'sad' | 'wink';

export type MouthExpressionId = 'neutral' | 'smile' | 'open' | 'frown';

export type BrowExpressionId = 'neutral' | 'happy' | 'angry' | 'sad' | 'surprised';

export type BangsStyleId = 'parted' | 'curtain' | 'sideSweep' | 'wispy' | 'open';

export type PantsStyleId = 'slim' | 'relaxed' | 'cargo' | 'shorts' | 'skirt';

export type ShoesStyleId = 'tall' | 'low' | 'sneakers' | 'combat' | 'loafers' | 'sandals';

export type SleeveStyleId = 'auto' | 'long' | 'rolled' | 'sleeveless';

export type PoseId = 'idle' | 'confident' | 'victory' | 'wave' | 'heroic' | 'custom';

export type TestMotionId = 'idle' | 'walk' | 'run' | 'jump' | 'spin' | 'wave' | 'dance';

export type CameraPresetId = 'full' | 'face' | 'back';

export type EditorTabId = 'body' | 'hair' | 'face' | 'outfit' | 'accessories';

export type AppPageId = 'studio' | 'play' | 'ai';

export type BodyPartEditorId =
  | 'base'
  | 'head'
  | 'eyes'
  | 'nose'
  | 'mouth'
  | 'brows'
  | 'ears'
  | 'hair'
  | 'neck'
  | 'torso'
  | 'hips'
  | 'arms'
  | 'legs'
  | 'outfit'
  | 'lower'
  | 'accessories'
  | 'pose'
  | 'skin';

export interface EnabledCharacterParts {
  eyes: boolean;
  nose: boolean;
  mouth: boolean;
  brows: boolean;
  ears: boolean;
  hair: boolean;
  outfit: boolean;
  pants: boolean;
  shoes: boolean;
}

export type PlayKeyAction = 'forward' | 'backward' | 'left' | 'right' | 'jump' | 'sprint';

export type PlayKeyBindings = Record<PlayKeyAction, string>;

export interface JointPoseConfig {
  hipsYaw: number;        // -0.7 .. 0.7
  hipsPitch: number;      // -0.45 .. 0.45
  hipsLift: number;       // -0.25 .. 0.18 (m)
  spineYaw: number;       // -0.65 .. 0.65
  spinePitch: number;     // -0.45 .. 0.55
  spineRoll: number;      // -0.4 .. 0.4
  headYaw: number;        // -0.75 .. 0.75
  headPitch: number;      // -0.5 .. 0.5
  headRoll: number;       // -0.45 .. 0.45
  leftArmRaise: number;   // -0.6 .. 2.8 (rad)
  leftArmSpread: number;  // -0.25 .. 1.55
  leftArmTwist: number;   // -1.2 .. 1.2
  leftElbowBend: number;  // 0 .. 2.25
  leftWristPitch: number; // -0.9 .. 0.9
  rightArmRaise: number;  // -0.6 .. 2.8
  rightArmSpread: number; // -0.25 .. 1.55
  rightArmTwist: number;  // -1.2 .. 1.2
  rightElbowBend: number; // 0 .. 2.25
  rightWristPitch: number;// -0.9 .. 0.9
  leftLegRaise: number;   // -0.75 .. 1.35
  leftLegSpread: number;  // -0.1 .. 0.85
  leftLegTwist: number;   // -0.8 .. 0.8
  leftKneeBend: number;   // 0 .. 1.75
  leftFootPitch: number;  // -0.65 .. 0.65
  rightLegRaise: number;  // -0.75 .. 1.35
  rightLegSpread: number; // -0.1 .. 0.85
  rightLegTwist: number;  // -0.8 .. 0.8
  rightKneeBend: number;  // 0 .. 1.75
  rightFootPitch: number; // -0.65 .. 0.65
}

export interface BaseModelOption {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  format: 'VRM' | 'GLB';
  defaultGender: Gender;
}

export interface OnlineModelOption {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  previewUrl: string;
  format: 'VRM' | 'GLB';
  sizeLabel: string;
  defaultGender: Gender;
}

export interface CachedModelMeta {
  id: string;
  name: string;
  url: string;
  format: 'VRM' | 'GLB';
  sizeBytes: number;
  downloadedAt: string;
}

export interface CharacterConfig {
  name: string;
  baseModelId: string;
  gender: Gender;
  bodyPreset: BodyPresetId;
  height: number;         // 0.78 .. 1.28
  weight: number;         // 0.0 .. 1.0
  shoulderWidth: number;  // 0.78 .. 1.28
  chestScale: number;     // 0.80 .. 1.30
  waistWidth: number;     // 0.75 .. 1.30
  hipsWidth: number;      // 0.78 .. 1.32
  limbThickness: number;  // 0.75 .. 1.32
  handSize: number;       // 0.75 .. 1.35
  footSize: number;       // 0.75 .. 1.35
  neckLength: number;     // 0.75 .. 1.25
  neckThickness: number;  // 0.75 .. 1.35

  headSize: number;       // 0.78 .. 1.30
  headWidth: number;      // 0.80 .. 1.25
  headHeight: number;     // 0.82 .. 1.25
  jawWidth: number;       // 0.72 .. 1.32
  noseSize: number;       // 0.65 .. 1.45
  mouthWidth: number;     // 0.65 .. 1.45
  earSize: number;        // 0.55 .. 1.50

  eyeSize: number;        // 0.0 .. 1.0
  leftEyeSize: number;    // 0.55 .. 1.45 (individual eye scale)
  rightEyeSize: number;   // 0.55 .. 1.45 (individual eye scale)
  eyeSpacing: number;     // -0.6 .. 0.8
  eyeHeight: number;      // -0.6 .. 0.8

  skinColor: string;
  eyeColor: string;

  hairStyle: number;      // 0 .. 11 (12 Korean anime manhwa styles)
  bangsStyle: BangsStyleId;
  hairColor: string;
  hairLength: number;     // 0.5 .. 2.0
  bangsLength: number;    // 0.5 .. 1.5
  hairVolume: number;     // 0.75 .. 1.35
  hairSheen: number;      // 0.0 .. 1.0 (Webtoon double angelic ring intensity)
  hairMessiness: number;  // 0.0 .. 1.0
  showAhoge: boolean;     // anime curved standing lock on crown
  showFlyaways: boolean;  // wispy flyaways around face

  faceShape: FaceShapeId;
  eyeExpression: EyeExpressionId;
  eyeExpressionIntensity: number; // 0 .. 1
  mouthExpression: MouthExpressionId;
  mouthExpressionIntensity: number; // 0 .. 1
  browExpression: BrowExpressionId;
  browExpressionIntensity: number; // 0 .. 1

  outfitId: number;       // 0 .. 11 (12 outfits including Silver Knight & Royal Trickster)
  outfitColor: string;
  outfitAccentColor: string;
  pantsStyle: PantsStyleId;
  pantsColor: string;
  shoesStyle: ShoesStyleId;
  shoesColor: string;
  sleeveStyle: SleeveStyleId;
  showHarness: boolean;

  accessories: {
    glasses: boolean;
    hat: boolean;
    headphones: boolean;
    scarf: boolean;
    earrings?: boolean;
  };

  enabledParts: EnabledCharacterParts;

  pose: PoseId;
  joints: JointPoseConfig;
}

export interface ExternalColorOverrides {
  skin: boolean;
  eyes: boolean;
  hair: boolean;
  outfit: boolean;
  pants: boolean;
  shoes: boolean;
  accent: boolean;
}

export interface SavedCharacter {
  id: string;
  name: string;
  createdAt: string;
  thumbnail?: string;
  config: CharacterConfig;
  isAutoDraft?: boolean;
}

