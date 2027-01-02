export type CameraBrand = 'Natural' | 'Fujifilm' | 'Canon' | 'Sony' | 'Nikon' | 'Film';

export interface ColorGradeParams {
  exposure: number;       // -1.0 to 1.0
  contrast: number;       // -0.5 to 0.8
  saturation: number;     // -1.0 to 0.8
  vibrance: number;       // -0.5 to 0.6
  temperature: number;    // -1.0 (cool) to 1.0 (warm)
  tint: number;           // -1.0 (green) to 1.0 (magenta)
  highlights: number;     // -0.6 to 0.6
  shadows: number;        // -0.6 to 0.6
  fade: number;           // 0 to 0.25 (black lift)
  vignette: number;       // 0 to 0.6
  grain: number;          // 0 to 0.35
  sharpness: number;      // -0.3 (soft natural) to 0.6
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

export type CameraMode = 'VIDEO' | 'PHOTO' | 'PRO RAW' | 'LONG EXP' | 'AI STUDIO';
export type CaptureFormat = 'HEIF 12MP' | 'ProRAW 48MP' | 'RAW 12MP' | 'Apple Log 4K60' | '4K 60fps';
export type AspectRatio = '3:4' | '16:9' | '1:1';
export type AIProvider = 'local' | 'gemini' | 'openai';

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
  /** Tên thiết bị chụp ảnh hiển thị trên màn hình & dấu ảnh (có thể tùy chỉnh) */
  customDeviceName: string;
  /** Bật tùy chỉnh thủ công vị trí, tọa độ & ngày giờ thay vì lấy tự động */
  useCustomStamp: boolean;
  customLocationName: string;
  customLatitude: string;
  customLongitude: string;
  /** Chuỗi dạng YYYY-MM-DDTHH:mm (để trống = dùng thời gian thực) */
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
  /** Cho phép Gemini / ChatGPT sửa trực tiếp pixel ảnh (Image-to-Image) khi có key */
  enableDirectImageGen: boolean;
}

export interface EditAdjustments {
  exposure: number;       // -100 to 100
  contrast: number;       // -100 to 100
  highlights: number;     // -100 to 100
  shadows: number;        // -100 to 100
  temperature: number;    // -100 to 100
  saturation: number;     // -100 to 100
  sharpness: number;      // -50 to 100
  grain: number;          // 0 to 100
  vignette: number;       // 0 to 100
  skinSmooth: number;     // 0 to 100 (Làm mịn da AI)
  eyeBrighten: number;    // 0 to 100 (Sáng mắt & khối)
  blemishClean: number;   // 0 to 100 (Làm đều màu da / xóa khuyết điểm)
  portraitGlow: number;   // 0 to 100 (Ánh sáng hồng hào chân dung)
  relightEnabled: boolean;
  relightX: number;       // 0 to 1
  relightY: number;       // 0 to 1
  relightIntensity: number; // 0 to 100
  relightWarmth: number;  // -50 to 50
  profileId: string;
  profileIntensity: number; // 0 to 100
  cropAspect: 'original' | '3:4' | '16:9' | '1:1';
  denoiseStrength: number; // 0 to 100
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
