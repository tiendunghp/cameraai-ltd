import { BokehStyle, CameraMode } from '../types';

export interface AlphaAssistantSuggestion {
  sceneLabel: string;
  reason: string;
  profileId: string;
  profileName: string;
  recommendedZoom: number;
  recommendedMm: string;
  recommendedMode: CameraMode;
  recommendedBokeh?: BokehStyle;
  enableNightography?: boolean;
}

/**
 * 1. SONY XPERIA 1 VIII — AI Camera Assistant (Xperia Intelligence)
 * Phân tích độ sáng trung bình, độ tương phản, nhiệt độ màu và sự hiện diện chủ thể/khuôn mặt
 * để gợi ý sẵn Creative Look + tiêu cự + xóa phông / Nightography chỉ bằng 1 chạm.
 */
export function analyzeAlphaSceneSuggestion(
  canvas: HTMLCanvasElement,
  hasTrackedSubject: boolean
): AlphaAssistantSuggestion {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width < 16 || canvas.height < 16) {
    return {
      sceneLabel: 'Đường phố ban ngày',
      reason: 'Ánh sáng cân bằng — Sony Creative Look FL sắc nét',
      profileId: 'sony-fl',
      profileName: 'Sony FL',
      recommendedZoom: 1.5,
      recommendedMm: '35mm',
      recommendedMode: 'PHOTO'
    };
  }

  // Downsample tiny 24x24 patch (zero allocations via reused offscreen canvas)
  const sc = ensureAnalyzerCanvas();
  const sctx = sc.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(canvas, 0, 0, 24, 24);
  const px = sctx.getImageData(0, 0, 24, 24).data;

  let sumLum = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let brightCount = 0;
  let darkCount = 0;
  const total = 24 * 24;

  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumLum += lum;
    sumR += r;
    sumG += g;
    sumB += b;
    if (lum > 210) brightCount++;
    if (lum < 48) darkCount++;
  }

  const avgLum = sumLum / total;
  const avgR = sumR / total;
  const avgG = sumG / total;
  const avgB = sumB / total;
  const warmth = avgR - avgB;
  const greenRatio = avgG / Math.max(1, (avgR + avgB) * 0.5);

  // 1. Thiếu sáng / Chụp đêm
  if (avgLum < 72 || darkCount / total > 0.45) {
    return {
      sceneLabel: 'Đêm thiếu sáng',
      reason: 'Đề xuất Sony S-Cinetone • 24mm • Nightography F1.4',
      profileId: 'sony-scinetone',
      profileName: 'S-Cinetone',
      recommendedZoom: 1.0,
      recommendedMm: '24mm',
      recommendedMode: 'PHOTO',
      enableNightography: true
    };
  }

  // 2. Chân dung khi Tracking AI đang thấy chủ thể
  if (hasTrackedSubject) {
    return {
      sceneLabel: 'Chân dung chủ thể',
      reason: 'Đề xuất Canon Portrait • Tele 85mm • Xóa phông f/1.4',
      profileId: 'canon-portrait',
      profileName: 'Canon Portrait',
      recommendedZoom: 3.5,
      recommendedMm: '85mm',
      recommendedMode: 'PORTRAIT',
      recommendedBokeh: 'rainbow'
    };
  }

  // 3. Hoàng hôn / Nắng chiều ấm áp
  if (warmth > 24 && avgLum > 90) {
    return {
      sceneLabel: 'Hoàng hôn ấm áp',
      reason: 'Đề xuất Fuji Classic Neg • 35mm • Giữ dải sáng chiều',
      profileId: 'fuji-classic-neg',
      profileName: 'Classic Neg',
      recommendedZoom: 1.45,
      recommendedMm: '35mm',
      recommendedMode: 'PHOTO'
    };
  }

  // 4. Thiên nhiên / Cây xanh phong cảnh
  if (greenRatio > 1.08 && brightCount / total < 0.4) {
    return {
      sceneLabel: 'Phong cảnh thiên nhiên',
      reason: 'Đề xuất Fuji Velvia • 16mm góc rộng • Màu lá rực sâu',
      profileId: 'fuji-velvia',
      profileName: 'Fuji Velvia',
      recommendedZoom: 0.65,
      recommendedMm: '16mm',
      recommendedMode: 'PHOTO'
    };
  }

  // 5. Ngược sáng / Tương phản cao
  if (brightCount / total > 0.25 && darkCount / total > 0.2) {
    return {
      sceneLabel: 'Ngược sáng HDR',
      reason: 'Đề xuất Leica Contemp • 50mm • RAW Đa khung cân sáng',
      profileId: 'leica-contemporary',
      profileName: 'Leica Contemp',
      recommendedZoom: 2.0,
      recommendedMm: '50mm',
      recommendedMode: 'PHOTO'
    };
  }

  return {
    sceneLabel: 'Đường phố sắc nét',
    reason: 'Đề xuất Sony Look FL • 35mm • Tương phản hiện đại',
    profileId: 'sony-fl',
    profileName: 'Sony FL',
    recommendedZoom: 1.45,
    recommendedMm: '35mm',
    recommendedMode: 'PHOTO'
  };
}

