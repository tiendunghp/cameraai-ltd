import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Undo2,
  Redo2,
  SplitSquareHorizontal,
  Download,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Eraser,
  Maximize2,
  Sun,
  Wand2,
  ZoomIn,
  ZoomOut,
  Check,
  Sliders,
  Palette,
  UserCheck,
  KeyRound,
  Loader2,
  Bot,
  X,
  PlusCircle
} from 'lucide-react';
import { AIProvider, AppSettings, CameraBrand, CapturedItem, EditAdjustments } from '../types';
import { CAMERA_BRANDS, FILM_PROFILES, getProfileById } from '../data/filmProfiles';
import { AI_PROMPT_PRESETS, AIPromptPreset, PROMPT_CATEGORIES, PromptCategoryId } from '../data/aiPrompts';
import { WebGLColorRenderer } from '../engine/colorGrading';
import {
  DEFAULT_ADJUSTMENTS,
  applyLocalIdPhotoBackdrop,
  computeAutoEnhance,
  parseVoiceToEditCommand,
  runAIAddObject,
  runAIExpand,
  runMagicEraserInpaint,
  runSmartUpscaleDenoise,
  testGeminiConnection,
  testOpenAIConnection
} from '../engine/aiProcessor';
import {
  SpeechSessionHandle,
  startVietnameseVoiceRecognition,
  stripVoiceEndTrigger
} from '../engine/voiceCommander';
import { Haptics } from '../engine/haptics';
import { RulerDial } from './RulerDial';

interface AIStudioEditorProps {
  item: CapturedItem;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
  onSaveEdited: (updated: CapturedItem) => void;
}

type EditorTab = 'Phép màu AI' | 'Bộ màu' | 'Chỉnh tay' | 'Làm đẹp AI';
type AdjustKey =
  | 'exposure'
  | 'contrast'
  | 'highlights'
  | 'shadows'
  | 'temperature'
  | 'saturation'
  | 'sharpness'
  | 'grain'
  | 'vignette';
type RetouchKey = 'skinSmooth' | 'blemishClean' | 'eyeBrighten' | 'portraitGlow' | 'relightIntensity';

interface HistorySnapshot {
  imageSrc: string;
  adjustments: EditAdjustments;
}

const ADJUST_ITEMS: { key: AdjustKey; label: string; min: number; max: number }[] = [
  { key: 'exposure', label: 'Ánh sáng', min: -100, max: 100 },
  { key: 'contrast', label: 'Tương phản', min: -100, max: 100 },
  { key: 'highlights', label: 'Vùng sáng', min: -100, max: 100 },
  { key: 'shadows', label: 'Vùng tối', min: -100, max: 100 },
  { key: 'temperature', label: 'Độ ấm', min: -100, max: 100 },
  { key: 'saturation', label: 'Độ bão hòa', min: -100, max: 100 },
  { key: 'sharpness', label: 'Độ nét', min: -50, max: 100 },
  { key: 'grain', label: 'Hạt phim', min: 0, max: 100 },
  { key: 'vignette', label: 'Tối góc', min: 0, max: 100 }
];

const RETOUCH_ITEMS: { key: RetouchKey; label: string }[] = [
  { key: 'skinSmooth', label: 'Mịn da AI' },
  { key: 'blemishClean', label: 'Đều màu da' },
  { key: 'eyeBrighten', label: 'Sáng mắt' },
  { key: 'portraitGlow', label: 'Da hồng hào' },
  { key: 'relightIntensity', label: 'Đèn 3D' }
];

const AI_ENGINES: { id: AIProvider; label: string; color: string }[] = [
  { id: 'local', label: 'AI Cục bộ', color: '#f5b82e' },
  { id: 'gemini', label: 'Gemini', color: '#38bdf8' },
  { id: 'openai', label: 'ChatGPT', color: '#34d399' }
];

