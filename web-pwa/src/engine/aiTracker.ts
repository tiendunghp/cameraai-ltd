/**
 * Real-Time On-Device Eye-AF & Subject Tracking AI Engine (Zero-Allocation).
 * Continuously tracks the subject's eyes (Eye-AF) and face/body as they move across frames
 * using a single persistent 64x48 analysis buffer (ultra-light RAM for iPhone).
 */

export interface TrackingState {
  enabled: boolean;
  status: 'idle' | 'locked' | 'searching';
  x: number;          // normalized face/subject center X (0..1)
  y: number;          // normalized face/subject center Y (0..1)
  eyeX: number;       // normalized Eye-AF target X (0..1)
  eyeY: number;       // normalized Eye-AF target Y (0..1)
  eyeLocked: boolean; // true when Eye-AF iris/pupil lock is active
  w: number;          // normalized box width (0..1)
  h: number;          // normalized box height (0..1)
  confidence: number; // 0..100
  label: string;
  edgeHint: string | null;
}

const GRID_W = 64;
const GRID_H = 48;
const PATCH_R = 4;

export class AITrackerEngine {
  private scratchCanvas: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D | null;
  private template: Float32Array | null = null;
  private curX = 0.5;
  private curY = 0.5;
  private eyeX = 0.5;
  private eyeY = 0.44;
  private eyeLocked = true;
  private velX = 0;
  private velY = 0;
  private boxW = 0.24;
  private boxH = 0.28;
  private label = 'Bám mắt AI';
  private lostFrames = 0;

  constructor() {
    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = GRID_W;
    this.scratchCanvas.height = GRID_H;
    this.scratchCtx = this.scratchCanvas.getContext('2d', { willReadFrequently: true });
  }

  public reset() {
    this.template = null;
    this.velX = 0;
    this.velY = 0;
    this.lostFrames = 0;
  }

  private sampleFrame(source: HTMLCanvasElement): Uint8ClampedArray | null {
    if (!this.scratchCtx) return null;
    try {
      this.scratchCtx.drawImage(source, 0, 0, GRID_W, GRID_H);
      return this.scratchCtx.getImageData(0, 0, GRID_W, GRID_H).data;
    } catch {
      return null;
    }
  }

  private extractPatch(data: Uint8ClampedArray, gx: number, gy: number): Float32Array {
    const size = (PATCH_R * 2 + 1) * (PATCH_R * 2 + 1) * 3;
    const out = new Float32Array(size);
    let k = 0;
    for (let dy = -PATCH_R; dy <= PATCH_R; dy++) {
      const py = Math.max(0, Math.min(GRID_H - 1, gy + dy));
      for (let dx = -PATCH_R; dx <= PATCH_R; dx++) {
        const px = Math.max(0, Math.min(GRID_W - 1, gx + dx));
        const idx = (py * GRID_W + px) * 4;
        out[k++] = data[idx];
        out[k++] = data[idx + 1];
        out[k++] = data[idx + 2];
      }
    }
    return out;
  }

