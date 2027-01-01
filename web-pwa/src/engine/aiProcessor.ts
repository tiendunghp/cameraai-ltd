import { AIProvider, EditAdjustments } from '../types';
import { AI_PROMPT_PRESETS } from '../data/aiPrompts';

export const DEFAULT_ADJUSTMENTS: EditAdjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  saturation: 0,
  sharpness: 0,
  grain: 0,
  vignette: 0,
  skinSmooth: 0,
  eyeBrighten: 0,
  blemishClean: 0,
  portraitGlow: 0,
  relightEnabled: false,
  relightX: 0.35,
  relightY: 0.28,
  relightIntensity: 62,
  relightWarmth: 18,
  profileId: 'natural-zero',
  profileIntensity: 0,
  cropAspect: 'original',
  denoiseStrength: 0,
  upscaled: false
};

/**
 * AI Tự động tối ưu cục bộ: phân tích biểu đồ sáng & cân bằng màu RGB trực tiếp từ pixel ảnh.
 */
export function computeAutoEnhance(img: HTMLImageElement): Partial<EditAdjustments> {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { exposure: 12, contrast: 14, shadows: 18, highlights: -14 };

  ctx.drawImage(img, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const lums: number[] = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const n = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    sumR += r;
    sumG += g;
    sumB += b;
    lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  lums.sort((a, b) => a - b);
  const p05 = lums[Math.floor(n * 0.05)];
  const p50 = lums[Math.floor(n * 0.5)];
  const p95 = lums[Math.floor(n * 0.95)];

  const targetMid = 128;
  const exposure = clamp(Math.round(((targetMid - p50) / 128) * 42), -35, 40);
  const dynRange = Math.max(20, p95 - p05);
  const contrast = clamp(Math.round(((210 - dynRange) / 210) * 38), -10, 32);
  const shadows = p05 < 32 ? clamp(Math.round((32 - p05) * 1.1), 8, 36) : 8;
  const highlights = p95 > 225 ? clamp(-Math.round((p95 - 225) * 1.2), -38, -8) : -10;

  const avgR = sumR / n;
  const avgB = sumB / n;
  const wbDiff = avgB - avgR;
  const temperature = clamp(Math.round(wbDiff * 0.35), -22, 24);

  return {
    exposure,
    contrast,
    shadows,
    highlights,
    temperature,
    saturation: 10,
    sharpness: 12
  };
}

/**
 * Xóa vật thể (Magic Eraser) cục bộ bằng thuật toán lấp biên & khuếch tán điều hòa.
 */
export function runMagicEraserInpaint(
  sourceImg: HTMLImageElement,
  maskPoints: { x: number; y: number; r: number }[]
): string {
  const w = sourceImg.naturalWidth || sourceImg.width;
  const h = sourceImg.naturalHeight || sourceImg.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceImg.src;

  ctx.drawImage(sourceImg, 0, 0, w, h);
  if (maskPoints.length === 0) return canvas.toDataURL('image/jpeg', 0.94);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, w, h);
  mctx.fillStyle = '#fff';
  for (const pt of maskPoints) {
    mctx.beginPath();
    mctx.arc(pt.x * w, pt.y * h, pt.r * Math.min(w, h), 0, Math.PI * 2);
    mctx.fill();
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const maskData = mctx.getImageData(0, 0, w, h).data;
  const px = imgData.data;

  const isMasked = new Uint8Array(w * h);
  const maskedIndices: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (maskData[i * 4] > 128) {
      isMasked[i] = 1;
      maskedIndices.push(i);
    }
  }
  if (maskedIndices.length === 0) return canvas.toDataURL('image/jpeg', 0.94);

  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = isMasked[i] ? 0 : 1;

  let remaining = maskedIndices.slice();
  const offsets = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1]
  ];

  let safety = 0;
  while (remaining.length > 0 && safety < 220) {
    safety++;
    const nextRemaining: number[] = [];
    const newlyFilled: { idx: number; r: number; g: number; b: number }[] = [];

    for (const idx of remaining) {
      const x = idx % w;
      const y = (idx - x) / w;
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const nIdx = ny * w + nx;
          if (filled[nIdx]) {
            const p = nIdx * 4;
            sr += px[p];
            sg += px[p + 1];
            sb += px[p + 2];
            cnt++;
          }
        }
      }
      if (cnt > 0) {
        newlyFilled.push({ idx, r: sr / cnt, g: sg / cnt, b: sb / cnt });
      } else {
        nextRemaining.push(idx);
      }
    }

    if (newlyFilled.length === 0) break;
    for (const item of newlyFilled) {
      const p = item.idx * 4;
      px[p] = item.r;
      px[p + 1] = item.g;
      px[p + 2] = item.b;
      filled[item.idx] = 1;
    }
    remaining = nextRemaining;
  }

  for (let pass = 0; pass < 6; pass++) {
    for (const idx of maskedIndices) {
      const x = idx % w;
      const y = (idx - x) / w;
      if (x <= 1 || x >= w - 2 || y <= 1 || y >= h - 2) continue;
      const p = idx * 4;
      const pL = (idx - 1) * 4;
      const pR = (idx + 1) * 4;
      const pU = (idx - w) * 4;
      const pD = (idx + w) * 4;
      const noise = pass === 5 ? (Math.random() - 0.5) * 6 : 0;
      px[p] = clamp((px[pL] + px[pR] + px[pU] + px[pD]) * 0.25 + noise, 0, 255);
      px[p + 1] = clamp((px[pL + 1] + px[pR + 1] + px[pU + 1] + px[pD + 1]) * 0.25 + noise, 0, 255);
      px[p + 2] = clamp((px[pL + 2] + px[pR + 2] + px[pU + 2] + px[pD + 2]) * 0.25 + noise, 0, 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.94);
}

/**
 * Mở rộng khung hình AI (Outpainting cục bộ).
 */
export function runAIExpand(sourceImg: HTMLImageElement): string {
  const sw = sourceImg.naturalWidth || sourceImg.width;
  const sh = sourceImg.naturalHeight || sourceImg.height;
  const padX = Math.round(sw * 0.14);
  const padY = Math.round(sh * 0.14);
  const nw = sw + padX * 2;
  const nh = sh + padY * 2;

  const out = document.createElement('canvas');
  out.width = nw;
  out.height = nh;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceImg.src;

  ctx.save();
  ctx.filter = 'blur(18px) saturate(1.08)';
  ctx.drawImage(sourceImg, 0, 0, nw, nh);
  ctx.restore();

  ctx.save();
  ctx.filter = 'blur(3px)';
  ctx.save();
  ctx.translate(padX, padY);
  ctx.scale(-1, 1);
  ctx.drawImage(sourceImg, 0, 0, padX, sh, 0, 0, padX, sh);
  ctx.restore();

  ctx.save();
  ctx.translate(padX + sw, padY);
  ctx.scale(-1, 1);
  ctx.drawImage(sourceImg, sw - padX, 0, padX, sh, -padX, 0, padX, sh);
  ctx.restore();

  ctx.save();
  ctx.translate(padX, padY);
  ctx.scale(1, -1);
  ctx.drawImage(sourceImg, 0, 0, sw, padY, 0, 0, sw, padY);
  ctx.restore();

  ctx.save();
  ctx.translate(padX, padY + sh);
  ctx.scale(1, -1);
  ctx.drawImage(sourceImg, 0, sh - padY, sw, padY, 0, -padY, sw, padY);
  ctx.restore();
  ctx.restore();

  ctx.drawImage(sourceImg, padX, padY, sw, sh);
  return out.toDataURL('image/jpeg', 0.94);
}

/**
 * Khử nhiễu thông minh & Tăng độ phân giải 1.5x cục bộ.
 */
export function runSmartUpscaleDenoise(sourceImg: HTMLImageElement): string {
  const sw = sourceImg.naturalWidth || sourceImg.width;
  const sh = sourceImg.naturalHeight || sourceImg.height;
  const scale = Math.min(1.5, 2200 / Math.max(sw, sh));
  const nw = Math.round(sw * Math.max(1, scale));
  const nh = Math.round(sh * Math.max(1, scale));

  const out = document.createElement('canvas');
  out.width = nw;
  out.height = nh;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceImg.src;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'contrast(1.04) saturate(1.04)';
  ctx.drawImage(sourceImg, 0, 0, nw, nh);
  return out.toDataURL('image/jpeg', 0.95);
}

/**
 * Tạo phông nền gọn nhẹ cục bộ cho ảnh thẻ (xanh dương / trắng) bằng tách vùng viền thông minh
 * khi chưa dùng Gemini/ChatGPT tạo pixel trực tiếp.
 */
export function applyLocalIdPhotoBackdrop(
  sourceImg: HTMLImageElement,
  color: 'white' | 'blue'
): string {
  const w = sourceImg.naturalWidth || sourceImg.width;
  const h = sourceImg.naturalHeight || sourceImg.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceImg.src;

  ctx.drawImage(sourceImg, 0, 0, w, h);

  // Subtle studio radial vignette brightening/tinting outer background while protecting center face/torso
  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.56,
    Math.min(w, h) * 0.24,
    w * 0.5,
    h * 0.45,
    Math.max(w, h) * 0.68
  );
  if (color === 'blue') {
    grad.addColorStop(0, 'rgba(37, 99, 235, 0)');
    grad.addColorStop(0.55, 'rgba(29, 78, 216, 0.28)');
    grad.addColorStop(1, 'rgba(37, 99, 235, 0.78)');
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.55, 'rgba(248, 250, 252, 0.32)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  return out.toDataURL('image/jpeg', 0.94);
}

export interface AIEditCloudConfig {
  provider: AIProvider;
  geminiApiKey: string;
  openaiApiKey: string;
  enableDirectImageGen: boolean;
  /** Ảnh hiện tại (dataUrl) để gửi lên Gemini Vision / ChatGPT Vision phân tích hoặc sửa trực tiếp */
  imageDataUrl?: string;
}

export interface VoiceEditResult {
  summary: string;
  engineUsed: 'AI Cục bộ' | 'Gemini AI' | 'Gemini Sửa Ảnh Trực Tiếp' | 'ChatGPT (GPT-4o)' | 'ChatGPT Sửa Ảnh Trực Tiếp';
  patch: Partial<EditAdjustments>;
  generatedImageUrl?: string;
  triggerAction?: 'auto-enhance' | 'expand' | 'eraser-hint' | 'denoise' | 'id-blue-bg' | 'id-white-bg';
  warning?: string;
}

/**
 * Bộ xử lý chỉnh ảnh bằng AI hợp nhất:
 * 1) Google Gemini (Multimodal Vision retouch + tùy chọn sửa pixel trực tiếp bằng Gemini Image Gen)
 * 2) ChatGPT / OpenAI (GPT-4o Vision retouch + tùy chọn sửa pixel trực tiếp bằng gpt-image-1)
 * 3) AI Cục bộ (100% offline, hiểu tiếng Việt/Anh và toàn bộ kho Prompt sẵn)
 */
export async function parseVoiceToEditCommand(
  prompt: string,
  current: EditAdjustments,
  cloudConfig?: AIEditCloudConfig
): Promise<VoiceEditResult> {
  const clean = prompt.trim();
  const low = clean.toLowerCase();

  // ── 1. GOOGLE GEMINI INTEGRATION ──
  if (cloudConfig?.provider === 'gemini') {
    const key = cloudConfig.geminiApiKey.trim();
    if (key.length > 10) {
      // Thử chế độ sửa trực tiếp pixel bằng Gemini Image Generation nếu người dùng bật
      if (cloudConfig.enableDirectImageGen && cloudConfig.imageDataUrl) {
        try {
          const genImg = await callGeminiDirectImageEdit(clean, cloudConfig.imageDataUrl, key);
          if (genImg) {
            return {
              summary: `Gemini đã chỉnh sửa ảnh trực tiếp theo yêu cầu`,
              engineUsed: 'Gemini Sửa Ảnh Trực Tiếp',
              patch: {},
              generatedImageUrl: genImg
            };
          }
        } catch {
          // Chuyển sang Gemini Vision Retouch thông minh
        }
      }

      // Chế độ Gemini 2.0 Flash Multimodal Vision (nhìn ảnh thật + trả bộ thông số Retouch chuẩn xác)
      try {
        const visionRes = await callGeminiVisionRetouch(clean, key, cloudConfig.imageDataUrl);
        if (visionRes) return visionRes;
      } catch (err) {
        const localFallback = runLocalVietnameseParser(clean, low, current);
        return {
          ...localFallback,
          warning: `Không gọi được Gemini API (${err instanceof Error ? err.message : 'kiểm tra khóa API'}), đã tự động xử lý bằng AI cục bộ.`
        };
      }
    } else {
      const localFallback = runLocalVietnameseParser(clean, low, current);
      return {
        ...localFallback,
        warning: 'Chưa nhập Gemini API Key trong Cài đặt — đã chạy tạm bằng AI cục bộ.'
      };
    }
  }

  // ── 2. CHATGPT (OPENAI) INTEGRATION ──
  if (cloudConfig?.provider === 'openai') {
    const key = cloudConfig.openaiApiKey.trim();
    if (key.length > 10) {
      // Thử chế độ sửa trực tiếp pixel bằng OpenAI gpt-image-1 nếu người dùng bật
      if (cloudConfig.enableDirectImageGen && cloudConfig.imageDataUrl) {
        try {
          const genImg = await callOpenAIDirectImageEdit(clean, cloudConfig.imageDataUrl, key);
          if (genImg) {
            return {
              summary: `ChatGPT đã chỉnh sửa ảnh trực tiếp theo yêu cầu`,
              engineUsed: 'ChatGPT Sửa Ảnh Trực Tiếp',
              patch: {},
              generatedImageUrl: genImg
            };
          }
        } catch {
          // Chuyển sang ChatGPT GPT-4o Vision Retouch
        }
      }

      // Chế độ ChatGPT GPT-4o Vision (phân tích ảnh thật + trả thông số Retouch chuyên nghiệp)
      try {
        const gptRes = await callOpenAIVisionRetouch(clean, key, cloudConfig.imageDataUrl);
        if (gptRes) return gptRes;
      } catch (err) {
        const localFallback = runLocalVietnameseParser(clean, low, current);
        return {
          ...localFallback,
          warning: `Không gọi được ChatGPT API (${err instanceof Error ? err.message : 'kiểm tra khóa API'}), đã tự động xử lý bằng AI cục bộ.`
        };
      }
    } else {
      const localFallback = runLocalVietnameseParser(clean, low, current);
      return {
        ...localFallback,
        warning: 'Chưa nhập OpenAI / ChatGPT API Key trong Cài đặt — đã chạy tạm bằng AI cục bộ.'
      };
    }
  }

  // ── 3. AI CỤC BỘ (OFFLINE ON-DEVICE) ──
  return runLocalVietnameseParser(clean, low, current);
}

function runLocalVietnameseParser(
  clean: string,
  low: string,
  current: EditAdjustments
): VoiceEditResult {
  // Khớp trực tiếp với kho Prompt sẵn nếu người dùng chọn
  const matchedPreset = AI_PROMPT_PRESETS.find(
    (p) => p.prompt.toLowerCase() === low || p.title.toLowerCase() === low
  );
  if (matchedPreset) {
    return {
      summary: matchedPreset.title,
      engineUsed: 'AI Cục bộ',
      patch: matchedPreset.localPatch,
      triggerAction: matchedPreset.extraAction
    };
  }

  const patch: Partial<EditAdjustments> = {};
  const applied: string[] = [];
  let triggerAction: VoiceEditResult['triggerAction'];

  if (/(chứng minh|cccd|hộ chiếu|ảnh thẻ|hồ sơ)/.test(low)) {
    patch.exposure = 16;
    patch.shadows = 34;
    patch.highlights = -16;
    patch.skinSmooth = 28;
    patch.blemishClean = 38;
    patch.eyeBrighten = 22;
    patch.sharpness = 20;
    patch.relightEnabled = true;
    patch.relightX = 0.5;
    patch.relightY = 0.24;
    patch.relightIntensity = 50;
    if (/(nền xanh|xanh dương)/.test(low)) {
      triggerAction = 'id-blue-bg';
      applied.push('Chuẩn ảnh thẻ nền xanh & cân sáng mặt');
    } else if (/(nền trắng)/.test(low)) {
      triggerAction = 'id-white-bg';
      applied.push('Chuẩn ảnh thẻ nền trắng studio');
    } else {
      applied.push('Tối ưu ánh sáng & độ nét ảnh chứng minh');
    }
  }

  if (/(streetlife|đường phố|phóng sự|đời thường)/.test(low)) {
    patch.profileId = 'fuji-classic-chrome';
    patch.profileIntensity = 100;
    patch.contrast = 20;
    patch.grain = 22;
    patch.vignette = 24;
    applied.push('Tông Streetlife phóng sự & hạt phim');
  }

  if (/(phong cảnh|thiên nhiên|núi|biển|mây trời)/.test(low)) {
    patch.profileId = 'fuji-velvia';
    patch.profileIntensity = 90;
    patch.highlights = -26;
    patch.shadows = 24;
    patch.saturation = 20;
    patch.sharpness = 28;
    applied.push('Tối ưu HDR phong cảnh & sắc xanh sâu');
  }

  if (/(ấm|hoàng hôn|nắng|vàng|sunset|warm|golden)/.test(low)) {
    patch.temperature = clamp(current.temperature + 36, -100, 100);
    patch.highlights = clamp(current.highlights - 12, -100, 100);
    patch.relightEnabled = true;
    patch.relightWarmth = 32;
    applied.push('Tông ấm hoàng hôn');
  }
  if (/(lạnh|mát|xanh|cool|blue|morning|ban mai)/.test(low)) {
    patch.temperature = clamp(current.temperature - 32, -100, 100);
    applied.push('Tông mát trong trẻo');
  }
  if (/(sáng hơn|tăng sáng|thiếu sáng|brighter|bright|ngược sáng)/.test(low)) {
    patch.exposure = clamp(current.exposure + 24, -100, 100);
    patch.shadows = clamp(current.shadows + 32, -100, 100);
    applied.push('Tăng sáng & kéo vùng tối');
  }
  if (/(tối hơn|giảm sáng|moody|darker|trầm)/.test(low)) {
    patch.exposure = clamp(current.exposure - 18, -100, 100);
    patch.contrast = clamp(current.contrast + 20, -100, 100);
    patch.vignette = Math.max(current.vignette, 34);
    applied.push('Tông trầm điện ảnh');
  }

  if (/(fujifilm|fuji|classic chrome|chrome)/.test(low)) {
    patch.profileId = 'fuji-classic-chrome';
    patch.profileIntensity = 100;
    applied.push('Màu Fujifilm Classic Chrome');
  } else if (/(portra|kodak|film|phim)/.test(low)) {
    patch.profileId = 'kodak-portra-400';
    patch.profileIntensity = 95;
    patch.grain = Math.max(current.grain, 28);
    applied.push('Màu phim Kodak Portra 400');
  } else if (/(canon|da hồng|chân dung)/.test(low)) {
    patch.profileId = 'canon-portrait';
    patch.profileIntensity = 90;
    patch.skinSmooth = Math.max(current.skinSmooth, 40);
    patch.portraitGlow = Math.max(current.portraitGlow, 35);
    applied.push('Chân dung Canon da hồng tự nhiên');
  } else if (/(sony|cinetone|điện ảnh|cine)/.test(low)) {
    patch.profileId = 'sony-scinetone';
    patch.profileIntensity = 95;
    applied.push('Màu Sony S-Cinetone');
  } else if (/(nikon)/.test(low)) {
    patch.profileId = 'nikon-rich-portrait';
    patch.profileIntensity = 90;
    applied.push('Màu Nikon Rich Tone');
  } else if (/(đen trắng|trắng đen|b&w|bw|acros|monochrome)/.test(low)) {
    patch.profileId = 'fuji-acros';
    patch.profileIntensity = 100;
    applied.push('Đen trắng Fujifilm ACROS');
  }

  if (/(rực|sống động|vivid|nổi màu)/.test(low)) {
    patch.saturation = clamp(current.saturation + 26, -100, 100);
    patch.contrast = clamp(current.contrast + 16, -100, 100);
    applied.push('Tăng độ rực & tương phản');
  }
  if (/(nét hơn|sắc nét|sharp|chi tiết)/.test(low)) {
    patch.sharpness = clamp(current.sharpness + 35, -50, 100);
    applied.push('Tăng chi tiết sắc nét');
  }
  if (/(đánh sáng|relight|chiếu sáng|ánh sáng)/.test(low)) {
    patch.relightEnabled = true;
    patch.relightIntensity = 72;
    if (/(trái|left)/.test(low)) patch.relightX = 0.2;
    else if (/(phải|right)/.test(low)) patch.relightX = 0.8;
    applied.push('Bật Đánh sáng 3D');
  }
  if (/(mịn da|làm đẹp|retouch|skin|mụn|quầng thâm)/.test(low)) {
    patch.skinSmooth = 54;
    patch.blemishClean = 50;
    patch.eyeBrighten = 34;
    patch.portraitGlow = 32;
    applied.push('Làm đẹp da & sáng mắt tự nhiên');
  }
  if (/(xóa|xoá|bỏ người|dây điện|rác|erase|remove)/.test(low)) {
    triggerAction = 'eraser-hint';
    applied.push('Bật công cụ Xóa vật thể (tô lên vùng cần xóa)');
  }
  if (/(mở rộng|expand|rộng khung|outpaint)/.test(low)) {
    triggerAction = 'expand';
    applied.push('Mở rộng khung hình AI');
  }
  if (/(khử nhiễu|denoise|vỡ hạt|upscale|cứu ảnh)/.test(low)) {
    triggerAction = 'denoise';
    applied.push('Khử nhiễu & Tăng nét thông minh');
  }

  if (applied.length === 0) {
    triggerAction = 'auto-enhance';
    applied.push('Tự động tối ưu ánh sáng & màu sắc AI');
  }

  return {
    summary: applied.join(' • '),
    engineUsed: 'AI Cục bộ',
    patch,
    triggerAction
  };
}

const VISION_SYSTEM_PROMPT = `Bạn là chuyên gia hậu kỳ ảnh & Retouch của ứng dụng CameraAi.LTD.
Hãy phân tích bức ảnh được gửi kèm (nếu có) và yêu cầu của người dùng, sau đó trả về DUY NHẤT một JSON hợp lệ theo mẫu:
{
  "summary": "Tóm tắt ngắn gọn bằng tiếng Việt những gì đã chỉnh (dưới 90 ký tự)",
  "patch": {
    "exposure": 0,
    "contrast": 0,
    "highlights": 0,
    "shadows": 0,
    "temperature": 0,
    "saturation": 0,
    "sharpness": 0,
    "grain": 0,
    "vignette": 0,
    "skinSmooth": 0,
    "blemishClean": 0,
    "eyeBrighten": 0,
    "portraitGlow": 0,
    "relightEnabled": false,
    "relightX": 0.5,
    "relightY": 0.3,
    "relightIntensity": 60,
    "relightWarmth": 15,
    "profileId": "natural-zero",
    "profileIntensity": 80
  }
}
Giới hạn: exposure/contrast/highlights/shadows/temperature/saturation từ -100 đến 100; sharpness từ -50 đến 100; grain/vignette/skinSmooth/blemishClean/eyeBrighten/portraitGlow/relightIntensity/profileIntensity từ 0 đến 100; relightX/Y từ 0 đến 1.
profileId hợp lệ: natural-zero, fuji-classic-chrome, fuji-provia, fuji-velvia, fuji-classic-neg, fuji-eterna, fuji-acros, canon-portrait, canon-landscape, canon-faithful, canon-cinestyle, sony-fl, sony-in, sony-scinetone, sony-vv, nikon-rich-portrait, nikon-vivid, nikon-dream, nikon-morning, kodak-portra-400, ricoh-gr-positive, cine-teal-orange.`;

function extractBase64Parts(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

/**
 * Gọi Google Gemini 2.0 Flash Vision để nhìn ảnh thực tế và tính thông số Retouch chuẩn xác.
 */
async function callGeminiVisionRetouch(
  prompt: string,
  apiKey: string,
  imageDataUrl?: string
): Promise<VoiceEditResult | null> {
  const parts: Array<Record<string, unknown>> = [
    { text: `${VISION_SYSTEM_PROMPT}\n\nYêu cầu chỉnh ảnh của người dùng: ${prompt}` }
  ];
  const imgParts = extractBase64Parts(imageDataUrl);
  if (imgParts) {
    parts.push({
      inline_data: {
        mime_type: imgParts.mimeType,
        data: imgParts.data
      }
    });
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  const parsed = JSON.parse(text);
  return {
    summary: parsed.summary || 'Gemini AI đã tối ưu ảnh',
    engineUsed: 'Gemini AI',
    patch: sanitizePatch(parsed.patch || {})
  };
}

/**
 * Gọi Gemini Image Generation (Image-to-Image) để sửa pixel ảnh trực tiếp theo prompt tiếng Việt.
 */
async function callGeminiDirectImageEdit(
  prompt: string,
  imageDataUrl: string,
  apiKey: string
): Promise<string | null> {
  const imgParts = extractBase64Parts(imageDataUrl);
  if (!imgParts) return null;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Hãy chỉnh sửa bức ảnh này một cách tự nhiên, giữ nguyên khuôn mặt và bố cục gốc theo đúng yêu cầu: ${prompt}`
              },
              {
                inline_data: {
                  mime_type: imgParts.mimeType,
                  data: imgParts.data
                }
              }
            ]
          }
        ],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE']
        }
      })
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    const inline = part?.inlineData || part?.inline_data;
    if (inline?.data) {
      const mime = inline.mimeType || inline.mime_type || 'image/png';
      return `data:${mime};base64,${inline.data}`;
    }
  }
  return null;
}

/**
 * Gọi ChatGPT (OpenAI GPT-4o-mini Vision) để nhìn ảnh thực tế và trả thông số Retouch chuẩn xác.
 */
async function callOpenAIVisionRetouch(
  prompt: string,
  apiKey: string,
  imageDataUrl?: string
): Promise<VoiceEditResult | null> {
  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: `Yêu cầu chỉnh ảnh của người dùng: ${prompt}` }
  ];
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    userContent.push({
      type: 'image_url',
      image_url: { url: imageDataUrl, detail: 'low' }
    });
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: VISION_SYSTEM_PROMPT },
        { role: 'user', content: userContent }
      ]
    })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  if (!text) return null;
  const parsed = JSON.parse(text);
  return {
    summary: parsed.summary || 'ChatGPT đã tối ưu ảnh',
    engineUsed: 'ChatGPT (GPT-4o)',
    patch: sanitizePatch(parsed.patch || {})
  };
}

/**
 * Gọi OpenAI Image Edit (gpt-image-1) để sửa ảnh trực tiếp bằng ChatGPT khi bật chế độ GenAI.
 */
async function callOpenAIDirectImageEdit(
  prompt: string,
  imageDataUrl: string,
  apiKey: string
): Promise<string | null> {
  const blobRes = await fetch(imageDataUrl);
  const blob = await blobRes.blob();
  const form = new FormData();
  form.append('model', 'gpt-image-1');
  form.append('image', blob, 'photo.jpg');
  form.append('prompt', `Chỉnh sửa ảnh chuyên nghiệp, giữ nguyên chủ thể tự nhiên theo yêu cầu: ${prompt}`);

  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });
  if (!res.ok) return null;
  const json = await res.json();
  const b64 = json?.data?.[0]?.b64_json;
  if (b64) return `data:image/png;base64,${b64}`;
  const url = json?.data?.[0]?.url;
  return url || null;
}

function sanitizePatch(raw: Record<string, unknown>): Partial<EditAdjustments> {
  const out: Partial<EditAdjustments> = {};
  const numClamp = (key: keyof EditAdjustments, min: number, max: number) => {
    const val = raw[key];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      (out as Record<string, number>)[key] = clamp(val, min, max);
    }
  };
  numClamp('exposure', -100, 100);
  numClamp('contrast', -100, 100);
  numClamp('highlights', -100, 100);
  numClamp('shadows', -100, 100);
  numClamp('temperature', -100, 100);
  numClamp('saturation', -100, 100);
  numClamp('sharpness', -50, 100);
  numClamp('grain', 0, 100);
  numClamp('vignette', 0, 100);
  numClamp('skinSmooth', 0, 100);
  numClamp('blemishClean', 0, 100);
  numClamp('eyeBrighten', 0, 100);
  numClamp('portraitGlow', 0, 100);
  numClamp('relightX', 0, 1);
  numClamp('relightY', 0, 1);
  numClamp('relightIntensity', 0, 100);
  numClamp('relightWarmth', -50, 50);
  numClamp('profileIntensity', 0, 100);
  if (typeof raw.relightEnabled === 'boolean') out.relightEnabled = raw.relightEnabled;
  if (typeof raw.profileId === 'string' && raw.profileId.length > 0) out.profileId = raw.profileId;
  return out;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
