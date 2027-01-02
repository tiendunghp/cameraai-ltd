import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Zap,
  ZapOff,
  BarChart3,
  Settings,
  RefreshCw,
  Moon,
  Flower2,
  Sun,
  User,
  Sparkles,
  MapPin,
  Clock,
  Sliders,
  Palette,
  Camera,
  Video,
  Check,
  Mic,
  MicOff,
  Grid3X3,
  Crosshair,
  X,
  Pencil,
  Image as ImageIcon,
  Send,
  Upload,
  Eye,
  Cpu
} from 'lucide-react';
import {
  AppSettings,
  AspectRatio,
  BackgroundPresetId,
  BokehStyle,
  CameraBrand,
  CameraMode,
  CaptureFormat,
  CapturedItem,
  FilmProfile,
  FlagshipAISettings,
  GeoStampData,
  ManualSettings,
  PoseCategoryId,
  SeasonEffect
} from '../types';
import { CAMERA_BRANDS, FILM_PROFILES, getProfileById } from '../data/filmProfiles';
import { WebGLColorRenderer, computeHistogram } from '../engine/colorGrading';
import { drawLiveDemoScene } from '../engine/demoScene';
import {
  applyPhotoWatermark,
  drawBrandingWatermark,
  formatCoordCompact,
  formatDateTimeVN,
  resolveEffectiveGeoStamp,
  toDateTimeLocalString
} from '../engine/watermark';
import { analyzeComposition, CompositionAnalysis } from '../engine/compositionAI';
import { AITrackerEngine, TrackingState } from '../engine/aiTracker';
import {
  BACKGROUND_OPTIONS,
  SEASON_OPTIONS,
  applyFourSeasonsEffect,
  applyLiveBackgroundOverlay,
  applyPortraitBokehEffect,
  parseBackgroundCommand,
  parseSeasonCommand
} from '../engine/liveEffects';
import { detectDeviceCapabilities } from '../engine/deviceProfile';
import { Haptics } from '../engine/haptics';
import { useCamera } from '../hooks/useCamera';
import { LiveHistogram } from './LiveHistogram';
import { RulerDial } from './RulerDial';
import { POSE_CATEGORIES, POSE_TEMPLATES, PoseGuideOverlay, PoseTemplate } from './PoseGuideOverlay';
import {
  AlphaAssistantSuggestion,
  analyzeAlphaSceneSuggestion,
  blendRawMultiFrameHDR,
  computeFrameSharpnessScore,
  drawFlagshipTransformedFrame
} from '../engine/flagshipAI';
import { MechanicalRingDial, MechanicalRingTarget } from './MechanicalRingDial';
import { FlagshipAIHubSheet } from './FlagshipAIHubSheet';
import {
  SpeechSessionHandle,
  parseGlobalCameraVoiceCommand,
  startVietnameseVoiceRecognition,
  stripVoiceEndTrigger
} from '../engine/voiceCommander';

interface CameraViewfinderProps {
  settings: AppSettings;
  geo: GeoStampData;
  latestItem: CapturedItem | null;
  onCaptureComplete: (item: CapturedItem) => void;
  onOpenEditor: (item: CapturedItem) => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
  onUpdateWatermark: (next: AppSettings['watermark']) => void;
  onToggleHistogram: () => void;
}

/** Đã chuyển Ảnh RAW & Phơi sáng vào bảng Định dạng để dành chỗ cho Xóa phông & 4 Mùa AI */
const MODES: { id: CameraMode; label: string }[] = [
  { id: 'VIDEO', label: 'Quay phim' },
  { id: 'PHOTO', label: 'Chụp ảnh' },
  { id: 'PORTRAIT', label: 'Xóa phông' },
  { id: 'SEASONS', label: '4 Mùa AI' },
  { id: 'AI STUDIO', label: 'Studio AI' }
];

const SHUTTER_SPEEDS = ['1/4000', '1/2000', '1/1000', '1/500', '1/250', '1/125', '1/60', '1/30', '1/15', '1/4', '1s', '2s'];
const ISO_VALUES = [50, 100, 200, 400, 800, 1600, 3200];

const BOKEH_STYLES: { id: BokehStyle; label: string }[] = [
  { id: 'classic', label: 'Kem mịn' },
  { id: 'rainbow', label: 'Bokeh đa sắc' },
  { id: 'starburst', label: 'Tia sao' },
  { id: 'anamorphic', label: 'Tia điện ảnh' }
];

