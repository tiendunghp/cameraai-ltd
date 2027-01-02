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
  Grid3X3,
  Crosshair,
  X,
  Pencil
} from 'lucide-react';
import {
  AppSettings,
  AspectRatio,
  CameraBrand,
  CameraMode,
  CaptureFormat,
  CapturedItem,
  FilmProfile,
  GeoStampData,
  ManualSettings
} from '../types';
import { CAMERA_BRANDS, FILM_PROFILES, getProfileById } from '../data/filmProfiles';
import { WebGLColorRenderer, computeHistogram } from '../engine/colorGrading';
import { drawLiveDemoScene } from '../engine/demoScene';
import {
  applyPhotoWatermark,
  formatCoordCompact,
  formatDateTimeVN,
  resolveEffectiveGeoStamp,
  toDateTimeLocalString
} from '../engine/watermark';
import { analyzeComposition, CompositionAnalysis } from '../engine/compositionAI';
import { AITrackerEngine, TrackingState } from '../engine/aiTracker';
import { detectDeviceCapabilities } from '../engine/deviceProfile';
import { Haptics } from '../engine/haptics';
import { useCamera } from '../hooks/useCamera';
import { LiveHistogram } from './LiveHistogram';
import { RulerDial } from './RulerDial';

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

const MODES: { id: CameraMode; label: string }[] = [
  { id: 'VIDEO', label: 'Quay phim' },
  { id: 'PHOTO', label: 'Chụp ảnh' },
  { id: 'PRO RAW', label: 'Ảnh RAW' },
  { id: 'LONG EXP', label: 'Phơi sáng' },
  { id: 'AI STUDIO', label: 'Studio AI' }
];
const SHUTTER_SPEEDS = ['1/4000', '1/2000', '1/1000', '1/500', '1/250', '1/125', '1/60', '1/30', '1/15', '1/4', '1s', '2s'];
const ISO_VALUES = [50, 100, 200, 400, 800, 1600, 3200];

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

  // Mode, format, aspect ratio
  const [mode, setMode] = useState<CameraMode>('PHOTO');
  const [format, setFormat] = useState<CaptureFormat>(
    device.supportsProRAW48MP ? 'HEIF 12MP' : 'HEIF 12MP'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('3:4');
  const [showFormatSheet, setShowFormatSheet] = useState(false);
  const [showStampSheet, setShowStampSheet] = useState(false);

  // Live brand & film color simulation state
  const [selectedBrand, setSelectedBrand] = useState<CameraBrand>('Fujifilm');
  const [profileId, setProfileId] = useState<string>('fuji-classic-chrome');
  const [showBrandDrawer, setShowBrandDrawer] = useState<boolean>(true);
  const [profileToast, setProfileToast] = useState<string | null>(null);

  // Zoom / focal length
  const [zoom, setZoom] = useState<number>(1.0);
  const [showZoomWheel, setShowZoomWheel] = useState<boolean>(false);

  // Manual Pro controls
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

  // Viewfinder direct gesture state (focus reticle + EV)
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordLocked, setRecordLocked] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [longExpProgress, setLongExpProgress] = useState<number | null>(null);

  // Live histogram, AI composition & AI Tracking state
  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const [trackingState, setTrackingState] = useState<TrackingState>({
    enabled: false,
    status: 'idle',
    x: 0.5,
    y: 0.5,
    w: 0.24,
    h: 0.28,
    confidence: 0,
    label: 'Chủ thể AI',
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
    sceneLabel: 'AI Scene',
    suggestion: 'Bố cục tỷ lệ vàng • Chuẩn',
    tiltDeg: 0,
    isLevel: true,
    arrow: 'none',
    goldenTarget: { x: 0.618, y: 0.382 },
    avgBrightness: 0.5
  });

  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // Keep format synchronized with mode
  useEffect(() => {
    if (mode === 'VIDEO') {
      setFormat(device.supportsAppleLog ? 'Apple Log 4K60' : '4K 60fps');
    } else if (mode === 'PRO RAW') {
      setFormat(device.supportsProRAW48MP ? 'ProRAW 48MP' : 'RAW 12MP');
    } else if (mode === 'PHOTO' || mode === 'LONG EXP') {
      setFormat('HEIF 12MP');
    }
  }, [mode, device.supportsAppleLog, device.supportsProRAW48MP]);

  // Listen for iPhone gyroscope / orientation tilt for Electronic Level
  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number') {
        tiltRef.current = Math.max(-25, Math.min(25, e.gamma * 0.45));
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  // Recording timer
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
    }, 1500);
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

  // Lưu toàn bộ tham số render vào Ref để vòng lặp WebGL chỉ khởi tạo 1 LẦN DUY NHẤT (chống văng WebKit trên iPhone 11 Pro Max)
  const renderStateRef = useRef({
    isLiveCamera: camera.isLiveCamera,
    facingMode: camera.facingMode,
    activeProfile,
    manual,
    zoom,
    showHistogram: settings.showHistogram,
    aiCompositionEnabled: settings.aiCompositionEnabled,
    trackingEnabled
  });
  renderStateRef.current = {
    isLiveCamera: camera.isLiveCamera,
    facingMode: camera.facingMode,
    activeProfile,
    manual,
    zoom,
    showHistogram: settings.showHistogram,
    aiCompositionEnabled: settings.aiCompositionEnabled,
    trackingEnabled
  };

  // Vòng lặp WebGL2 ổn định cao cho iOS (tạo 1 lần duy nhất, bộ đệm 540x720 tiết kiệm 44% VRAM cho iPhone 11 Pro Max)
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    canvas.width = 540;
    canvas.height = 720;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 540;
    srcCanvas.height = 720;
    sourceCanvasRef.current = srcCanvas;

    const renderer = new WebGLColorRenderer(canvas);
    rendererRef.current = renderer;

    const tracker = new AITrackerEngine();
    trackerRef.current = tracker;

    let rafId = 0;
    let lastAnalysis = 0;
    let lastTrack = 0;
    const startMs = performance.now();

    const renderFrame = (now: number) => {
      const st = renderStateRef.current;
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
          if (srcAspect > targetAspect) {
            cropW = vh * targetAspect;
          } else {
            cropH = vw / targetAspect;
          }
          const effZoom = Math.max(1.0, st.zoom);
          const zw = cropW / effZoom;
          const zh = cropH / effZoom;
          const sx = (vw - zw) * 0.5;
          const sy = (vh - zh) * 0.5;
          try {
            sctx.drawImage(video, sx, sy, zw, zh, 0, 0, srcCanvas.width, srcCanvas.height);
          } catch {
            // Bỏ qua frame video chưa sẵn sàng trên iOS
          }
        } else {
          drawLiveDemoScene(srcCanvas, (now - startMs) * 0.001, st.zoom);
        }
      }

      const effectiveParams = st.manual.naturalLook
        ? {
            ...st.activeProfile.params,
            sharpness: Math.min(st.activeProfile.params.sharpness, -0.05)
          }
        : st.activeProfile.params;

      const isoEv = st.manual.enabled ? Math.log2(st.manual.iso / 100) * 0.16 : 0;

      renderer.render(srcCanvas, {
        params: effectiveParams,
        intensity: 1.0,
        evOffset: st.manual.ev + isoEv,
        wbKelvin: st.manual.enabled ? st.manual.whiteBalance : 5500,
        focusPeaking: st.manual.focusPeaking,
        mirrorX: st.isLiveCamera && st.facingMode === 'user'
      });

      // Cập nhật Tracking AI ~16 lần/giây (nhẹ RAM, bám nét cực mượt)
      if (st.trackingEnabled && now - lastTrack > 65) {
        lastTrack = now;
        const tracked = tracker.update(canvas);
        setTrackingState(tracked);
      }

      // Cập nhật biểu đồ sáng & AI bố cục mỗi 450ms (tái sử dụng 1 canvas nhỏ, không rò rỉ bộ nhớ iOS)
      if (now - lastAnalysis > 450) {
        lastAnalysis = now;
        if (st.showHistogram) {
          setHistogram(computeHistogram(canvas, 32));
        }
        if (st.aiCompositionEnabled) {
          const subtleSimulatedTilt =
            tiltRef.current !== 0 ? tiltRef.current : Math.sin(now * 0.0005) * 1.1;
          setComposition(analyzeComposition(canvas, subtleSimulatedTilt));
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

  // Compute cropped output canvas matching user's chosen aspect ratio
  const buildCroppedFrame = useCallback((): HTMLCanvasElement | null => {
    const glCanvas = displayCanvasRef.current;
    if (!glCanvas) return null;
    const w = glCanvas.width;
    const h = glCanvas.height;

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
    ctx.drawImage(glCanvas, 0, sy, outW, outH, 0, 0, outW, outH);
    return out;
  }, [aspectRatio]);

  // Always keep a ref to the latest finalizeCapturedPhoto so capturePhoto never uses stale GPS/profile/settings
  const finalizeRef = useRef<(rawCanvas: HTMLCanvasElement, extraTags: string[]) => void>(() => {});

  // Capture photo (normal or AI Long Exposure multi-frame blending)
  const capturePhoto = useCallback(async () => {
    Haptics.shutterRelease(settings.hapticsEnabled);

    if (mode === 'LONG EXP') {
      // Multi-frame AI Long Exposure light-trail accumulation (1.4s)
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
      finalizeRef.current(merged, ['Long Exposure', 'AI Phơi sáng']);
      return;
    }

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 220);

    const frame = buildCroppedFrame();
    if (!frame) return;
    finalizeRef.current(frame, []);
  }, [mode, buildCroppedFrame, settings.hapticsEnabled]);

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
        lensLabel,
        iso: manual.iso,
        shutterSpeed: mode === 'LONG EXP' ? '2.0s AI' : manual.shutterSpeed,
        settings: settings.watermark
      });

      const dt = formatDateTimeVN(effectiveGeo.timestamp);
      const sceneTag =
        composition.scene === 'night'
          ? 'Chụp đêm'
          : composition.scene === 'portrait'
            ? 'Chân dung'
            : composition.scene === 'macro'
              ? 'Cận cảnh'
              : 'Phong cảnh';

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
        shutterSpeed: mode === 'LONG EXP' ? '2.0s' : manual.shutterSpeed,
        ev: manual.ev,
        gps: {
          lat: effectiveGeo.latitude,
          lng: effectiveGeo.longitude,
          locationLabel: effectiveGeo.locationLabel
        },
        aiTags: Array.from(new Set([activeProfile.brand, sceneTag, format.split(' ')[0], ...extraTags])),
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
      device.lenses,
      zoom,
      geo,
      activeProfile,
      manual.iso,
      manual.shutterSpeed,
      manual.ev,
      mode,
      settings.watermark,
      composition.scene,
      composition.isLevel,
      format,
      aspectRatio,
      onCaptureComplete,
      onOpenEditor,
      showToast
    ]
  );

  finalizeRef.current = finalizeCapturedPhoto;

  // Start / stop Pro Video / QuickTake recording directly from graded canvas stream!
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
        const dt = formatDateTimeVN(new Date());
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
            lat: geo.latitude,
            lng: geo.longitude,
            locationLabel: geo.locationLabel
          },
          aiTags: ['Pro Video', activeProfile.brand, settings.audioFocusEnabled ? 'Audio Focus' : 'Live LUT'],
          durationSec: recordSeconds
        });
        showToast('Đã lưu Video Live LUT!');
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      showToast('Đang quay mô phỏng Pro Video');
      setIsRecording(true);
    }
  }, [
    isRecording,
    settings.hapticsEnabled,
    settings.audioFocusEnabled,
    format,
    aspectRatio,
    activeProfile,
    zoom,
    manual.iso,
    manual.ev,
    geo,
    recordSeconds,
    onCaptureComplete,
    showToast
  ]);

  const stopVideoRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordLocked(false);
  }, []);

  // Viewfinder direct gesture handlers (Tap focus, vertical EV drag, horizontal LUT swipe)
  const handleViewfinderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    swipeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      startEv: manual.ev
    };
    const rx = ((e.clientX - rect.left) / rect.width) * 100;
    const ry = ((e.clientY - rect.top) / rect.height) * 100;
    const normX = Math.max(0.1, Math.min(0.9, rx / 100));
    const normY = Math.max(0.1, Math.min(0.9, ry / 100));
    setFocusPoint({ x: Math.max(12, Math.min(88, rx)), y: Math.max(12, Math.min(88, ry)) });

    // Nếu đang bật Tracking AI, chạm vào bất kỳ chủ thể nào sẽ khóa bám nét ngay vào đối tượng đó
    if (trackingEnabled && displayCanvasRef.current && trackerRef.current) {
      const locked = trackerRef.current.lockTargetAt(displayCanvasRef.current, normX, normY);
      setTrackingState(locked);
      Haptics.lensSwitch(settings.hapticsEnabled);
      showToast('Tracking AI • Đã khóa bám nét chủ thể');
    }
  };

  const handleViewfinderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    // Vertical drag next to reticle adjusts EV smoothly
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

    // Horizontal swipe across viewfinder switches Live Film Profile!
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const idx = FILM_PROFILES.findIndex((p) => p.id === profileId);
      const nextIdx =
        dx < 0
          ? (idx + 1) % FILM_PROFILES.length
          : (idx - 1 + FILM_PROFILES.length) % FILM_PROFILES.length;
      selectProfile(FILM_PROFILES[nextIdx]);
    }
  };

  // Shutter button handlers: tap to shoot, press-hold QuickTake, swipe right to lock video
  const handleShutterDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    shutterStartXRef.current = e.clientX;
    if (mode === 'VIDEO') return;
    shutterHoldTimerRef.current = window.setTimeout(() => {
      startVideoRecording();
    }, 360);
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
    if (!isRecording) {
      capturePhoto();
    }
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

  // Aspect ratio semi-transparent matte heights
  const mattePct = aspectRatio === '1:1' ? 12.5 : aspectRatio === '16:9' ? 22 : 0;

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
      {/* Thẻ video camera luôn tồn tại kích thước 1px để iOS Safari/PWA giải mã luồng camera thật */}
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
          TIER 1: TOP STATUS BAR (Gọn gàng 3 cột cân đối)
         ══════════════════════════════════════════════════ */}
      <div
        className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
        style={{
          height: 48,
          padding: '6px 12px',
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 6,
          zIndex: 20,
          flexShrink: 0
        }}
      >
        {/* Top-Left: Format Pill -> opens Thumb-Zone bottom sheet */}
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
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              cursor: 'pointer'
            }}
          >
            <span style={{ color: '#f5b82e' }}>{format.split(' ')[0]}</span>
            <span style={{ opacity: 0.45 }}>•</span>
            <span>{aspectRatio}</span>
          </button>
        </div>

        {/* Top-Center: Electronic Level & Brand Title OR Recording Timer */}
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
            <span
              className="rec-blink"
              style={{ width: 7, height: 7, borderRadius: '50%', background: '#ef4444' }}
            />
            <span className="mono-num">{formatDuration(recordSeconds)}</span>
            {settings.audioFocusEnabled && <Mic size={11} color="#f5b82e" />}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'rgba(255,255,255,0.88)', whiteSpace: 'nowrap' }}>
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
            {/* Ultra-thin Electronic Level */}
            <div style={{ position: 'relative', width: 46, height: 6, display: 'grid', placeItems: 'center' }}>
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

        {/* Top-Right: Flash + Histogram Toggle + Settings */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              camera.toggleTorch();
            }}
            className="glass-pill"
            title="Đèn Flash"
            style={{
              ...topBtnStyle,
              color: camera.torchEnabled ? '#f5b82e' : 'rgba(255,255,255,0.82)'
            }}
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
            style={{
              ...topBtnStyle,
              color: settings.showHistogram ? '#f5b82e' : 'rgba(255,255,255,0.72)'
            }}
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
          TIER 2: INTERACTIVE VIEWFINDER (65–70% clean space)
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
        {/* Real-time WebGL2 Camera + Brand Color Simulation Canvas */}
        <canvas
          ref={displayCanvasRef}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block'
          }}
        />

        {/* Semi-transparent crop masks for 1:1 and 16:9 */}
        {mattePct > 0 && (
          <>
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: `${mattePct}%`,
                background: 'rgba(0,0,0,0.62)',
                borderBottom: '1px solid rgba(255,255,255,0.2)',
                pointerEvents: 'none'
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: `${mattePct}%`,
                background: 'rgba(0,0,0,0.62)',
                borderTop: '1px solid rgba(255,255,255,0.2)',
                pointerEvents: 'none'
              }}
            />
          </>
        )}

        {/* Rule of Thirds Grid */}
        {settings.showGrid && (
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.16)' }} />
          </div>
        )}

        {/* Top-inside Viewfinder: Live Histogram + Camera Source Status */}
        <div
          className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            right: 10,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            pointerEvents: 'none'
          }}
        >
          {/* Cột trái trên khung ngắm: Tên màu giả lập + Nút Theo dõi AI gọn gàng */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, pointerEvents: 'auto' }}>
            <div
              className="glass-pill"
              style={{
                padding: '4px 10px',
                borderRadius: 99,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
              onClick={(e) => {
                e.stopPropagation();
                setShowBrandDrawer((v) => !v);
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: activeProfile.badgeColor,
                  boxShadow: `0 0 8px ${activeProfile.badgeColor}`
                }}
              />
              <span style={{ color: 'rgba(255,255,255,0.72)' }}>{activeProfile.brand}</span>
              <span style={{ color: '#fff' }}>{activeProfile.name}</span>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                const next = !trackingEnabled;
                setTrackingEnabled(next);
                Haptics.lensSwitch(settings.hapticsEnabled);
                if (next && displayCanvasRef.current && trackerRef.current) {
                  trackerRef.current.reset();
                  const locked = trackerRef.current.autoLockSubject(displayCanvasRef.current);
                  setTrackingState(locked);
                  showToast('Tracking AI: Bật (chạm chủ thể để khóa nét)');
                } else {
                  trackerRef.current?.reset();
                  setTrackingState((s) => ({ ...s, enabled: false, status: 'idle' }));
                  showToast('Tracking AI: Tắt');
                }
              }}
              className="glass-pill"
              title="Tracking AI — Bám nét chủ thể tự động"
              style={{
                padding: '4px 9px',
                borderRadius: 99,
                border: trackingEnabled ? '1px solid #34d399' : '1px solid rgba(255,255,255,0.14)',
                background: trackingEnabled ? 'rgba(16, 185, 129, 0.24)' : 'rgba(16, 16, 20, 0.72)',
                color: trackingEnabled ? '#6ee7b7' : 'rgba(255,255,255,0.86)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 10.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer'
              }}
            >
              <Crosshair size={12} />
              <span>{trackingEnabled ? 'Đang bám nét AI' : 'Tracking AI'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, pointerEvents: 'auto' }}>
            {settings.showHistogram && <LiveHistogram data={histogram} />}
          </div>
        </div>

        {/* Compact camera-retry pill in bottom-right corner (never overlaps histogram or composition badge) */}
        {!camera.isLiveCamera && !isDraggingControl && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              camera.retryCamera();
            }}
            className="glass-pill"
            style={{
              position: 'absolute',
              bottom: 10,
              right: 10,
              padding: '4px 9px',
              borderRadius: 99,
              fontSize: 9.5,
              fontWeight: 600,
              color: '#38bdf8',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
              zIndex: 15
            }}
            title={camera.cameraError || 'Kết nối camera thật'}
          >
            <Camera size={10} />
            Bật Camera
          </button>
        )}

        {/* AI Composition Guide Overlay */}
        {settings.aiCompositionEnabled && !isDraggingControl && (
          <>
            {/* Golden Ratio subtle dashed target frame */}
            <div
              style={{
                position: 'absolute',
                left: `${composition.goldenTarget.x * 100 - 16}%`,
                top: `${composition.goldenTarget.y * 100 - 14}%`,
                width: '32%',
                height: '28%',
                border: `1px dashed ${composition.isLevel ? 'rgba(52,211,153,0.48)' : 'rgba(245,184,46,0.52)'}`,
                borderRadius: 10,
                pointerEvents: 'none',
                transition: 'all 320ms ease'
              }}
            />
            <div
              className="glass-pill"
              style={{
                position: 'absolute',
                top: 72,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '4px 11px',
                borderRadius: 99,
                fontSize: 10.5,
                fontWeight: 600,
                color: composition.isLevel ? '#6ee7b7' : '#fde68a',
                whiteSpace: 'nowrap',
                pointerEvents: 'none'
              }}
            >
              {composition.arrow === 'left' && '← '}
              {composition.arrow === 'right' && '→ '}
              {composition.arrow === 'down' && '↓ '}
              {composition.suggestion}
            </div>
          </>
        )}

        {/* ── LỚP PHỦ TRACKING AI BÁM NÉT CHỦ THỂ THỜI GIAN THỰC ── */}
        {trackingEnabled && trackingState.status !== 'idle' && (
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
              zIndex: 18
            }}
          >
            {/* 4 góc khung bám nét kiểu máy ảnh Sony/Canon Pro */}
            <div style={{ position: 'absolute', top: 0, left: 0, width: 16, height: 16, borderTop: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderLeft: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderTopLeftRadius: 5 }} />
            <div style={{ position: 'absolute', top: 0, right: 0, width: 16, height: 16, borderTop: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderRight: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderTopRightRadius: 5 }} />
            <div style={{ position: 'absolute', bottom: 0, left: 0, width: 16, height: 16, borderBottom: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderLeft: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderBottomLeftRadius: 5 }} />
            <div style={{ position: 'absolute', bottom: 0, right: 0, width: 16, height: 16, borderBottom: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderRight: `2.5px solid ${trackingState.status === 'locked' ? '#34d399' : '#f5b82e'}`, borderBottomRightRadius: 5 }} />

            {/* Tâm chữ thập nhỏ */}
            <div style={{ position: 'absolute', left: '50%', top: '50%', width: 6, height: 6, borderRadius: '50%', transform: 'translate(-50%, -50%)', background: trackingState.status === 'locked' ? '#34d399' : '#f5b82e', boxShadow: '0 0 10px rgba(52,211,153,0.9)' }} />

            {/* Nhãn trạng thái Tracking AI phía trên khung */}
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
                color: trackingState.status === 'locked' ? '#6ee7b7' : '#fde68a',
                border: `1px solid ${trackingState.status === 'locked' ? 'rgba(52,211,153,0.55)' : 'rgba(245,184,46,0.55)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                pointerEvents: 'auto'
              }}
            >
              <span>
                {trackingState.status === 'locked'
                  ? `✦ ${trackingState.label} • ${trackingState.confidence}%`
                  : 'Đang tìm chủ thể...'}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setTrackingEnabled(false);
                  trackerRef.current?.reset();
                  setTrackingState((s) => ({ ...s, enabled: false, status: 'idle' }));
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#fff',
                  padding: 0,
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer'
                }}
                title="Tắt Tracking AI"
              >
                <X size={10} />
              </button>
            </div>

            {/* Gợi ý xoay máy nếu chủ thể đi sát mép khung */}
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
        )}

        {/* Focus / Exposure Lock Reticle */}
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
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                border: '1.5px solid #f5b82e',
                boxShadow: '0 0 14px rgba(245,184,46,0.35)',
                display: 'grid',
                placeItems: 'center'
              }}
            >
              <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#f5b82e' }} />
            </div>
            <div
              className="mono-num"
              style={{
                padding: '2px 6px',
                borderRadius: 6,
                background: 'rgba(0,0,0,0.68)',
                color: '#f5b82e',
                fontSize: 10,
                fontWeight: 700
              }}
            >
              EV {manual.ev >= 0 ? `+${manual.ev.toFixed(1)}` : manual.ev.toFixed(1)}
            </div>
          </div>
        )}

        {/* Profile switch / Capture toast */}
        {profileToast && (
          <div
            className="glass-pill"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '8px 16px',
              borderRadius: 99,
              fontSize: 12.5,
              fontWeight: 700,
              color: '#f5b82e',
              pointerEvents: 'none',
              zIndex: 25
            }}
          >
            {profileToast}
          </div>
        )}

        {/* Long Exposure Progress Overlay */}
        {longExpProgress !== null && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.42)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              zIndex: 30
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: '#f5b82e' }}>
              Phơi sáng dài AI • Đang gộp sáng ({longExpProgress}%)
            </div>
            <div style={{ width: 160, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
              <div style={{ width: `${longExpProgress}%`, height: '100%', background: '#f5b82e', transition: 'width 100ms linear' }} />
            </div>
          </div>
        )}

        {/* ── LIVE GPS COORDINATES + LOCATION + DATE/TIME HUD (chạm để tùy chỉnh nhanh) ── */}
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
              title="Chạm để chỉnh sửa vị trí, địa điểm, tọa độ & ngày giờ"
              style={{ pointerEvents: 'auto', cursor: 'pointer', maxWidth: '82%' }}
            >
              {settings.watermark.style === 'film-frame' ? (
                <div
                  className="mono-num"
                  style={{
                    textAlign: 'right',
                    color: '#ff9838',
                    textShadow: '0 0 8px rgba(255,115,0,0.75)',
                    fontSize: 10.5,
                    fontWeight: 700,
                    lineHeight: 1.4
                  }}
                >
                  {settings.watermark.showLocationName && <div>{effectiveGeo.locationLabel} ✎</div>}
                  {settings.watermark.showDateTime && <div>{dt.dateStr} &nbsp;{dt.timeStr}</div>}
                  {settings.watermark.showCoordinates && <div>{coordStr}</div>}
                </div>
              ) : (
                <div
                  className="glass-pill"
                  style={{
                    padding: '6px 10px',
                    borderRadius: 12,
                    fontSize: 10.5,
                    lineHeight: 1.45
                  }}
                >
                  {settings.watermark.showDeviceName && (
                    <div
                      style={{
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: 11,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 1
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Camera size={11} color="#f5b82e" />
                        <span>{settings.watermark.customDeviceName.trim() || 'iPhone 11 Pro Max'}</span>
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 9.5,
                          fontWeight: 600,
                          color: settings.watermark.useCustomStamp ? '#6ee7b7' : 'rgba(255,255,255,0.62)'
                        }}
                      >
                        <Pencil size={9} />
                        Tùy chỉnh
                      </span>
                    </div>
                  )}
                  {settings.watermark.showDateTime && (
                    <div
                      className="mono-num"
                      style={{
                        color: '#f5b82e',
                        fontWeight: 600,
                        fontSize: 10,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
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
                        <span className="mono-num" style={{ color: 'rgba(255,255,255,0.74)', fontSize: 10 }}>
                          {coordStr}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Shutter Flash Feedback */}
        {shutterFlash && (
          <div
            className="shutter-flash"
            style={{ position: 'absolute', inset: 0, background: '#fff', pointerEvents: 'none', zIndex: 35 }}
          />
        )}
      </div>

      {/* ══════════════════════════════════════════════════
          TIER 3: ONE-HAND CONTROL DECK (Thumb-Zone First)
         ══════════════════════════════════════════════════ */}
      <div
        style={{
          padding: '8px 10px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          background: '#000',
          flexShrink: 0
        }}
      >
        {/* 1. LIVE BRAND COLOR SIMULATION PICKER (Fujifilm, Canon, Sony, Nikon, Film) */}
        {showBrandDrawer && (
          <div
            className={`hud-fade ${isDraggingControl ? 'is-faded' : ''}`}
            style={{
              background: 'rgba(18, 18, 22, 0.92)',
              border: '1px solid rgba(255,255,255,0.09)',
              borderRadius: 16,
              padding: '7px 8px'
            }}
          >
            {/* Camera Brand Tabs: 6 cột vừa khít màn hình, không bao giờ bị cắt chữ */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4, marginBottom: 6 }}>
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
                      padding: '5px 2px',
                      borderRadius: 9,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.04)',
                      color: active ? '#f5b82e' : 'rgba(255,255,255,0.78)',
                      fontSize: 10.5,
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

            {/* Live Presets for Selected Brand */}
            <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              {brandProfiles.map((p) => {
                const isSelected = p.id === profileId;
                return (
                  <button
                    key={p.id}
                    onClick={() => selectProfile(p)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 9px 5px 6px',
                      borderRadius: 10,
                      border: isSelected ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: isSelected ? 'rgba(245,184,46,0.14)' : 'rgba(255,255,255,0.04)',
                      color: isSelected ? '#fff' : 'rgba(255,255,255,0.78)',
                      fontSize: 11,
                      fontWeight: isSelected ? 700 : 500,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 6,
                        background: p.previewGradient,
                        border: '1px solid rgba(255,255,255,0.24)',
                        display: 'inline-block',
                        flexShrink: 0
                      }}
                    />
                    <span>{p.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. LENS SELECTOR + PRO MANUAL TOGGLE + COLOR PICKER TOGGLE */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 4px',
            flexDirection: settings.leftHanded ? 'row-reverse' : 'row'
          }}
        >
          {/* Left Pill: Toggle Brand Color Simulation Drawer */}
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              setShowBrandDrawer((v) => !v);
            }}
            style={{
              height: 28,
              padding: '0 9px',
              borderRadius: 99,
              border: showBrandDrawer ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
              background: showBrandDrawer ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.07)',
              color: showBrandDrawer ? '#f5b82e' : 'rgba(255,255,255,0.8)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.5,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Palette size={12} />
            Màu phim
          </button>

          {/* Center: Adaptive Lens Selector (0.5 | 1x | 2x | 5x) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.07)',
              padding: '3px 6px',
              borderRadius: 99
            }}
          >
            {device.lenses.map((lens) => {
              const active = Math.abs(zoom - lens.zoom) < 0.12;
              return (
                <button
                  key={lens.label}
                  onClick={() => {
                    Haptics.lensSwitch(settings.hapticsEnabled);
                    setZoom(lens.zoom);
                  }}
                  onDoubleClick={() => setShowZoomWheel((v) => !v)}
                  className="mono-num"
                  style={{
                    width: active ? 36 : 28,
                    height: 26,
                    borderRadius: 99,
                    border: 'none',
                    background: active ? 'rgba(245,184,46,0.22)' : 'transparent',
                    color: active ? '#f5b82e' : 'rgba(255,255,255,0.75)',
                    fontSize: active ? 11.5 : 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 150ms ease'
                  }}
                >
                  {lens.label}
                </button>
              );
            })}
            <button
              onClick={() => setShowZoomWheel((v) => !v)}
              className="mono-num"
              style={{
                padding: '0 6px',
                height: 24,
                borderRadius: 99,
                border: 'none',
                background: showZoomWheel ? 'rgba(255,255,255,0.16)' : 'transparent',
                color: 'rgba(255,255,255,0.6)',
                fontSize: 9.5,
                cursor: 'pointer'
              }}
              title="Bánh xe tiêu cự lẻ (35mm, 50mm, 85mm)"
            >
              {Math.round(24 * zoom)}mm
            </button>
          </div>

          {/* Right Pill: Collapsed Manual Pro Toggle (M) */}
          <button
            onClick={() => {
              Haptics.dialTick(settings.hapticsEnabled);
              setManual((m) => ({ ...m, enabled: !m.enabled }));
            }}
            style={{
              height: 28,
              padding: '0 9px',
              borderRadius: 99,
              border: manual.enabled ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.14)',
              background: manual.enabled ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.07)',
              color: manual.enabled ? '#f5b82e' : 'rgba(255,255,255,0.8)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            <Sliders size={11} />Thủ công
          </button>
        </div>

        {/* Optional Smooth Zoom Focal Wheel (24mm / 35mm / 50mm / 85mm / 120mm) */}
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

        {/* 3. EXPANDED PRO MANUAL DIAL (Shutter | ISO | WB | EV | Peaking) */}
        {manual.enabled && (
          <div
            style={{
              background: 'rgba(16,16,20,0.9)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 16,
              padding: '6px 6px 4px'
            }}
          >
            <div style={{ display: 'flex', gap: 5, justifyContent: 'space-between', marginBottom: 4 }}>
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
                  onClick={() => {
                    Haptics.dialTick(settings.hapticsEnabled);
                    setActiveManualParam(p.id);
                  }}
                  className="mono-num"
                  style={{
                    flex: 1,
                    padding: '5px 4px',
                    borderRadius: 9,
                    border: activeManualParam === p.id ? '1px solid #f5b82e' : '1px solid transparent',
                    background: activeManualParam === p.id ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                    color: activeManualParam === p.id ? '#f5b82e' : '#e2e8f0',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => {
                  Haptics.dialTick(settings.hapticsEnabled);
                  setManual((m) => ({ ...m, focusPeaking: !m.focusPeaking }));
                }}
                style={{
                  padding: '5px 7px',
                  borderRadius: 9,
                  border: manual.focusPeaking ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                  background: manual.focusPeaking ? 'rgba(245,184,46,0.22)' : 'rgba(255,255,255,0.05)',
                  color: manual.focusPeaking ? '#f5b82e' : 'rgba(255,255,255,0.68)',
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title="Báo nét tay (Focus Peaking)"
              >
                Báo nét
              </button>
            </div>

            {activeManualParam === 'SHUTTER' && (
              <RulerDial
                label="Tốc độ màn trập"
                value={shutterIdx}
                min={0}
                max={SHUTTER_SPEEDS.length - 1}
                step={1}
                displayValue={manual.shutterSpeed}
                hapticsEnabled={settings.hapticsEnabled}
                onChange={(idx) => setManual((m) => ({ ...m, shutterSpeed: SHUTTER_SPEEDS[idx] || '1/125' }))}
                onDragStateChange={setIsDraggingControl}
              />
            )}
            {activeManualParam === 'ISO' && (
              <RulerDial
                label="Độ nhạy sáng ISO"
                value={isoIdx}
                min={0}
                max={ISO_VALUES.length - 1}
                step={1}
                displayValue={`ISO ${manual.iso}`}
                hapticsEnabled={settings.hapticsEnabled}
                onChange={(idx) => setManual((m) => ({ ...m, iso: ISO_VALUES[idx] || 100 }))}
                onDragStateChange={setIsDraggingControl}
              />
            )}
            {activeManualParam === 'WB' && (
              <RulerDial
                label="Cân bằng trắng (WB)"
                value={manual.whiteBalance}
                min={2800}
                max={8500}
                step={100}
                unit="K"
                hapticsEnabled={settings.hapticsEnabled}
                onChange={(wb) => setManual((m) => ({ ...m, whiteBalance: wb }))}
                onDragStateChange={setIsDraggingControl}
              />
            )}
            {activeManualParam === 'EV' && (
              <RulerDial
                label="Bù trừ phơi sáng (EV)"
                value={manual.ev}
                min={-2.0}
                max={2.0}
                step={0.1}
                displayValue={`${manual.ev >= 0 ? '+' : ''}${manual.ev.toFixed(1)} EV`}
                hapticsEnabled={settings.hapticsEnabled}
                onChange={(ev) => setManual((m) => ({ ...m, ev }))}
                onDragStateChange={setIsDraggingControl}
              />
            )}
          </div>
        )}

        {/* 4. MAIN ACTION ROW (Thumbnail | Mechanical Shutter | Flip Camera) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 18px 2px',
            flexDirection: settings.leftHanded ? 'row-reverse' : 'row'
          }}
        >
          {/* Left: Latest Capture Thumbnail -> Tap for AI Studio, small badge for Smart Roll */}
          <div style={{ position: 'relative', width: 52, height: 52 }}>
            <button
              onClick={() => {
                Haptics.dialTick(settings.hapticsEnabled);
                if (latestItem && latestItem.kind === 'photo') onOpenEditor(latestItem);
                else onOpenGallery();
              }}
              style={{
                width: 50,
                height: 50,
                borderRadius: 14,
                padding: 0,
                overflow: 'hidden',
                border: '1.5px solid rgba(255,255,255,0.28)',
                background: '#141418',
                cursor: 'pointer',
                display: 'grid',
                placeItems: 'center'
              }}
              title={latestItem ? 'Chạm để mở Studio AI chỉnh ảnh' : 'Mở Thư viện thông minh'}
            >
              {latestItem ? (
                latestItem.kind === 'video' ? (
                  <Video size={20} color="#f5b82e" />
                ) : (
                  <img
                    src={latestItem.dataUrl}
                    alt="Ảnh vừa chụp"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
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
              style={{
                position: 'absolute',
                right: -4,
                top: -5,
                padding: '1px 5px',
                borderRadius: 99,
                border: '1px solid rgba(0,0,0,0.6)',
                background: '#f5b82e',
                color: '#000',
                fontSize: 8.5,
                fontWeight: 800,
                cursor: 'pointer'
              }}
              title="Mở Thư viện thông minh"
            >
              KHO
            </button>
          </div>

          {/* Center: Precision Mechanical Shutter Button */}
          <button
            onPointerDown={handleShutterDown}
            onPointerMove={handleShutterMove}
            onPointerUp={handleShutterUp}
            aria-label="Chụp ảnh / Quay video"
            style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              border: `2.5px solid ${
                isRecording || mode === 'VIDEO'
                  ? '#ef4444'
                  : mode === 'PRO RAW' || mode === 'LONG EXP'
                    ? '#f5b82e'
                    : '#ffffff'
              }`,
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
                width: isRecording ? 28 : 58,
                height: isRecording ? 28 : 58,
                borderRadius: isRecording ? 8 : '50%',
                background:
                  mode === 'VIDEO' || isRecording
                    ? '#ef4444'
                    : mode === 'AI STUDIO'
                      ? 'linear-gradient(135deg, #f5b82e 0%, #fb923c 100%)'
                      : '#ffffff',
                transition: 'all 160ms ease',
                boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)'
              }}
            />
          </button>

          {/* Right: Flip Front / Rear Camera */}
          <button
            onClick={() => {
              Haptics.lensSwitch(settings.hapticsEnabled);
              camera.flipCamera();
            }}
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer'
            }}
            title="Đảo Camera trước / sau"
          >
            <RefreshCw size={20} />
          </button>
        </div>

        {/* 5. BOTTOM MODE STRIP (5 cột đều nhau, chữ tiếng Việt chuẩn dễ đọc, không cắt chữ) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            alignItems: 'center',
            gap: 2,
            padding: '2px 2px 2px'
          }}
        >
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
                  padding: '5px 2px 7px',
                  fontSize: 11,
                  fontWeight: active ? 700 : 500,
                  color: active ? '#f5b82e' : 'rgba(255,255,255,0.58)',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  cursor: 'pointer',
                  position: 'relative'
                }}
              >
                {m.label}
                {active && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 1,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      background: '#f5b82e'
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          BẢNG CHỈNH SỬA NHANH VỊ TRÍ, ĐỊA ĐIỂM, TỌA ĐỘ & THỜI GIAN
         ══════════════════════════════════════════════════ */}
      {showStampSheet && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 58,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end'
          }}
          onClick={() => setShowStampSheet(false)}
        >
          <div
            className="glass-sheet no-scrollbar"
            style={{
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: '16px 18px 26px',
              maxHeight: '84%',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 11
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ width: 38, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.22)', margin: '0 auto 4px' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={15} color="#f5b82e" />
                Thiết bị, Vị trí, Tọa độ &amp; Thời gian
              </div>
              <button
                onClick={() => setShowStampSheet(false)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Điều chỉnh tên Thiết bị chụp ảnh */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.78)', fontWeight: 600 }}>
                  Thiết bị chụp ảnh hiển thị
                </span>
                <button
                  onClick={() =>
                    onUpdateWatermark({
                      ...settings.watermark,
                      showDeviceName: !settings.watermark.showDeviceName
                    })
                  }
                  style={{
                    padding: '2px 8px',
                    borderRadius: 99,
                    border: 'none',
                    background: settings.watermark.showDeviceName ? 'rgba(245,184,46,0.22)' : 'rgba(255,255,255,0.1)',
                    color: settings.watermark.showDeviceName ? '#f5b82e' : 'rgba(255,255,255,0.6)',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {settings.watermark.showDeviceName ? 'Đang hiện' : 'Đang ẩn'}
                </button>
              </div>
              <input
                type="text"
                value={settings.watermark.customDeviceName}
                onChange={(e) =>
                  onUpdateWatermark({ ...settings.watermark, customDeviceName: e.target.value })
                }
                placeholder="VD: iPhone 11 Pro Max, Fujifilm X100VI, Leica Q3..."
                style={stampInputStyle}
              />
              <div className="no-scrollbar" style={{ display: 'flex', gap: 5, overflowX: 'auto', marginTop: 6 }}>
                {[
                  'iPhone 11 Pro Max',
                  'iPhone 16 Pro Max',
                  'Fujifilm X100VI',
                  'Canon EOS R5',
                  'Sony A7 IV',
                  'Nikon Z8',
                  'Leica Q3'
                ].map((devName) => (
                  <button
                    key={devName}
                    onClick={() =>
                      onUpdateWatermark({
                        ...settings.watermark,
                        showDeviceName: true,
                        customDeviceName: devName
                      })
                    }
                    style={{
                      padding: '4px 9px',
                      borderRadius: 99,
                      border:
                        settings.watermark.customDeviceName === devName
                          ? '1px solid #f5b82e'
                          : '1px solid rgba(255,255,255,0.14)',
                      background:
                        settings.watermark.customDeviceName === devName
                          ? 'rgba(245,184,46,0.18)'
                          : 'rgba(255,255,255,0.05)',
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

            {/* Chuyển nhanh Tự động GPS / Tùy chỉnh theo ý muốn */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
              <button
                onClick={() => {
                  onUpdateWatermark({ ...settings.watermark, useCustomStamp: false });
                  Haptics.dialTick(settings.hapticsEnabled);
                }}
                style={{
                  padding: '9px 8px',
                  borderRadius: 11,
                  border: !settings.watermark.useCustomStamp ? '1px solid #34d399' : '1px solid rgba(255,255,255,0.12)',
                  background: !settings.watermark.useCustomStamp ? 'rgba(52,211,153,0.16)' : 'rgba(255,255,255,0.04)',
                  color: !settings.watermark.useCustomStamp ? '#6ee7b7' : '#e2e8f0',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tự động GPS &amp; Giờ máy
              </button>
              <button
                onClick={() => {
                  onUpdateWatermark({
                    ...settings.watermark,
                    useCustomStamp: true,
                    customLocationName: settings.watermark.customLocationName || geo.locationLabel,
                    customLatitude:
                      settings.watermark.customLatitude ||
                      (geo.latitude !== null ? geo.latitude.toFixed(5) : '21.02851'),
                    customLongitude:
                      settings.watermark.customLongitude ||
                      (geo.longitude !== null ? geo.longitude.toFixed(5) : '105.85417'),
                    customDateTime: settings.watermark.customDateTime || toDateTimeLocalString(new Date())
                  });
                  Haptics.dialTick(settings.hapticsEnabled);
                }}
                style={{
                  padding: '9px 8px',
                  borderRadius: 11,
                  border: settings.watermark.useCustomStamp ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                  background: settings.watermark.useCustomStamp ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.04)',
                  color: settings.watermark.useCustomStamp ? '#f5b82e' : '#e2e8f0',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tùy chỉnh theo ý muốn
              </button>
            </div>

            {settings.watermark.useCustomStamp && (
              <>
                <div>
                  <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.72)', marginBottom: 4, fontWeight: 600 }}>
                    Tên địa điểm / Vị trí hiển thị
                  </div>
                  <input
                    type="text"
                    value={settings.watermark.customLocationName}
                    onChange={(e) =>
                      onUpdateWatermark({ ...settings.watermark, customLocationName: e.target.value })
                    }
                    placeholder="VD: Hồ Hoàn Kiếm, Hà Nội"
                    style={stampInputStyle}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.72)', marginBottom: 4, fontWeight: 600 }}>
                      Vĩ độ (Latitude)
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={settings.watermark.customLatitude}
                      onChange={(e) =>
                        onUpdateWatermark({ ...settings.watermark, customLatitude: e.target.value })
                      }
                      placeholder="21.02851"
                      className="mono-num"
                      style={stampInputStyle}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.72)', marginBottom: 4, fontWeight: 600 }}>
                      Kinh độ (Longitude)
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={settings.watermark.customLongitude}
                      onChange={(e) =>
                        onUpdateWatermark({ ...settings.watermark, customLongitude: e.target.value })
                      }
                      placeholder="105.85417"
                      className="mono-num"
                      style={stampInputStyle}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.72)', marginBottom: 4, fontWeight: 600 }}>
                    Ngày &amp; Giờ chụp tùy chọn
                  </div>
                  <input
                    type="datetime-local"
                    value={settings.watermark.customDateTime}
                    onChange={(e) =>
                      onUpdateWatermark({ ...settings.watermark, customDateTime: e.target.value })
                    }
                    style={{ ...stampInputStyle, colorScheme: 'dark' }}
                  />
                </div>

                {/* Gợi ý nhanh các địa danh phổ biến */}
                <div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', marginBottom: 5 }}>
                    Điền nhanh địa điểm mẫu:
                  </div>
                  <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
                    {[
                      { label: 'Lấy GPS thật', name: geo.locationLabel, lat: geo.latitude?.toFixed(5) || '20.85148', lng: geo.longitude?.toFixed(5) || '106.68653' },
                      { label: 'Hà Nội', name: 'Hồ Hoàn Kiếm, Hà Nội', lat: '21.02851', lng: '105.85417' },
                      { label: 'Hải Phòng', name: 'Nhà hát lớn, Hải Phòng', lat: '20.85610', lng: '106.68220' },
                      { label: 'Đà Nẵng', name: 'Cầu Rồng, Đà Nẵng', lat: '16.06110', lng: '108.22740' },
                      { label: 'TP.HCM', name: 'Quận 1, TP. Hồ Chí Minh', lat: '10.77689', lng: '106.70090' },
                      { label: 'Đà Lạt', name: 'Hồ Xuân Hương, Đà Lạt', lat: '11.94042', lng: '108.45831' }
                    ].map((loc) => (
                      <button
                        key={loc.label}
                        onClick={() =>
                          onUpdateWatermark({
                            ...settings.watermark,
                            useCustomStamp: true,
                            customLocationName: loc.name,
                            customLatitude: loc.lat,
                            customLongitude: loc.lng
                          })
                        }
                        style={{
                          padding: '5px 10px',
                          borderRadius: 99,
                          border: '1px solid rgba(255,255,255,0.14)',
                          background: 'rgba(255,255,255,0.06)',
                          color: '#e2e8f0',
                          fontSize: 11,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        {loc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <button
              onClick={() => {
                setShowStampSheet(false);
                showToast(
                  settings.watermark.useCustomStamp
                    ? 'Đã áp dụng Vị trí & Thời gian tùy chỉnh'
                    : 'Đang dùng GPS & Giờ thực tế'
                );
              }}
              style={{
                marginTop: 2,
                padding: '10px',
                borderRadius: 12,
                border: 'none',
                background: '#f5b82e',
                color: '#000',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Xong &amp; Hiển thị trên khung ảnh
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          THUMB-ZONE FORMAT & NATURAL LOOK BOTTOM SHEET
         ══════════════════════════════════════════════════ */}
      {showFormatSheet && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 55,
            background: 'rgba(0,0,0,0.58)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end'
          }}
          onClick={() => setShowFormatSheet(false)}
        >
          <div
            className="glass-sheet"
            style={{
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: '16px 18px 26px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ width: 38, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.2)', margin: '0 auto 14px' }} />
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>
              Định dạng & Tỷ lệ khung hình (Vùng ngón cái)
            </div>

            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', marginBottom: 6 }}>Định dạng ảnh / video</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 7, marginBottom: 14 }}>
              {(
                ['HEIF 12MP', 'ProRAW 48MP', 'RAW 12MP', 'Apple Log 4K60'] as CaptureFormat[]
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
                      padding: '10px 10px',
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

            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', marginBottom: 6 }}>Tỷ lệ khung hình</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, marginBottom: 14 }}>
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
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.6)' }}>
                  Tắt làm nét quá đà, giữ hạt phim & màu tự nhiên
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

const topBtnStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: '50%',
  color: '#f8fafc',
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer'
};

const stampInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  fontSize: 12.5,
  outline: 'none'
};
