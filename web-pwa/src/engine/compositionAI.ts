export interface CompositionAnalysis {
  scene: 'normal' | 'night' | 'macro' | 'portrait' | 'bright';
  sceneLabel: string;
  suggestion: string;
  tiltDeg: number;
  isLevel: boolean;
  arrow: 'none' | 'left' | 'right' | 'up' | 'down' | 'step-back';
  goldenTarget: { x: number; y: number };
  avgBrightness: number;
}

// Persistent tiny scratch canvas (avoids iOS Safari canvas allocation leaks)
let compScratchCanvas: HTMLCanvasElement | null = null;
let compScratchCtx: CanvasRenderingContext2D | null = null;

export function analyzeComposition(
  canvas: HTMLCanvasElement,
  tiltDeg: number
): CompositionAnalysis {
  if (!compScratchCanvas) {
    compScratchCanvas = document.createElement('canvas');
    compScratchCanvas.width = 48;
    compScratchCanvas.height = 36;
    compScratchCtx = compScratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  const sample = compScratchCanvas;
  const ctx = compScratchCtx;

  let avgBrightness = 0.5;
  let edgeEnergy = 0.1;
  let weightedX = 0.5;
  let weightedY = 0.5;

  if (ctx) {
    try {
      ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
      const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
      let sumL = 0;
      let sumEdge = 0;
      let sumWX = 0;
      let sumWY = 0;
      let totalW = 0.001;

      for (let y = 1; y < sample.height - 1; y++) {
        for (let x = 1; x < sample.width - 1; x++) {
          const i = (y * sample.width + x) * 4;
          const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          sumL += lum;
          const iR = i + 4;
          const lumR = (0.2126 * data[iR] + 0.7152 * data[iR + 1] + 0.0722 * data[iR + 2]) / 255;
          const iD = i + sample.width * 4;
          const lumD = (0.2126 * data[iD] + 0.7152 * data[iD + 1] + 0.0722 * data[iD + 2]) / 255;
          const e = Math.abs(lum - lumR) + Math.abs(lum - lumD);
          sumEdge += e;
          if (e > 0.14) {
            sumWX += (x / sample.width) * e;
            sumWY += (y / sample.height) * e;
            totalW += e;
          }
        }
      }
      const count = (sample.width - 2) * (sample.height - 2);
      avgBrightness = sumL / count;
      edgeEnergy = sumEdge / count;
      weightedX = sumWX / totalW;
      weightedY = sumWY / totalW;
    } catch {
      // Fallback defaults
    }
  }

  let scene: CompositionAnalysis['scene'] = 'normal';
  let sceneLabel = 'Nhận diện AI';
  if (avgBrightness < 0.24) {
    scene = 'night';
    sceneLabel = 'Thiếu sáng • Chụp đêm AI';
  } else if (edgeEnergy > 0.22) {
    scene = 'macro';
    sceneLabel = 'Cận cảnh • Chi tiết';
  } else if (avgBrightness > 0.78) {
    scene = 'bright';
    sceneLabel = 'Ngược sáng • Cân bằng HDR';
  } else if (weightedY < 0.44 && weightedX > 0.3 && weightedX < 0.7) {
    scene = 'portrait';
    sceneLabel = 'Chân dung';
  }

  const absTilt = Math.abs(tiltDeg);
  const isLevel = absTilt < 1.8;

  // Golden ratio anchor points (0.382 or 0.618)
  const targetX = weightedX < 0.5 ? 0.382 : 0.618;
  const targetY = 0.382;

  let suggestion = 'Bố cục tỷ lệ vàng • Chuẩn';
  let arrow: CompositionAnalysis['arrow'] = 'none';

  if (!isLevel) {
    suggestion =
      tiltDeg > 0
        ? `Nghiêng nhẹ sang trái ${absTilt.toFixed(0)}° để cân chân trời`
        : `Nghiêng nhẹ sang phải ${absTilt.toFixed(0)}° để cân chân trời`;
    arrow = tiltDeg > 0 ? 'left' : 'right';
  } else if (weightedY < 0.22) {
    suggestion = 'Hạ máy xuống một chút để không cắt đầu chủ thể';
    arrow = 'down';
  } else if (weightedX < 0.24) {
    suggestion = 'Quay nhẹ sang trái vào điểm tỷ lệ vàng';
    arrow = 'left';
  } else if (weightedX > 0.76) {
    suggestion = 'Quay nhẹ sang phải vào điểm tỷ lệ vàng';
    arrow = 'right';
  } else if (scene === 'night') {
    suggestion = 'Giữ chắc tay • Gợi ý bật Long Exp AI';
  }

  return {
    scene,
    sceneLabel,
    suggestion,
    tiltDeg,
    isLevel,
    arrow,
    goldenTarget: { x: targetX, y: targetY },
    avgBrightness
  };
}
