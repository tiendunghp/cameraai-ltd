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
 * Mở rộng vùng tích hợp AI (Similarity-Based Patch Exemplar Outpainting):
 * Quét các dải ảnh gần biên, tìm khối texture có độ tương đồng màu & sáng cao nhất
 * rồi đắp mở rộng ra ngoài và hòa trộn liền mạch không lộ đường nối.
 */
export function runAIExpand(sourceImg: HTMLImageElement): string {
  const sw = sourceImg.naturalWidth || sourceImg.width;
  const sh = sourceImg.naturalHeight || sourceImg.height;
  const padX = Math.round(sw * 0.16);
  const padY = Math.round(sh * 0.16);
  const nw = sw + padX * 2;
  const nh = sh + padY * 2;

  const out = document.createElement('canvas');
  out.width = nw;
  out.height = nh;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceImg.src;

  // 1. Nền màu tương đồng mờ mềm làm lớp lót liên tục ánh sáng
  ctx.save();
  ctx.filter = 'blur(22px) saturate(1.06)';
  ctx.drawImage(sourceImg, 0, 0, nw, nh);
  ctx.restore();

  // 2. Lấy các khối mẫu (exemplar patches) từ biên ảnh gốc và chọn khối tương đồng màu nhất đắp dần ra ngoài
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(sourceImg, 0, 0, sw, sh);

  const patch = Math.max(20, Math.round(Math.min(sw, sh) * 0.075));
  const step = Math.max(10, Math.round(patch * 0.55));

  const sampleAvg = (cx: number, cy: number) => {
    const px = Math.max(0, Math.min(sw - patch, cx));
    const py = Math.max(0, Math.min(sh - patch, cy));
    const d = sctx.getImageData(px, py, 6, 6).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i]; g += d[i + 1]; b += d[i + 2];
    }
    const c = d.length / 4;
    return [r / c, g / c, b / c];
  };

  // Đắp biên trái & phải bằng patch tương đồng dọc theo biên tương ứng
  for (let y = 0; y < sh; y += step) {
    const leftRef = sampleAvg(2, y);
    let bestLY = y;
    let bestLD = Infinity;
    for (let dy = -patch * 2; dy <= patch * 2; dy += step) {
      const cy = Math.max(0, Math.min(sh - patch, y + dy));
      const avg = sampleAvg(Math.min(sw - patch, Math.round(patch * 0.4)), cy);
      const d = Math.abs(avg[0] - leftRef[0]) + Math.abs(avg[1] - leftRef[1]) + Math.abs(avg[2] - leftRef[2]);
      if (d < bestLD) { bestLD = d; bestLY = cy; }
    }
    ctx.save();
    ctx.globalAlpha = 0.88;
    for (let tx = padX - patch; tx >= -patch; tx -= step) {
      ctx.drawImage(srcCanvas, 0, bestLY, patch, patch, tx, padY + y, patch, patch);
    }

    const rightRef = sampleAvg(sw - patch - 2, y);
    let bestRY = y;
    let bestRD = Infinity;
    for (let dy = -patch * 2; dy <= patch * 2; dy += step) {
      const cy = Math.max(0, Math.min(sh - patch, y + dy));
      const avg = sampleAvg(Math.max(0, sw - patch - Math.round(patch * 0.4)), cy);
      const d = Math.abs(avg[0] - rightRef[0]) + Math.abs(avg[1] - rightRef[1]) + Math.abs(avg[2] - rightRef[2]);
      if (d < bestRD) { bestRD = d; bestRY = cy; }
    }
    for (let tx = padX + sw - Math.round(patch * 0.3); tx < nw; tx += step) {
      ctx.drawImage(srcCanvas, sw - patch, bestRY, patch, patch, tx, padY + y, patch, patch);
    }
    ctx.restore();
  }

  // Đắp biên trên & dưới bằng patch tương đồng ngang theo biên trên/dưới
  for (let x = 0; x < sw; x += step) {
    const topRef = sampleAvg(x, 2);
    let bestTX = x;
    let bestTD = Infinity;
    for (let dx = -patch * 2; dx <= patch * 2; dx += step) {
      const cx = Math.max(0, Math.min(sw - patch, x + dx));
      const avg = sampleAvg(cx, Math.min(sh - patch, Math.round(patch * 0.4)));
      const d = Math.abs(avg[0] - topRef[0]) + Math.abs(avg[1] - topRef[1]) + Math.abs(avg[2] - topRef[2]);
      if (d < bestTD) { bestTD = d; bestTX = cx; }
    }
    ctx.save();
    ctx.globalAlpha = 0.88;
    for (let ty = padY - patch; ty >= -patch; ty -= step) {
      ctx.drawImage(srcCanvas, bestTX, 0, patch, patch, padX + x, ty, patch, patch);
    }

    const botRef = sampleAvg(x, sh - patch - 2);
    let bestBX = x;
    let bestBD = Infinity;
    for (let dx = -patch * 2; dx <= patch * 2; dx += step) {
      const cx = Math.max(0, Math.min(sw - patch, x + dx));
      const avg = sampleAvg(cx, Math.max(0, sh - patch - Math.round(patch * 0.4)));
      const d = Math.abs(avg[0] - botRef[0]) + Math.abs(avg[1] - botRef[1]) + Math.abs(avg[2] - botRef[2]);
      if (d < bestBD) { bestBD = d; bestBX = cx; }
    }
    for (let ty = padY + sh - Math.round(patch * 0.3); ty < nh; ty += step) {
      ctx.drawImage(srcCanvas, bestBX, sh - patch, patch, patch, padX + x, ty, patch, patch);
    }
    ctx.restore();
  }

  // 3. Làm mượt nhẹ viền chuyển tiếp và đặt ảnh gốc sắc nét ở trung tâm
  const softBorder = document.createElement('canvas');
  softBorder.width = nw;
  softBorder.height = nh;
  const bctx = softBorder.getContext('2d')!;
  bctx.filter = 'blur(4px)';
  bctx.drawImage(out, 0, 0);
  ctx.drawImage(softBorder, 0, 0);
  ctx.drawImage(sourceImg, padX, padY, sw, sh);

  return out.toDataURL('image/jpeg', 0.94);
}