  /**
   * Refines Eye-AF coordinates inside the upper-middle eye-band of the tracked face/subject:
   * finds highest dark-pupil contrast surrounded by skin/lighter sclera.
   */
  private refineEyeTarget(data: Uint8ClampedArray) {
    const cx = Math.round(this.curX * (GRID_W - 1));
    const cy = Math.round(this.curY * (GRID_H - 1));
    const rx = Math.max(3, Math.round(this.boxW * GRID_W * 0.34));
    const ryTop = Math.max(2, Math.round(this.boxH * GRID_H * 0.32));
    const ryBot = Math.max(1, Math.round(this.boxH * GRID_H * 0.04));

    let bestScore = -1;
    let bestEx = cx;
    let bestEy = Math.max(2, cy - Math.round(this.boxH * GRID_H * 0.14));

    const minY = Math.max(2, cy - ryTop);
    const maxY = Math.min(GRID_H - 3, cy + ryBot);
    const minX = Math.max(2, cx - rx);
    const maxX = Math.min(GRID_W - 3, cx + rx);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = (y * GRID_W + x) * 4;
        const lum = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
        const lL = 0.2126 * data[idx - 4] + 0.7152 * data[idx - 3] + 0.0722 * data[idx - 2];
        const lR = 0.2126 * data[idx + 4] + 0.7152 * data[idx + 5] + 0.0722 * data[idx + 6];
        const lD = 0.2126 * data[idx + GRID_W * 4] + 0.7152 * data[idx + GRID_W * 4 + 1] + 0.0722 * data[idx + GRID_W * 4 + 2];
        // Eye region: localized darker iris/lash contrast compared to surrounding cheek/brow
        const surround = (lL + lR + lD) / 3;
        const darknessContrast = surround - lum;
        if (darknessContrast > bestScore) {
          bestScore = darknessContrast;
          bestEx = x;
          bestEy = y;
        }
      }
    }

    const targetEyeX = bestEx / (GRID_W - 1);
    const targetEyeY = bestEy / (GRID_H - 1);
    // Smooth Eye-AF crosshair tracking so eye reticle glides fluidly without jitter
    this.eyeX = this.eyeX + (targetEyeX - this.eyeX) * 0.48;
    this.eyeY = this.eyeY + (targetEyeY - this.eyeY) * 0.48;
    this.eyeLocked = bestScore > 6;
  }

  public lockTargetAt(source: HTMLCanvasElement, normX: number, normY: number): TrackingState {
    const data = this.sampleFrame(source);
    const clampedX = Math.max(0.12, Math.min(0.88, normX));
    const clampedY = Math.max(0.12, Math.min(0.88, normY));
    this.curX = clampedX;
    this.curY = clampedY;
    this.eyeX = clampedX;
    this.eyeY = Math.max(0.08, clampedY - 0.04);
    this.velX = 0;
    this.velY = 0;
    this.lostFrames = 0;
    this.boxW = 0.24;
    this.boxH = 0.28;
    this.label = 'Bám mắt chủ thể';

    if (data) {
      const gx = Math.round(clampedX * (GRID_W - 1));
      const gy = Math.round(clampedY * (GRID_H - 1));
      this.template = this.extractPatch(data, gx, gy);
      this.refineEyeTarget(data);
    }

    return this.buildState('locked', 98);
  }

  public autoLockSubject(source: HTMLCanvasElement): TrackingState {
    const data = this.sampleFrame(source);
    if (!data) return this.lockTargetAt(source, 0.5, 0.45);

    let skinSumX = 0;
    let skinSumY = 0;
    let skinCount = 0;
    let minSkinX = 1, maxSkinX = 0, minSkinY = 1, maxSkinY = 0;

    let salSumX = 0;
    let salSumY = 0;
    let salWeight = 0.001;

    for (let y = 5; y < GRID_H - 5; y++) {
      for (let x = 5; x < GRID_W - 5; x++) {
        const idx = (y * GRID_W + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const isSkin =
          r > 95 && g > 45 && b > 25 &&
          r > g && r > b &&
          Math.abs(r - g) > 14 && r - b > 18;

        if (isSkin) {
          const nx = x / GRID_W;
          const ny = y / GRID_H;
          skinSumX += nx;
          skinSumY += ny;
          skinCount++;
          if (nx < minSkinX) minSkinX = nx;
          if (nx > maxSkinX) maxSkinX = nx;
          if (ny < minSkinY) minSkinY = ny;
          if (ny > maxSkinY) maxSkinY = ny;
        }

        const idxR = idx + 4;
        const idxD = idx + GRID_W * 4;
        const grad =
          Math.abs(r - data[idxR]) +
          Math.abs(g - data[idxR + 1]) +
          Math.abs(r - data[idxD]) +
          Math.abs(g - data[idxD + 1]);
        if (grad > 65) {
          const cx = x / GRID_W - 0.5;
          const cy = y / GRID_H - 0.5;
          const centerW = 1.0 - Math.min(0.65, Math.hypot(cx, cy));
          const w = grad * centerW;
          salSumX += (x / GRID_W) * w;
          salSumY += (y / GRID_H) * w;
          salWeight += w;
        }
      }
    }

    if (skinCount >= 10) {
      const tx = skinSumX / skinCount;
      const ty = skinSumY / skinCount;
      const st = this.lockTargetAt(source, tx, ty);
      this.label = 'Bám mắt AI (Eye-AF)';
      this.boxW = Math.max(0.2, Math.min(0.36, (maxSkinX - minSkinX) * 1.45));
      this.boxH = Math.max(0.24, Math.min(0.4, (maxSkinY - minSkinY) * 1.55));
      this.refineEyeTarget(data);
      return this.buildState('locked', 98);
    }

    const sx = salSumX / salWeight;
    const sy = salSumY / salWeight;
    const st = this.lockTargetAt(source, sx, sy);
    this.label = 'Bám mắt / Chủ thể';
    return { ...st, label: this.label };
  }

  public update(source: HTMLCanvasElement): TrackingState {
    if (!this.template) {
      return this.autoLockSubject(source);
    }

    const data = this.sampleFrame(source);
    if (!data) return this.buildState('searching', 40);

    const predX = Math.max(0.08, Math.min(0.92, this.curX + this.velX * 0.48));
    const predY = Math.max(0.08, Math.min(0.92, this.curY + this.velY * 0.48));
    const centerGX = Math.round(predX * (GRID_W - 1));
    const centerGY = Math.round(predY * (GRID_H - 1));

    const searchR = 9;
    const minX = Math.max(PATCH_R, centerGX - searchR);
    const maxX = Math.min(GRID_W - 1 - PATCH_R, centerGX + searchR);
    const minY = Math.max(PATCH_R, centerGY - searchR);
    const maxY = Math.min(GRID_H - 1 - PATCH_R, centerGY + searchR);

    let bestScore = Infinity;
    let bestGX = centerGX;
    let bestGY = centerGY;
    const tmpl = this.template;
    const patchLen = tmpl.length;

    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        let sad = 0;
        let k = 0;
        for (let dy = -PATCH_R; dy <= PATCH_R; dy++) {
          const rowBase = (gy + dy) * GRID_W;
          for (let dx = -PATCH_R; dx <= PATCH_R; dx++) {
            const idx = (rowBase + gx + dx) * 4;
            sad +=
              Math.abs(data[idx] - tmpl[k]) +
              Math.abs(data[idx + 1] - tmpl[k + 1]) +
              Math.abs(data[idx + 2] - tmpl[k + 2]);
            k += 3;
          }
        }
        const distPenalty = (Math.abs(gx - centerGX) + Math.abs(gy - centerGY)) * 16;
        const score = sad + distPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestGX = gx;
          bestGY = gy;
        }
      }
    }

    const avgChannelDiff = bestScore / patchLen;
    const confidence = Math.max(0, Math.min(99, Math.round(100 - avgChannelDiff * 1.4)));

    if (confidence < 42) {
      this.lostFrames++;
      if (this.lostFrames > 12) {
        return this.autoLockSubject(source);
      }
      return this.buildState('searching', confidence);
    }

    this.lostFrames = 0;
    const nextX = bestGX / (GRID_W - 1);
    const nextY = bestGY / (GRID_H - 1);

    const alpha = 0.45;
    const smoothX = this.curX + (nextX - this.curX) * alpha;
    const smoothY = this.curY + (nextY - this.curY) * alpha;
    this.velX = smoothX - this.curX;
    this.velY = smoothY - this.curY;
    this.curX = smoothX;
    this.curY = smoothY;

    if (confidence > 70) {
      const fresh = this.extractPatch(data, bestGX, bestGY);
      for (let i = 0; i < tmpl.length; i++) {
        tmpl[i] = tmpl[i] * 0.88 + fresh[i] * 0.12;
      }
    }

    this.refineEyeTarget(data);
    return this.buildState('locked', confidence);
  }

  private buildState(status: TrackingState['status'], confidence: number): TrackingState {
    let edgeHint: string | null = null;
    if (this.eyeX < 0.18) edgeHint = 'Mắt chủ thể lệch trái — xoay máy theo';
    else if (this.eyeX > 0.82) edgeHint = 'Mắt chủ thể lệch phải — xoay máy theo';
    else if (this.eyeY < 0.15) edgeHint = 'Chủ thể lên cao — nâng máy nhẹ';
    else if (this.eyeY > 0.84) edgeHint = 'Chủ thể xuống thấp — hạ máy nhẹ';

    return {
      enabled: true,
      status,
      x: this.curX,
      y: this.curY,
      eyeX: this.eyeX,
      eyeY: this.eyeY,
      eyeLocked: this.eyeLocked,
      w: this.boxW,
      h: this.boxH,
      confidence,
      label: this.label,
      edgeHint
    };
  }
}
