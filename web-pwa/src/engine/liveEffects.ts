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
  { id: 'none', label: 'Nền gốc', icon: '📷', keywords: /(tắt nền|nền gốc|bỏ nền|khôi phục nền|xóa nền ảo|reset|none)/ },
  { id: 'beach-sunset', label: 'Biển hoàng hôn', icon: '🏖️', keywords: /(biển|bãi biển|hoàng hôn|đại dương|bờ biển|beach|sunset|ocean)/ },
  { id: 'tokyo-night', label: 'Phố đêm Tokyo', icon: '🌃', keywords: /(tokyo|nhật bản|phố đêm|neon|thành phố|đô thị|ban đêm|sài gòn|hà nội|city|night)/ },
  { id: 'paris-eiffel', label: 'Paris lãng mạn', icon: '🗼', keywords: /(paris|eiffel|pháp|châu âu|lãng mạn|tháp|europe)/ },
  { id: 'dalat-pine', label: 'Rừng thông Đà Lạt', icon: '🌲', keywords: /(đà lạt|rừng|thông|cây xanh|thiên nhiên|núi rừng|công viên|đồi|vườn|forest|nature|mountain)/ },
  { id: 'snow-alps', label: 'Núi tuyết trắng', icon: '🏔️', keywords: /(núi tuyết|tuyết trắng|băng giá|alps|snowy|bắc cực|tuyết)/ },
  { id: 'warm-cafe', label: 'Quán cà phê ấm', icon: '☕', keywords: /(cà phê|cafe|quán|trong nhà|nhà hàng|phòng ấm|coffee|indoor)/ },
  { id: 'studio-white', label: 'Studio trắng', icon: '⬜', keywords: /(trắng|nền trắng|phông trắng|white|studio trắng)/ },
  { id: 'studio-blue', label: 'Nền xanh ảnh thẻ', icon: '🟦', keywords: /(nền xanh|phông xanh|xanh dương|ảnh thẻ|cccd|blue|studio xanh)/ }
];