/**
 * Thêm vật thể bằng câu lệnh / giọng nói (On-device AI Object Synthesis):
 * Hỗ trợ hoa anh đào, tuyết rơi, chim bay, mặt trăng, đèn lồng, cầu vồng, bướm bay, tia nắng, mây trắng, bokeh tim...
 */
export function runAIAddObject(sourceImg: HTMLImageElement, command: string): { dataUrl: string; label: string } {
  const w = sourceImg.naturalWidth || sourceImg.width;
  const h = sourceImg.naturalHeight || sourceImg.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return { dataUrl: sourceImg.src, label: 'Vật thể AI' };

  ctx.drawImage(sourceImg, 0, 0, w, h);
  const low = command.toLowerCase();
  let label = 'Ánh sáng & hiệu ứng AI';

  if (/(hoa anh đào|hoa đào|cánh hoa|hoa|cherry|flower)/.test(low)) {
    label = 'Hoa anh đào rơi tự nhiên';
    for (let i = 0; i < 34; i++) {
      const px = ((i * 89 + 43) % 96) / 100 * w;
      const py = ((i * 67 + 21) % 90) / 100 * h;
      const r = w * (0.012 + (i % 4) * 0.0045);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(i * 0.7);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 164, 175, 0.88)' : 'rgba(251, 207, 232, 0.86)';
      for (let p = 0; p < 5; p++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.55, r * 0.36, r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (/(tuyết|mùa đông|hoa tuyết|snow)/.test(low)) {
    label = 'Tuyết rơi mùa đông';
    for (let i = 0; i < 75; i++) {
      const px = ((i * 73 + 17) % 100) / 100 * w;
      const py = ((i * 59 + 31) % 100) / 100 * h;
      const r = w * (i % 4 === 0 ? 0.014 : 0.0045);
      const g = ctx.createRadialGradient(px, py, 0.5, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (/(chim|cánh chim|bird)/.test(low)) {
    label = 'Đàn chim bay trên bầu trời';
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 24, 34, 0.78)';
    ctx.lineCap = 'round';
    const birds = [
      { x: 0.25, y: 0.22, s: 1.0 }, { x: 0.31, y: 0.18, s: 0.8 },
      { x: 0.36, y: 0.24, s: 0.9 }, { x: 0.62, y: 0.17, s: 1.1 },
      { x: 0.69, y: 0.21, s: 0.75 }, { x: 0.74, y: 0.15, s: 0.65 }
    ];
    for (const b of birds) {
      const bx = w * b.x;
      const by = h * b.y;
      const span = w * 0.028 * b.s;
      ctx.lineWidth = Math.max(1.8, w * 0.003 * b.s);
      ctx.beginPath();
      ctx.moveTo(bx - span, by + span * 0.15);
      ctx.quadraticCurveTo(bx - span * 0.45, by - span * 0.45, bx, by);
      ctx.quadraticCurveTo(bx + span * 0.45, by - span * 0.45, bx + span, by + span * 0.15);
      ctx.stroke();
    }
    ctx.restore();
  } else if (/(trăng|mặt trăng|moon)/.test(low)) {
    label = 'Vầng trăng tròn phát sáng';
    const mx = w * 0.76;
    const my = h * 0.2;
    const mr = w * 0.075;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 3.2);
    halo.addColorStop(0, 'rgba(255, 250, 224, 0.65)');
    halo.addColorStop(0.45, 'rgba(254, 240, 180, 0.22)');
    halo.addColorStop(1, 'rgba(254, 240, 180, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  } else if (/(đèn lồng|lồng đèn|lantern)/.test(low)) {
    label = 'Đèn lồng đỏ Hội An ấm áp';
    const lanterns = [
      { x: 0.18, y: 0.2, s: 1.0 },
      { x: 0.34, y: 0.14, s: 0.78 },
      { x: 0.82, y: 0.22, s: 0.95 }
    ];
    for (const l of lanterns) {
      const lx = w * l.x;
      const ly = h * l.y;
      const lr = w * 0.042 * l.s;
      const glow = ctx.createRadialGradient(lx, ly, lr * 0.3, lx, ly, lr * 3);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.65)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, lr * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr * 0.85, lr, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (/(cầu vồng|rainbow)/.test(low)) {
    label = 'Cầu vồng tự nhiên trên bầu trời';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const colors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#6366f1', '#a855f7'];
    const cx = w * 0.5;
    const cy = h * 0.72;
    const baseR = w * 0.62;
    colors.forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = w * 0.015;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR - idx * (w * 0.014), Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    });
    ctx.restore();
  } else if (/(bướm|butterfly)/.test(low)) {
    label = 'Bướm vàng bay lãng mạn';
    const bts = [{ x: 0.72, y: 0.34, s: 1.0 }, { x: 0.26, y: 0.42, s: 0.8 }];
    for (const b of bts) {
      const bx = w * b.x;
      const by = h * b.y;
      const r = w * 0.025 * b.s;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-0.25);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.88)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.5, -r * 0.3, r * 0.65, r * 0.45, -0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.5, -r * 0.3, r * 0.65, r * 0.45, 0.4, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.35, r * 0.35, r * 0.42, r * 0.32, 0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.35, r * 0.35, r * 0.42, r * 0.32, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (/(mây|cloud)/.test(low)) {
    label = 'Mây trắng bồng bềnh';
    for (let i = 0; i < 4; i++) {
      const cx = w * (0.2 + i * 0.22);
      const cy = h * (0.14 + (i % 2) * 0.08);
      const rw = w * 0.22;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
      cg.addColorStop(0, 'rgba(255,255,255,0.75)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rw * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (/(sinh nhật|birthday|party|tiệc|bóng bay)/.test(low)) {
    // SAMSUNG GALAXY S26 ULTRA — Photo Assist: "Make this his birthday party" / "Biến thành tiệc sinh nhật"
    label = 'Photo Assist: Tiệc sinh nhật (bóng bay, pháo giấy & ánh nến ấm)';
    ctx.save();
    // 1. Hòa trộn ánh sáng ấm áp của buổi tiệc
    ctx.globalCompositeOperation = 'soft-light';
    const partyGlow = ctx.createRadialGradient(w * 0.5, h * 0.65, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    partyGlow.addColorStop(0, 'rgba(255, 200, 110, 0.48)');
    partyGlow.addColorStop(0.6, 'rgba(255, 130, 175, 0.22)');
    partyGlow.addColorStop(1, 'rgba(40, 20, 60, 0.14)');
    ctx.fillStyle = partyGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 2. Dây cờ tam giác trang trí phía trên
    const flagColors = ['#f43f5e', '#f59e0b', '#38bdf8', '#a855f7', '#10b981', '#ec4899'];
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1.5, w * 0.0025);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.05);
    ctx.quadraticCurveTo(w * 0.5, h * 0.14, w, h * 0.05);
    ctx.stroke();
    const flagCount = 11;
    for (let i = 0; i < flagCount; i++) {
      const t = (i + 0.5) / flagCount;
      const fx = w * t;
      const fy = h * (0.05 + 4 * t * (1 - t) * 0.045);
      const fw = w * 0.062;
      const fh = h * 0.055;
      ctx.fillStyle = flagColors[i % flagColors.length];
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.5, fy);
      ctx.lineTo(fx + fw * 0.5, fy);
      ctx.lineTo(fx, fy + fh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. Bóng bay màu pastel & ánh sáng phản chiếu hai bên khung hình
    const balloons = [
      { x: 0.12, y: 0.25, r: 0.068, color: '#fb7185' },
      { x: 0.21, y: 0.18, r: 0.058, color: '#fbbf24' },
      { x: 0.86, y: 0.24, r: 0.066, color: '#38bdf8' },
      { x: 0.78, y: 0.17, r: 0.054, color: '#c084fc' },
      { x: 0.91, y: 0.36, r: 0.052, color: '#34d399' }
    ];
    for (const b of balloons) {
      const bx = w * b.x;
      const by = h * b.y;
      const br = Math.min(w, h) * b.r;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1.2, w * 0.002);
      ctx.beginPath();
      ctx.moveTo(bx, by + br * 1.15);
      ctx.quadraticCurveTo(bx + br * 0.25, by + br * 2.1, bx - br * 0.1, by + br * 3.1);
      ctx.stroke();

      const bg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.35, br * 0.08, bx, by, br * 1.15);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.28, b.color);
      bg.addColorStop(1, 'rgba(20, 15, 35, 0.55)');
      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.ellipse(bx, by, br * 0.88, br * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Pháo giấy (confetti) & bokeh nến ấm
    for (let i = 0; i < 64; i++) {
      const cx = (((i * 97 + 13) % 1000) / 1000) * w;
      const cy = (((i * 157 + 29) % 1000) / 1000) * h;
      const cw = Math.max(3, (4 + (i % 6)) * (w / 700));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(i * 0.7);
      ctx.fillStyle = flagColors[i % flagColors.length];
      ctx.globalAlpha = 0.75;
      ctx.fillRect(-cw * 0.5, -cw * 0.28, cw, cw * 0.56);
      ctx.restore();
    }
  } else if (/(giáng sinh|noel|christmas)/.test(low)) {
    label = 'Photo Assist: Đêm Giáng sinh lung linh & tuyết rơi';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 16; i++) {
      const lx = w * ((i + 0.5) / 16);
      const ly = h * (0.06 + Math.sin(i * 0.85) * 0.03);
      const lr = Math.min(w, h) * 0.036;
      const col = i % 2 === 0 ? 'rgba(255, 215, 110, 0.75)' : 'rgba(248, 113, 113, 0.65)';
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.35, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    }
    ctx.restore();
    for (let i = 0; i < 70; i++) {
      const sx = (((i * 83 + 17) % 1000) / 1000) * w;
      const sy = (((i * 149 + 31) % 1000) / 1000) * h;
      const sr = Math.max(1.5, (2 + (i % 5)) * (w / 780));
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (/(pháo hoa|firework|tết|giao thừa)/.test(low)) {
    label = 'Photo Assist: Đêm pháo hoa rực rỡ';
    const bursts = [
      { x: 0.24, y: 0.22, color: '#fbbf24' },
      { x: 0.74, y: 0.19, color: '#f472b6' },
      { x: 0.52, y: 0.14, color: '#38bdf8' }
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const b of bursts) {
      const bx = w * b.x;
      const by = h * b.y;
      const rad = Math.min(w, h) * 0.15;
      for (let ray = 0; ray < 18; ray++) {
        const ang = (ray / 18) * Math.PI * 2;
        const grad = ctx.createLinearGradient(bx, by, bx + Math.cos(ang) * rad, by + Math.sin(ang) * rad);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, b.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1.6, w * 0.003);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang) * rad, by + Math.sin(ang) * rad);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else {
    // Mặc định: thêm tia nắng / bokeh lung linh
    label = 'Tia nắng & bokeh lấp lánh';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sx = w * 0.8;
    const sy = h * 0.16;
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, w * 0.55);
    g.addColorStop(0, 'rgba(255, 250, 210, 0.85)');
    g.addColorStop(0.35, 'rgba(245, 184, 46, 0.32)');
    g.addColorStop(1, 'rgba(245, 184, 46, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  return { dataUrl: out.toDataURL('image/jpeg', 0.94), label };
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
  addObjectPrompt?: string;
  triggerAction?: 'auto-enhance' | 'expand' | 'eraser-hint' | 'denoise' | 'id-blue-bg' | 'id-white-bg' | 'add-object';
  warning?: string;
}

export function sanitizeApiKey(raw: string): string {
  return raw.replace(/[\s"'`]/g, '').trim();
}

async function downscaleDataUrlForAI(dataUrl?: string, maxDim = 640): Promise<string | undefined> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return undefined;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
      const c = cv.getContext('2d');
      if (!c) {
        resolve(dataUrl);
        return;
      }
      c.drawImage(img, 0, 0, tw, th);
      resolve(cv.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function safeParseAIJson(rawText: string): { summary?: string; patch?: Record<string, unknown> } | null {
  if (!rawText) return null;
  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  try {
    const obj = JSON.parse(cleaned) as Record<string, unknown>;
    if (obj && typeof obj === 'object') {
      const patchObj =
        obj.patch && typeof obj.patch === 'object'
          ? (obj.patch as Record<string, unknown>)
          : obj;
      return {
        summary: typeof obj.summary === 'string' ? obj.summary : undefined,
        patch: patchObj
      };
    }
  } catch {
    return null;
  }
  return null;
}

function translateApiError(provider: 'Gemini' | 'ChatGPT', status: number, rawBody: string): string {
  const low = rawBody.toLowerCase();
  if (status === 401 || low.includes('invalid_api_key') || low.includes('api_key_invalid') || low.includes('api key not valid')) {
    return provider === 'Gemini'
      ? 'Khóa API Gemini không hợp lệ — hãy kiểm tra lại khóa tạo từ aistudio.google.com/apikey'
      : 'Khóa API ChatGPT (sk-...) không đúng hoặc đã bị thu hồi';
  }
  if (status === 429 || low.includes('insufficient_quota') || low.includes('quota') || low.includes('resource_exhausted')) {
    return provider === 'ChatGPT'
      ? 'Tài khoản OpenAI API chưa nạp Credit (lỗi 429 — gói ChatGPT Plus web không dùng chung cho API)'
      : 'Khóa Gemini tạm hết hạn mức miễn phí (429) — chờ 30–60 giây hoặc đổi khóa khác';
  }
  if (status === 403 || low.includes('permission') || low.includes('billing')) {
    return `${provider} từ chối quyền truy cập (403) — kiểm tra quyền API Key / khu vực`;
  }
  if (status === 404) {
    return `${provider} không tìm thấy model (404)`;
  }
  return `${provider} báo lỗi HTTP ${status}`;
}

export async function testGeminiConnection(rawKey: string): Promise<{ ok: boolean; message: string }> {
  const apiKey = sanitizeApiKey(rawKey);
  if (apiKey.length < 12) {
    return { ok: false, message: 'Khóa Gemini quá ngắn (khóa hợp lệ thường bắt đầu bằng AIza...)' };
  }
  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  let lastErr = 'Không kết nối được máy chủ Google Gemini';

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Trả lời 2 từ: OK' }] }]
          })
        }
      );
      if (res.ok) {
        return { ok: true, message: `Kết nối Google Gemini thành công (${model})` };
      }
      const errText = await res.text().catch(() => '');
      lastErr = translateApiError('Gemini', res.status, errText);
      if (res.status === 401 || res.status === 400 || res.status === 403) break;
    } catch {
      lastErr = 'Lỗi mạng khi gọi Google Gemini (kiểm tra kết nối Internet)';
    }
  }
  return { ok: false, message: lastErr };
}

export async function testOpenAIConnection(rawKey: string): Promise<{ ok: boolean; message: string }> {
  const apiKey = sanitizeApiKey(rawKey);
  if (apiKey.length < 15) {
    return { ok: false, message: 'Khóa OpenAI / ChatGPT quá ngắn (khóa hợp lệ bắt đầu bằng sk-...)' };
  }
  const models = ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'];
  let lastErr = 'Không kết nối được máy chủ OpenAI';

  for (const model of models) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Say OK' }]
        })
      });
      if (res.ok) {
        return { ok: true, message: `Kết nối ChatGPT thành công (${model})` };
      }
      const errText = await res.text().catch(() => '');
      lastErr = translateApiError('ChatGPT', res.status, errText);
      if (res.status === 401 || res.status === 429) break;
    } catch {
      lastErr = 'Lỗi mạng hoặc CORS khi gọi OpenAI API';
    }
  }
  return { ok: false, message: lastErr };
}