export const AIStudioEditor: React.FC<AIStudioEditorProps> = ({
  item,
  settings,
  onUpdateSettings,
  onBack,
  onSaveEdited
}) => {
  const initialAdj: EditAdjustments = {
    ...DEFAULT_ADJUSTMENTS,
    profileId: 'natural-zero',
    profileIntensity: 0
  };

  const [history, setHistory] = useState<HistorySnapshot[]>([
    { imageSrc: item.dataUrl, adjustments: initialAdj }
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [adj, setAdj] = useState<EditAdjustments>(initialAdj);
  const [workingImgSrc, setWorkingImgSrc] = useState<string>(item.dataUrl);

  const [activeTab, setActiveTab] = useState<EditorTab>('Làm đẹp AI');
  const [looksBrand, setLooksBrand] = useState<CameraBrand>(item.brand || 'Fujifilm');
  const [activeAdjust, setActiveAdjust] = useState<AdjustKey>('exposure');
  const [activeRetouch, setActiveRetouch] = useState<RetouchKey>('skinSmooth');
  const [retouchSubMode, setRetouchSubMode] = useState<'prompts' | 'manual'>('prompts');
  const [selectedPromptCat, setSelectedPromptCat] = useState<PromptCategoryId>('id-photo');

  const [isComparing, setIsComparing] = useState(false);
  const [isDraggingDial, setIsDraggingDial] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);
  const [showAddObjectBar, setShowAddObjectBar] = useState(false);
  const [testingApi, setTestingApi] = useState<'gemini' | 'openai' | null>(null);
  const [apiTestMsg, setApiTestMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const voiceSessionRef = useRef<SpeechSessionHandle | null>(null);

  // Nhập lệnh giọng nói / văn bản
  const [promptInput, setPromptInput] = useState('');
  const [isListening, setIsListening] = useState(false);

  // Chế độ cọ Xóa vật thể
  const [eraserMode, setEraserMode] = useState(false);
  const [eraserPoints, setEraserPoints] = useState<{ x: number; y: number; r: number }[]>([]);
  const [isPainting, setIsPainting] = useState(false);

  // Kéo quả cầu Đánh sáng 3D
  const [draggingOrb, setDraggingOrb] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGLColorRenderer | null>(null);
  const imgObjRef = useRef<HTMLImageElement | null>(null);
  const [imgLoadedTick, setImgLoadedTick] = useState(0);

  const activeProfile = useMemo(() => getProfileById(adj.profileId), [adj.profileId]);
  const brandProfiles = useMemo(
    () => FILM_PROFILES.filter((p) => p.brand === looksBrand),
    [looksBrand]
  );
  const categoryPresets = useMemo(
    () => AI_PROMPT_PRESETS.filter((p) => p.category === selectedPromptCat),
    [selectedPromptCat]
  );

  const commitSnapshot = (nextSrc: string, nextAdj: EditAdjustments) => {
    const sliced = history.slice(0, historyIdx + 1);
    const updated = [...sliced, { imageSrc: nextSrc, adjustments: nextAdj }];
    setHistory(updated);
    setHistoryIdx(updated.length - 1);
    setWorkingImgSrc(nextSrc);
    setAdj(nextAdj);
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    Haptics.dialTick(settings.hapticsEnabled);
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setWorkingImgSrc(history[nextIdx].imageSrc);
    setAdj(history[nextIdx].adjustments);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    Haptics.dialTick(settings.hapticsEnabled);
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setWorkingImgSrc(history[nextIdx].imageSrc);
    setAdj(history[nextIdx].adjustments);
  };

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgObjRef.current = img;
      setImgLoadedTick((t) => t + 1);
    };
    img.src = workingImgSrc;
  }, [workingImgSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new WebGLColorRenderer(canvas);
    rendererRef.current = renderer;
    return () => renderer.dispose();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    const img = imgObjRef.current;
    if (!canvas || !renderer || !img || !img.naturalWidth) return;

    canvas.width = Math.min(1280, img.naturalWidth);
    canvas.height = Math.round((canvas.width / img.naturalWidth) * img.naturalHeight);

    if (isComparing) {
      renderer.render(img, {
        params: getProfileById('natural-zero').params,
        intensity: 0
      });
      return;
    }

    // Tổng hợp các thông số Làm đẹp AI (mịn da, đều màu da, sáng mắt, hồng hào chân dung)
    const retouchExtra: Partial<EditAdjustments> = {
      ...adj,
      sharpness: adj.sharpness - adj.skinSmooth * 0.42 - adj.blemishClean * 0.18,
      shadows: adj.shadows + adj.blemishClean * 0.16,
      highlights: adj.highlights + adj.eyeBrighten * 0.24 - adj.blemishClean * 0.08,
      contrast: adj.contrast + adj.eyeBrighten * 0.14,
      temperature: adj.temperature + adj.portraitGlow * 0.18,
      saturation: adj.saturation + adj.portraitGlow * 0.12
    };

    const profileWeight = adj.profileIntensity / 100;
    const isUsingNewLook = profileWeight > 0.01;
    const baseZero = getProfileById('natural-zero').params;
    const gradeBase = isUsingNewLook
      ? activeProfile.params
      : {
          ...baseZero,
          exposure: 0,
          contrast: 0,
          saturation: 0,
          vibrance: 0,
          temperature: 0,
          tint: 0,
          highlights: 0,
          shadows: 0,
          fade: 0,
          vignette: 0,
          grain: 0,
          sharpness: 0,
          monochrome: false,
          shadowTint: [0, 0, 0] as [number, number, number],
          highlightTint: [0, 0, 0] as [number, number, number],
          channelGain: [1, 1, 1] as [number, number, number]
        };

    renderer.render(img, {
      params: gradeBase,
      intensity: isUsingNewLook ? profileWeight : 1.0,
      relight: {
        enabled: adj.relightEnabled,
        x: adj.relightX,
        y: adj.relightY,
        intensity: adj.relightIntensity,
        warmth: adj.relightWarmth
      },
      extraAdjust: retouchExtra
    });
  }, [imgLoadedTick, adj, activeProfile, isComparing]);

  const flashStatus = (msg: string, ms = 3200) => {
    setAiStatus(msg);
    window.setTimeout(() => {
      setAiStatus((c) => (c === msg ? null : c));
    }, ms);
  };

  const selectAIEngine = (provider: AIProvider) => {
    Haptics.dialTick(settings.hapticsEnabled);
    onUpdateSettings({ ...settings, aiCloudProvider: provider });
    if (provider === 'gemini' && settings.geminiApiKey.trim().length < 10) {
      setShowApiModal(true);
    } else if (provider === 'openai' && settings.openaiApiKey.trim().length < 10) {
      setShowApiModal(true);
    } else {
      const name = provider === 'gemini' ? 'Google Gemini' : provider === 'openai' ? 'ChatGPT (OpenAI)' : 'AI Cục bộ';
      flashStatus(`Đã chuyển bộ xử lý sang ${name}`);
    }
  };

  // Các tác vụ AI 1 chạm
  const handleAutoEnhance = () => {
    const img = imgObjRef.current;
    if (!img) return;
    Haptics.aiSuccess(settings.hapticsEnabled);
    const autoPatch = computeAutoEnhance(img);
    commitSnapshot(workingImgSrc, { ...adj, ...autoPatch });
    flashStatus('AI đã tự động tối ưu ánh sáng & cân bằng màu');
  };

  const handleApplyMagicEraser = () => {
    const img = imgObjRef.current;
    if (!img || eraserPoints.length === 0) return;
    Haptics.aiSuccess(settings.hapticsEnabled);
    const inpainted = runMagicEraserInpaint(img, eraserPoints);
    setEraserPoints([]);
    setEraserMode(false);
    commitSnapshot(inpainted, adj);
    flashStatus('Đã xóa sạch vùng vật thể đã chọn');
  };

  const handleAIExpand = () => {
    const img = imgObjRef.current;
    if (!img) return;
    Haptics.aiSuccess(settings.hapticsEnabled);
    const expanded = runAIExpand(img);
    commitSnapshot(expanded, adj);
    flashStatus('AI đã mở rộng khung & lấy điểm tương đồng đắp viền liền mạch');
  };

  const handleAddObjectDirect = (cmd: string) => {
    const img = imgObjRef.current;
    if (!img || !cmd.trim()) return;
    const res = runAIAddObject(img, cmd);
    commitSnapshot(res.dataUrl, adj);
    Haptics.aiSuccess(settings.hapticsEnabled);
    setShowAddObjectBar(false);
    flashStatus(`Đã thêm vật thể AI: ${res.label}`);
  };

  const handleSmartDenoise = () => {
    const img = imgObjRef.current;
    if (!img) return;
    Haptics.aiSuccess(settings.hapticsEnabled);
    const upscaled = runSmartUpscaleDenoise(img);
    const next = { ...adj, denoiseStrength: 65, upscaled: true, sharpness: Math.min(100, adj.sharpness + 16) };
    commitSnapshot(upscaled, next);
    flashStatus('Đã khử nhiễu & nâng độ phân giải 1.5x');
  };

  // Thực thi lệnh AI (bằng Gemini / ChatGPT / AI Cục bộ)
  const runPromptEdit = async (text: string, preset?: AIPromptPreset) => {
    const cleanText = text.trim();
    if (!cleanText || isProcessingAI) return;
    setIsProcessingAI(true);
    const engineLabel =
      settings.aiCloudProvider === 'gemini'
        ? 'Google Gemini'
        : settings.aiCloudProvider === 'openai'
          ? 'ChatGPT'
          : 'AI Cục bộ';
    setAiStatus(`${engineLabel} đang phân tích & chỉnh sửa ảnh...`);

    try {
      const currentSnapshotUrl = canvasRef.current?.toDataURL('image/jpeg', 0.85) || workingImgSrc;
      const res = await parseVoiceToEditCommand(cleanText, adj, {
        provider: settings.aiCloudProvider,
        geminiApiKey: settings.geminiApiKey,
        openaiApiKey: settings.openaiApiKey,
        enableDirectImageGen: settings.enableDirectImageGen,
        imageDataUrl: currentSnapshotUrl
      });

      // Nếu Gemini hoặc ChatGPT trả về ảnh đã sửa trực tiếp (Image-to-Image)
      if (res.generatedImageUrl) {
        commitSnapshot(res.generatedImageUrl, { ...DEFAULT_ADJUSTMENTS, profileId: 'natural-zero', profileIntensity: 0 });
        Haptics.aiSuccess(settings.hapticsEnabled);
        setPromptInput('');
        flashStatus(`${res.engineUsed}: ${res.summary}`, 3800);
        return;
      }

      // Hợp nhất thông số từ AI hoặc Preset
      const mergedPatch =
        res.engineUsed === 'AI Cục bộ' && preset
          ? preset.localPatch
          : res.patch;

      const nextAdj: EditAdjustments = {
        ...adj,
        ...mergedPatch,
        ...(mergedPatch.profileId
          ? { profileIntensity: mergedPatch.profileIntensity ?? 90 }
          : {})
      };
      if (mergedPatch.profileId) {
        const p = getProfileById(mergedPatch.profileId);
        setLooksBrand(p.brand);
      }

      const action = res.triggerAction || preset?.extraAction;
      if (action === 'add-object' && imgObjRef.current) {
        const added = runAIAddObject(imgObjRef.current, res.addObjectPrompt || cleanText);
        commitSnapshot(added.dataUrl, nextAdj);
      } else if (action === 'auto-enhance' && imgObjRef.current) {
        const auto = computeAutoEnhance(imgObjRef.current);
        commitSnapshot(workingImgSrc, { ...nextAdj, ...auto });
      } else if (action === 'expand' && imgObjRef.current) {
        const exp = runAIExpand(imgObjRef.current);
        commitSnapshot(exp, nextAdj);
      } else if (action === 'denoise' && imgObjRef.current) {
        const up = runSmartUpscaleDenoise(imgObjRef.current);
        commitSnapshot(up, nextAdj);
      } else if (action === 'id-blue-bg' && imgObjRef.current) {
        const bg = applyLocalIdPhotoBackdrop(imgObjRef.current, 'blue');
        commitSnapshot(bg, nextAdj);
      } else if (action === 'id-white-bg' && imgObjRef.current) {
        const bg = applyLocalIdPhotoBackdrop(imgObjRef.current, 'white');
        commitSnapshot(bg, nextAdj);
      } else if (action === 'eraser-hint') {
        setEraserMode(true);
        commitSnapshot(workingImgSrc, nextAdj);
      } else {
        commitSnapshot(workingImgSrc, nextAdj);
      }

      Haptics.aiSuccess(settings.hapticsEnabled);
      setPromptInput('');
      flashStatus(
        res.warning ? `${res.warning}` : `${res.engineUsed}: ${res.summary}`,
        3800
      );
    } finally {
      setIsProcessingAI(false);
    }
  };

  const toggleVoiceMic = () => {
    if (isListening) {
      voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
      setIsListening(false);
      return;
    }

    setIsListening(true);
    setAiStatus('🎙️ Đang nghe lệnh tiếng Việt (VD: "Biến thành tiệc sinh nhật", "Làm ảnh thẻ", "Hoàn tác", "Lưu ảnh")...');
    voiceSessionRef.current = startVietnameseVoiceRecognition({
      onInterim: (partial) => setPromptInput(partial),
      onFinal: (transcript) => {
        setIsListening(false);
        voiceSessionRef.current = null;
        const low = transcript.toLowerCase();
        if (/(hoàn tác|quay lại bước|undo)/.test(low)) {
          handleUndo();
          flashStatus('🎙️ Đã hoàn tác bước trước');
          return;
        }
        if (/(làm lại|redo)/.test(low)) {
          handleRedo();
          flashStatus('🎙️ Đã làm lại');
          return;
        }
        if (/(lưu ảnh|xuất ảnh|save)/.test(low)) {
          handleSave();
          return;
        }
        setPromptInput(transcript);
        runPromptEdit(transcript);
      },
      onError: (errMsg) => {
        setIsListening(false);
        voiceSessionRef.current = null;
        flashStatus(errMsg, 3200);
      },
      onEnd: () => {
        setIsListening(false);
        voiceSessionRef.current = null;
      }
    });
  };

  // Tương tác trực tiếp trên vùng ảnh (Xóa vật thể / Kéo đèn 3D / Giữ so sánh ảnh gốc)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (eraserMode) {
      setIsPainting(true);
      setEraserPoints((pts) => [...pts, { x: nx, y: ny, r: 0.045 }]);
      return;
    }

    if (adj.relightEnabled) {
      setDraggingOrb(true);
      setAdj((a) => ({ ...a, relightX: nx, relightY: ny }));
      return;
    }

    setIsComparing(true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (eraserMode && isPainting) {
      setEraserPoints((pts) => [...pts, { x: nx, y: ny, r: 0.045 }]);
    } else if (adj.relightEnabled && draggingOrb) {
      setAdj((a) => ({ ...a, relightX: nx, relightY: ny }));
    }
  };

  const handleCanvasPointerUp = () => {
    if (isPainting) setIsPainting(false);
    if (draggingOrb) {
      setDraggingOrb(false);
      commitSnapshot(workingImgSrc, adj);
    }
    if (isComparing) setIsComparing(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    Haptics.aiSuccess(settings.hapticsEnabled);
    const finalUrl = canvas.toDataURL('image/jpeg', 0.95);
    const updated: CapturedItem = {
      ...item,
      dataUrl: finalUrl,
      profileId: adj.profileIntensity > 0 ? activeProfile.id : item.profileId,
      profileName: adj.profileIntensity > 0 ? activeProfile.name : item.profileName,
      brand: adj.profileIntensity > 0 ? activeProfile.brand : item.brand,
      aiTags: Array.from(new Set([...item.aiTags, 'Đã chỉnh AI']))
    };
    onSaveEdited(updated);
    flashStatus('Đã lưu ảnh chỉnh sửa vào Thư viện thông minh!');
  };

  const handleExportDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/jpeg', 0.96);
    a.download = `CameraAiLTD_Studio_${activeProfile.shortName.replace(/\s+/g, '_')}.jpg`;
    a.click();
    Haptics.aiSuccess(settings.hapticsEnabled);
  };

  const currentAdjustCfg = ADJUST_ITEMS.find((i) => i.key === activeAdjust) || ADJUST_ITEMS[0];
  const currentRetouchCfg = RETOUCH_ITEMS.find((i) => i.key === activeRetouch) || RETOUCH_ITEMS[0];
  const hasActiveCloudKey =
    (settings.aiCloudProvider === 'gemini' && settings.geminiApiKey.trim().length > 10) ||
    (settings.aiCloudProvider === 'openai' && settings.openaiApiKey.trim().length > 10);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 52,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)'
      }}
    >
      {/* ══════════════════════════════════════════════════
          TẦNG 1: THANH TIÊU ĐỀ TỐI GIẢN
         ══════════════════════════════════════════════════ */}
      <div
        className={`hud-fade ${isDraggingDial ? 'is-faded' : ''}`}
        style={{
          height: 50,
          padding: '6px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0
        }}
      >
        <button
          onClick={onBack}
          title="Quay lại máy ảnh"
          style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.09)',
            border: 'none',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer'
          }}
        >
          <ChevronLeft size={18} />
        </button>

        {/* Hoàn tác / Làm lại / Phóng to */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            style={{ ...headerIconBtn, opacity: historyIdx <= 0 ? 0.3 : 1 }}
            title="Hoàn tác"
          >
            <Undo2 size={15} />
          </button>
          <button
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            style={{ ...headerIconBtn, opacity: historyIdx >= history.length - 1 ? 0.3 : 1 }}
            title="Làm lại"
          >
            <Redo2 size={15} />
          </button>
          <button
            onClick={() => setZoomScale((z) => (z === 1 ? 1.8 : 1))}
            style={headerIconBtn}
            title="Phóng to soi chi tiết"
          >
            {zoomScale > 1 ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
          </button>
        </div>

        {/* So sánh ảnh gốc + Tải về + Lưu */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onPointerDown={() => setIsComparing(true)}
            onPointerUp={() => setIsComparing(false)}
            onPointerLeave={() => setIsComparing(false)}
            style={{ ...headerIconBtn, color: isComparing ? '#f5b82e' : '#fff' }}
            title="Giữ để xem ảnh gốc trước khi sửa"
          >
            <SplitSquareHorizontal size={15} />
          </button>
          <button onClick={handleExportDownload} style={headerIconBtn} title="Tải ảnh về máy">
            <Download size={15} />
          </button>
          <button
            onClick={handleSave}
            style={{
              padding: '6px 13px',
              borderRadius: 99,
              border: 'none',
              background: '#f5b82e',
              color: '#000',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            Lưu
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          TẦNG 2: VÙNG HIỂN THỊ ẢNH TƯƠNG TÁC
         ══════════════════════════════════════════════════ */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          padding: '2px 10px'
        }}
      >
        <div
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          style={{
            position: 'relative',
            maxWidth: '100%',
            maxHeight: '100%',
            borderRadius: 16,
            overflow: 'hidden',
            transform: `scale(${zoomScale})`,
            transition: draggingOrb || isPainting ? 'none' : 'transform 180ms ease',
            touchAction: 'none',
            cursor: eraserMode ? 'crosshair' : adj.relightEnabled ? 'grab' : 'pointer'
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              display: 'block',
              maxWidth: '100%',
              maxHeight: '46vh',
              width: 'auto',
              height: 'auto',
              borderRadius: 16
            }}
          />

          {/* Lớp tô Xóa vật thể */}
          {eraserMode && eraserPoints.length > 0 && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
            >
              {eraserPoints.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x * 100}
                  cy={pt.y * 100}
                  r={pt.r * 100}
                  fill="rgba(245, 184, 46, 0.45)"
                />
              ))}
            </svg>
          )}

          {/* Quả cầu ánh sáng 3D AI */}
          {adj.relightEnabled && !isComparing && (
            <div
              style={{
                position: 'absolute',
                left: `${adj.relightX * 100}%`,
                top: `${adj.relightY * 100}%`,
                transform: 'translate(-50%, -50%)',
                width: 46,
                height: 46,
                borderRadius: '50%',
                background:
                  'radial-gradient(circle at 32% 32%, #ffffff 0%, #fde68a 42%, rgba(245,184,46,0.45) 78%, transparent 100%)',
                boxShadow: '0 0 28px rgba(245, 184, 46, 0.9), inset 0 0 10px #fff',
                border: '1.5px solid rgba(255,255,255,0.85)',
                display: 'grid',
                placeItems: 'center',
                pointerEvents: 'none'
              }}
            >
              <Sun size={16} color="#92400e" />
            </div>
          )}

          {/* Nhãn Ảnh gốc khi giữ so sánh */}
          {isComparing && (
            <div
              className="glass-pill"
              style={{
                position: 'absolute',
                top: 10,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '4px 12px',
                borderRadius: 99,
                fontSize: 11,
                fontWeight: 700,
                color: '#f5b82e'
              }}
            >
              ẢNH GỐC (TRƯỚC KHI SỬA)
            </div>
          )}
        </div>

        {/* Thông báo trạng thái AI */}
        {aiStatus && (
          <div
            className="glass-pill"
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 14px',
              borderRadius: 99,
              fontSize: 11,
              fontWeight: 600,
              color: '#f5b82e',
              maxWidth: '92%',
              textAlign: 'center',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            {isProcessingAI && <Loader2 size={13} className="rec-blink" />}
            <span>{aiStatus}</span>
          </div>
        )}

        {/* Thanh xác nhận Xóa vật thể */}
        {eraserMode && (
          <div
            className="glass-pill"
            style={{
              position: 'absolute',
              top: 8,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 10px',
              borderRadius: 99,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11
            }}
          >
            <span>Tô lên vật thể cần xóa</span>
            <button
              onClick={handleApplyMagicEraser}
              disabled={eraserPoints.length === 0}
              style={{
                padding: '4px 10px',
                borderRadius: 99,
                border: 'none',
                background: eraserPoints.length ? '#f5b82e' : 'rgba(255,255,255,0.16)',
                color: eraserPoints.length ? '#000' : 'rgba(255,255,255,0.5)',
                fontWeight: 700,
                fontSize: 11,
                cursor: 'pointer'
              }}
            >
              <Check size={12} style={{ verticalAlign: 'middle' }} /> Xóa ngay
            </button>
            <button
              onClick={() => {
                setEraserPoints([]);
                setEraserMode(false);
              }}
              style={{
                padding: '4px 8px',
                borderRadius: 99,
                border: 'none',
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                fontSize: 11,
                cursor: 'pointer'
              }}
            >
              Hủy
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════
          TẦNG 3: BẢNG ĐIỀU KHIỂN AI 1 TAY (2 LỚP)
         ══════════════════════════════════════════════════ */}
      <div
        style={{
          background: 'rgba(12,12,16,0.97)',
          borderTop: '1px solid rgba(255,255,255,0.09)',
          padding: '8px 10px 8px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          flexShrink: 0
        }}
      >
        {/* ── TAB 1: PHÉP MÀU AI ── */}
        {activeTab === 'Phép màu AI' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {/* Thanh chọn nhanh Động cơ AI (AI Cục bộ / Gemini / ChatGPT) */}
            <AIEngineSwitcherBar
              provider={settings.aiCloudProvider}
              hasKey={hasActiveCloudKey}
              onSelect={selectAIEngine}
              onOpenApiModal={() => setShowApiModal(true)}
            />

            {/* Nhập lệnh giọng nói / Prompt tiếng Việt */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <button
                onClick={toggleVoiceMic}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: 'none',
                  background: isListening
                    ? '#ef4444'
                    : 'linear-gradient(135deg, #f5b82e 0%, #f97316 100%)',
                  color: isListening ? '#fff' : '#000',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                  boxShadow: '0 0 16px rgba(245,184,46,0.35)'
                }}
                title="Bấm để nói lệnh chỉnh sửa ảnh bằng tiếng Việt"
              >
                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>

              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  background: 'rgba(255,255,255,0.07)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 99,
                  padding: '2px 4px 2px 12px'
                }}
              >
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    const trig = stripVoiceEndTrigger(val);
                    if (trig.triggered && trig.text.length > 0) {
                      setPromptInput('');
                      runPromptEdit(trig.text);
                      return;
                    }
                    setPromptInput(val);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') runPromptEdit(promptInput);
                  }}
                  placeholder='Nói/gõ lệnh + "Hết" để chạy ngay (VD: "Biến thành tiệc sinh nhật hết")'
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    color: '#fff',
                    fontSize: 11.5,
                    outline: 'none'
                  }}
                />
                <button
                  onClick={() => runPromptEdit(promptInput)}
                  disabled={isProcessingAI}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: 'none',
                    background: promptInput.trim() ? '#f5b82e' : 'rgba(255,255,255,0.1)',
                    color: promptInput.trim() ? '#000' : 'rgba(255,255,255,0.45)',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer'
                  }}
                  title="Áp dụng lệnh AI"
                >
                  <Send size={12} />
                </button>
              </div>
            </div>

            {/* Các công cụ AI 1 chạm */}
            <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              <MagicActionButton
                icon={<Wand2 size={14} />}
                label="Tự động tối ưu"
                onClick={handleAutoEnhance}
              />
              <MagicActionButton
                icon={<Eraser size={14} />}
                label="Xóa vật thể"
                active={eraserMode}
                onClick={() => {
                  setEraserMode((v) => !v);
                  setAdj((a) => ({ ...a, relightEnabled: false }));
                  Haptics.dialTick(settings.hapticsEnabled);
                }}
              />
              <MagicActionButton
                icon={<PlusCircle size={14} />}
                label="Thêm vật thể"
                active={showAddObjectBar}
                onClick={() => {
                  setShowAddObjectBar((v) => !v);
                  Haptics.dialTick(settings.hapticsEnabled);
                }}
              />
              <MagicActionButton
                icon={<Maximize2 size={14} />}
                label="Mở rộng AI"
                onClick={handleAIExpand}
              />
              <MagicActionButton
                icon={<Sun size={14} />}
                label="Đánh sáng 3D"
                active={adj.relightEnabled}
                onClick={() => {
                  setEraserMode(false);
                  const next = { ...adj, relightEnabled: !adj.relightEnabled };
                  commitSnapshot(workingImgSrc, next);
                  Haptics.dialTick(settings.hapticsEnabled);
                  if (next.relightEnabled) {
                    flashStatus('Kéo quả cầu ánh sáng 3D trên ảnh để đổi hướng chiếu sáng');
                  }
                }}
              />
              <MagicActionButton
                icon={<Sparkles size={14} />}
                label="Khử nhiễu & Nét"
                active={adj.upscaled}
                onClick={handleSmartDenoise}
              />
            </div>
            {/* Thanh chọn nhanh Thêm vật thể bằng câu lệnh / giọng nói */}
            {showAddObjectBar && (
              <div className="no-scrollbar" style={{ display: 'flex', gap: 5, overflowX: 'auto' }}>
                {[
                  { icon: '🎂', label: 'Tiệc sinh nhật', cmd: 'Make this his birthday party - Biến thành tiệc sinh nhật' },
                  { icon: '🎄', label: 'Đêm Giáng sinh', cmd: 'Biến thành đêm Giáng sinh lung linh tuyết rơi' },
                  { icon: '🎆', label: 'Đêm pháo hoa', cmd: 'Thêm pháo hoa rực rỡ bầu trời đêm' },
                  { icon: '🌸', label: 'Hoa anh đào', cmd: 'Thêm hoa anh đào rơi' },
                  { icon: '❄️', label: 'Tuyết rơi', cmd: 'Thêm tuyết rơi mùa đông' },
                  { icon: '🕊️', label: 'Chim bay', cmd: 'Thêm đàn chim bay' },
                  { icon: '🌕', label: 'Trăng tròn', cmd: 'Thêm vầng trăng tròn' },
                  { icon: '🏮', label: 'Đèn lồng', cmd: 'Thêm đèn lồng đỏ' },
                  { icon: '🌈', label: 'Cầu vồng', cmd: 'Thêm cầu vồng' },
                  { icon: '🦋', label: 'Bướm bay', cmd: 'Thêm bướm bay' },
                  { icon: '☀️', label: 'Tia nắng', cmd: 'Thêm tia nắng lấp lánh' }
                ].map((obj) => (
                  <button
                    key={obj.label}
                    onClick={() => handleAddObjectDirect(obj.cmd)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 99,
                      border: '1px solid rgba(56,189,248,0.4)',
                      background: 'rgba(56,189,248,0.12)',
                      color: '#bae6fd',
                      fontSize: 10.5,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    {obj.icon} {obj.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: BỘ MÀU GIẢ LẬP HÃNG MÁY ẢNH ── */}
        {activeTab === 'Bộ màu' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <RulerDial
              label={`Độ đậm màu (${activeProfile.brand} • ${activeProfile.shortName})`}
              value={adj.profileIntensity}
              min={0}
              max={100}
              step={1}
              unit="%"
              hapticsEnabled={settings.hapticsEnabled}
              onChange={(v) => setAdj((a) => ({ ...a, profileIntensity: v }))}
              onDragStateChange={setIsDraggingDial}
            />

            <div className="no-scrollbar" style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingRight: 8 }}>
              {CAMERA_BRANDS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setLooksBrand(b.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 9,
                    border: looksBrand === b.id ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                    background: looksBrand === b.id ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                    color: looksBrand === b.id ? '#f5b82e' : '#e2e8f0',
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="no-scrollbar" style={{ display: 'flex', gap: 7, overflowX: 'auto' }}>
              {brandProfiles.map((p) => {
                const selected = adj.profileId === p.id && adj.profileIntensity > 0;
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      Haptics.dialTick(settings.hapticsEnabled);
                      commitSnapshot(workingImgSrc, { ...adj, profileId: p.id, profileIntensity: 100 });
                    }}
                    style={{
                      width: 74,
                      padding: 4,
                      borderRadius: 11,
                      border: selected ? '1.5px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: selected ? 'rgba(245,184,46,0.14)' : 'rgba(255,255,255,0.04)',
                      color: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      flexShrink: 0,
                      cursor: 'pointer'
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: 28,
                        borderRadius: 7,
                        background: p.previewGradient
                      }}
                    />
                    <span style={{ fontSize: 10, fontWeight: 600, whiteSpace: 'nowrap' }}>{p.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 3: CHỈNH TAY (RULER DIAL) ── */}
        {activeTab === 'Chỉnh tay' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <RulerDial
              label={currentAdjustCfg.label}
              value={adj[activeAdjust]}
              min={currentAdjustCfg.min}
              max={currentAdjustCfg.max}
              step={1}
              hapticsEnabled={settings.hapticsEnabled}
              onChange={(v) => setAdj((a) => ({ ...a, [activeAdjust]: v }))}
              onDragStateChange={(dragging) => {
                setIsDraggingDial(dragging);
                if (!dragging) commitSnapshot(workingImgSrc, adj);
              }}
            />
            <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              {ADJUST_ITEMS.map((it) => {
                const active = activeAdjust === it.key;
                const modified = adj[it.key] !== 0;
                return (
                  <button
                    key={it.key}
                    onClick={() => {
                      Haptics.dialTick(settings.hapticsEnabled);
                      setActiveAdjust(it.key);
                    }}
                    style={{
                      padding: '7px 11px',
                      borderRadius: 11,
                      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                      color: active ? '#f5b82e' : modified ? '#fde68a' : 'rgba(255,255,255,0.75)',
                      fontSize: 11,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    {it.label}
                    {modified && ` (${adj[it.key] > 0 ? '+' : ''}${adj[it.key]})`}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 4: LÀM ĐẸP AI (RETOUCH TÍCH HỢP GEMINI / CHATGPT & KHO PROMPT SẴN) ── */}
        {activeTab === 'Làm đẹp AI' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Hàng 1: Chọn bộ máy AI (tách riêng 1 hàng thoáng, không bao giờ đè chữ) */}
            <AIEngineSwitcherBar
              provider={settings.aiCloudProvider}
              hasKey={hasActiveCloudKey}
              onSelect={selectAIEngine}
              onOpenApiModal={() => setShowApiModal(true)}
            />

            {/* Hàng 2: Chuyển chế độ Mẫu AI / Thanh kéo + Tiêu đề rõ ràng */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.65)' }}>
                {retouchSubMode === 'prompts' ? 'Chọn chủ đề prompt mẫu' : 'Tinh chỉnh làm đẹp thủ công'}
              </span>
              <div
                style={{
                  display: 'flex',
                  background: 'rgba(255,255,255,0.08)',
                  borderRadius: 99,
                  padding: 2,
                  flexShrink: 0
                }}
              >
                <button
                  onClick={() => setRetouchSubMode('prompts')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 99,
                    border: 'none',
                    background: retouchSubMode === 'prompts' ? '#f5b82e' : 'transparent',
                    color: retouchSubMode === 'prompts' ? '#000' : 'rgba(255,255,255,0.78)',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Mẫu AI
                </button>
                <button
                  onClick={() => setRetouchSubMode('manual')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 99,
                    border: 'none',
                    background: retouchSubMode === 'manual' ? '#f5b82e' : 'transparent',
                    color: retouchSubMode === 'manual' ? '#000' : 'rgba(255,255,255,0.78)',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Thanh kéo
                </button>
              </div>
            </div>

            {retouchSubMode === 'prompts' ? (
              <>
                {/* Danh mục Prompt sẵn: Ảnh chứng minh | Ảnh chân dung | Ảnh phong cảnh | Ảnh Streetlife | ... */}
                <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingRight: 12 }}>
                  {PROMPT_CATEGORIES.map((cat) => {
                    const active = selectedPromptCat === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => {
                          Haptics.dialTick(settings.hapticsEnabled);
                          setSelectedPromptCat(cat.id);
                        }}
                        style={{
                          padding: '5px 11px',
                          borderRadius: 99,
                          border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                          background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.05)',
                          color: active ? '#f5b82e' : 'rgba(255,255,255,0.84)',
                          fontSize: 11,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        {cat.icon} {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Danh sách Prompt mẫu theo danh mục (đủ rộng & tự xuống dòng, không mất chữ) */}
                <div className="no-scrollbar" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2, paddingRight: 12 }}>
                  {categoryPresets.map((preset) => (
                    <button
                      key={preset.id}
                      disabled={isProcessingAI}
                      onClick={() => runPromptEdit(preset.prompt, preset)}
                      style={{
                        width: 204,
                        padding: '9px 11px',
                        borderRadius: 12,
                        border: '1px solid rgba(245,184,46,0.28)',
                        background: 'rgba(255,255,255,0.06)',
                        textAlign: 'left',
                        cursor: isProcessingAI ? 'wait' : 'pointer',
                        flexShrink: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fef08a', lineHeight: 1.32, whiteSpace: 'normal' }}>
                        ✦ {preset.title}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.7)', lineHeight: 1.38, whiteSpace: 'normal' }}>
                        {preset.subtitle}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Ô nhập prompt Retouch tự do cho Gemini / ChatGPT */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: 99,
                      padding: '2px 4px 2px 11px'
                    }}
                  >
                    <Bot size={13} color="#f5b82e" style={{ marginRight: 6, flexShrink: 0 }} />
                    <input
                      type="text"
                      value={promptInput}
                      onChange={(e) => setPromptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') runPromptEdit(promptInput);
                      }}
                      placeholder={`Nhập yêu cầu riêng cho ${
                        settings.aiCloudProvider === 'gemini'
                          ? 'Gemini'
                          : settings.aiCloudProvider === 'openai'
                            ? 'ChatGPT'
                            : 'AI Retouch'
                      }...`}
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        color: '#fff',
                        fontSize: 11,
                        outline: 'none'
                      }}
                    />
                    <button
                      onClick={() => runPromptEdit(promptInput)}
                      disabled={isProcessingAI || !promptInput.trim()}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        border: 'none',
                        background: promptInput.trim() ? '#f5b82e' : 'rgba(255,255,255,0.1)',
                        color: promptInput.trim() ? '#000' : 'rgba(255,255,255,0.4)',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer'
                      }}
                      title="Gửi yêu cầu chỉnh sửa"
                    >
                      <Send size={11} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              /* Thanh kéo tinh chỉnh Làm đẹp thủ công */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <RulerDial
                  label={currentRetouchCfg.label}
                  value={adj[activeRetouch]}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  hapticsEnabled={settings.hapticsEnabled}
                  onChange={(v) =>
                    setAdj((a) => ({
                      ...a,
                      [activeRetouch]: v,
                      ...(activeRetouch === 'relightIntensity' ? { relightEnabled: v > 0 } : {})
                    }))
                  }
                  onDragStateChange={(dragging) => {
                    setIsDraggingDial(dragging);
                    if (!dragging) commitSnapshot(workingImgSrc, adj);
                  }}
                />
                <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
                  {RETOUCH_ITEMS.map((r) => (
                    <button
                      key={r.key}
                      onClick={() => {
                        setActiveRetouch(r.key);
                        if (r.key === 'relightIntensity') {
                          setAdj((a) => ({ ...a, relightEnabled: true }));
                        }
                      }}
                      style={{
                        padding: '7px 11px',
                        borderRadius: 10,
                        border: activeRetouch === r.key ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.1)',
                        background: activeRetouch === r.key ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.05)',
                        color: activeRetouch === r.key ? '#f5b82e' : '#e2e8f0',
                        fontSize: 11,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer'
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* LỚP 2: THANH CHUYỂN NHÓM CÔNG CỤ DƯỚI CÙNG */}
        <div
          className={`hud-fade ${isDraggingDial ? 'is-faded' : ''}`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 4,
            paddingTop: 4,
            borderTop: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          {(
            [
              { id: 'Phép màu AI', icon: <Sparkles size={14} /> },
              { id: 'Bộ màu', icon: <Palette size={14} /> },
              { id: 'Chỉnh tay', icon: <Sliders size={14} /> },
              { id: 'Làm đẹp AI', icon: <UserCheck size={14} /> }
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  Haptics.dialTick(settings.hapticsEnabled);
                  setActiveTab(t.id);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '5px 2px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                  color: active ? '#f5b82e' : 'rgba(255,255,255,0.58)',
                  fontSize: 10.5,
                  fontWeight: active ? 700 : 500,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer'
                }}
              >
                {t.icon}
                <span>{t.id}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          HỘP THOẠI KẾT NỐI KHÓA API GEMINI & CHATGPT NHANH
         ══════════════════════════════════════════════════ */}
      {showApiModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 70,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end'
          }}
          onClick={() => setShowApiModal(false)}
        >
          <div
            className="glass-sheet"
            style={{
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: '16px 18px 26px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={15} color="#f5b82e" />
                Kết nối Gemini & ChatGPT sửa ảnh
              </div>
              <button
                onClick={() => setShowApiModal(false)}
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

            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.68)', lineHeight: 1.45 }}>
              Nhập khóa API để <strong>Google Gemini</strong> hoặc <strong>ChatGPT (OpenAI)</strong> nhìn trực tiếp bức ảnh và tự động chỉnh sáng, làm đẹp da, đổi nền ảnh thẻ hoặc tạo màu theo yêu cầu tiếng Việt. Khóa chỉ lưu cục bộ trên máy của bạn.
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#38bdf8' }}>Khóa API Google Gemini</span>
                <button
                  onClick={async () => {
                    setTestingApi('gemini');
                    setApiTestMsg(null);
                    const res = await testGeminiConnection(settings.geminiApiKey);
                    setApiTestMsg(res);
                    setTestingApi(null);
                  }}
                  disabled={testingApi !== null}
                  style={{
                    padding: '3px 9px',
                    borderRadius: 99,
                    border: '1px solid rgba(56,189,248,0.55)',
                    background: 'rgba(56,189,248,0.14)',
                    color: '#7dd3fc',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {testingApi === 'gemini' ? 'Đang thử...' : 'Kiểm tra kết nối'}
                </button>
              </div>
              <input
                type="password"
                value={settings.geminiApiKey}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, geminiApiKey: e.target.value })
                }
                placeholder="Dán Gemini API Key (AIza...)"
                style={apiInputStyle}
              />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#34d399' }}>Khóa API ChatGPT (OpenAI)</span>
                <button
                  onClick={async () => {
                    setTestingApi('openai');
                    setApiTestMsg(null);
                    const res = await testOpenAIConnection(settings.openaiApiKey);
                    setApiTestMsg(res);
                    setTestingApi(null);
                  }}
                  disabled={testingApi !== null}
                  style={{
                    padding: '3px 9px',
                    borderRadius: 99,
                    border: '1px solid rgba(52,211,153,0.55)',
                    background: 'rgba(52,211,153,0.14)',
                    color: '#6ee7b7',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {testingApi === 'openai' ? 'Đang thử...' : 'Kiểm tra kết nối'}
                </button>
              </div>
              <input
                type="password"
                value={settings.openaiApiKey}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, openaiApiKey: e.target.value })
                }
                placeholder="Dán OpenAI API Key (sk-...)"
                style={apiInputStyle}
              />
            </div>

            {apiTestMsg && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: apiTestMsg.ok ? '1px solid rgba(52,211,153,0.5)' : '1px solid rgba(248,113,113,0.5)',
                  background: apiTestMsg.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)',
                  color: apiTestMsg.ok ? '#a7f3d0' : '#fecaca',
                  fontSize: 11,
                  lineHeight: 1.4
                }}
              >
                {apiTestMsg.ok ? '✓ ' : '⚠ '}
                {apiTestMsg.message}
              </div>
            )}

            <div
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  enableDirectImageGen: !settings.enableDirectImageGen
                })
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 11px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                cursor: 'pointer',
                gap: 10
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>Chế độ sửa pixel ảnh trực tiếp (GenAI)</div>
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.55)' }}>
                  Cho phép Gemini / ChatGPT tự thay nền ảnh thẻ, xóa người hoặc chỉnh chi tiết trực tiếp
                </div>
              </div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: settings.enableDirectImageGen ? '#f5b82e' : 'rgba(255,255,255,0.45)'
                }}
              >
                {settings.enableDirectImageGen ? 'BẬT' : 'TẮT'}
              </span>
            </div>

            <button
              onClick={() => {
                setShowApiModal(false);
                flashStatus('Đã lưu cấu hình kết nối Gemini / ChatGPT');
              }}
              style={{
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
              Xong & Áp dụng ngay
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const AIEngineSwitcherBar: React.FC<{
  provider: AIProvider;
  hasKey: boolean;
  onSelect: (p: AIProvider) => void;
  onOpenApiModal: () => void;
}> = ({ provider, hasKey, onSelect, onOpenApiModal }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
      alignItems: 'center',
      gap: 5,
      width: '100%'
    }}
  >
    {AI_ENGINES.map((eng) => {
      const active = provider === eng.id;
      return (
        <button
          key={eng.id}
          onClick={() => onSelect(eng.id)}
          style={{
            padding: '5px 4px',
            borderRadius: 9,
            border: active ? `1px solid ${eng.color}` : '1px solid rgba(255,255,255,0.12)',
            background: active ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.04)',
            color: active ? eng.color : 'rgba(255,255,255,0.78)',
            fontSize: 10.5,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: active ? eng.color : 'rgba(255,255,255,0.3)',
              flexShrink: 0
            }}
          />
          <span>{eng.label}</span>
        </button>
      );
    })}
    <button
      onClick={onOpenApiModal}
      title="Nhập khóa API Gemini / ChatGPT"
      style={{
        padding: '5px 4px',
        borderRadius: 9,
        border: hasKey ? '1px solid rgba(52,211,153,0.45)' : '1px solid rgba(245,184,46,0.42)',
        background: 'rgba(255,255,255,0.06)',
        color: hasKey ? '#6ee7b7' : '#fde68a',
        fontSize: 10.5,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        whiteSpace: 'nowrap',
        cursor: 'pointer'
      }}
    >
      <KeyRound size={11} />
      <span>{hasKey ? 'Đã nối' : 'Khóa API'}</span>
    </button>
  </div>
);

const MagicActionButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}> = ({ icon, label, active, onClick }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      padding: '8px 11px',
      borderRadius: 12,
      border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
      background: active ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.06)',
      color: active ? '#f5b82e' : '#f8fafc',
      fontSize: 11,
      fontWeight: 600,
      whiteSpace: 'nowrap',
      cursor: 'pointer',
      flexShrink: 0
    }}
  >
    {icon}
    <span>{label}</span>
  </button>
);

const headerIconBtn: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.09)',
  color: '#fff',
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer'
};

const apiInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  fontSize: 12,
  outline: 'none'
};

interface SpeechRecognitionEvent {
  results: { [index: number]: { [index: number]: { transcript: string } } };
}
interface SpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}