export function parseBackgroundCommand(text: string): { id: BackgroundPresetId; label: string } | null {
  const low = text.toLowerCase().trim();
  for (const opt of BACKGROUND_OPTIONS) {
    if (opt.keywords.test(low)) {
      return { id: opt.id, label: opt.label };
    }
  }
  // Nếu người dùng nói "đổi nền / thay nền / đổi phông ..." với cảnh tùy ý chưa nằm trong danh sách,
  // chọn cảnh gần nhất (hoặc biển hoàng hôn mặc định) để luôn thực thi ngay thay vì bỏ qua!
  if (/(đổi nền|thay nền|thay đổi nền|đổi phông|thay phông|đổi cảnh|đổi bối cảnh|background)/.test(low)) {
    if (/(tối|đêm|đèn)/.test(low)) return { id: 'tokyo-night', label: 'Phố đêm Tokyo' };
    if (/(hoa|vườn|cây|lá)/.test(low)) return { id: 'dalat-pine', label: 'Rừng thông Đà Lạt' };
    if (/(sáng|phòng|studio)/.test(low)) return { id: 'studio-white', label: 'Studio trắng' };
    return { id: 'beach-sunset', label: 'Biển hoàng hôn' };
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
  const cy = h * Math.max(0.46, Math.min(0.76, subjectY + 0.1));
  const maskGrad = fgCutoutCtx.createRadialGradient(
    cx,
    cy,
    Math.min(w, h) * 0.13,
    cx,
    cy + h * 0.05,
    Math.max(w, h) * 0.36
  );
  maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.56, 'rgba(255,255,255,0.96)');
  maskGrad.addColorStop(0.8, 'rgba(255,255,255,0.34)');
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
 * 3. BIẾN ĐỔI 4 MÙA AI CHÂN THẬT (XUÂN - HÈ - THU - ĐÔNG)
 * - Phân tích bản đồ gờ bề mặt thực tế từ khung hình camera (tóc, vai chủ thể, mái nhà, mặt đường)
 * - Tái tạo cánh hoa anh đào, hoa phượng, lá phong 5 thùy có gân lá & bông tuyết mềm tự nhiên (không hình vẽ hoạt hình)
 * - Lá cây, cánh hoa & tuyết bám thật lên vai/tóc chủ thể kèm bóng đổ tiếp xúc và phủ có chiều sâu phối cảnh lên mặt đường!
 */

interface SurfaceAnchor {
  nx: number;
  ny: number;
  strength: number;
}

let edgeScanCanvas: HTMLCanvasElement | null = null;
let edgeScanCtx: CanvasRenderingContext2D | null = null;
let lastEdgeScanMs = 0;
let cachedSubjectLedges: SurfaceAnchor[] = [];

// Pre-rendered photorealistic botanical & snow sprites (allocated ONCE, 60fps zero-GC blitting)
interface SeasonSpriteAtlas {
  sakuraPetals: HTMLCanvasElement[];
  phoenixPetals: HTMLCanvasElement[];
  mapleLeaves: HTMLCanvasElement[];
  snowFluffs: HTMLCanvasElement[];
  snowBokeh: HTMLCanvasElement[];
}
let spriteAtlas: SeasonSpriteAtlas | null = null;

function ensureSeasonSprites(): SeasonSpriteAtlas {
  if (spriteAtlas) return spriteAtlas;

  const makeSprite = (size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const c = cv.getContext('2d')!;
    draw(c, size);
    return cv;
  };

  // 1. Cánh hoa anh đào thật (mềm mại, lõm đầu cánh, chuyển sắc trắng ngà -> hồng phấn, có gân mờ)
  const sakuraColors = [
    ['#fff7fa', '#fbcfe8', '#f472b6'],
    ['#ffffff', '#fce7f3', '#fda4af'],
    ['#fff1f5', '#f9a8d4', '#ec4899']
  ];
  const sakuraPetals = sakuraColors.map(([c0, c1, c2]) =>
    makeSprite(48, (c, s) => {
      c.translate(s / 2, s / 2);
      const g = c.createRadialGradient(-3, 5, 2, 0, -2, s * 0.44);
      g.addColorStop(0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1, c2);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, s * 0.34);
      c.bezierCurveTo(-s * 0.34, s * 0.14, -s * 0.32, -s * 0.24, -s * 0.08, -s * 0.34);
      c.quadraticCurveTo(0, -s * 0.22, s * 0.08, -s * 0.34);
      c.bezierCurveTo(s * 0.32, -s * 0.24, s * 0.34, s * 0.14, 0, s * 0.34);
      c.closePath();
      c.fill();
      // Gân cánh hoa siêu mảnh tự nhiên
      c.strokeStyle = 'rgba(255,255,255,0.48)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(0, s * 0.28);
      c.quadraticCurveTo(-2, 0, -3, -s * 0.2);
      c.moveTo(0, s * 0.28);
      c.quadraticCurveTo(2, 0, 3, -s * 0.2);
      c.stroke();
    })
  );

  // 2. Cánh hoa phượng đỏ mùa hè (thuôn mềm, gốc cánh vàng kem, đầu cánh đỏ cam rực nắng)
  const phoenixColors = [
    ['#fef08a', '#f97316', '#dc2626'],
    ['#fde68a', '#ef4444', '#b91c1c']
  ];
  const phoenixPetals = phoenixColors.map(([c0, c1, c2]) =>
    makeSprite(48, (c, s) => {
      c.translate(s / 2, s / 2);
      const g = c.createLinearGradient(0, s * 0.34, 0, -s * 0.34);
      g.addColorStop(0, c0);
      g.addColorStop(0.45, c1);
      g.addColorStop(1, c2);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, s * 0.36);
      c.bezierCurveTo(-s * 0.12, s * 0.12, -s * 0.34, -s * 0.08, -s * 0.18, -s * 0.32);
      c.quadraticCurveTo(0, -s * 0.4, s * 0.18, -s * 0.32);
      c.bezierCurveTo(s * 0.34, -s * 0.08, s * 0.12, s * 0.12, 0, s * 0.36);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(254, 240, 138, 0.38)';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(0, s * 0.3);
      c.lineTo(0, -s * 0.24);
      c.stroke();
    })
  );

  // 3. Lá phong thu 5 thùy hữu cơ (đường cong Bezier mềm, chuyển màu đốm tự nhiên + gân lá + cuống lá)
  const maplePalettes = [
    ['#991b1b', '#dc2626', '#f97316'],
    ['#b45309', '#ea580c', '#f59e0b'],
    ['#a16207', '#eab308', '#fde047'],
    ['#7f1d1d', '#b91c1c', '#ea580c']
  ];
  const mapleLeaves = maplePalettes.map(([dark, mid, light]) =>
    makeSprite(64, (c, s) => {
      c.translate(s / 2, s / 2 + 2);
      const r = s * 0.4;
      const g = c.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.08, 0, 0, r * 1.15);
      g.addColorStop(0, light);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, dark);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, r * 0.58);
      c.bezierCurveTo(-r * 0.35, r * 0.65, -r * 0.65, r * 0.55, -r * 0.72, r * 0.36);
      c.bezierCurveTo(-r * 0.52, r * 0.25, -r * 0.82, r * 0.02, -r * 0.94, -r * 0.14);
      c.bezierCurveTo(-r * 0.64, -r * 0.22, -r * 0.55, -r * 0.48, -r * 0.56, -r * 0.66);
      c.bezierCurveTo(-r * 0.32, -r * 0.5, -r * 0.18, -r * 0.72, 0, -r * 0.98);
      c.bezierCurveTo(r * 0.18, -r * 0.72, r * 0.32, -r * 0.5, r * 0.56, -r * 0.66);
      c.bezierCurveTo(r * 0.55, -r * 0.48, r * 0.64, -r * 0.22, r * 0.94, -r * 0.14);
      c.bezierCurveTo(r * 0.82, r * 0.02, r * 0.52, r * 0.25, r * 0.72, r * 0.36);
      c.bezierCurveTo(r * 0.65, r * 0.55, r * 0.35, r * 0.65, 0, r * 0.58);
      c.closePath();
      c.fill();

      // Cuống lá & 5 đường gân chính tự nhiên
      c.strokeStyle = 'rgba(69, 26, 3, 0.48)';
      c.lineWidth = 1.1;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, r * 0.95);
      c.lineTo(0, -r * 0.75);
      c.moveTo(0, r * 0.35);
      c.lineTo(-r * 0.68, -r * 0.12);
      c.moveTo(0, r * 0.35);
      c.lineTo(r * 0.68, -r * 0.12);
      c.moveTo(0, r * 0.15);
      c.lineTo(-r * 0.44, -r * 0.5);
      c.moveTo(0, r * 0.15);
      c.lineTo(r * 0.44, -r * 0.5);
      c.stroke();
    })
  );

  // 4. Bông tuyết chụp ảnh thật (tụ tuyết mềm viền tan, KHÔNG dùng hình dấu sao * hoạt hình)
  const snowFluffs = [0, 1, 2].map((variant) =>
    makeSprite(36, (c, s) => {
      c.translate(s / 2, s / 2);
      const puffs =
        variant === 0
          ? [
              [0, 0, 7.5],
              [-3.2, -1.8, 4.8],
              [3.1, 1.5, 4.5],
              [0.8, -3.4, 3.8]
            ]
          : variant === 1
            ? [
                [0, 0, 6.2],
                [2.8, -2.2, 4.2],
                [-2.6, 2.1, 3.9]
              ]
            : [
                [0, 0, 8.2],
                [-2.5, 2.6, 4.8],
                [2.6, 2.2, 4.4],
                [-1.8, -2.8, 4.2]
              ];
      for (const [px, py, pr] of puffs) {
        const g = c.createRadialGradient(px - 1, py - 1, 0.5, px, py, pr * 1.55);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        g.addColorStop(0.55, 'rgba(236, 246, 255, 0.72)');
        g.addColorStop(1, 'rgba(219, 234, 254, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(px, py, pr * 1.55, 0, Math.PI * 2);
        c.fill();
      }
    })
  );

  // 5. Bokeh tuyết mờ tiền cảnh sát ống kính (kiểu khẩu lớn f/1.4 trên máy ảnh Vivo AI)
  const snowBokeh = [0, 1].map((v) =>
    makeSprite(64, (c, s) => {
      const r = s * 0.45;
      const g = c.createRadialGradient(s / 2, s / 2, r * 0.1, s / 2, s / 2, r);
      g.addColorStop(0, v === 0 ? 'rgba(255,255,255,0.44)' : 'rgba(238,247,255,0.34)');
      g.addColorStop(0.68, 'rgba(232,244,255,0.22)');
      g.addColorStop(0.92, 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(s / 2, s / 2, r, 0, Math.PI * 2);
      c.fill();
    })
  );

  spriteAtlas = { sakuraPetals, phoenixPetals, mapleLeaves, snowFluffs, snowBokeh };
  return spriteAtlas;
}

/**
 * Quét bản đồ gờ ngang từ chính ảnh camera thực tế (tóc, vai, mũ, tán cây, lan can, mặt đường)
 * để tuyết / cánh hoa / lá thu có thể BÁM THẬT LÊN CHỦ THỂ VÀ BỀ MẶT!
 */
function updateRealSurfaceAnchors(sourceCanvas?: HTMLCanvasElement) {
  const now = performance.now();
  if (!sourceCanvas || now - lastEdgeScanMs < 240) return;
  lastEdgeScanMs = now;

  if (!edgeScanCanvas) {
    edgeScanCanvas = document.createElement('canvas');
    edgeScanCanvas.width = 48;
    edgeScanCanvas.height = 64;
    edgeScanCtx = edgeScanCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!edgeScanCtx) return;

  const sw = 48;
  const sh = 64;
  edgeScanCtx.drawImage(sourceCanvas, 0, 0, sw, sh);
  const data = edgeScanCtx.getImageData(0, 0, sw, sh).data;
  const lum = new Float32Array(sw * sh);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lum[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // Tìm nhiều gờ ngang hướng lên trên trong toàn khung hình (đỉnh đầu, tóc, vai, áo, vật thể, mái, gờ đường)
  const anchors: SurfaceAnchor[] = [];
  for (let x = 2; x < sw - 2; x++) {
    let foundInCol = 0;
    for (let y = 8; y < sh - 8 && foundInCol < 2; y++) {
      const above = lum[(y - 2) * sw + x];
      const below = lum[(y + 1) * sw + x];
      const grad = Math.abs(above - below);
      const weight = y > sh * 0.18 && y < sh * 0.82 ? 1.3 : 0.9;
      if (grad * weight > 16) {
        anchors.push({
          nx: x / sw,
          ny: y / sh,
          strength: Math.min(1, (grad * weight) / 55)
        });
        foundInCol++;
        y += 6; // Giãn khoảng cách theo trục Y để bắt cả đỉnh đầu lẫn vai/mặt đất
      }
    }
  }
  cachedSubjectLedges = anchors;
}

export function applyFourSeasonsEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  season: SeasonEffect,
  timeSec: number,
  sourceCanvas?: HTMLCanvasElement
) {
  if (season === 'none') return;
  const atlas = ensureSeasonSprites();
  updateRealSurfaceAnchors(sourceCanvas);

  ctx.save();

  // ═══════════════════════════════════════════════
  // 1. MÙA XUÂN — Cánh anh đào bám trên các bề mặt thật từ camera & rải thảm hoa trên mặt đường
  // ═══════════════════════════════════════════════
  if (season === 'spring') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const atm = ctx.createLinearGradient(0, 0, 0, h);
    atm.addColorStop(0, 'rgba(255, 224, 236, 0.32)');
    atm.addColorStop(0.55, 'rgba(255, 245, 235, 0.12)');
    atm.addColorStop(1, 'rgba(253, 215, 228, 0.28)');
    ctx.fillStyle = atm;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Cánh hoa bám tự nhiên trên gờ bề mặt thực tế (vai, tóc, tán cây, lan can...) phát hiện từ camera
    for (let i = 0; i < cachedSubjectLedges.length; i += 2) {
      const a = cachedSubjectLedges[i];
      if (a.ny > 0.76) continue;
      const sx = a.nx * w + Math.sin(i * 3.1) * 5;
      const sy = a.ny * h + Math.cos(i * 2.3) * 3;
      const sz = 8 + (i % 4) * 2.8;
      drawRestingParticle(ctx, atlas.sakuraPetals[i % atlas.sakuraPetals.length], sx, sy, sz, (i * 1.1) % 6.28, 0.82, 0.65);
    }

    // Thảm cánh hoa anh đào rơi dày đặc dọc mặt đường phía dưới (nén phối cảnh trục Y + bóng tiếp xúc)
    for (let i = 0; i < 68; i++) {
      const depth = ((i * 37) % 100) / 100;
      const gx = (((i * 89 + 19) % 1000) / 1000) * w;
      const gy = h * (0.72 + depth * 0.27);
      const sz = 7 + depth * 14;
      drawRestingParticle(
        ctx,
        atlas.sakuraPetals[i % atlas.sakuraPetals.length],
        gx,
        gy,
        sz,
        (i * 0.9) % 6.28,
        0.62 + depth * 0.34,
        0.44 + depth * 0.2
      );
    }

    // Cánh hoa anh đào bay xoay 3D đa tầng
    for (let i = 0; i < 42; i++) {
      const layer = i % 3;
      const speedY = layer === 0 ? 22 : layer === 1 ? 38 : 60;
      const windX = layer === 0 ? 14 : layer === 1 ? 26 : 42;
      const py = ((i * 59 + timeSec * speedY) % (h + 60)) - 30;
      const sway = Math.sin(timeSec * (1.2 + layer * 0.3) + i * 1.3) * (16 + layer * 14);
      const px = ((i * 107 + timeSec * windX + sway) % (w + 60) + (w + 60)) % (w + 60) - 30;
      const size = layer === 0 ? 9 : layer === 1 ? 15 : 26;
      const tumble = 0.45 + Math.abs(Math.cos(timeSec * 2.1 + i)) * 0.55;
      const rot = timeSec * (0.8 + (i % 3) * 0.45) + i;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.scale(1, tumble);
      ctx.globalAlpha = layer === 0 ? 0.52 : layer === 1 ? 0.88 : 0.44;
      const sp = atlas.sakuraPetals[i % atlas.sakuraPetals.length];
      ctx.drawImage(sp, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  // ═══════════════════════════════════════════════
  // 2. MÙA HÈ — Tia nắng khối xiên & hoa phượng đỏ rải kín mặt đường, vương nhẹ trên vai
  // ═══════════════════════════════════════════════
  else if (season === 'summer') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sunX = w * 0.88;
    const sunY = h * 0.08;
    const sunBloom = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, Math.max(w, h) * 0.72);
    sunBloom.addColorStop(0, 'rgba(255, 250, 220, 0.55)');
    sunBloom.addColorStop(0.25, 'rgba(253, 211, 108, 0.24)');
    sunBloom.addColorStop(0.6, 'rgba(251, 146, 60, 0.08)');
    sunBloom.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunBloom;
    ctx.fillRect(0, 0, w, h);

    for (let r = 0; r < 4; r++) {
      const ang = 2.05 + r * 0.19 + Math.sin(timeSec * 0.35 + r) * 0.02;
      const len = Math.max(w, h) * 1.15;
      const rayGrad = ctx.createLinearGradient(sunX, sunY, sunX + Math.cos(ang) * len, sunY + Math.sin(ang) * len);
      rayGrad.addColorStop(0, 'rgba(255, 244, 200, 0.18)');
      rayGrad.addColorStop(0.55, 'rgba(253, 224, 130, 0.06)');
      rayGrad.addColorStop(1, 'rgba(253, 224, 130, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(ang - 0.06) * len, sunY + Math.sin(ang - 0.06) * len);
      ctx.lineTo(sunX + Math.cos(ang + 0.06) * len, sunY + Math.sin(ang + 0.06) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Hoa phượng vương nhẹ trên vai/gờ vật thể
    for (let i = 0; i < cachedSubjectLedges.length; i += 2) {
      const a = cachedSubjectLedges[i];
      if (a.ny > 0.74) continue;
      drawRestingParticle(ctx, atlas.phoenixPetals[i % atlas.phoenixPetals.length], a.nx * w, a.ny * h, 9 + (i % 3) * 3, i * 1.2, 0.84, 0.65);
    }

    // Thảm hoa phượng đỏ rực rơi đầy mặt đường dưới
    for (let i = 0; i < 52; i++) {
      const depth = ((i * 43) % 100) / 100;
      const gx = (((i * 113 + 31) % 1000) / 1000) * w;
      const gy = h * (0.74 + depth * 0.25);
      const sz = 8 + depth * 13;
      drawRestingParticle(
        ctx,
        atlas.phoenixPetals[i % atlas.phoenixPetals.length],
        gx,
        gy,
        sz,
        (i * 1.2) % 6.28,
        0.64 + depth * 0.34,
        0.44 + depth * 0.18
      );
    }

    for (let i = 0; i < 28; i++) {
      const py = ((i * 67 + timeSec * (26 + (i % 4) * 9)) % (h + 50)) - 25;
      const px = ((i * 93 + Math.sin(timeSec * 1.2 + i) * 28) % (w + 40) + (w + 40)) % (w + 40) - 20;
      const size = 11 + (i % 3) * 5;
      const tumble = 0.4 + Math.abs(Math.sin(timeSec * 2 + i)) * 0.6;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(timeSec * 1.1 + i);
      ctx.scale(1, tumble);
      ctx.globalAlpha = i % 3 === 2 ? 0.5 : 0.88;
      const sp = atlas.phoenixPetals[i % atlas.phoenixPetals.length];
      ctx.drawImage(sp, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  // ═══════════════════════════════════════════════
  // 3. MÙA THU — Lá phong thật 5 thùy có gân bám đầy vai/tóc chủ thể & phủ dày thảm lá mặt đường
  // ═══════════════════════════════════════════════
  else if (season === 'autumn') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const atm = ctx.createLinearGradient(0, 0, w, h);
    atm.addColorStop(0, 'rgba(245, 158, 11, 0.38)');
    atm.addColorStop(0.55, 'rgba(217, 119, 6, 0.2)');
    atm.addColorStop(1, 'rgba(154, 52, 18, 0.36)');
    ctx.fillStyle = atm;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Lá phong bám tự nhiên lên các gờ vật thể thực tế (vai, tóc, lan can, mái...)
    for (let i = 0; i < cachedSubjectLedges.length; i += 2) {
      const a = cachedSubjectLedges[i];
      if (a.ny > 0.75) continue;
      const sx = a.nx * w + Math.sin(i * 2.7) * 5;
      const sy = a.ny * h + Math.cos(i * 1.9) * 3;
      const sz = 12 + (i % 4) * 3.8;
      drawRestingParticle(ctx, atlas.mapleLeaves[i % atlas.mapleLeaves.length], sx, sy, sz, (i * 0.7) % 6.28, 0.86, 0.62);
    }

    // Thảm lá phong đỏ-vàng rơi phủ dày đặc dọc mặt đường (có bóng đổ tiếp xúc & phối cảnh)
    for (let i = 0; i < 82; i++) {
      const depth = ((i * 29) % 100) / 100;
      const gx = (((i * 79 + 41) % 1000) / 1000) * w;
      const gy = h * (0.7 + depth * 0.29);
      const sz = 11 + depth * 22;
      drawRestingParticle(
        ctx,
        atlas.mapleLeaves[i % atlas.mapleLeaves.length],
        gx,
        gy,
        sz,
        (i * 1.3) % 6.28,
        0.65 + depth * 0.33,
        0.42 + depth * 0.18
      );
    }

    // Lá phong rơi xoay 3D đa tầng
    for (let i = 0; i < 36; i++) {
      const layer = i % 3;
      const speedY = layer === 0 ? 28 : layer === 1 ? 46 : 70;
      const py = ((i * 53 + timeSec * speedY) % (h + 70)) - 35;
      const sway = Math.sin(timeSec * (1.4 + layer * 0.35) + i) * (22 + layer * 16);
      const px = ((i * 91 + timeSec * (12 + layer * 8) + sway) % (w + 70) + (w + 70)) % (w + 70) - 35;
      const size = layer === 0 ? 14 : layer === 1 ? 22 : 36;
      const tumble = 0.35 + Math.abs(Math.cos(timeSec * 1.9 + i * 0.9)) * 0.65;
      const rot = timeSec * (1.0 + (i % 3) * 0.4) + i;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.scale(1, tumble);
      ctx.globalAlpha = layer === 0 ? 0.58 : layer === 1 ? 0.92 : 0.48;
      const sp = atlas.mapleLeaves[i % atlas.mapleLeaves.length];
      ctx.drawImage(sp, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  // ═══════════════════════════════════════════════
  // 4. MÙA ĐÔNG KIỂU VIVO AI — Tuyết phủ trắng mặt đường, bám dày đỉnh đầu/vai chủ thể & mưa tuyết 3 tầng
  // ═══════════════════════════════════════════════
  else if (season === 'winter') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const coldGrade = ctx.createLinearGradient(0, 0, 0, h);
    coldGrade.addColorStop(0, 'rgba(186, 224, 255, 0.46)');
    coldGrade.addColorStop(0.55, 'rgba(148, 197, 240, 0.18)');
    coldGrade.addColorStop(1, 'rgba(226, 242, 255, 0.52)');
    ctx.fillStyle = coldGrade;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 4b. Tuyết phủ trắng dày tự nhiên trên mặt đường phía dưới
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const roadFrost = ctx.createLinearGradient(0, h * 0.66, 0, h);
    roadFrost.addColorStop(0, 'rgba(235, 245, 255, 0)');
    roadFrost.addColorStop(0.32, 'rgba(235, 245, 255, 0.34)');
    roadFrost.addColorStop(0.68, 'rgba(246, 251, 255, 0.62)');
    roadFrost.addColorStop(1, 'rgba(255, 255, 255, 0.82)');
    ctx.fillStyle = roadFrost;
    ctx.fillRect(0, h * 0.66, w, h * 0.34);

    // Đụn tuyết nổi khối mềm trên mặt đường
    for (let i = 0; i < 44; i++) {
      const depth = ((i * 31) % 100) / 100;
      const gx = (((i * 101 + 17) % 1000) / 1000) * w;
      const gy = h * (0.71 + depth * 0.27);
      const rx = 22 + depth * 52;
      const ry = 5 + depth * 12;
      const pg = ctx.createRadialGradient(gx, gy, 1, gx, gy, rx);
      pg.addColorStop(0, `rgba(255, 255, 255, ${0.38 + depth * 0.34})`);
      pg.addColorStop(0.62, `rgba(224, 242, 254, ${0.18 + depth * 0.16})`);
      pg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = pg;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 4c. TUYẾT BÁM MỀM LIỀN MẠCH TRÊN CÁC GỜ VẬT THỂ THỰC TẾ (đỉnh núi, mái, tóc, vai — từ bản đồ cạnh thật của camera!)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < cachedSubjectLedges.length; i++) {
      const a = cachedSubjectLedges[i];
      if (a.ny > 0.78) continue;
      const sx = a.nx * w;
      const sy = a.ny * h;
      const rx = (18 + (i % 4) * 7) * (0.75 + a.strength * 0.5);
      const ry = rx * 0.32;
      const capGrad = ctx.createRadialGradient(sx, sy - ry * 0.3, 2, sx, sy, rx);
      capGrad.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
      capGrad.addColorStop(0.5, 'rgba(232, 244, 255, 0.28)');
      capGrad.addColorStop(1, 'rgba(232, 244, 255, 0)');
      ctx.fillStyle = capGrad;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 4d. Mưa tuyết 3 tầng độ sâu tự nhiên dày dặn
    for (let i = 0; i < 110; i++) {
      const layer = i < 56 ? 0 : i < 90 ? 1 : 2;
      const speedY = layer === 0 ? 32 : layer === 1 ? 64 : 108;
      const windX = layer === 0 ? 14 : layer === 1 ? 26 : 44;
      const py = ((i * 41 + timeSec * speedY) % (h + 70)) - 35;
      const turb = Math.sin(timeSec * (1.1 + layer * 0.45) + i * 1.7) * (10 + layer * 12);
      const px = ((i * 73 + timeSec * windX + turb) % (w + 70) + (w + 70)) % (w + 70) - 35;

      if (layer === 0) {
        ctx.fillStyle = 'rgba(248, 252, 255, 0.62)';
        ctx.beginPath();
        ctx.ellipse(px, py, 1.4 + (i % 2) * 0.6, 2.2 + (i % 2) * 0.8, -0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer === 1) {
        const sz = 8 + (i % 4) * 2.8;
        ctx.globalAlpha = 0.88;
        const sp = atlas.snowFluffs[i % atlas.snowFluffs.length];
        ctx.drawImage(sp, px - sz / 2, py - sz / 2, sz, sz);
      } else {
        const sz = 24 + (i % 4) * 10;
        ctx.globalAlpha = 0.76;
        const sp = atlas.snowBokeh[i % atlas.snowBokeh.length];
        ctx.drawImage(sp, px - sz / 2, py - sz / 2, sz, sz);
      }
    }
  }

  ctx.restore();
}

/** Vẽ cánh hoa / lá bám lên bề mặt chủ thể hoặc mặt đường kèm bóng đổ tiếp xúc tự nhiên */
function drawRestingParticle(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  perspectiveY = 0.72
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, perspectiveY);
  // Bóng đổ tiếp xúc mềm phía dưới giúp lá/hoa trông bám thật xuống mặt đường hoặc vai áo
  ctx.fillStyle = `rgba(10, 12, 18, ${(alpha * 0.28).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(1.5, 2.4, size * 0.36, size * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}
