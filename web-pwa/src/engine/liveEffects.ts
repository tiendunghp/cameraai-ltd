import { BackgroundPresetId, BokehStyle, SeasonEffect } from '../types';

export interface SeasonOption {
  id: SeasonEffect;
  label: string;
  icon: string;
  flowerNote: string;
}

export const SEASON_OPTIONS: SeasonOption[] = [
  { id: 'none', label: 'Tắt mùa', icon: '✨', flowerNote: 'Màu tự nhiên' },
  { id: 'spring', label: 'Mùa Xuân', icon: '🌸', flowerNote: 'Hoa anh đào & đào hồng' },
  { id: 'summer', label: 'Mùa Hè', icon: '☀️', flowerNote: 'Hoa phượng đỏ & nắng vàng' },
  { id: 'autumn', label: 'Mùa Thu', icon: '🍁', flowerNote: 'Lá phong đỏ & cúc vàng' },
  { id: 'winter', label: 'Mùa Đông', icon: '❄️', flowerNote: 'Tuyết rơi & hoa tuyết kiểu Vivo' }
];

export interface BackgroundOption {
  id: BackgroundPresetId;
  label: string;
  icon: string;
  keywords: RegExp;
}

export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  { id: 'none', label: 'Nền gốc', icon: '📷', keywords: /(tắt|gốc|bỏ nền|reset|none)/ },
  { id: 'beach-sunset', label: 'Biển hoàng hôn', icon: '🏖️', keywords: /(biển|hoàng hôn|beach|sunset)/ },
  { id: 'tokyo-night', label: 'Phố đêm Tokyo', icon: '🌃', keywords: /(tokyo|phố đêm|neon|thành phố|city)/ },
  { id: 'paris-eiffel', label: 'Paris lãng mạn', icon: '🗼', keywords: /(paris|eiffel|pháp|châu âu)/ },
  { id: 'dalat-pine', label: 'Rừng thông Đà Lạt', icon: '🌲', keywords: /(đà lạt|rừng|thông|núi|forest)/ },
  { id: 'snow-alps', label: 'Núi tuyết trắng', icon: '🏔️', keywords: /(tuyết|mùa đông|băng|snow|alps)/ },
  { id: 'warm-cafe', label: 'Quán cà phê ấm', icon: '☕', keywords: /(cà phê|cafe|quán|trong nhà)/ },
  { id: 'studio-white', label: 'Studio trắng', icon: '⬜', keywords: /(trắng|white|studio trắng)/ },
  { id: 'studio-blue', label: 'Nền xanh ảnh thẻ', icon: '🟦', keywords: /(xanh|ảnh thẻ|cccd|blue)/ }
];

export function parseBackgroundCommand(text: string): { id: BackgroundPresetId; label: string } | null {
  const low = text.toLowerCase().trim();
  for (const opt of BACKGROUND_OPTIONS) {
    if (opt.keywords.test(low)) {
      return { id: opt.id, label: opt.label };
    }
  }
  return null;
}

export function parseSeasonCommand(text: string): SeasonEffect | null {
  const low = text.toLowerCase();
  if (/(xuân|anh đào|hoa đào|spring)/.test(low)) return 'spring';
  if (/(hè|hạ|phượng|hướng dương|summer)/.test(low)) return 'summer';
  if (/(thu|lá phong|lá vàng|cúc|autumn|fall)/.test(low)) return 'autumn';
  if (/(đông|tuyết|hoa tuyết|winter|snow)/.test(low)) return 'winter';
  if (/(tắt mùa|bỏ mùa)/.test(low)) return 'none';
  return null;
}

// Persistent offscreen blur buffer (zero per-frame allocations on iPhone)
let bokehBlurCanvas: HTMLCanvasElement | null = null;
let bokehBlurCtx: CanvasRenderingContext2D | null = null;
let fgCutoutCanvas: HTMLCanvasElement | null = null;
let fgCutoutCtx: CanvasRenderingContext2D | null = null;