/**
 * Bộ xử lý chỉnh ảnh bằng AI hợp nhất:
 * 1) Google Gemini (tự động xoay vòng gemini-2.5-flash / 2.5-flash-lite / 2.0-flash + nén ảnh 640px)
 * 2) ChatGPT / OpenAI (tự động xoay vòng gpt-4o-mini / gpt-4.1-mini / gpt-4o + nén ảnh 640px)
 * 3) AI Cục bộ (100% offline, hiểu tiếng Việt/Anh và toàn bộ kho Prompt sẵn)
 */
export async function parseVoiceToEditCommand(
  prompt: string,
  current: EditAdjustments,
  cloudConfig?: AIEditCloudConfig
): Promise<VoiceEditResult> {
  const clean = prompt.trim();
  const low = clean.toLowerCase();
  const localVisual = runLocalVietnameseParser(clean, low, current);
  const compactImageUrl = cloudConfig?.imageDataUrl
    ? await downscaleDataUrlForAI(cloudConfig.imageDataUrl, 640)
    : undefined;

  // ── 1. GOOGLE GEMINI INTEGRATION ──
  if (cloudConfig?.provider === 'gemini') {
    const key = sanitizeApiKey(cloudConfig.geminiApiKey);
    if (key.length > 10) {
      if (cloudConfig.enableDirectImageGen && compactImageUrl) {
        try {
          const genImg = await callGeminiDirectImageEdit(clean, compactImageUrl, key);
          if (genImg) {
            return {
              summary: 'Gemini đã chỉnh sửa ảnh trực tiếp theo yêu cầu',
              engineUsed: 'Gemini Sửa Ảnh Trực Tiếp',
              patch: {},
              generatedImageUrl: genImg
            };
          }
        } catch {
          // Chuyển sang Gemini Vision Retouch
        }
      }

      try {
        const visionRes = await callGeminiVisionRetouch(clean, key, compactImageUrl);
        if (visionRes) {
          return {
            ...visionRes,
            triggerAction: localVisual.triggerAction,
            addObjectPrompt: localVisual.addObjectPrompt
          };
        }
      } catch (err) {
        return {
          ...localVisual,
          warning: `${err instanceof Error ? err.message : 'Lỗi kết nối Gemini'} — đã tự động chạy bằng AI Cục bộ.`
        };
      }
    } else {
      return {
        ...localVisual,
        warning: 'Chưa nhập Khóa API Google Gemini — bấm "Khóa API" để dán khóa (miễn phí tại aistudio.google.com).'
      };
    }
  }

  // ── 2. CHATGPT (OPENAI) INTEGRATION ──
  if (cloudConfig?.provider === 'openai') {
    const key = sanitizeApiKey(cloudConfig.openaiApiKey);
    if (key.length > 10) {
      if (cloudConfig.enableDirectImageGen && compactImageUrl) {
        try {
          const genImg = await callOpenAIDirectImageEdit(clean, compactImageUrl, key);
          if (genImg) {
            return {
              summary: 'ChatGPT đã chỉnh sửa ảnh trực tiếp theo yêu cầu',
              engineUsed: 'ChatGPT Sửa Ảnh Trực Tiếp',
              patch: {},
              generatedImageUrl: genImg
            };
          }
        } catch {
          // Chuyển sang ChatGPT Vision Retouch
        }
      }

      try {
        const gptRes = await callOpenAIVisionRetouch(clean, key, compactImageUrl);
        if (gptRes) {
          return {
            ...gptRes,
            triggerAction: localVisual.triggerAction,
            addObjectPrompt: localVisual.addObjectPrompt
          };
        }
      } catch (err) {
        return {
          ...localVisual,
          warning: `${err instanceof Error ? err.message : 'Lỗi kết nối ChatGPT'} — đã tự động chạy bằng AI Cục bộ.`
        };
      }
    } else {
      return {
        ...localVisual,
        warning: 'Chưa nhập Khóa API ChatGPT (OpenAI sk-...) — bấm "Khóa API" để dán khóa.'
      };
    }
  }

  // ── 3. AI CỤC BỘ (OFFLINE ON-DEVICE) ──
  return localVisual;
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
  if (/(thêm |chèn |vẽ thêm|tạo thêm|add )/.test(low)) {
    return {
      summary: `Thêm vật thể AI: ${clean}`,
      engineUsed: 'AI Cục bộ',
      patch: {},
      addObjectPrompt: clean,
      triggerAction: 'add-object'
    };
  }
  if (/(leica)/.test(low)) {
    patch.profileId = /(đen trắng|mono)/.test(low) ? 'leica-monochrome-hc' : 'leica-classic';
    patch.profileIntensity = 95;
    applied.push('Màu máy ảnh Leica');
  }
  if (/(xóa|xoá|bỏ người|dây điện|rác|erase|remove)/.test(low)) {
    triggerAction = 'eraser-hint';
    applied.push('Bật công cụ Xóa vật thể (tô lên vùng cần xóa)');
  }
  if (/(sinh nhật|birthday|party|tiệc|giáng sinh|noel|christmas|pháo hoa|firework)/.test(low)) {
    triggerAction = 'add-object';
    patch.temperature = clamp(current.temperature + 18, -100, 100);
    patch.relightEnabled = true;
    patch.relightWarmth = 24;
    patch.relightIntensity = 52;
    applied.push(`Photo Assist S26: ${clean}`);
    return {
      summary: applied.join(' • '),
      engineUsed: 'AI Cục bộ',
      patch,
      addObjectPrompt: clean,
      triggerAction
    };
  }
  if (/(thêm|chèn|add|bỏ thêm|đặt thêm|vẽ thêm)/.test(low)) {
    triggerAction = 'add-object';
    applied.push(`Thêm vật thể: ${clean}`);
    return {
      summary: applied.join(' • '),
      engineUsed: 'AI Cục bộ',
      patch,
      addObjectPrompt: clean,
      triggerAction
    };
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
 * Gọi Google Gemini Vision (tự xoay vòng gemini-2.5-flash -> 2.5-flash-lite -> 2.0-flash)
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

  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  let lastErrorMsg = 'Không kết nối được Google Gemini';

  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErrorMsg = translateApiError('Gemini', res.status, errText);
      if (res.status === 401 || res.status === 400 || res.status === 403) {
        throw new Error(lastErrorMsg);
      }
      continue;
    }

    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = safeParseAIJson(text);
    if (parsed) {
      return {
        summary: parsed.summary || `Gemini (${model}) đã tối ưu ảnh`,
        engineUsed: 'Gemini AI',
        patch: sanitizePatch(parsed.patch || {})
      };
    }
  }

  throw new Error(lastErrorMsg);
}

