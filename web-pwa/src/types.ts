export type CameraBrand = 'Natural' | 'Fujifilm' | 'Leica' | 'Canon' | 'Sony' | 'Nikon' | 'Street';

export interface ColorGradeParams {
  exposure: number;
  contrast: number;
  saturation: number;
  vibrance: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
  fade: number;
  vignette: number;
  grain: number;
  sharpness: number;
  monochrome: boolean;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  channelGain: [number, number, number];
}

export interface FilmProfile {
  id: string;
  name: string;
  shortName: string;
  brand: CameraBrand;
  subtitle: string;
  badgeColor: string;
  previewGradient: string;
  isPro?: boolean;
  params: ColorGradeParams;
}

/** Chuyển Ảnh RAW vào bảng lựa chọn Định dạng để lấy không gian cho Xóa phông & 4 Mùa AI */
export type CameraMode = 'VIDEO' | 'PHOTO' | 'PORTRAIT' | 'SEASONS' | 'AI STUDIO';
export type CaptureFormat =
  | 'HEIF 12MP'
  | 'ProRAW 48MP'
  | 'RAW 12MP'
  | 'RAW Đa khung AI'
  | 'Phơi sáng dài AI'
  | 'Apple Log 4K60'
  | '4K 60fps';
export type AspectRatio = '3:4' | '16:9' | '1:1';
export type AIProvider = 'local' | 'gemini' | 'openai';

export interface FlagshipAISettings {
  /** vivo X300 Ultra */
  vivoBlueImage: boolean;
  vivoSports60fps: boolean;
  vivoCipaStabilizer: boolean;
  /** Xiaomi 17 Ultra */
  xiaomiHyperAI: boolean;
  xiaomiMechanicalRing: boolean;
  /** Sony Xperia 1 VIII */
  sonyAlphaAssistant: boolean;
  sonyRawMultiFrame: boolean;
  sonyAutoFraming: boolean;
  /** Samsung Galaxy S26 Ultra */
  samsungNightography: boolean;
  samsungImageEnhancer: boolean;
}

export type SeasonEffect = 'none' | 'spring' | 'summer' | 'autumn' | 'winter';
export type BokehStyle = 'classic' | 'rainbow' | 'starburst' | 'anamorphic';
export type BackgroundPresetId =
  | 'none'
  | 'beach-sunset'
  | 'tokyo-night'
  | 'paris-eiffel'
  | 'dalat-pine'
  | 'studio-white'
  | 'studio-blue'
  | 'warm-cafe'
  | 'snow-alps';

export type PoseCategoryId = 'standing' | 'sitting' | 'flowers' | 'stairs' | 'group';

export interface ManualSettings {
  enabled: boolean;
  ev: number;
  iso: number;
  shutterSpeed: string;
  whiteBalance: number;
  focusPeaking: boolean;
  focusDistance: number;
  naturalLook: boolean;
}

export interface GeoStampData {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  altitude: number | null;
  locationLabel: string;
  timestamp: Date;
  status: 'live' | 'simulated' | 'unavailable';
}

export interface WatermarkSettings {
  enabled: boolean;
  showCoordinates: boolean;
  showLocationName: boolean;
  showDateTime: boolean;
  showDeviceName: boolean;
  showProfileBadge: boolean;
  showExif: boolean;
  style: 'minimal-hud' | 'film-frame' | 'leica-bar';
  /** Mặc định thiết bị chụp: iPhone 20 Pro Max */
  customDeviceName: string;
  /** Chèn Logo, Tên dự án & Ghi chú trực tiếp lên ảnh và video */
  showLogo: boolean;
  logoDataUrl: string;
  showProjectName: boolean;
  projectName: string;
  showNote: boolean;
  customNote: string;
  /** Bật tùy chỉnh thủ công vị trí, tọa độ & ngày giờ */
  useCustomStamp: boolean;
  customLocationName: string;
  customLatitude: string;
  customLongitude: string;
  customDateTime: string;
}

export interface AppSettings {
  leftHanded: boolean;
  hapticsEnabled: boolean;
  audioFocusEnabled: boolean;
  aiCompositionEnabled: boolean;
  showHistogram: boolean;
  showGrid: boolean;
  deviceTierOverride: 'auto' | 'legacy' | 'pro';
  watermark: WatermarkSettings;
  aiCloudProvider: AIProvider;
  geminiApiKey: string;
  openaiApiKey: string;
  enableDirectImageGen: boolean;
}

export interface EditAdjustments {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  temperature: number;
  saturation: number;
  sharpness: number;
  grain: number;
  vignette: number;
  skinSmooth: number;
  eyeBrighten: number;
  blemishClean: number;
  portraitGlow: number;
  relightEnabled: boolean;
  relightX: number;
  relightY: number;
  relightIntensity: number;
  relightWarmth: number;
  profileId: string;
  profileIntensity: number;
  cropAspect: 'original' | '3:4' | '16:9' | '1:1';
  denoiseStrength: number;
  upscaled: boolean;
}

export interface CapturedItem {
  id: string;
  kind: 'photo' | 'video';
  dataUrl: string;
  originalDataUrl: string;
  createdAt: string;
  format: CaptureFormat;
  aspectRatio: AspectRatio;
  profileId: string;
  profileName: string;
  brand: CameraBrand;
  lensLabel: string;
  iso: number;
  shutterSpeed: string;
  ev: number;
  gps: {
    lat: number | null;
    lng: number | null;
    locationLabel: string;
  };
  aiTags: string[];
  isBestShot?: boolean;
  durationSec?: number;
}