function ensureScratch(w: number, h: number) {
  if (!bokehBlurCanvas) {
    bokehBlurCanvas = document.createElement('canvas');
    bokehBlurCtx = bokehBlurCanvas.getContext('2d');
  }
  if (bokehBlurCanvas.width !== w || bokehBlurCanvas.height !== h) {
    bokehBlurCanvas.width = w;
    bokehBlurCanvas.height = h;
  }
  if (!fgCutoutCanvas) {
    fgCutoutCanvas = document.createElement('canvas');
    fgCutoutCtx = fgCutoutCanvas.getContext('2d');
  }
  if (fgCutoutCanvas.width !== w || fgCutoutCanvas.height !== h) {
    fgCutoutCanvas.width = w;
    fgCutoutCanvas.height = h;
  }
}

/**
 * 1. LIVE AI BACKGROUND REPLACEMENT (Chạy trực tiếp ngay trên màn hình chụp)
 * Tách chủ thể vùng trung tâm/theo điểm Tracking AI với viền feather mềm mại và ghép nền tức thì.
 */
export function applyLiveBackgroundOverlay(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  bgId: BackgroundPresetId,
  subjectX: number,
  subjectY: number,
  timeSec: number
) {
  if (bgId === 'none') return;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  ensureScratch(w, h);
  if (!fgCutoutCanvas || !fgCutoutCtx) return;

  // Save crisp foreground subject cutout using smooth elliptical portrait matte
  fgCutoutCtx.clearRect(0, 0, w, h);
  fgCutoutCtx.save();
  fgCutoutCtx.drawImage(sourceCanvas, 0, 0, w, h);
  fgCutoutCtx.globalCompositeOperation = 'destination-in';

  const cx = w * subjectX;
  const cy = h * Math.max(0.42, Math.min(0.72, subjectY + 0.08));
  const maskGrad = fgCutoutCtx.createRadialGradient(
    cx,
    cy,
    Math.min(w, h) * 0.16,
    cx,
    cy + h * 0.06,
    Math.max(w, h) * 0.44
  );
  maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.58, 'rgba(255,255,255,0.96)');
  maskGrad.addColorStop(0.82, 'rgba(255,255,255,0.38)');
  maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
  fgCutoutCtx.fillStyle = maskGrad;
  fgCutoutCtx.fillRect(0, 0, w, h);
  fgCutoutCtx.restore();

  // Paint chosen live scenic / studio background
  drawScenicBackground(ctx, w, h, bgId, timeSec);

  // Composite sharp subject back cleanly on top of new background
  ctx.drawImage(fgCutoutCanvas, 0, 0);
}

function drawScenicBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgId: BackgroundPresetId,
  t: number
) {
  ctx.save();
  if (bgId === 'studio-white') {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.4, 20, w * 0.5, h * 0.5, h * 0.85);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (bgId === 'studio-blue') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2563eb');
    g.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (bgId === 'beach-sunset') {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#312e81');
    sky.addColorStop(0.45, '#be185d');
    sky.addColorStop(0.85, '#f97316');
    sky.addColorStop(1, '#fde047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.64);
    const sea = ctx.createLinearGradient(0, h * 0.62, 0, h);
    sea.addColorStop(0, '#9a3412');
    sea.addColorStop(1, '#0f172a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    // Shimmering ocean reflections
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(254, 240, 138, ${0.38 - i * 0.016})`;
      ctx.fillRect(w * 0.35 + Math.sin(t * 2 + i) * 12, h * 0.64 + i * 10, w * 0.3, 2.5);
    }
  } else if (bgId === 'tokyo-night') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#090919');
    g.addColorStop(0.55, '#1e1b4b');
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Blurry neon signs & colorful bokeh
    const neons = [
      { x: 0.16, y: 0.25, r: 44, c: 'rgba(236,72,153,0.45)' },
      { x: 0.82, y: 0.3, r: 52, c: 'rgba(6,182,212,0.48)' },
      { x: 0.24, y: 0.52, r: 36, c: 'rgba(245,158,11,0.42)' },
      { x: 0.78, y: 0.6, r: 42, c: 'rgba(168,85,247,0.44)' },
      { x: 0.5, y: 0.18, r: 38, c: 'rgba(56,189,248,0.35)' }
    ];
    for (const n of neons) {
      const ng = ctx.createRadialGradient(w * n.x, h * n.y, 2, w * n.x, h * n.y, n.r);
      ng.addColorStop(0, n.c);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(w * n.x, h * n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (bgId === 'paris-eiffel') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3b82f6');
    g.addColorStop(0.55, '#f9a8d4');
    g.addColorStop(1, '#fde68a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Soft Eiffel Tower silhouette in right background
    ctx.fillStyle = 'rgba(30, 27, 45, 0.42)';
    const tx = w * 0.74;
    ctx.beginPath();
    ctx.moveTo(tx, h * 0.14);
    ctx.lineTo(tx + w * 0.13, h * 0.85);
    ctx.lineTo(tx - w * 0.13, h * 0.85);
    ctx.closePath();
    ctx.fill();
  } else if (bgId === 'dalat-pine') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#bae6fd');
    g.addColorStop(0.45, '#e0f2fe');
    g.addColorStop(0.7, '#14532d');
    g.addColorStop(1, '#052e16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20, 83, 45, 0.55)';
    for (let i = 0; i < 8; i++) {
      const px = (i / 7) * w;
      ctx.beginPath();
      ctx.moveTo(px, h * (0.28 + (i % 3) * 0.06));
      ctx.lineTo(px + 44, h * 0.82);
      ctx.lineTo(px - 44, h * 0.82);
      ctx.closePath();
      ctx.fill();
    }
  } else if (bgId === 'snow-alps') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0c4a6e');
    g.addColorStop(0.48, '#7dd3fc');
    g.addColorStop(0.75, '#f0f9ff');
    g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.lineTo(w * 0.28, h * 0.36);
    ctx.lineTo(w * 0.58, h * 0.54);
    ctx.lineTo(w * 0.85, h * 0.32);
    ctx.lineTo(w, h * 0.52);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  } else if (bgId === 'warm-cafe') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#29150b');
    g.addColorStop(0.5, '#5c2d16');
    g.addColorStop(1, '#1c110b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const bx = w * (0.1 + ((i * 23) % 85) / 100);
      const by = h * (0.15 + ((i * 17) % 55) / 100);
      const r = 18 + (i % 4) * 10;
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, r);
      bg.addColorStop(0, 'rgba(254, 215, 130, 0.55)');
      bg.addColorStop(1, 'rgba(254, 215, 130, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 2. CHỤP XÓA PHÔNG, BOKEH ĐA SẮC & TIA SÁNG ỐNG KÍNH (PRO PORTRAIT BOKEH)
 */
export function applyPortraitBokehEffect(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  apertureF: number,      // 1.2 (blur mạnh nhất) .. 8.0 (rõ nét)
  bokehStyle: BokehStyle,
  focusX: number,
  focusY: number,
  timeSec: number
) {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const strength = Math.max(0, Math.min(1, (8.0 - apertureF) / 6.8));
  if (strength < 0.04) return;

  ensureScratch(w, h);
  if (!bokehBlurCanvas || !bokehBlurCtx) return;

  // Render shallow depth-of-field blurred background layer
  const blurPx = Math.round(strength * 14);
  bokehBlurCtx.clearRect(0, 0, w, h);
  bokehBlurCtx.save();
  bokehBlurCtx.filter = `blur(${blurPx}px) saturate(${1 + strength * 0.14})`;
  bokehBlurCtx.drawImage(sourceCanvas, 0, 0, w, h);
  bokehBlurCtx.restore();

  // Keep subject sharp around tracked eye/focus center using smooth optical falloff
  bokehBlurCtx.save();
  bokehBlurCtx.globalCompositeOperation = 'destination-out';
  const fx = w * focusX;
  const fy = h * focusY;
  const clearGrad = bokehBlurCtx.createRadialGradient(
    fx,
    fy,
    Math.min(w, h) * 0.14,
    fx,
    fy + h * 0.05,
    Math.max(w, h) * 0.42
  );
  clearGrad.addColorStop(0, 'rgba(0,0,0,1)');
  clearGrad.addColorStop(0.55, 'rgba(0,0,0,0.88)');
  clearGrad.addColorStop(1, 'rgba(0,0,0,0)');
  bokehBlurCtx.fillStyle = clearGrad;
  bokehBlurCtx.fillRect(0, 0, w, h);
  bokehBlurCtx.restore();

  ctx.drawImage(bokehBlurCanvas, 0, 0);

  // Optical bokeh orbs & pro lens starburst / anamorphic streaks
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const orbSeeds = [
    { x: 0.12, y: 0.18, r: 22, c: '#f5b82e' },
    { x: 0.86, y: 0.22, r: 26, c: '#38bdf8' },
    { x: 0.18, y: 0.72, r: 19, c: '#f472b6' },
    { x: 0.84, y: 0.68, r: 28, c: '#a78bfa' },
    { x: 0.74, y: 0.14, r: 16, c: '#34d399' },
    { x: 0.08, y: 0.44, r: 18, c: '#fb923c' },
    { x: 0.91, y: 0.46, r: 21, c: '#fde047' },
    { x: 0.26, y: 0.11, r: 14, c: '#60a5fa' },
    { x: 0.78, y: 0.84, r: 24, c: '#f43f5e' },
    { x: 0.14, y: 0.86, r: 20, c: '#2dd4bf' }
  ];

  for (let i = 0; i < orbSeeds.length; i++) {
    const o = orbSeeds[i];
    const ox = w * o.x + Math.sin(timeSec * 0.6 + i) * 5;
    const oy = h * o.y + Math.cos(timeSec * 0.5 + i) * 4;
    const distFromFocus = Math.hypot(ox / w - focusX, oy / h - focusY);
    if (distFromFocus < 0.24) continue;

    const radius = o.r * (0.55 + strength * 0.75);
    const orbColor = bokehStyle === 'classic' ? '#fde68a' : o.c;

    // Creamy bokeh circle with soap-bubble optical rim (Leica Noctilux / Zeiss look)
    const g = ctx.createRadialGradient(ox, oy, radius * 0.15, ox, oy, radius);
    g.addColorStop(0, hexToRgba(orbColor, 0.22 * strength));
    g.addColorStop(0.78, hexToRgba(orbColor, 0.34 * strength));
    g.addColorStop(0.94, hexToRgba('#ffffff', 0.42 * strength));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Starburst 6-point aperture spikes
    if (bokehStyle === 'starburst' && i % 2 === 0) {
      drawStarburst(ctx, ox, oy, radius * 1.45, orbColor, strength * 0.62);
    }

    // Cinema Anamorphic horizontal light streaks
    if (bokehStyle === 'anamorphic' && i < 4) {
      const streakW = w * (0.34 + strength * 0.28);
      const sg = ctx.createLinearGradient(ox - streakW, oy, ox + streakW, oy);
      sg.addColorStop(0, 'rgba(56,189,248,0)');
      sg.addColorStop(0.5, hexToRgba(i % 2 === 0 ? '#38bdf8' : '#fbbf24', 0.48 * strength));
      sg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(ox - streakW, oy - 1.8, streakW * 2, 3.6);
    }
  }
  ctx.restore();
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = hexToRgba(color, alpha);
  ctx.lineWidth = 1.4;
  for (let a = 0; a < 3; a++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 3. BIẾN ĐỔI 4 MÙA AI (XUÂN - HÈ - THU - ĐÔNG + HOA RIÊNG & TUYẾT RƠI KIỂU VIVO)
 */
export function applyFourSeasonsEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  season: SeasonEffect,
  timeSec: number
) {
  if (season === 'none') return;

  ctx.save();
  if (season === 'spring') {
    // Ánh sáng Xuân hồng đào trong trẻo
    const tint = ctx.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, 'rgba(255, 192, 220, 0.16)');
    tint.addColorStop(1, 'rgba(254, 240, 199, 0.1)');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);

    // 28 cánh hoa anh đào / đào hồng bay nhẹ
    for (let i = 0; i < 28; i++) {
      const speed = 28 + (i % 5) * 10;
      const py = ((i * 53 + timeSec * speed) % (h + 40)) - 20;
      const px = ((i * 97 + Math.sin(timeSec * 1.4 + i) * 34 + timeSec * 12) % (w + 40)) - 20;
      const rot = timeSec * (0.9 + (i % 3) * 0.4) + i;
      const size = 6 + (i % 4) * 2.6;
      drawFlowerBlossom(ctx, px, py, size, rot, i % 2 === 0 ? '#fda4af' : '#fbcfe8', '#fff1f2');
    }
  } else if (season === 'summer') {
    // Nắng vàng Hè rực rỡ + tia sáng góc trên phải
    const sunG = ctx.createRadialGradient(w * 0.85, h * 0.12, 8, w * 0.85, h * 0.12, w * 0.85);
    sunG.addColorStop(0, 'rgba(255, 248, 190, 0.42)');
    sunG.addColorStop(0.35, 'rgba(251, 191, 36, 0.18)');
    sunG.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h);

    // Hoa phượng đỏ & cánh hoa hướng dương vàng rơi lấp lánh
    for (let i = 0; i < 22; i++) {
      const py = ((i * 61 + timeSec * (24 + (i % 4) * 9)) % (h + 40)) - 20;
      const px = ((i * 89 + Math.cos(timeSec * 1.1 + i) * 28) % (w + 30)) - 15;
      const size = 6 + (i % 3) * 3;
      const isPhoenix = i % 2 === 0;
      drawFlowerBlossom(
        ctx,
        px,
        py,
        size,
        timeSec + i,
        isPhoenix ? '#ef4444' : '#facc15',
        isPhoenix ? '#fef08a' : '#78350f'
      );
    }
  } else if (season === 'autumn') {
    // Sắc Thu vàng cam lãng mạn
    const tint = ctx.createLinearGradient(0, 0, w, h);
    tint.addColorStop(0, 'rgba(234, 88, 12, 0.18)');
    tint.addColorStop(1, 'rgba(245, 158, 11, 0.14)');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);

    // Lá phong đỏ & lá vàng mùa thu rơi xoay nhẹ
    for (let i = 0; i < 24; i++) {
      const py = ((i * 47 + timeSec * (32 + (i % 5) * 9)) % (h + 40)) - 20;
      const px = ((i * 83 + Math.sin(timeSec * 1.5 + i * 0.8) * 38) % (w + 40)) - 20;
      const rot = timeSec * 1.2 + i * 1.1;
      const size = 7 + (i % 4) * 2.5;
      drawMapleLeaf(ctx, px, py, size, rot, i % 3 === 0 ? '#dc2626' : i % 3 === 1 ? '#ea580c' : '#eab308');
    }
  } else if (season === 'winter') {
    // Sắc Đông xanh băng giá + Tuyết rơi đa tầng & bông tuyết kiểu máy ảnh AI Vivo
    const tint = ctx.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, 'rgba(147, 197, 253, 0.2)');
    tint.addColorStop(1, 'rgba(224, 242, 254, 0.16)');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);

    // 48 hạt tuyết 3 tầng (xa nhỏ, giữa 6 cánh, gần bokeh tuyết lớn)
    for (let i = 0; i < 48; i++) {
      const layer = i % 3;
      const speed = layer === 0 ? 22 : layer === 1 ? 42 : 66;
      const py = ((i * 37 + timeSec * speed) % (h + 30)) - 15;
      const px = ((i * 71 + Math.sin(timeSec * (0.9 + layer * 0.4) + i) * (16 + layer * 10)) % (w + 30)) - 15;

      if (layer === 2) {
        // Bokeh tuyết gần ống kính mềm mại
        const r = 7 + (i % 4) * 2.5;
        const g = ctx.createRadialGradient(px, py, 1, px, py, r);
        g.addColorStop(0, 'rgba(255,255,255,0.78)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer === 1 && i % 4 === 1) {
        // Hoa tuyết 6 cánh sắc nét
        drawSnowflake(ctx, px, py, 6.5, timeSec * 0.6 + i);
      } else {
        ctx.fillStyle = `rgba(255, 255, 255, ${layer === 0 ? 0.52 : 0.85})`;
        ctx.beginPath();
        ctx.arc(px, py, layer === 0 ? 1.8 : 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawFlowerBlossom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  petalColor: string,
  centerColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = petalColor;
  ctx.globalAlpha = 0.86;
  for (let p = 0; p < 5; p++) {
    ctx.rotate((Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.36, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMapleLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.84;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.35, -r * 0.25);
  ctx.lineTo(r, -r * 0.15);
  ctx.lineTo(r * 0.45, r * 0.3);
  ctx.lineTo(r * 0.65, r * 0.9);
  ctx.lineTo(0, r * 0.5);
  ctx.lineTo(-r * 0.65, r * 0.9);
  ctx.lineTo(-r * 0.45, r * 0.3);
  ctx.lineTo(-r, -r * 0.15);
  ctx.lineTo(-r * 0.35, -r * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSnowflake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}