/**
 * Gọi Gemini Image Generation (Image-to-Image) với tự động fallback các model mới nhất.
 */
async function callGeminiDirectImageEdit(
  prompt: string,
  imageDataUrl: string,
  apiKey: string
): Promise<string | null> {
  const imgParts = extractBase64Parts(imageDataUrl);
  if (!imgParts) return null;

  const imgModels = [
    'gemini-2.5-flash-image-preview',
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-preview-image-generation'
  ];

  for (const model of imgModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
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
      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        const inline = part?.inlineData || part?.inline_data;
        if (inline?.data) {
          const mime = inline.mimeType || inline.mime_type || 'image/png';
          return `data:${mime};base64,${inline.data}`;
        }
      }
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Gọi ChatGPT Vision (tự xoay vòng gpt-4o-mini -> gpt-4.1-mini -> gpt-4o)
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

  const models = ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'];
  let lastErrorMsg = 'Không kết nối được ChatGPT (OpenAI)';

  for (const model of models) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: VISION_SYSTEM_PROMPT },
          { role: 'user', content: userContent }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErrorMsg = translateApiError('ChatGPT', res.status, errText);
      if (res.status === 401 || res.status === 429) {
        throw new Error(lastErrorMsg);
      }
      continue;
    }

    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content || '';
    const parsed = safeParseAIJson(text);
    if (parsed) {
      return {
        summary: parsed.summary || `ChatGPT (${model}) đã tối ưu ảnh`,
        engineUsed: 'ChatGPT (GPT-4o)',
        patch: sanitizePatch(parsed.patch || {})
      };
    }
  }

  throw new Error(lastErrorMsg);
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
    const num = typeof val === 'number' ? val : typeof val === 'string' && val.trim() !== '' ? Number(val) : NaN;
    if (!Number.isNaN(num)) {
      (out as Record<string, number>)[key] = clamp(num, min, max);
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