let analyzerCanvas: HTMLCanvasElement | null = null;
function ensureAnalyzerCanvas(): HTMLCanvasElement {
  if (!analyzerCanvas) {
    analyzerCanvas = document.createElement('canvas');
    analyzerCanvas.width = 24;
    analyzerCanvas.height = 24;
  }
  return analyzerCanvas;
}

/**
 * 2. VIVO X300 ULTRA (BlueImage + CIPA 7.0) + SONY (Auto Framing) + SAMSUNG (Nightography F1.4 & AI Image Enhancer)
 * Pipeline xử lý thời gian thực trên Canvas2D (0 cấp phát bộ nhớ trên từng khung hình).
 */
export interface LiveFlagshipFrameState {
  cipaEnabled: boolean;
  cipaTiltDeg: number;
  autoFramingEnabled: boolean;
  subjectX: number;
  subjectY: number;
  nightographyEnabled: boolean;
  blueImageEnabled: boolean;
  samsungEnhancerEnabled: boolean;
  zoom: number;
}

let smoothFrameX = 0.5;
let smoothFrameY = 0.48;
let smoothRollDeg = 0;

export function drawFlagshipTransformedFrame(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  w: number,
  h: number,
  state: LiveFlagshipFrameState
) {
  // Smooth gimbal & Auto-Framing EMA damping
  const targetRoll = state.cipaEnabled ? Math.max(-3, Math.min(3, -state.cipaTiltDeg * 0.45)) : 0;
  smoothRollDeg += (targetRoll - smoothRollDeg) * 0.16;

  const targetX = state.autoFramingEnabled ? Math.max(0.24, Math.min(0.76, state.subjectX)) : 0.5;
  const targetY = state.autoFramingEnabled ? Math.max(0.24, Math.min(0.74, state.subjectY)) : 0.5;
  smoothFrameX += (targetX - smoothFrameX) * 0.1;
  smoothFrameY += (targetY - smoothFrameY) * 0.1;

  // Compute safe crop zoom for CIPA 7.0 (3° gimbal margin) & Sony Auto Framing
  const cipaScale = state.cipaEnabled ? (state.zoom >= 5 ? 1.09 : 1.055) : 1.0;
  const autoFrameScale = state.autoFramingEnabled ? 1.24 : 1.0;
  const totalScale = Math.max(cipaScale, autoFrameScale);

  const maxPanX = ((totalScale - 1) / totalScale) * 0.5;
  const maxPanY = ((totalScale - 1) / totalScale) * 0.5;
  const panOffsetX = state.autoFramingEnabled ? Math.max(-maxPanX, Math.min(maxPanX, (0.5 - smoothFrameX) * 0.85)) : 0;
  const panOffsetY = state.autoFramingEnabled ? Math.max(-maxPanY, Math.min(maxPanY, (0.46 - smoothFrameY) * 0.85)) : 0;

  ctx.save();
  // Real-time GPU CSS filter boosts for Samsung Nightography F1.4 / AI Image Enhancer / vivo BlueImage
  const filters: string[] = [];
  if (state.nightographyEnabled) {
    filters.push('brightness(1.22)', 'contrast(1.08)', 'saturate(1.08)');
  }
  if (state.blueImageEnabled) {
    filters.push('contrast(1.06)', 'saturate(1.09)');
  }
  if (state.samsungEnhancerEnabled) {
    filters.push('contrast(1.07)', 'brightness(1.04)');
  }
  if (filters.length > 0) {
    ctx.filter = filters.join(' ');
  }

  ctx.translate(w * 0.5 + panOffsetX * w, h * 0.5 + panOffsetY * h);
  if (Math.abs(smoothRollDeg) > 0.05) {
    ctx.rotate((smoothRollDeg * Math.PI) / 180);
  }
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(sourceCanvas, -w * 0.5, -h * 0.5, w, h);
  ctx.restore();

  // Nightography F1.4 subtle shadow recovery & warm clean glow in dark regions
  if (state.nightographyEnabled) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const ng = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    ng.addColorStop(0, 'rgba(130, 175, 255, 0.11)');
    ng.addColorStop(0.65, 'rgba(95, 130, 210, 0.05)');
    ng.addColorStop(1, 'rgba(20, 30, 60, 0)');
    ctx.fillStyle = ng;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/**
 * 3. VIVO X300 ULTRA — Ultra-clear 60fps Sports Capture (bắt nét chuyển động nhanh)
 * Đánh giá độ sắc nét biên (Laplacian variance) của từng khung hình trong chuỗi chụp liên thanh
 * để chọn khung hình rõ nét nhất, không bị nhòe chuyển động.
 */
export function computeFrameSharpnessScore(canvas: HTMLCanvasElement): number {
  const sc = ensureAnalyzerCanvas();
  const sctx = sc.getContext('2d', { willReadFrequently: true });
  if (!sctx) return 0;
  sctx.drawImage(canvas, 0, 0, 24, 24);
  const data = sctx.getImageData(0, 0, 24, 24).data;
  const lum = new Float32Array(24 * 24);
  for (let i = 0; i < 24 * 24; i++) {
    const o = i * 4;
    lum[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  }
  let energy = 0;
  for (let y = 1; y < 23; y++) {
    for (let x = 1; x < 23; x++) {
      const idx = y * 24 + x;
      const lap = 4 * lum[idx] - lum[idx - 1] - lum[idx + 1] - lum[idx - 24] - lum[idx + 24];
      energy += lap * lap;
    }
  }
  return energy / (22 * 22);
}

/**
 * 4. SONY XPERIA 1 VIII — RAW Multi-Frame HDR Stacking (16mm / 24mm / 70mm)
 * Gộp nhiều khung hình liên tiếp bằng trọng số trung bình hóa nhiễu + mở rộng dải tương phản động (HDR)
 * giúp vùng sáng không cháy và vùng tối sạch nhiễu hạt.
 */
export function blendRawMultiFrameHDR(frames: HTMLCanvasElement[]): HTMLCanvasElement | null {
  if (frames.length === 0) return null;
  const first = frames[0];
  const w = first.width;
  const h = first.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return first;

  const accumR = new Float32Array(w * h);
  const accumG = new Float32Array(w * h);
  const accumB = new Float32Array(w * h);

  for (const frame of frames) {
    const fctx = frame.getContext('2d', { willReadFrequently: true });
    if (!fctx) continue;
    const d = fctx.getImageData(0, 0, w, h).data;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      accumR[p] += d[i];
      accumG[p] += d[i + 1];
      accumB[p] += d[i + 2];
    }
  }

  const inv = 1 / frames.length;
  const outImg = ctx.createImageData(w, h);
  const outData = outImg.data;
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    // Subtle HDR highlight roll-off + shadow lift after temporal denoise
    const r = hdrCurve(accumR[p] * inv);
    const g = hdrCurve(accumG[p] * inv);
    const b = hdrCurve(accumB[p] * inv);
    outData[i] = r;
    outData[i + 1] = g;
    outData[i + 2] = b;
    outData[i + 3] = 255;
  }
  ctx.putImageData(outImg, 0, 0);
  return out;
}

function hdrCurve(v: number): number {
  const n = Math.max(0, Math.min(1, v / 255));
  // Lift deep shadows softly & protect highlights from clipping
  const lifted = n < 0.25 ? n + (0.25 - n) * 0.14 : n > 0.82 ? 0.82 + (n - 0.82) * 0.86 : n;
  return Math.max(0, Math.min(255, Math.round(lifted * 255)));
}