export const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  settings,
  geo,
  latestItem,
  onCaptureComplete,
  onOpenEditor,
  onOpenGallery,
  onOpenSettings,
  onUpdateWatermark,
  onToggleHistogram
}) => {
  const camera = useCamera();
  const device = useMemo(
    () => detectDeviceCapabilities(settings.deviceTierOverride),
    [settings.deviceTierOverride]
  );

  // Chế độ, định dạng (tích hợp RAW & Phơi sáng dài), tỷ lệ
  const [mode, setMode] = useState<CameraMode>('PHOTO');
  const [format, setFormat] = useState<CaptureFormat>('HEIF 12MP');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('3:4');
  const [showFormatSheet, setShowFormatSheet] = useState(false);
  const [showStampSheet, setShowStampSheet] = useState(false);

  // Giả lập màu theo hãng máy ảnh (Fuji / Leica / Street / Canon / Sony / Nikon)
  const [selectedBrand, setSelectedBrand] = useState<CameraBrand>('Fujifilm');
  const [profileId, setProfileId] = useState<string>('fuji-classic-chrome');
  const [showBrandDrawer, setShowBrandDrawer] = useState<boolean>(true);
  const [profileToast, setProfileToast] = useState<string | null>(null);

  // Xóa phông Bokeh & Tia sáng ống kính
  const [apertureF, setApertureF] = useState<number>(1.4);
  const [bokehStyle, setBokehStyle] = useState<BokehStyle>('rainbow');

  // Biến đổi 4 Mùa AI kiểu máy ảnh Vivo
  const [seasonEffect, setSeasonEffect] = useState<SeasonEffect>('none');

  // Thay đổi Background trực tiếp bằng dòng lệnh / giọng nói
  const [liveBackground, setLiveBackground] = useState<BackgroundPresetId>('none');
  const [showBgSheet, setShowBgSheet] = useState(false);
  const [bgCommandInput, setBgCommandInput] = useState('');
  const [isBgListening, setIsBgListening] = useState(false);

  // Hướng dẫn tạo dáng (Dáng đứng, Dáng ngồi, Hoa, Cầu thang, Nhóm tập thể)
  const [showPoseSheet, setShowPoseSheet] = useState(false);
  const [activePoseCat, setActivePoseCat] = useState<PoseCategoryId>('standing');
  const [activePose, setActivePose] = useState<PoseTemplate | null>(null);

  // Tiêu cự / zoom
  const [zoom, setZoom] = useState<number>(1.0);
  const [showZoomWheel, setShowZoomWheel] = useState<boolean>(false);

  // Chỉnh tay chuyên nghiệp
  const [manual, setManual] = useState<ManualSettings>({
    enabled: false,
    ev: 0,
    iso: 100,
    shutterSpeed: '1/125',
    whiteBalance: 5500,
    focusPeaking: false,
    focusDistance: 0.5,
    naturalLook: true
  });
  const [activeManualParam, setActiveManualParam] = useState<'SHUTTER' | 'ISO' | 'WB' | 'EV'>('SHUTTER');
  const [isDraggingControl, setIsDraggingControl] = useState(false);

  // Khóa nét & Tracking bám mắt AI
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordLocked, setRecordLocked] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [longExpProgress, setLongExpProgress] = useState<number | null>(null);

  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const [trackingState, setTrackingState] = useState<TrackingState>({
    enabled: false,
    status: 'idle',
    x: 0.5,
    y: 0.5,
    eyeX: 0.5,
    eyeY: 0.44,
    eyeLocked: false,
    w: 0.24,
    h: 0.28,
    confidence: 0,
    label: 'Bám mắt AI',
    edgeHint: null
  });
  const trackerRef = useRef<AITrackerEngine | null>(null);

  const [histogram, setHistogram] = useState({
    r: new Array(32).fill(0),
    g: new Array(32).fill(0),
    b: new Array(32).fill(0),
    luma: new Array(32).fill(0)
  });
  const [composition, setComposition] = useState<CompositionAnalysis>({
    scene: 'normal',
    sceneLabel: 'Nhận diện AI',
    suggestion: 'Bố cục tỷ lệ vàng • Chuẩn',
    tiltDeg: 0,
    isLevel: true,
    arrow: 'none',
    goldenTarget: { x: 0.618, y: 0.382 },
    avgBrightness: 0.5
  });

  // ── CAMERA AI 4 HÃNG FLAGSHIP (vivo X300 Ultra · Xiaomi 17 Ultra · Sony 1 VIII · Samsung S26 Ultra) ──
  const [flagship, setFlagship] = useState<FlagshipAISettings>({
    vivoBlueImage: true,
    vivoSports60fps: false,
    vivoCipaStabilizer: true,
    xiaomiHyperAI: true,
    xiaomiMechanicalRing: false,
    sonyAlphaAssistant: true,
    sonyRawMultiFrame: false,
    sonyAutoFraming: false,
    samsungNightography: false,
    samsungImageEnhancer: true
  });
  const [showFlagshipHub, setShowFlagshipHub] = useState(false);
  const [ringTarget, setRingTarget] = useState<MechanicalRingTarget>('ZOOM');
  const [alphaSuggestion, setAlphaSuggestion] = useState<AlphaAssistantSuggestion | null>(null);
  const [alphaDismissedScene, setAlphaDismissedScene] = useState<string>('');

  // ── ĐIỀU KHIỂN GIỌNG NÓI TOÀN DIỆN (HANDS-FREE VOICE COMMANDER) ──
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [showVoiceSheet, setShowVoiceSheet] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const globalVoiceRef = useRef<SpeechSessionHandle | null>(null);

  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLColorRenderer | null>(null);
  const tiltRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const shutterHoldTimerRef = useRef<number | null>(null);
  const shutterStartXRef = useRef<number>(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number; startEv: number } | null>(null);

  const activeProfile: FilmProfile = useMemo(() => getProfileById(profileId), [profileId]);
  const brandProfiles = useMemo(
    () => FILM_PROFILES.filter((p) => p.brand === selectedBrand),
    [selectedBrand]
  );

  // Tự động kích hoạt hiệu ứng hợp lý khi chuyển chế độ
  useEffect(() => {
    if (mode === 'VIDEO') {
      setFormat(device.supportsAppleLog ? 'Apple Log 4K60' : '4K 60fps');
    } else if (mode === 'SEASONS' && seasonEffect === 'none') {
      setSeasonEffect('winter'); // Mặc định mùa đông tuyết rơi kiểu Vivo khi chạm 4 Mùa AI
    } else if (mode === 'PHOTO' && (format === 'Apple Log 4K60' || format === '4K 60fps')) {
      setFormat('HEIF 12MP');
    }
  }, [mode, device.supportsAppleLog, seasonEffect, format]);

  // Thước thủy điện tử
  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number') {
        tiltRef.current = Math.max(-25, Math.min(25, e.gamma * 0.45));
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const showToast = useCallback((msg: string) => {
    setProfileToast(msg);
    window.setTimeout(() => {
      setProfileToast((curr) => (curr === msg ? null : curr));
    }, 1800);
  }, []);

  const selectProfile = useCallback(
    (profile: FilmProfile) => {
      setProfileId(profile.id);
      setSelectedBrand(profile.brand);
      Haptics.dialTick(settings.hapticsEnabled);
      showToast(`${profile.brand} • ${profile.name}`);
    },
    [settings.hapticsEnabled, showToast]
  );

  // Ref đồng bộ trạng thái cho vòng lặp 60fps (chỉ khởi tạo WebGL 1 lần duy nhất -> ổn định tuyệt đối trên iPhone)
  const renderStateRef = useRef({
    isLiveCamera: camera.isLiveCamera,
    facingMode: camera.facingMode,
    activeProfile,
    manual,
    zoom,
    mode,
    apertureF,
    bokehStyle,
    seasonEffect,
    liveBackground,
    watermark: settings.watermark,
    showHistogram: settings.showHistogram,
    aiCompositionEnabled: settings.aiCompositionEnabled,
    trackingEnabled,
    trackedEyeX: trackingState.eyeX,
    trackedEyeY: trackingState.eyeY,
    focusX: focusPoint ? focusPoint.x / 100 : 0.42,
    focusY: focusPoint ? focusPoint.y / 100 : 0.56,
    flagship
  });
  renderStateRef.current = {
    isLiveCamera: camera.isLiveCamera,
    facingMode: camera.facingMode,
    activeProfile,
    manual,
    zoom,
    mode,
    apertureF,
    bokehStyle,
    seasonEffect,
    liveBackground,
    watermark: settings.watermark,
    showHistogram: settings.showHistogram,
    aiCompositionEnabled: settings.aiCompositionEnabled,
    trackingEnabled,
    trackedEyeX: trackingState.eyeX,
    trackedEyeY: trackingState.eyeY,
    focusX: focusPoint ? focusPoint.x / 100 : 0.42,
    focusY: focusPoint ? focusPoint.y / 100 : 0.56,
    flagship
  };

  // Vòng lặp kết xuất 60fps: WebGL2 giả lập màu -> Đổi nền AI -> Xóa phông Bokeh -> 4 Mùa AI -> Logo/Dự án Watermark
  useEffect(() => {
    const displayCanvas = displayCanvasRef.current;
    if (!displayCanvas) return;
    displayCanvas.width = 540;
    displayCanvas.height = 720;
    const dctx = displayCanvas.getContext('2d');

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 540;
    srcCanvas.height = 720;
    sourceCanvasRef.current = srcCanvas;

    const glCanvas = document.createElement('canvas');
    glCanvas.width = 540;
    glCanvas.height = 720;
    glCanvasRef.current = glCanvas;

    const renderer = new WebGLColorRenderer(glCanvas);
    rendererRef.current = renderer;

    const tracker = new AITrackerEngine();
    trackerRef.current = tracker;

    let rafId = 0;
    let lastAnalysis = 0;
    let lastTrack = 0;
    const startMs = performance.now();

    const renderFrame = (now: number) => {
      const st = renderStateRef.current;
      const tSec = (now - startMs) * 0.001;
      const sctx = srcCanvas.getContext('2d');
      const video = camera.videoRef.current;

      if (sctx) {
        if (st.isLiveCamera && video && video.readyState >= 2 && video.videoWidth > 0) {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const targetAspect = srcCanvas.width / srcCanvas.height;
          const srcAspect = vw / vh;
          let cropW = vw;
          let cropH = vh;
          if (srcAspect > targetAspect) cropW = vh * targetAspect;
          else cropH = vw / targetAspect;
          const effZoom = Math.max(1.0, st.zoom);
          const zw = cropW / effZoom;
          const zh = cropH / effZoom;
          const sx = (vw - zw) * 0.5;
          const sy = (vh - zh) * 0.5;
          try {
            sctx.drawImage(video, sx, sy, zw, zh, 0, 0, srcCanvas.width, srcCanvas.height);
          } catch {
            // Bỏ qua frame video chưa sẵn sàng
          }
        } else {
          drawLiveDemoScene(srcCanvas, tSec, st.zoom);
        }
      }

      const effectiveParams = st.manual.naturalLook
        ? { ...st.activeProfile.params, sharpness: Math.min(st.activeProfile.params.sharpness, -0.05) }
        : st.activeProfile.params;

      const isoEv = st.manual.enabled ? Math.log2(st.manual.iso / 100) * 0.16 : 0;

      // 1. WebGL2 giả lập màu Fujifilm / Leica / Street / Canon / Sony / Nikon
      renderer.render(srcCanvas, {
        params: effectiveParams,
        intensity: 1.0,
        evOffset: st.manual.ev + isoEv,
        wbKelvin: st.manual.enabled ? st.manual.whiteBalance : 5500,
        focusPeaking: st.manual.focusPeaking,
        mirrorX: st.isLiveCamera && st.facingMode === 'user'
      });

      // 2. Hợp nhất lên khung ngắm hiển thị (tích hợp CIPA 7.0 + Auto Framing + Nightography F1.4 + BlueImage + AI Enhancer)
      if (dctx) {
        const activeFocusX = st.trackingEnabled ? st.trackedEyeX : st.focusX;
        const activeFocusY = st.trackingEnabled ? st.trackedEyeY : st.focusY;

        drawFlagshipTransformedFrame(dctx, glCanvas, displayCanvas.width, displayCanvas.height, {
          cipaEnabled: st.flagship.vivoCipaStabilizer,
          cipaTiltDeg: tiltRef.current,
          autoFramingEnabled: st.flagship.sonyAutoFraming,
          subjectX: activeFocusX,
          subjectY: activeFocusY,
          nightographyEnabled: st.flagship.samsungNightography,
          blueImageEnabled: st.flagship.vivoBlueImage,
          samsungEnhancerEnabled: st.flagship.samsungImageEnhancer,
          zoom: st.zoom
        });

        // 2a. Đổi nền trực tiếp trên màn hình chụp
        if (st.liveBackground !== 'none') {
          applyLiveBackgroundOverlay(dctx, glCanvas, st.liveBackground, activeFocusX, activeFocusY, tSec);
        }

        // 2b. Chụp xóa phông, Bokeh đa sắc & Tia sáng ống kính
        if (st.mode === 'PORTRAIT') {
          applyPortraitBokehEffect(
            dctx,
            displayCanvas,
            st.apertureF,
            st.bokehStyle,
            activeFocusX,
            activeFocusY,
            tSec
          );
        }

        // 2c. Biến đổi 4 Mùa AI chân thật (lá/hoa/tuyết bám tự nhiên trên các gờ bề mặt thật & phủ mặt đường live 60fps)
        if (st.seasonEffect !== 'none') {
          applyFourSeasonsEffect(
            dctx,
            displayCanvas.width,
            displayCanvas.height,
            st.seasonEffect,
            tSec,
            glCanvas
          );
        }

        // 2d. Chèn Logo, Tên dự án & Ghi chú trực tiếp lên màn hình và video quay
        drawBrandingWatermark(dctx, displayCanvas.width, displayCanvas.height, st.watermark);
      }

      // 3. Tracking AI bám mắt chủ thể liên tục (~16Hz)
      if (st.trackingEnabled && now - lastTrack > 65) {
        lastTrack = now;
        const tracked = tracker.update(glCanvas);
        setTrackingState(tracked);
      }

      // 4. Biểu đồ sáng & AI Bố cục (mỗi 450ms, 0 cấp phát canvas mới)
      if (now - lastAnalysis > 450) {
        lastAnalysis = now;
        if (st.showHistogram) {
          setHistogram(computeHistogram(displayCanvas, 32));
        }
        if (st.aiCompositionEnabled) {
          const tilt = tiltRef.current !== 0 ? tiltRef.current : Math.sin(now * 0.0005) * 1.1;
          setComposition(analyzeComposition(displayCanvas, tilt));
        }
        if (st.flagship.sonyAlphaAssistant) {
          setAlphaSuggestion(analyzeAlphaSceneSuggestion(glCanvas, st.trackingEnabled));
        } else {
          setAlphaSuggestion(null);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      renderer.dispose();
    };
  }, [camera.videoRef]);

  const buildCroppedFrame = useCallback((): HTMLCanvasElement | null => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return null;
    const w = canvas.width;
    const h = canvas.height;
    let outW = w;
    let outH = h;
    if (aspectRatio === '1:1') {
      outW = w;
      outH = w;
    } else if (aspectRatio === '16:9') {
      outW = w;
      outH = Math.round((w * 9) / 16);
    }
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    const sy = Math.round((h - outH) * 0.5);
    ctx.drawImage(canvas, 0, sy, outW, outH, 0, 0, outW, outH);
    return out;
  }, [aspectRatio]);

  const finalizeRef = useRef<(rawCanvas: HTMLCanvasElement, extraTags: string[]) => void>(() => {});

  const capturePhoto = useCallback(async () => {
    Haptics.shutterRelease(settings.hapticsEnabled);

    if (format === 'Phơi sáng dài AI') {
      const frames: HTMLCanvasElement[] = [];
      const total = 10;
      for (let i = 0; i < total; i++) {
        setLongExpProgress(Math.round(((i + 1) / total) * 100));
        const frame = buildCroppedFrame();
        if (frame) frames.push(frame);
        await new Promise((r) => setTimeout(r, 120));
      }
      setLongExpProgress(null);
      if (frames.length === 0) return;

      const merged = document.createElement('canvas');
      merged.width = frames[0].width;
      merged.height = frames[0].height;
      const mctx = merged.getContext('2d');
      if (mctx) {
        mctx.globalAlpha = 1;
        mctx.drawImage(frames[0], 0, 0);
        for (let i = 1; i < frames.length; i++) {
          mctx.globalAlpha = 1 / (i + 1);
          mctx.drawImage(frames[i], 0, 0);
        }
        mctx.globalAlpha = 1;
      }
      finalizeRef.current(merged, ['Phơi sáng dài AI']);
      return;
    }

    // Sony Xperia 1 VIII: Xử lý đa khung hình RAW (16mm / 24mm / 70mm) khử nhiễu & mở rộng HDR
    if (format === 'RAW Đa khung AI' || flagship.sonyRawMultiFrame) {
      const frames: HTMLCanvasElement[] = [];
      const total = 6;
      for (let i = 0; i < total; i++) {
        setLongExpProgress(Math.round(((i + 1) / total) * 100));
        const frame = buildCroppedFrame();
        if (frame) frames.push(frame);
        await new Promise((r) => setTimeout(r, 45));
      }
      setLongExpProgress(null);
      const stacked = blendRawMultiFrameHDR(frames);
      if (stacked) {
        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 180);
        finalizeRef.current(stacked, ['Sony RAW Đa khung HDR']);
        return;
      }
    }

    // vivo X300 Ultra: Chụp thể thao siêu nét 60fps — chụp liên thanh 6 khung & chọn khung nét nhất không nhòe
    if (flagship.vivoSports60fps) {
      let bestFrame: HTMLCanvasElement | null = null;
      let bestScore = -1;
      for (let i = 0; i < 6; i++) {
        const f = buildCroppedFrame();
        if (f) {
          const score = computeFrameSharpnessScore(f);
          if (score > bestScore) {
            bestScore = score;
            bestFrame = f;
          }
        }
        await new Promise((r) => setTimeout(r, 18));
      }
      if (bestFrame) {
        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 160);
        finalizeRef.current(bestFrame, ['vivo Thể thao 60fps']);
        showToast('vivo 60fps • Đã bắt khung nét nhất không nhòe');
        return;
      }
    }

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 200);

    const frame = buildCroppedFrame();
    if (!frame) return;
    const extraFlagshipTags = [
      flagship.vivoBlueImage ? 'BlueImage' : '',
      flagship.samsungNightography ? 'Nightography F1.4' : '',
      flagship.xiaomiHyperAI ? 'HyperAI' : ''
    ].filter(Boolean);
    finalizeRef.current(frame, extraFlagshipTags);
  }, [format, flagship, buildCroppedFrame, settings.hapticsEnabled]);

  const finalizeCapturedPhoto = useCallback(
    (rawCanvas: HTMLCanvasElement, extraTags: string[]) => {
      const originalDataUrl = rawCanvas.toDataURL('image/jpeg', 0.94);
      const lensObj =
        device.lenses.reduce((prev, curr) =>
          Math.abs(curr.zoom - zoom) < Math.abs(prev.zoom - zoom) ? curr : prev
        ) || device.lenses[1];
      const focalMm = `${Math.round(24 * zoom)}mm`;
      const lensLabel = zoom === lensObj.zoom ? lensObj.mm : focalMm;

      const effectiveGeo = resolveEffectiveGeoStamp({ ...geo, timestamp: new Date() }, settings.watermark);

      const stamped = applyPhotoWatermark(rawCanvas, {
        geo: effectiveGeo,
        profile: activeProfile,
        lensLabel: mode === 'PORTRAIT' ? `${lensLabel} f/${apertureF.toFixed(1)}` : lensLabel,
        iso: manual.iso,
        shutterSpeed: format === 'Phơi sáng dài AI' ? '2.0s AI' : manual.shutterSpeed,
        settings: settings.watermark
      });

      const dt = formatDateTimeVN(effectiveGeo.timestamp);
      const modeTags = [
        activeProfile.brand,
        mode === 'PORTRAIT' ? `Xóa phông f/${apertureF.toFixed(1)}` : '',
        seasonEffect !== 'none' ? SEASON_OPTIONS.find((s) => s.id === seasonEffect)?.label || '' : '',
        liveBackground !== 'none' ? 'Đổi nền AI' : '',
        ...extraTags
      ].filter(Boolean);

      const item: CapturedItem = {
        id: `cap_${Date.now()}`,
        kind: 'photo',
        dataUrl: stamped.toDataURL('image/jpeg', 0.93),
        originalDataUrl,
        createdAt: dt.full,
        format,
        aspectRatio,
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        brand: activeProfile.brand,
        lensLabel,
        iso: manual.iso,
        shutterSpeed: format === 'Phơi sáng dài AI' ? '2.0s' : manual.shutterSpeed,
        ev: manual.ev,
        gps: {
          lat: effectiveGeo.latitude,
          lng: effectiveGeo.longitude,
          locationLabel: effectiveGeo.locationLabel
        },
        aiTags: Array.from(new Set(modeTags)),
        isBestShot: composition.isLevel
      };

      onCaptureComplete(item);
      if (mode === 'AI STUDIO') {
        onOpenEditor(item);
      } else {
        showToast(`Đã lưu • ${activeProfile.brand} ${activeProfile.shortName}`);
      }
    },
    [
      device.lenses, zoom, geo, activeProfile, manual.iso, manual.shutterSpeed, manual.ev,
      mode, apertureF, seasonEffect, liveBackground, settings.watermark,
      composition.isLevel, format, aspectRatio, onCaptureComplete, onOpenEditor, showToast
    ]
  );

  finalizeRef.current = finalizeCapturedPhoto;

  // Quay video trực tiếp từ canvas đã ghép màu, đổi nền, 4 mùa & Logo/Dự án/Ghi chú watermark!
  const startVideoRecording = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || isRecording) return;
    Haptics.shutterRelease(settings.hapticsEnabled);
    try {
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm'
      });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const effGeo = resolveEffectiveGeoStamp({ ...geo, timestamp: new Date() }, settings.watermark);
        const dt = formatDateTimeVN(effGeo.timestamp);
        onCaptureComplete({
          id: `vid_${Date.now()}`,
          kind: 'video',
          dataUrl: url,
          originalDataUrl: url,
          createdAt: dt.full,
          format,
          aspectRatio,
          profileId: activeProfile.id,
          profileName: activeProfile.name,
          brand: activeProfile.brand,
          lensLabel: `${Math.round(24 * zoom)}mm`,
          iso: manual.iso,
          shutterSpeed: '1/120',
          ev: manual.ev,
          gps: {
            lat: effGeo.latitude,
            lng: effGeo.longitude,
            locationLabel: effGeo.locationLabel
          },
          aiTags: ['Quay phim', activeProfile.brand, settings.watermark.showLogo ? 'Có Logo' : 'Màu trực tiếp'],
          durationSec: recordSeconds
        });
        showToast('Đã lưu video kèm màu giả lập & watermark!');
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      showToast('Đang quay mô phỏng Video');
      setIsRecording(true);
    }
  }, [
    isRecording, settings.hapticsEnabled, settings.watermark,
    format, aspectRatio, activeProfile, zoom, manual.iso, manual.ev,
    geo, recordSeconds, onCaptureComplete, showToast
  ]);

  const stopVideoRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordLocked(false);
  }, []);

  // Thực thi lệnh đổi Background hoặc 4 Mùa bằng dòng lệnh / giọng nói trực tiếp trên màn hình chụp
  const applyVoiceOrTextCameraCommand = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const bg = parseBackgroundCommand(clean);
    const season = parseSeasonCommand(clean);
    if (bg) {
      setLiveBackground(bg.id);
      Haptics.aiSuccess(settings.hapticsEnabled);
      showToast(bg.id === 'none' ? 'Đã khôi phục nền gốc' : `Đổi nền AI: ${bg.label}`);
      setBgCommandInput('');
      return;
    }
    if (season) {
      setSeasonEffect(season);
      Haptics.aiSuccess(settings.hapticsEnabled);
      const opt = SEASON_OPTIONS.find((s) => s.id === season);
      showToast(`4 Mùa AI: ${opt?.icon || ''} ${opt?.label || ''}`);
      setBgCommandInput('');
      return;
    }
    // Mặc định áp nền phù hợp theo cảm hứng văn bản
    setLiveBackground('beach-sunset');
    showToast(`Đổi nền AI theo lệnh: ${clean}`);
    setBgCommandInput('');
  };

  const bgVoiceRef = useRef<SpeechSessionHandle | null>(null);

  const toggleBgVoiceMic = () => {
    if (isBgListening) {
      bgVoiceRef.current?.stop();
      bgVoiceRef.current = null;
      setIsBgListening(false);
      return;
    }
    setIsBgListening(true);
    showToast('🎙️ Nói tên nền + "Hết" (VD: "Biển hoàng hôn hết")');
    bgVoiceRef.current = startVietnameseVoiceRecognition({
      onInterim: (t) => setBgCommandInput(t),
      onFinal: (transcript) => {
        setIsBgListening(false);
        bgVoiceRef.current = null;
        setBgCommandInput(transcript);
        applyVoiceOrTextCameraCommand(transcript);
        setShowBgSheet(false);
      },
      onError: (msg) => {
        setIsBgListening(false);
        bgVoiceRef.current = null;
        showToast(msg);
      },
      onEnd: () => {
        setIsBgListening(false);
        bgVoiceRef.current = null;
      }
    });
  };

  // Tải ảnh Logo tùy chỉnh cho Watermark
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateWatermark({
          ...settings.watermark,
          showLogo: true,
          logoDataUrl: reader.result
        });
        showToast('Đã chèn Logo lên ảnh & video');
      }
    };
    reader.readAsDataURL(file);
  };

  // Chạm khung ngắm: Khóa nét / Bám mắt chủ thể / Kéo dọc EV / Vuốt ngang đổi màu
  const handleViewfinderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    swipeStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now(), startEv: manual.ev };
    const rx = ((e.clientX - rect.left) / rect.width) * 100;
    const ry = ((e.clientY - rect.top) / rect.height) * 100;
    const normX = Math.max(0.1, Math.min(0.9, rx / 100));
    const normY = Math.max(0.1, Math.min(0.9, ry / 100));
    setFocusPoint({ x: Math.max(12, Math.min(88, rx)), y: Math.max(12, Math.min(88, ry)) });

    if (trackingEnabled && glCanvasRef.current && trackerRef.current) {
      const locked = trackerRef.current.lockTargetAt(glCanvasRef.current, normX, normY);
      setTrackingState(locked);
      Haptics.lensSwitch(settings.hapticsEnabled);
      showToast('Eye-AF • Đã khóa bám theo mắt chủ thể');
    }
  };

  const handleViewfinderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      setIsDraggingControl(true);
      const nextEv = Math.max(-2.0, Math.min(2.0, Number((start.startEv - dy / 90).toFixed(1))));
      if (nextEv !== manual.ev) {
        Haptics.dialTick(settings.hapticsEnabled);
        setManual((m) => ({ ...m, ev: nextEv }));
      }
    }
  };

  const handleViewfinderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setIsDraggingControl(false);
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const idx = FILM_PROFILES.findIndex((p) => p.id === profileId);
      const nextIdx =
        dx < 0 ? (idx + 1) % FILM_PROFILES.length : (idx - 1 + FILM_PROFILES.length) % FILM_PROFILES.length;
      selectProfile(FILM_PROFILES[nextIdx]);
    }
  };

  const handleShutterDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    shutterStartXRef.current = e.clientX;
    if (mode === 'VIDEO') return;
    shutterHoldTimerRef.current = window.setTimeout(() => startVideoRecording(), 360);
  };

  const handleShutterMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isRecording && mode !== 'VIDEO' && e.clientX - shutterStartXRef.current > 46) {
      setRecordLocked(true);
      Haptics.lensSwitch(settings.hapticsEnabled);
    }
  };

  const handleShutterUp = () => {
    if (shutterHoldTimerRef.current) {
      window.clearTimeout(shutterHoldTimerRef.current);
      shutterHoldTimerRef.current = null;
    }
    if (mode === 'VIDEO') {
      if (isRecording) stopVideoRecording();
      else startVideoRecording();
      return;
    }
    if (isRecording && !recordLocked) {
      stopVideoRecording();
      return;
    }
    if (!isRecording) capturePhoto();
  };

  const effectiveGeo = useMemo(
    () => resolveEffectiveGeoStamp(geo, settings.watermark),
    [geo, settings.watermark]
  );
  const dt = formatDateTimeVN(effectiveGeo.timestamp);
  const coordStr = formatCoordCompact(effectiveGeo.latitude, effectiveGeo.longitude);
  const shutterIdx = Math.max(0, SHUTTER_SPEEDS.indexOf(manual.shutterSpeed));
  const isoIdx = Math.max(0, ISO_VALUES.indexOf(manual.iso));
  const formatDuration = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const mattePct = aspectRatio === '1:1' ? 12.5 : aspectRatio === '16:9' ? 22 : 0;

  const shortFormatPill =
    format === 'Phơi sáng dài AI'
      ? 'Phơi sáng'
      : format === 'RAW Đa khung AI'
        ? 'RAW+HDR'
        : format === 'ProRAW 48MP'
          ? 'RAW 48MP'
          : format === 'RAW 12MP'
            ? 'RAW 12MP'
            : format === 'Apple Log 4K60'
              ? 'LOG 4K60'
              : format.split(' ')[0];

  const executeGlobalVoiceCommand = useCallback(
    (spokenText: string) => {
      const cmd = parseGlobalCameraVoiceCommand(spokenText);
      Haptics.aiSuccess(settings.hapticsEnabled);
      setVoiceFeedback(cmd.summary);
      showToast(`🎙️ ${cmd.summary}`);

      if (cmd.setMode) setMode(cmd.setMode);
      if (cmd.setSeason !== undefined) setSeasonEffect(cmd.setSeason);
      if (cmd.setBackground !== undefined) setLiveBackground(cmd.setBackground);
      if (cmd.setProfileId) selectProfile(getProfileById(cmd.setProfileId));
      if (cmd.setZoom !== undefined) setZoom(cmd.setZoom);
      if (cmd.setTracking !== undefined) {
        setTrackingEnabled(cmd.setTracking);
        if (cmd.setTracking && glCanvasRef.current && trackerRef.current) {
          trackerRef.current.reset();
          setTrackingState(trackerRef.current.autoLockSubject(glCanvasRef.current));
        } else {
          trackerRef.current?.reset();
          setTrackingState((s) => ({ ...s, enabled: false, status: 'idle' }));
        }
      }
      if (cmd.setPoseCategory) {
        if (cmd.setPoseCategory === 'off') {
          setActivePose(null);
        } else {
          setActivePoseCat(cmd.setPoseCategory);
          const firstPose = POSE_TEMPLATES.find((p) => p.category === cmd.setPoseCategory) || null;
          setActivePose(firstPose);
        }
      }
      if (
        cmd.setMechanicalRing !== undefined ||
        cmd.setSports60fps !== undefined ||
        cmd.setNightography !== undefined ||
        cmd.setCipa !== undefined ||
        cmd.setAutoFraming !== undefined ||
        cmd.setRawMultiFrame !== undefined
      ) {
        setFlagship((prev) => ({
          ...prev,
          ...(cmd.setMechanicalRing !== undefined ? { xiaomiMechanicalRing: cmd.setMechanicalRing } : {}),
          ...(cmd.setSports60fps !== undefined ? { vivoSports60fps: cmd.setSports60fps } : {}),
          ...(cmd.setNightography !== undefined ? { samsungNightography: cmd.setNightography } : {}),
          ...(cmd.setCipa !== undefined ? { vivoCipaStabilizer: cmd.setCipa } : {}),
          ...(cmd.setAutoFraming !== undefined ? { sonyAutoFraming: cmd.setAutoFraming } : {}),
          ...(cmd.setRawMultiFrame !== undefined ? { sonyRawMultiFrame: cmd.setRawMultiFrame } : {})
        }));
      }
      if (cmd.flipCamera) camera.flipCamera();
      if (cmd.toggleFlash) camera.toggleTorch();
      if (cmd.openSettings) onOpenSettings();
      if (cmd.openGallery) onOpenGallery();
      if (cmd.openFlagshipHub) setShowFlagshipHub(true);
      if (cmd.stopVideo && isRecording) stopVideoRecording();
      if (cmd.startVideo && !isRecording) window.setTimeout(() => startVideoRecording(), 180);
      if (cmd.capturePhoto) window.setTimeout(() => capturePhoto(), 180);
    },
    [
      settings.hapticsEnabled,
      showToast,
      selectProfile,
      camera,
      onOpenSettings,
      onOpenGallery,
      isRecording,
      stopVideoRecording,
      startVideoRecording,
      capturePhoto
    ]
  );

  const toggleGlobalVoiceMic = useCallback(() => {
    if (isVoiceActive) {
      globalVoiceRef.current?.stop();
      globalVoiceRef.current = null;
      setIsVoiceActive(false);
      return;
    }
    Haptics.dialTick(settings.hapticsEnabled);
    setShowVoiceSheet(true);
    setIsVoiceActive(true);
    setVoiceFeedback('🎙️ Đang nghe... Nói lệnh rồi đọc chữ "Hết" để thực thi ngay (VD: "Đổi nền biển hoàng hôn hết")');
    globalVoiceRef.current = startVietnameseVoiceRecognition({
      onInterim: (t) => setVoiceDraft(t),
      onFinal: (t) => {
        setIsVoiceActive(false);
        globalVoiceRef.current = null;
        setVoiceDraft('');
        setShowVoiceSheet(false);
        executeGlobalVoiceCommand(t);
      },
      onError: (errMsg) => {
        setIsVoiceActive(false);
        globalVoiceRef.current = null;
        setVoiceFeedback(errMsg);
      },
      onEnd: () => {
        setIsVoiceActive(false);
        globalVoiceRef.current = null;
      }
    });
  }, [isVoiceActive, settings.hapticsEnabled, executeGlobalVoiceCommand]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)'
      }}
    >
      {/* Thẻ video 1px luôn giải mã luồng camera thật trên iOS Safari */}
      <video
        ref={camera.videoRef}
        playsInline
        muted
        autoPlay
        style={{
          position: 'fixed',
          width: 1,
          height: 1,
          opacity: 0.001,
          pointerEvents: 'none',
          left: -10,
          top: -10
        }}
      />

      {/* ══════════════════════════════════════════════════
          TẦNG 1: THANH TRẠNG THÁI TRÊN CÙNG (3 CỘT CÂN ĐỐI)
         ══════════════════════════════════════════════════ */}
      <div
        className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
        style={{
          height: 46,
          padding: '5px 12px',
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 6,
          zIndex: 20,
          flexShrink: 0
        }}
      >
        {/* Trái: Định dạng (tích hợp Ảnh RAW & Phơi sáng dài) */}
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              setShowFormatSheet(true);
            }}
            className="glass-pill"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '5px 9px',
              borderRadius: 10,
              color: '#f8fafc',
              fontSize: 10.8,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              cursor: 'pointer'
            }}
          >
            <span style={{ color: '#f5b82e' }}>{shortFormatPill}</span>
            <span style={{ opacity: 0.45 }}>•</span>
            <span>{aspectRatio}</span>
          </button>
        </div>

        {/* Giữa: CameraAi.LTD + Thước thủy điện tử hoặc bộ đếm quay phim */}
        {isRecording ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 99,
              background: 'rgba(239, 68, 68, 0.24)',
              border: '1px solid rgba(239, 68, 68, 0.55)',
              fontSize: 11.5,
              fontWeight: 700
            }}
          >
            <span className="rec-blink" style={{ width: 7, height: 7, borderRadius: '50%', background: '#ef4444' }} />
            <span className="mono-num">{formatDuration(recordSeconds)}</span>
            {settings.audioFocusEnabled && <Mic size={11} color="#f5b82e" />}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'rgba(255,255,255,0.9)', whiteSpace: 'nowrap' }}>
              {composition.scene === 'night' ? (
                <Moon size={11} color="#f5b82e" />
              ) : composition.scene === 'macro' ? (
                <Flower2 size={11} color="#34d399" />
              ) : composition.scene === 'bright' ? (
                <Sun size={11} color="#fbbf24" />
              ) : composition.scene === 'portrait' ? (
                <User size={11} color="#38bdf8" />
              ) : (
                <Sparkles size={11} color="#f5b82e" />
              )}
              <span style={{ fontWeight: 700 }}>CameraAi.LTD</span>
            </div>
            <div style={{ position: 'relative', width: 46, height: 5, display: 'grid', placeItems: 'center' }}>
              <div style={{ width: '100%', height: 1, background: 'rgba(255,255,255,0.22)' }} />
              <div
                style={{
                  position: 'absolute',
                  width: 24,
                  height: 1.5,
                  borderRadius: 2,
                  background: composition.isLevel ? '#34d399' : '#f5b82e',
                  transform: `rotate(${composition.tiltDeg}deg)`,
                  transition: 'transform 120ms linear, background 150ms ease'
                }}
              />
            </div>
          </div>
        )}

        {/* Phải: Flash + Biểu đồ sáng + Cài đặt */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }}>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              camera.toggleTorch();
            }}
            className="glass-pill"
            title="Đèn Flash"
            style={{ ...topBtnStyle, color: camera.torchEnabled ? '#f5b82e' : 'rgba(255,255,255,0.85)' }}
          >
            {camera.torchEnabled ? <Zap size={14} fill="#f5b82e" /> : <ZapOff size={14} />}
          </button>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              onToggleHistogram();
            }}
            className="glass-pill"
            title="Biểu đồ sáng (Histogram)"
            style={{ ...topBtnStyle, color: settings.showHistogram ? '#f5b82e' : 'rgba(255,255,255,0.75)' }}
          >
            <BarChart3 size={14} />
          </button>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              onOpenSettings();
            }}
            className="glass-pill"
            title="Cài đặt"
            style={topBtnStyle}
          >
            <Settings size={14} />
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          TẦNG 2: KHUNG NGẮM TƯƠNG TÁC TRỰC TIẾP
         ══════════════════════════════════════════════════ */}
      <div
        onPointerDown={handleViewfinderPointerDown}
        onPointerMove={handleViewfinderPointerMove}
        onPointerUp={handleViewfinderPointerUp}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          margin: '0 6px',
          borderRadius: 20,
          overflow: 'hidden',
          background: '#050507',
          touchAction: 'none'
        }}
      >
        <canvas
          ref={displayCanvasRef}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />

        {/* Viền mờ tỷ lệ 1:1 / 16:9 */}
        {mattePct > 0 && (
          <>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: `${mattePct}%`, background: 'rgba(0,0,0,0.62)', borderBottom: '1px solid rgba(255,255,255,0.2)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${mattePct}%`, background: 'rgba(0,0,0,0.62)', borderTop: '1px solid rgba(255,255,255,0.2)', pointerEvents: 'none' }} />
          </>
        )}

        {/* Lưới bố cục 3x3 */}
        {settings.showGrid && (
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.16)' }} />
          </div>
        )}

        {/* Hướng dẫn tạo dáng (Pose Guide SVG Overlay) */}
        {activePose && <PoseGuideOverlay pose={activePose} />}

        {/* Thanh công cụ nhanh trên khung ngắm (Màu phim | Bám mắt AI | Tạo dáng | Đổi nền AI) */}
        <div
          className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
          style={{
            position: 'absolute',
            top: 9,
            left: 9,
            right: 9,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            pointerEvents: 'none',
            zIndex: 16
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 5, pointerEvents: 'auto' }}>
            {/* Nhãn màu giả lập đang chạy */}
            <div
              className="glass-pill"
              style={{
                padding: '4px 10px',
                borderRadius: 99,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 10.5,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setShowBrandDrawer((v) => !v);
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: activeProfile.badgeColor, boxShadow: `0 0 8px ${activeProfile.badgeColor}` }} />
              <span style={{ color: 'rgba(255,255,255,0.72)' }}>{activeProfile.brand}</span>
              <span style={{ color: '#fff' }}>{activeProfile.name}</span>
            </div>

            {/* 3 nút AI nhanh 1 chạm: Bám mắt AI | Tạo dáng | Đổi nền AI */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !trackingEnabled;
                  setTrackingEnabled(next);
                  Haptics.lensSwitch(settings.hapticsEnabled);
                  if (next && glCanvasRef.current && trackerRef.current) {
                    trackerRef.current.reset();
                    const locked = trackerRef.current.autoLockSubject(glCanvasRef.current);
                    setTrackingState(locked);
                    showToast('Bám mắt AI (Eye-AF): Bật');
                  } else {
                    trackerRef.current?.reset();
                    setTrackingState((s) => ({ ...s, enabled: false, status: 'idle' }));
                    showToast('Bám mắt AI: Tắt');
                  }
                }}
                className="glass-pill"
                style={{
                  ...miniFeaturePill,
                  borderColor: trackingEnabled ? '#34d399' : 'rgba(255,255,255,0.16)',
                  background: trackingEnabled ? 'rgba(16,185,129,0.24)' : 'rgba(14,14,18,0.72)',
                  color: trackingEnabled ? '#6ee7b7' : '#f1f5f9'
                }}
              >
                <Eye size={11} />
                <span>{trackingEnabled ? 'Bám mắt: Bật' : 'Bám mắt AI'}</span>
              </button>

              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  Haptics.dialTick(settings.hapticsEnabled);
                  setShowPoseSheet(true);
                }}
                className="glass-pill"
                style={{
                  ...miniFeaturePill,
                  borderColor: activePose ? '#f5b82e' : 'rgba(255,255,255,0.16)',
                  background: activePose ? 'rgba(245,184,46,0.22)' : 'rgba(14,14,18,0.72)',
                  color: activePose ? '#fef08a' : '#f1f5f9'
                }}
              >
                <User size={11} />
                <span>{activePose ? 'Tạo dáng: Bật' : 'Tạo dáng'}</span>
              </button>

              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  Haptics.dialTick(settings.hapticsEnabled);
                  setShowBgSheet(true);
                }}
                className="glass-pill"
                style={{
                  ...miniFeaturePill,
                  borderColor: liveBackground !== 'none' ? '#38bdf8' : 'rgba(255,255,255,0.16)',
                  background: liveBackground !== 'none' ? 'rgba(56,189,248,0.22)' : 'rgba(14,14,18,0.72)',
                  color: liveBackground !== 'none' ? '#bae6fd' : '#f1f5f9'
                }}
              >
                <ImageIcon size={11} />
                <span>{liveBackground !== 'none' ? 'Nền AI: Bật' : 'Đổi nền AI'}</span>
              </button>

              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  Haptics.dialTick(settings.hapticsEnabled);
                  setShowFlagshipHub(true);
                }}
                className="glass-pill"
                style={{
                  ...miniFeaturePill,
                  borderColor: '#f5b82e',
                  background: 'rgba(245,184,46,0.2)',
                  color: '#fde68a'
                }}
              >
                <Cpu size={11} />
                <span>4 Hãng AI</span>
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 5,
              pointerEvents: 'auto',
              marginTop:
                settings.watermark.enabled &&
                ((settings.watermark.showLogo && settings.watermark.logoDataUrl) ||
                  (settings.watermark.showProjectName && settings.watermark.projectName.trim()) ||
                  (settings.watermark.showNote && settings.watermark.customNote.trim()))
                  ? 52
                  : 0
            }}
          >
            {settings.showHistogram && <LiveHistogram data={histogram} />}
          </div>
        </div>

        {/* Cụm nút nhanh góc dưới phải (Vùng ngón cái): Ra lệnh Giọng nói & Bật Camera */}
        {!isDraggingControl && (
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              right: 10,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 6,
              zIndex: 16
            }}
          >
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                toggleGlobalVoiceMic();
              }}
              className="glass-pill"
              style={{
                padding: '6px 10px',
                borderRadius: 99,
                fontSize: 10.5,
                fontWeight: 700,
                borderColor: isVoiceActive ? '#ef4444' : 'rgba(52,211,153,0.65)',
                background: isVoiceActive ? 'rgba(239,68,68,0.34)' : 'rgba(10,24,20,0.82)',
                color: isVoiceActive ? '#fecaca' : '#6ee7b7',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(0,0,0,0.45)'
              }}
            >
              {isVoiceActive ? <MicOff size={12} /> : <Mic size={12} />}
              <span>{isVoiceActive ? 'Đang nghe...' : 'Giọng nói'}</span>
            </button>

            {!camera.isLiveCamera && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  camera.retryCamera();
                }}
                className="glass-pill"
                style={{
                  padding: '4px 9px',
                  borderRadius: 99,
                  fontSize: 10,
                  fontWeight: 600,
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer'
                }}
              >
                <Camera size={11} />
                Bật Camera
              </button>
            )}
          </div>
        )}

        {/* Sony Xperia 1 VIII — Trợ lý sáng tạo AI Camera Assistant (1 chạm áp dụng màu + tiêu cự + chế độ) */}
        {flagship.sonyAlphaAssistant &&
          alphaSuggestion &&
          alphaDismissedScene !== alphaSuggestion.sceneLabel &&
          !isDraggingControl &&
          !activePose && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                Haptics.aiSuccess(settings.hapticsEnabled);
                const recProf = getProfileById(alphaSuggestion.profileId);
                selectProfile(recProf);
                setZoom(alphaSuggestion.recommendedZoom);
                if (alphaSuggestion.recommendedMode !== mode) {
                  setMode(alphaSuggestion.recommendedMode);
                }
                if (alphaSuggestion.recommendedBokeh) {
                  setBokehStyle(alphaSuggestion.recommendedBokeh);
                }
                if (alphaSuggestion.enableNightography) {
                  setFlagship((f) => ({ ...f, samsungNightography: true }));
                }
                setAlphaDismissedScene(alphaSuggestion.sceneLabel);
                showToast(`Alpha AI: ${alphaSuggestion.profileName} • ${alphaSuggestion.recommendedMm}`);
              }}
              className="glass-pill"
              style={{
                position: 'absolute',
                top: 124,
                left: '50%',
                transform: 'translateX(-50%)',
                maxWidth: '90%',
                padding: '4px 10px',
                borderRadius: 99,
                border: '1px solid rgba(168,85,247,0.58)',
                background: 'rgba(18, 12, 30, 0.84)',
                color: '#e9d5ff',
                fontSize: 9.8,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                zIndex: 15
              }}
            >
              <Sparkles size={10} color="#c084fc" style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Alpha AI: {alphaSuggestion.sceneLabel} → {alphaSuggestion.profileName} {alphaSuggestion.recommendedMm}
              </span>
            </button>
          )}

        {/* AI Composition Guide */}
        {settings.aiCompositionEnabled && !isDraggingControl && !activePose && (
          <div
            className="glass-pill"
            style={{
              position: 'absolute',
              top: 98,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '3px 10px',
              borderRadius: 99,
              fontSize: 10,
              fontWeight: 600,
              color: composition.isLevel ? '#6ee7b7' : '#fde68a',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              zIndex: 14
            }}
          >
            {composition.arrow === 'left' && '← '}
            {composition.arrow === 'right' && '→ '}
            {composition.arrow === 'down' && '↓ '}
            {composition.suggestion}
          </div>
        )}

        {/* ── KHUNG TRACKING AI BÁM MẮT CHỦ THỂ (EYE-AF) ── */}
        {trackingEnabled && trackingState.status !== 'idle' && (
          <>
            {/* Khung ngoài bám khuôn mặt / chủ thể */}
            <div
              style={{
                position: 'absolute',
                left: `${trackingState.x * 100}%`,
                top: `${trackingState.y * 100}%`,
                width: `${trackingState.w * 100}%`,
                height: `${trackingState.h * 100}%`,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none',
                transition: 'left 70ms linear, top 70ms linear',
                zIndex: 17
              }}
            >
              <div style={{ position: 'absolute', top: 0, left: 0, width: 14, height: 14, borderTop: '2px solid rgba(52,211,153,0.75)', borderLeft: '2px solid rgba(52,211,153,0.75)', borderTopLeftRadius: 5 }} />
              <div style={{ position: 'absolute', top: 0, right: 0, width: 14, height: 14, borderTop: '2px solid rgba(52,211,153,0.75)', borderRight: '2px solid rgba(52,211,153,0.75)', borderTopRightRadius: 5 }} />
              <div style={{ position: 'absolute', bottom: 0, left: 0, width: 14, height: 14, borderBottom: '2px solid rgba(52,211,153,0.75)', borderLeft: '2px solid rgba(52,211,153,0.75)', borderBottomLeftRadius: 5 }} />
              <div style={{ position: 'absolute', bottom: 0, right: 0, width: 14, height: 14, borderBottom: '2px solid rgba(52,211,153,0.75)', borderRight: '2px solid rgba(52,211,153,0.75)', borderBottomRightRadius: 5 }} />
            </div>

            {/* Khung vuông sắc nét bên trong: KHÓA TRỰC TIẾP VÀO MẮT CHỦ THỂ (EYE-AF) */}
            <div
              style={{
                position: 'absolute',
                left: `${trackingState.eyeX * 100}%`,
                top: `${trackingState.eyeY * 100}%`,
                width: 34,
                height: 34,
                transform: 'translate(-50%, -50%)',
                border: '2px solid #34d399',
                borderRadius: 6,
                boxShadow: '0 0 12px rgba(52,211,153,0.85)',
                pointerEvents: 'none',
                transition: 'left 65ms linear, top 65ms linear',
                zIndex: 18
              }}
            >
              <div style={{ position: 'absolute', left: '50%', top: '50%', width: 6, height: 6, borderRadius: '50%', transform: 'translate(-50%, -50%)', background: '#38bdf8', boxShadow: '0 0 8px #38bdf8' }} />
              <div
                className="glass-pill mono-num"
                style={{
                  position: 'absolute',
                  top: -24,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  padding: '2px 8px',
                  borderRadius: 99,
                  fontSize: 9.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  color: '#6ee7b7',
                  border: '1px solid rgba(52,211,153,0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  pointerEvents: 'auto'
                }}
              >
                <span>👁 {trackingState.label} • {trackingState.confidence}%</span>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTrackingEnabled(false);
                    trackerRef.current?.reset();
                    setTrackingState((s) => ({ ...s, enabled: false, status: 'idle' }));
                  }}
                  style={{ background: 'transparent', border: 'none', color: '#fff', padding: 0, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                >
                  <X size={10} />
                </button>
              </div>
              {trackingState.edgeHint && (
                <div
                  className="glass-pill"
                  style={{
                    position: 'absolute',
                    bottom: -24,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    padding: '2px 8px',
                    borderRadius: 99,
                    fontSize: 9.5,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    color: '#fde68a'
                  }}
                >
                  {trackingState.edgeHint}
                </div>
              )}
            </div>
          </>
        )}

        {/* Vòng khóa nét & EV thông thường */}
        {focusPoint && !trackingEnabled && (
          <div
            style={{
              position: 'absolute',
              left: `${focusPoint.x}%`,
              top: `${focusPoint.y}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <div style={{ width: 52, height: 52, borderRadius: '50%', border: '1.5px solid #f5b82e', display: 'grid', placeItems: 'center' }}>
              <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#f5b82e' }} />
            </div>
            <div className="mono-num" style={{ padding: '2px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.68)', color: '#f5b82e', fontSize: 10, fontWeight: 700 }}>
              EV {manual.ev >= 0 ? `+${manual.ev.toFixed(1)}` : manual.ev.toFixed(1)}
            </div>
          </div>
        )}

        {/* Toast thông báo giữa khung ngắm */}
        {profileToast && (
          <div
            className="glass-pill"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '7px 14px',
              borderRadius: 99,
              fontSize: 12,
              fontWeight: 700,
              color: '#f5b82e',
              pointerEvents: 'none',
              zIndex: 25
            }}
          >
            {profileToast}
          </div>
        )}

        {/* Tiến độ Phơi sáng dài AI */}
        {longExpProgress !== null && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, zIndex: 30 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#f5b82e' }}>
              Phơi sáng dài AI • Đang gộp sáng ({longExpProgress}%)
            </div>
            <div style={{ width: 160, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
              <div style={{ width: `${longExpProgress}%`, height: '100%', background: '#f5b82e' }} />
            </div>
          </div>
        )}

        {/* ── THẺ THÔNG TIN THIẾT BỊ, VỊ TRÍ, TỌA ĐỘ & NGÀY GIỜ (CHẠM ĐỂ SỬA) ── */}
        {settings.watermark.enabled && (
          <div
            className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
            style={{
              position: 'absolute',
              bottom: 10,
              left: 10,
              right: 10,
              display: 'flex',
              justifyContent: settings.watermark.style === 'film-frame' ? 'flex-end' : 'flex-start',
              pointerEvents: 'none',
              zIndex: 14
            }}
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                Haptics.dialTick(settings.hapticsEnabled);
                setShowStampSheet(true);
              }}
              title="Chạm để chỉnh sửa Thiết bị, Logo, Dự án, Vị trí & Thời gian"
              style={{ pointerEvents: 'auto', cursor: 'pointer', maxWidth: '80%' }}
            >
              <div className="glass-pill" style={{ padding: '6px 10px', borderRadius: 12, fontSize: 10.5, lineHeight: 1.42 }}>
                {settings.watermark.showDeviceName && (
                  <div style={{ color: '#fff', fontWeight: 700, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 1 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Camera size={11} color="#f5b82e" />
                      <span>{settings.watermark.customDeviceName.trim() || 'iPhone 20 Pro Max'}</span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9.5, fontWeight: 600, color: '#6ee7b7' }}>
                      <Pencil size={9} />
                      Sửa
                    </span>
                  </div>
                )}
                {settings.watermark.showDateTime && (
                  <div className="mono-num" style={{ color: '#f5b82e', fontWeight: 600, fontSize: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={10} />
                    <span>{dt.full}</span>
                  </div>
                )}
                {(settings.watermark.showLocationName || settings.watermark.showCoordinates) && (
                  <div style={{ color: '#f8fafc', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {settings.watermark.showLocationName && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 500 }}>
                        <MapPin size={10} color="#38bdf8" style={{ flexShrink: 0 }} />
                        <span>{effectiveGeo.locationLabel}</span>
                      </span>
                    )}
                    {settings.watermark.showCoordinates && (
                      <span className="mono-num" style={{ color: 'rgba(255,255,255,0.75)', fontSize: 9.8 }}>
                        {coordStr}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {shutterFlash && (
          <div className="shutter-flash" style={{ position: 'absolute', inset: 0, background: '#fff', pointerEvents: 'none', zIndex: 35 }} />
        )}
      </div>

      {/* ══════════════════════════════════════════════════
          TẦNG 3: BẢNG ĐIỀU KHIỂN 1 TAY (VÙNG NGÓN CÁI)
         ══════════════════════════════════════════════════ */}
      <div style={{ padding: '7px 10px 8px', display: 'flex', flexDirection: 'column', gap: 6, background: '#000', flexShrink: 0 }}>
        {/* THANH ĐIỀU KHIỂN THEO CHẾ ĐỘ: XÓA PHÔNG BOKEH HOẶC 4 MÙA AI KIỂU VIVO */}
        {mode === 'PORTRAIT' && (
          <div style={{ background: 'rgba(18,18,22,0.94)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
              {BOKEH_STYLES.map((bs) => {
                const active = bokehStyle === bs.id;
                return (
                  <button
                    key={bs.id}
                    onClick={() => {
                      Haptics.dialTick(settings.hapticsEnabled);
                      setBokehStyle(bs.id);
                    }}
                    style={{
                      padding: '5px 3px',
                      borderRadius: 9,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.05)',
                      color: active ? '#f5b82e' : '#e2e8f0',
                      fontSize: 10,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    {bs.label}
                  </button>
                );
              })}
            </div>
            <RulerDial
              label="Khẩu độ xóa phông"
              value={apertureF}
              min={1.2}
              max={8.0}
              step={0.2}
              displayValue={`f/${apertureF.toFixed(1)}`}
              hapticsEnabled={settings.hapticsEnabled}
              onChange={(v) => setApertureF(v)}
              onDragStateChange={setIsDraggingControl}
            />
          </div>
        )}

        {mode === 'SEASONS' && (
          <div style={{ background: 'rgba(18,18,22,0.94)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '7px 8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
              {SEASON_OPTIONS.map((s) => {
                const active = seasonEffect === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      Haptics.lensSwitch(settings.hapticsEnabled);
                      setSeasonEffect(s.id);
                      showToast(`${s.icon} ${s.label} • ${s.flowerNote}`);
                    }}
                    style={{
                      padding: '6px 2px',
                      borderRadius: 10,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.05)',
                      color: active ? '#f5b82e' : '#f1f5f9',
                      fontSize: 10.2,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    {s.icon} {s.label.replace('Mùa ', '')}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* NGĂN CHỌN MÀU GIẢ LẬP HÃNG MÁY ẢNH (Tự nhiên | Fuji | Leica | Street | Canon | Sony | Nikon) */}
        {showBrandDrawer && mode !== 'PORTRAIT' && mode !== 'SEASONS' && (
          <div
            className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
            style={{ background: 'rgba(18,18,22,0.92)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 15, padding: '6px 7px' }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3, marginBottom: 6 }}>
              {CAMERA_BRANDS.map((b) => {
                const active = selectedBrand === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => {
                      setSelectedBrand(b.id);
                      const first = FILM_PROFILES.find((p) => p.brand === b.id);
                      if (first) selectProfile(first);
                    }}
                    style={{
                      padding: '4px 1px',
                      borderRadius: 8,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.09)',
                      background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.04)',
                      color: active ? '#f5b82e' : 'rgba(255,255,255,0.78)',
                      fontSize: 9.8,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingRight: 8 }}>
              {brandProfiles.map((p) => {
                const isSelected = p.id === profileId;
                return (
                  <button
                    key={p.id}
                    onClick={() => selectProfile(p)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 9px 5px 6px',
                      borderRadius: 10,
                      border: isSelected ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: isSelected ? 'rgba(245,184,46,0.14)' : 'rgba(255,255,255,0.04)',
                      color: isSelected ? '#fff' : 'rgba(255,255,255,0.8)',
                      fontSize: 11,
                      fontWeight: isSelected ? 700 : 500,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    <span style={{ width: 14, height: 14, borderRadius: 5, background: p.previewGradient, border: '1px solid rgba(255,255,255,0.24)', flexShrink: 0 }} />
                    <span>{p.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* HÀNG TIÊU CỰ + MÀU PHIM + THỦ CÔNG */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, padding: '0 2px', flexDirection: settings.leftHanded ? 'row-reverse' : 'row' }}>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              setShowBrandDrawer((v) => !v);
            }}
            style={{
              height: 28,
              padding: '0 8px',
              borderRadius: 99,
              border: showBrandDrawer ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
              background: showBrandDrawer ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.07)',
              color: showBrandDrawer ? '#f5b82e' : 'rgba(255,255,255,0.85)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.2,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              cursor: 'pointer'
            }}
          >
            <Palette size={11} />
            Màu phim
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 2, background: 'rgba(255,255,255,0.07)', padding: '2px 5px', borderRadius: 99, minWidth: 0 }}>
            {device.lenses.map((lens) => {
              const active = Math.abs(zoom - lens.zoom) < 0.12;
              return (
                <button
                  key={lens.label}
                  onClick={() => {
                    Haptics.lensSwitch(settings.hapticsEnabled);
                    if (active) setShowZoomWheel((v) => !v);
                    else setZoom(lens.zoom);
                  }}
                  title="Chạm để đổi ống kính, chạm lần nữa để mở bánh xe zoom"
                  className="mono-num"
                  style={{
                    width: active ? 32 : 25,
                    height: 24,
                    borderRadius: 99,
                    border: 'none',
                    background: active ? 'rgba(245,184,46,0.22)' : 'transparent',
                    color: active ? '#f5b82e' : 'rgba(255,255,255,0.75)',
                    fontSize: active ? 10.8 : 9.8,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {lens.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              setManual((m) => ({ ...m, enabled: !m.enabled }));
            }}
            style={{
              height: 28,
              padding: '0 8px',
              borderRadius: 99,
              border: manual.enabled ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
              background: manual.enabled ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.07)',
              color: manual.enabled ? '#f5b82e' : 'rgba(255,255,255,0.85)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.2,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              cursor: 'pointer'
            }}
          >
            <Sliders size={11} />
            Thủ công
          </button>
        </div>

        {/* Xiaomi 17 Ultra — Vòng xoay cơ học quanh khung (chỉnh nhanh Tiêu cự / EV / WB) */}
        {flagship.xiaomiMechanicalRing && (
          <MechanicalRingDial
            target={ringTarget}
            onSelectTarget={setRingTarget}
            zoom={zoom}
            ev={manual.ev}
            wb={manual.whiteBalance}
            hapticsEnabled={settings.hapticsEnabled}
            onChangeZoom={(z) => setZoom(z)}
            onChangeEv={(ev) => setManual((m) => ({ ...m, enabled: true, ev }))}
            onChangeWb={(wb) => setManual((m) => ({ ...m, enabled: true, whiteBalance: wb }))}
            onDragStateChange={setIsDraggingControl}
          />
        )}

        {showZoomWheel && (
          <RulerDial
            label="Tiêu cự ống kính"
            value={zoom}
            min={0.5}
            max={device.tier === 'pro' ? 5.0 : 3.0}
            step={0.1}
            displayValue={`${zoom.toFixed(1)}x (${Math.round(24 * zoom)}mm)`}
            hapticsEnabled={settings.hapticsEnabled}
            onChange={(v) => setZoom(v)}
            onDragStateChange={setIsDraggingControl}
          />
        )}

        {manual.enabled && (
          <div style={{ background: 'rgba(16,16,20,0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 15, padding: '6px 6px 4px' }}>
            <div style={{ display: 'flex', gap: 4, justifyContent: 'space-between', marginBottom: 4 }}>
              {(
                [
                  { id: 'SHUTTER', label: `SS ${manual.shutterSpeed}` },
                  { id: 'ISO', label: `ISO ${manual.iso}` },
                  { id: 'WB', label: `${manual.whiteBalance}K` },
                  { id: 'EV', label: `EV ${manual.ev >= 0 ? '+' : ''}${manual.ev.toFixed(1)}` }
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setActiveManualParam(p.id)}
                  className="mono-num"
                  style={{
                    flex: 1,
                    padding: '5px 3px',
                    borderRadius: 9,
                    border: activeManualParam === p.id ? '1px solid #f5b82e' : '1px solid transparent',
                    background: activeManualParam === p.id ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                    color: activeManualParam === p.id ? '#f5b82e' : '#e2e8f0',
                    fontSize: 9.8,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => setManual((m) => ({ ...m, focusPeaking: !m.focusPeaking }))}
                style={{
                  padding: '5px 7px',
                  borderRadius: 9,
                  border: manual.focusPeaking ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                  background: manual.focusPeaking ? 'rgba(245,184,46,0.22)' : 'rgba(255,255,255,0.05)',
                  color: manual.focusPeaking ? '#f5b82e' : 'rgba(255,255,255,0.72)',
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Báo nét
              </button>
            </div>
            {activeManualParam === 'SHUTTER' && (
              <RulerDial label="Tốc độ màn trập" value={shutterIdx} min={0} max={SHUTTER_SPEEDS.length - 1} step={1} displayValue={manual.shutterSpeed} hapticsEnabled={settings.hapticsEnabled} onChange={(idx) => setManual((m) => ({ ...m, shutterSpeed: SHUTTER_SPEEDS[idx] || '1/125' }))} onDragStateChange={setIsDraggingControl} />
            )}
            {activeManualParam === 'ISO' && (
              <RulerDial label="Độ nhạy sáng ISO" value={isoIdx} min={0} max={ISO_VALUES.length - 1} step={1} displayValue={`ISO ${manual.iso}`} hapticsEnabled={settings.hapticsEnabled} onChange={(idx) => setManual((m) => ({ ...m, iso: ISO_VALUES[idx] || 100 }))} onDragStateChange={setIsDraggingControl} />
            )}
            {activeManualParam === 'WB' && (
              <RulerDial label="Cân bằng trắng (WB)" value={manual.whiteBalance} min={2800} max={8500} step={100} unit="K" hapticsEnabled={settings.hapticsEnabled} onChange={(wb) => setManual((m) => ({ ...m, whiteBalance: wb }))} onDragStateChange={setIsDraggingControl} />
            )}
            {activeManualParam === 'EV' && (
              <RulerDial label="Bù trừ phơi sáng (EV)" value={manual.ev} min={-2.0} max={2.0} step={0.1} displayValue={`${manual.ev >= 0 ? '+' : ''}${manual.ev.toFixed(1)} EV`} hapticsEnabled={settings.hapticsEnabled} onChange={(ev) => setManual((m) => ({ ...m, ev }))} onDragStateChange={setIsDraggingControl} />
            )}
          </div>
        )}

        {/* HÀNG HÀNH ĐỘNG CHÍNH (Kho ảnh | Nút Chụp | Đảo Camera) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 18px', flexDirection: settings.leftHanded ? 'row-reverse' : 'row' }}>
          <div style={{ position: 'relative', width: 50, height: 50 }}>
            <button
              onClick={() => {
                Haptics.dialTick(settings.hapticsEnabled);
                if (latestItem && latestItem.kind === 'photo') onOpenEditor(latestItem);
                else onOpenGallery();
              }}
              style={{ width: 48, height: 48, borderRadius: 13, padding: 0, overflow: 'hidden', border: '1.5px solid rgba(255,255,255,0.28)', background: '#141418', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
              title={latestItem ? 'Chạm để mở Studio AI chỉnh ảnh' : 'Mở Thư viện thông minh'}
            >
              {latestItem ? (
                latestItem.kind === 'video' ? (
                  <Video size={20} color="#f5b82e" />
                ) : (
                  <img src={latestItem.dataUrl} alt="Ảnh vừa chụp" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )
              ) : (
                <Grid3X3 size={18} color="rgba(255,255,255,0.5)" />
              )}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenGallery();
              }}
              style={{ position: 'absolute', right: -4, top: -5, padding: '1px 5px', borderRadius: 99, border: '1px solid rgba(0,0,0,0.6)', background: '#f5b82e', color: '#000', fontSize: 8.5, fontWeight: 800, cursor: 'pointer' }}
              title="Mở Thư viện thông minh"
            >
              KHO
            </button>
          </div>

          <button
            onPointerDown={handleShutterDown}
            onPointerMove={handleShutterMove}
            onPointerUp={handleShutterUp}
            aria-label="Chụp ảnh / Quay video"
            style={{
              width: 70,
              height: 70,
              borderRadius: '50%',
              border: `2.5px solid ${isRecording || mode === 'VIDEO' ? '#ef4444' : mode === 'SEASONS' || mode === 'PORTRAIT' ? '#f5b82e' : '#ffffff'}`,
              background: 'transparent',
              padding: 4,
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
              touchAction: 'none'
            }}
          >
            <div
              className={isRecording ? 'pulse-ring' : ''}
              style={{
                width: isRecording ? 26 : 56,
                height: isRecording ? 26 : 56,
                borderRadius: isRecording ? 8 : '50%',
                background:
                  mode === 'VIDEO' || isRecording
                    ? '#ef4444'
                    : mode === 'AI STUDIO'
                      ? 'linear-gradient(135deg, #f5b82e 0%, #fb923c 100%)'
                      : '#ffffff',
                transition: 'all 160ms ease'
              }}
            />
          </button>

          <button
            onClick={() => {
              Haptics.lensSwitch(settings.hapticsEnabled);
              camera.flipCamera();
            }}
            style={{ width: 46, height: 46, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.16)', background: 'rgba(255,255,255,0.08)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
            title="Đảo Camera trước / sau"
          >
            <RefreshCw size={19} />
          </button>
        </div>

        {/* DẢI 5 CHẾ ĐỘ DƯỚI CÙNG (Quay phim | Chụp ảnh | Xóa phông | 4 Mùa AI | Studio AI) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', alignItems: 'center', gap: 2, padding: '2px 2px 0' }}>
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  Haptics.dialTick(settings.hapticsEnabled);
                  setMode(m.id);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '4px 1px 7px',
                  fontSize: 10.8,
                  fontWeight: active ? 700 : 500,
                  color: active ? '#f5b82e' : 'rgba(255,255,255,0.6)',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  cursor: 'pointer',
                  position: 'relative'
                }}
              >
                {m.label}
                {active && (
                  <span style={{ position: 'absolute', bottom: 1, left: '50%', transform: 'translateX(-50%)', width: 4, height: 4, borderRadius: '50%', background: '#f5b82e' }} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          BẢNG 1: HƯỚNG DẪN TẠO DÁNG (Đứng | Ngồi | Hoa | Cầu thang | Nhóm)
         ══════════════════════════════════════════════════ */}
      {showPoseSheet && (
        <div style={sheetBackdropStyle} onClick={() => setShowPoseSheet(false)}>
          <div className="glass-sheet no-scrollbar" style={sheetBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHandleStyle} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Hướng dẫn tạo dáng AI</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {activePose && (
                  <button
                    onClick={() => {
                      setActivePose(null);
                      setShowPoseSheet(false);
                    }}
                    style={{ padding: '4px 10px', borderRadius: 99, border: 'none', background: 'rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Tắt khung dáng
                  </button>
                )}
                <button onClick={() => setShowPoseSheet(false)} style={closeCircleBtn}><X size={15} /></button>
              </div>
            </div>

            {/* 5 nhóm dáng chụp */}
            <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              {POSE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActivePoseCat(cat.id)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: 99,
                    border: activePoseCat === cat.id ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
                    background: activePoseCat === cat.id ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.05)',
                    color: activePoseCat === cat.id ? '#f5b82e' : '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                >
                  {cat.icon} {cat.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {POSE_TEMPLATES.filter((p) => p.category === activePoseCat).map((pose) => {
                const selected = activePose?.id === pose.id;
                return (
                  <button
                    key={pose.id}
                    onClick={() => {
                      setActivePose(pose);
                      setShowPoseSheet(false);
                      Haptics.aiSuccess(settings.hapticsEnabled);
                      showToast(`Tạo dáng: ${pose.title}`);
                    }}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 13,
                      border: selected ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                      background: selected ? 'rgba(245,184,46,0.16)' : 'rgba(255,255,255,0.05)',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a', marginBottom: 3 }}>{pose.title}</div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.72)', lineHeight: 1.4 }}>{pose.tip}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          BẢNG 2: ĐỔI NỀN (BACKGROUND) TRỰC TIẾP BẰNG GIỌNG NÓI / DÒNG LỆNH
         ══════════════════════════════════════════════════ */}
      {showBgSheet && (
        <div style={sheetBackdropStyle} onClick={() => setShowBgSheet(false)}>
          <div className="glass-sheet no-scrollbar" style={sheetBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHandleStyle} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Đổi nền AI trực tiếp trên màn hình chụp</div>
              <button onClick={() => setShowBgSheet(false)} style={closeCircleBtn}><X size={15} /></button>
            </div>

            {/* Nhập lệnh / Nói giọng tiếng Việt đổi nền hoặc đổi mùa */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <button
                onClick={toggleBgVoiceMic}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: 'none',
                  background: isBgListening ? '#ef4444' : 'linear-gradient(135deg, #38bdf8, #6366f1)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  cursor: 'pointer'
                }}
                title="Bấm nói lệnh đổi nền tiếng Việt"
              >
                {isBgListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 99, padding: '2px 4px 2px 12px' }}>
                <input
                  type="text"
                  value={bgCommandInput}
                  onChange={(e) => setBgCommandInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      applyVoiceOrTextCameraCommand(bgCommandInput);
                      setShowBgSheet(false);
                    }
                  }}
                  placeholder="Nói/gõ: Đổi nền bãi biển, phố Tokyo, mùa đông..."
                  style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', fontSize: 11.5, outline: 'none' }}
                />
                <button
                  onClick={() => {
                    applyVoiceOrTextCameraCommand(bgCommandInput);
                    setShowBgSheet(false);
                  }}
                  style={{ width: 28, height: 28, borderRadius: '50%', border: 'none', background: '#38bdf8', color: '#000', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                >
                  <Send size={12} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
              {BACKGROUND_OPTIONS.map((bg) => {
                const active = liveBackground === bg.id;
                return (
                  <button
                    key={bg.id}
                    onClick={() => {
                      setLiveBackground(bg.id);
                      Haptics.lensSwitch(settings.hapticsEnabled);
                      showToast(bg.id === 'none' ? 'Đã khôi phục nền gốc' : `Đổi nền AI: ${bg.label}`);
                      setShowBgSheet(false);
                    }}
                    style={{
                      padding: '9px 6px',
                      borderRadius: 11,
                      border: active ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.12)',
                      background: active ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.05)',
                      color: active ? '#bae6fd' : '#f1f5f9',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {bg.icon} {bg.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          BẢNG 3: TÙY CHỈNH THIẾT BỊ, LOGO, DỰ ÁN, GHI CHÚ, VỊ TRÍ & THỜI GIAN
         ══════════════════════════════════════════════════ */}
      {showStampSheet && (
        <div style={sheetBackdropStyle} onClick={() => setShowStampSheet(false)}>
          <div className="glass-sheet no-scrollbar" style={sheetBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHandleStyle} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <MapPin size={15} color="#f5b82e" style={{ flexShrink: 0 }} />
                <span>Watermark, Thiết bị &amp; Vị trí</span>
              </div>
              <button onClick={() => setShowStampSheet(false)} style={{ ...closeCircleBtn, flexShrink: 0 }}><X size={15} /></button>
            </div>

            {/* 1. Thiết bị chụp ảnh (mặc định iPhone 20 Pro Max) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>Thiết bị chụp ảnh hiển thị</span>
                <button
                  onClick={() => onUpdateWatermark({ ...settings.watermark, showDeviceName: !settings.watermark.showDeviceName })}
                  style={smallToggleChip(settings.watermark.showDeviceName)}
                >
                  {settings.watermark.showDeviceName ? 'Đang hiện' : 'Đang ẩn'}
                </button>
              </div>
              <input
                type="text"
                value={settings.watermark.customDeviceName}
                onChange={(e) => onUpdateWatermark({ ...settings.watermark, customDeviceName: e.target.value })}
                placeholder="VD: iPhone 20 Pro Max, Leica Q3..."
                style={stampInputStyle}
              />
              <div className="no-scrollbar" style={{ display: 'flex', gap: 5, overflowX: 'auto', marginTop: 6 }}>
                {['iPhone 20 Pro Max', 'iPhone 16 Pro Max', 'Fujifilm X100VI', 'Leica Q3', 'Canon EOS R5', 'Sony A7 IV', 'Nikon Z8'].map((devName) => (
                  <button
                    key={devName}
                    onClick={() => onUpdateWatermark({ ...settings.watermark, showDeviceName: true, customDeviceName: devName })}
                    style={{
                      padding: '4px 9px',
                      borderRadius: 99,
                      border: settings.watermark.customDeviceName === devName ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
                      background: settings.watermark.customDeviceName === devName ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                      color: settings.watermark.customDeviceName === devName ? '#f5b82e' : '#e2e8f0',
                      fontSize: 10.5,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    {devName}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Chèn Logo, Tên dự án & Ghi chú lên ảnh và video */}
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 13, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#f5b82e' }}>
                Watermark Thương hiệu (chèn lên cả ảnh &amp; video)
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label
                  style={{
                    flex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: '1px dashed rgba(245,184,46,0.45)',
                    background: 'rgba(245,184,46,0.08)',
                    color: '#fde68a',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Upload size={13} />
                  <span>{settings.watermark.logoDataUrl ? 'Đổi ảnh Logo' : 'Tải ảnh Logo (PNG/JPG)'}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} style={{ display: 'none' }} />
                </label>
                {settings.watermark.logoDataUrl && (
                  <button
                    onClick={() => onUpdateWatermark({ ...settings.watermark, showLogo: !settings.watermark.showLogo })}
                    style={smallToggleChip(settings.watermark.showLogo)}
                  >
                    {settings.watermark.showLogo ? 'Hiện Logo' : 'Ẩn Logo'}
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="text"
                  value={settings.watermark.projectName}
                  onChange={(e) =>
                    onUpdateWatermark({
                      ...settings.watermark,
                      projectName: e.target.value,
                      showProjectName: e.target.value.trim().length > 0
                    })
                  }
                  placeholder="Tên dự án (VD: Lookbook Xuân 2027)"
                  style={{ ...stampInputStyle, flex: 1 }}
                />
                <button
                  onClick={() => onUpdateWatermark({ ...settings.watermark, showProjectName: !settings.watermark.showProjectName })}
                  style={smallToggleChip(settings.watermark.showProjectName)}
                >
                  {settings.watermark.showProjectName ? 'Hiện' : 'Ẩn'}
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="text"
                  value={settings.watermark.customNote}
                  onChange={(e) =>
                    onUpdateWatermark({
                      ...settings.watermark,
                      customNote: e.target.value,
                      showNote: e.target.value.trim().length > 0
                    })
                  }
                  placeholder="Ghi chú trực tiếp (VD: © Studio LTD • Không sao chép)"
                  style={{ ...stampInputStyle, flex: 1 }}
                />
                <button
                  onClick={() => onUpdateWatermark({ ...settings.watermark, showNote: !settings.watermark.showNote })}
                  style={smallToggleChip(settings.watermark.showNote)}
                >
                  {settings.watermark.showNote ? 'Hiện' : 'Ẩn'}
                </button>
              </div>
            </div>

            {/* 3. Vị trí, Tọa độ & Thời gian */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
              <button
                onClick={() => onUpdateWatermark({ ...settings.watermark, useCustomStamp: false })}
                style={{
                  padding: '8px',
                  borderRadius: 11,
                  border: !settings.watermark.useCustomStamp ? '1px solid #34d399' : '1px solid rgba(255,255,255,0.12)',
                  background: !settings.watermark.useCustomStamp ? 'rgba(52,211,153,0.16)' : 'rgba(255,255,255,0.04)',
                  color: !settings.watermark.useCustomStamp ? '#6ee7b7' : '#e2e8f0',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tự động GPS &amp; Giờ máy
              </button>
              <button
                onClick={() =>
                  onUpdateWatermark({
                    ...settings.watermark,
                    useCustomStamp: true,
                    customLocationName: settings.watermark.customLocationName || geo.locationLabel,
                    customLatitude: settings.watermark.customLatitude || (geo.latitude !== null ? geo.latitude.toFixed(5) : '21.02851'),
                    customLongitude: settings.watermark.customLongitude || (geo.longitude !== null ? geo.longitude.toFixed(5) : '105.85417'),
                    customDateTime: settings.watermark.customDateTime || toDateTimeLocalString(new Date())
                  })
                }
                style={{
                  padding: '8px',
                  borderRadius: 11,
                  border: settings.watermark.useCustomStamp ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                  background: settings.watermark.useCustomStamp ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.04)',
                  color: settings.watermark.useCustomStamp ? '#f5b82e' : '#e2e8f0',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tùy chỉnh Vị trí &amp; Giờ
              </button>
            </div>

            {settings.watermark.useCustomStamp && (
              <>
                <input
                  type="text"
                  value={settings.watermark.customLocationName}
                  onChange={(e) => onUpdateWatermark({ ...settings.watermark, customLocationName: e.target.value })}
                  placeholder="Tên địa điểm (VD: Hồ Hoàn Kiếm, Hà Nội)"
                  style={stampInputStyle}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  <input type="text" inputMode="decimal" value={settings.watermark.customLatitude} onChange={(e) => onUpdateWatermark({ ...settings.watermark, customLatitude: e.target.value })} placeholder="Vĩ độ (21.02851)" className="mono-num" style={stampInputStyle} />
                  <input type="text" inputMode="decimal" value={settings.watermark.customLongitude} onChange={(e) => onUpdateWatermark({ ...settings.watermark, customLongitude: e.target.value })} placeholder="Kinh độ (105.85417)" className="mono-num" style={stampInputStyle} />
                </div>
                <input type="datetime-local" value={settings.watermark.customDateTime} onChange={(e) => onUpdateWatermark({ ...settings.watermark, customDateTime: e.target.value })} style={{ ...stampInputStyle, colorScheme: 'dark' }} />
              </>
            )}

            <button
              onClick={() => {
                setShowStampSheet(false);
                showToast('Đã cập nhật Watermark & Thông tin chụp');
              }}
              style={{ padding: '10px', borderRadius: 12, border: 'none', background: '#f5b82e', color: '#000', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
            >
              Xong &amp; Hiển thị lên khung ảnh
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          BẢNG RA LỆNH GIỌNG NÓI TOÀN DIỆN (HANDS-FREE VOICE COMMANDER)
         ══════════════════════════════════════════════════ */}
      {showVoiceSheet && (
        <div style={sheetBackdropStyle} onClick={() => setShowVoiceSheet(false)}>
          <div className="glass-sheet no-scrollbar" style={sheetBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHandleStyle} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Mic size={15} color="#34d399" />
                <span>Điều khiển toàn bộ Camera bằng Giọng nói</span>
              </div>
              <button
                onClick={() => {
                  globalVoiceRef.current?.stop();
                  setIsVoiceActive(false);
                  setShowVoiceSheet(false);
                }}
                style={{ ...closeCircleBtn, flexShrink: 0 }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
              <button
                onClick={toggleGlobalVoiceMic}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: '50%',
                  border: 'none',
                  background: isVoiceActive ? '#ef4444' : 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                  boxShadow: isVoiceActive ? '0 0 18px rgba(239,68,68,0.6)' : '0 0 14px rgba(16,185,129,0.4)'
                }}
                title="Chạm để nói lệnh tiếng Việt"
              >
                {isVoiceActive ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
              <input
                type="text"
                value={voiceDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  const trig = stripVoiceEndTrigger(val);
                  if (trig.triggered && trig.text.length > 0) {
                    setVoiceDraft('');
                    setShowVoiceSheet(false);
                    executeGlobalVoiceCommand(trig.text);
                    return;
                  }
                  setVoiceDraft(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && voiceDraft.trim()) {
                    executeGlobalVoiceCommand(voiceDraft);
                    setVoiceDraft('');
                    setShowVoiceSheet(false);
                  }
                }}
                placeholder='Nói lệnh + "Hết" để chạy ngay (VD: "Đổi nền biển hoàng hôn hết")'
                style={{ ...stampInputStyle, flex: 1 }}
              />
              <button
                onClick={() => {
                  if (voiceDraft.trim()) {
                    executeGlobalVoiceCommand(voiceDraft);
                    setShowVoiceSheet(false);
                  }
                }}
                style={{
                  height: 38,
                  padding: '0 13px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#f5b82e',
                  color: '#000',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                Chạy
              </button>
            </div>

            {voiceFeedback && (
              <div
                style={{
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'rgba(16,185,129,0.14)',
                  border: '1px solid rgba(52,211,153,0.35)',
                  color: '#a7f3d0',
                  fontSize: 11.2,
                  lineHeight: 1.4
                }}
              >
                🎙️ {voiceFeedback}
              </div>
            )}

            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', fontWeight: 600 }}>
              Chạm nhanh hoặc đọc to lệnh:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {[
                'Chụp ảnh ngay',
                'Mùa đông tuyết rơi',
                'Mùa thu lá phong',
                'Mùa xuân hoa anh đào',
                'Xóa phông chân dung',
                'Màu Leica Classic',
                'Bật bám mắt AI',
                'Tạo dáng chụp với hoa',
                'Đổi nền biển hoàng hôn',
                'Bật vòng xoay cơ học',
                'Bật quay đêm Nightography',
                'Zoom 85mm'
              ].map((sample) => (
                <button
                  key={sample}
                  onClick={() => {
                    setVoiceDraft(sample);
                    executeGlobalVoiceCommand(sample);
                    setShowVoiceSheet(false);
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 99,
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#e2e8f0',
                    fontSize: 10.8,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  “{sample}”
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showFlagshipHub && (
        <FlagshipAIHubSheet
          flagship={flagship}
          hapticsEnabled={settings.hapticsEnabled}
          onUpdate={(next) => {
            setFlagship(next);
            if (next.vivoSports60fps && !flagship.vivoSports60fps) {
              setManual((m) => ({ ...m, shutterSpeed: '1/2000' }));
              showToast('vivo Thể thao 60fps: Đã khóa màn trập 1/2000s');
            }
          }}
          onQuickZoom={(z, msg) => {
            setZoom(z);
            showToast(msg);
          }}
          onSelectFormat={(fmt) => setFormat(fmt)}
          onClose={() => setShowFlagshipHub(false)}
        />
      )}

      {/* ══════════════════════════════════════════════════
          BẢNG 4: ĐỊNH DẠNG (TÍCH HỢP ẢNH RAW & PHƠI SÁNG DÀI AI)
         ══════════════════════════════════════════════════ */}
      {showFormatSheet && (
        <div style={sheetBackdropStyle} onClick={() => setShowFormatSheet(false)}>
          <div className="glass-sheet" style={sheetBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div style={sheetHandleStyle} />
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>
              Định dạng chụp (Ảnh RAW, Phơi sáng) &amp; Tỷ lệ
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 7 }}>
              {(
                ['HEIF 12MP', 'ProRAW 48MP', 'RAW 12MP', 'RAW Đa khung AI', 'Phơi sáng dài AI', 'Apple Log 4K60'] as CaptureFormat[]
              ).map((f) => {
                const disabled =
                  (f === 'ProRAW 48MP' && !device.supportsProRAW48MP) ||
                  (f === 'Apple Log 4K60' && !device.supportsAppleLog);
                const active = format === f;
                return (
                  <button
                    key={f}
                    disabled={disabled}
                    onClick={() => {
                      setFormat(f);
                      Haptics.dialTick(settings.hapticsEnabled);
                    }}
                    style={{
                      padding: '10px',
                      borderRadius: 12,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                      background: active ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.04)',
                      color: disabled ? 'rgba(255,255,255,0.28)' : active ? '#f5b82e' : '#f8fafc',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>{f}</span>
                    {active && <Check size={14} />}
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.6)' }}>Tỷ lệ khung hình</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
              {(['3:4', '16:9', '1:1'] as AspectRatio[]).map((ar) => (
                <button
                  key={ar}
                  onClick={() => {
                    setAspectRatio(ar);
                    Haptics.dialTick(settings.hapticsEnabled);
                  }}
                  style={{
                    padding: '9px',
                    borderRadius: 11,
                    border: aspectRatio === ar ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                    background: aspectRatio === ar ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.04)',
                    color: aspectRatio === ar ? '#f5b82e' : '#f8fafc',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {ar}
                </button>
              ))}
            </div>

            <button
              onClick={() => setManual((m) => ({ ...m, naturalLook: !m.naturalLook }))}
              style={{
                width: '100%',
                padding: '11px 12px',
                borderRadius: 13,
                border: manual.naturalLook ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                background: manual.naturalLook ? 'rgba(245,184,46,0.14)' : 'rgba(255,255,255,0.05)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer'
              }}
            >
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: manual.naturalLook ? '#f5b82e' : '#fff' }}>
                  Chế độ Ảnh tự nhiên (Vượt mặt Smart HDR)
                </div>
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.62)' }}>
                  Tắt làm nét quá đà, giữ hạt phim &amp; màu tự nhiên
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: manual.naturalLook ? '#f5b82e' : 'rgba(255,255,255,0.45)' }}>
                {manual.naturalLook ? 'BẬT' : 'TẮT'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

const topBtnStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: '50%',
  color: '#f8fafc',
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer'
};

const miniFeaturePill: React.CSSProperties = {
  padding: '4px 8px',
  borderRadius: 99,
  border: '1px solid rgba(255,255,255,0.16)',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  fontSize: 10,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  cursor: 'pointer'
};

const stampInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  fontSize: 12,
  outline: 'none'
};

const sheetBackdropStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  zIndex: 58,
  background: 'rgba(0,0,0,0.65)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'flex-end'
};

const sheetBodyStyle: React.CSSProperties = {
  borderTopLeftRadius: 24,
  borderTopRightRadius: 24,
  padding: '14px 16px 24px',
  maxHeight: '85%',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 10
};

const sheetHandleStyle: React.CSSProperties = {
  width: 38,
  height: 4,
  borderRadius: 99,
  background: 'rgba(255,255,255,0.22)',
  margin: '0 auto 2px'
};

const closeCircleBtn: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.1)',
  color: '#fff',
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer'
};

const smallToggleChip = (active: boolean): React.CSSProperties => ({
  padding: '4px 9px',
  borderRadius: 99,
  border: 'none',
  background: active ? 'rgba(245,184,46,0.22)' : 'rgba(255,255,255,0.1)',
  color: active ? '#f5b82e' : 'rgba(255,255,255,0.6)',
  fontSize: 10.5,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  flexShrink: 0
});
