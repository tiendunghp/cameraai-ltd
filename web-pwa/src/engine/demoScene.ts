/**
 * Live procedural photorealistic street/landscape scene used gracefully
 * when a device has no physical webcam or camera permission is denied,
 * allowing full real-time testing of Fujifilm/Canon/Sony/Nikon color shaders.
 */
export function drawLiveDemoScene(
  canvas: HTMLCanvasElement,
  timeSec: number,
  zoom = 1.0
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.save();
  // Apply optical zoom around center
  const effZoom = Math.max(0.75, Math.min(3.0, zoom));
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(effZoom, effZoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // Sky gradient (blue zenith -> warm golden horizon)
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#17488a');
  sky.addColorStop(0.42, '#4389c7');
  sky.addColorStop(0.74, '#e9b88a');
  sky.addColorStop(1, '#f49956');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.64);

  // Sun glow
  const sunX = w * 0.66 + Math.sin(timeSec * 0.15) * w * 0.015;
  const sunY = h * 0.41;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, w * 0.34);
  sunGrad.addColorStop(0, 'rgba(255, 250, 230, 0.98)');
  sunGrad.addColorStop(0.18, 'rgba(255, 214, 145, 0.72)');
  sunGrad.addColorStop(0.55, 'rgba(255, 165, 95, 0.22)');
  sunGrad.addColorStop(1, 'rgba(255, 165, 95, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h * 0.75);

  // Soft drifting clouds
  for (let i = 0; i < 5; i++) {
    const cx = ((w * (0.15 + i * 0.24) + timeSec * (6 + i * 2)) % (w * 1.4)) - w * 0.2;
    const cy = h * (0.18 + (i % 3) * 0.08);
    const rw = w * (0.18 + (i % 2) * 0.09);
    const rh = h * 0.032;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    cg.addColorStop(0, 'rgba(255, 244, 230, 0.68)');
    cg.addColorStop(0.6, 'rgba(240, 210, 190, 0.26)');
    cg.addColorStop(1, 'rgba(240, 210, 190, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant mountain range (cool atmospheric depth)
  ctx.fillStyle = '#334d6e';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w * 0.14, h * 0.45);
  ctx.lineTo(w * 0.34, h * 0.54);
  ctx.lineTo(w * 0.54, h * 0.42);
  ctx.lineTo(w * 0.78, h * 0.51);
  ctx.lineTo(w, h * 0.44);
  ctx.lineTo(w, h * 0.64);
  ctx.closePath();
  ctx.fill();

  // Midground forested hills (rich greens to showcase Fujifilm Velvia / Classic Chrome / Canon)
  const hillGrad = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.68);
  hillGrad.addColorStop(0, '#275743');
  hillGrad.addColorStop(1, '#19382b');
  ctx.fillStyle = hillGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.65);
  ctx.quadraticCurveTo(w * 0.22, h * 0.5, w * 0.46, h * 0.6);
  ctx.quadraticCurveTo(w * 0.72, h * 0.52, w, h * 0.62);
  ctx.lineTo(w, h * 0.7);
  ctx.lineTo(0, h * 0.7);
  ctx.closePath();
  ctx.fill();

  // Water / River reflection
  const water = ctx.createLinearGradient(0, h * 0.62, 0, h);
  water.addColorStop(0, '#2b557a');
  water.addColorStop(0.45, '#1b3a54');
  water.addColorStop(1, '#0d1b29');
  ctx.fillStyle = water;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Shimmering sun reflection ripples on water
  for (let i = 0; i < 24; i++) {
    const ry = h * 0.635 + i * (h * 0.015);
    const wave = Math.sin(timeSec * 2.2 + i * 0.7) * 14;
    const rw = w * (0.04 + (i / 24) * 0.22);
    ctx.fillStyle = `rgba(255, 206, 140, ${0.42 - i * 0.014})`;
    ctx.fillRect(sunX - rw * 0.5 + wave, ry, rw, 2.2);
  }

  // Foreground portrait/street subject (warm skin tones + crimson jacket + crisp silhouette edges for Focus Peaking)
  const px = w * 0.38;
  const py = h * 0.69;
  // Coat / torso (rich crimson red to test Canon/Sony/Nikon reds)
  const coatGrad = ctx.createLinearGradient(px - 60, py, px + 60, py + 170);
  coatGrad.addColorStop(0, '#c23b3b');
  coatGrad.addColorStop(1, '#6f1d24');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.ellipse(px, py + 95, w * 0.145, h * 0.15, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(px + w * 0.15, h);
  ctx.lineTo(px - w * 0.15, h);
  ctx.closePath();
  ctx.fill();

  // Warm neck & face (natural skin tones for Canon Portrait / Kodak Portra 400)
  const headR = w * 0.072;
  const skinGrad = ctx.createRadialGradient(
    px + headR * 0.3,
    py - headR * 0.25,
    headR * 0.15,
    px,
    py,
    headR
  );
  skinGrad.addColorStop(0, '#f7d3ba');
  skinGrad.addColorStop(0.65, '#dfa482');
  skinGrad.addColorStop(1, '#a96c52');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.arc(px, py - headR * 0.35, headR, 0, Math.PI * 2);
  ctx.fill();

  // Hair rim highlight
  ctx.fillStyle = '#1f1a18';
  ctx.beginPath();
  ctx.arc(px - 2, py - headR * 0.55, headR * 1.02, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Subtle golden rim light along right edge of subject
  ctx.strokeStyle = 'rgba(255, 228, 175, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(px, py - headR * 0.35, headR, -Math.PI * 0.35, Math.PI * 0.35);
  ctx.stroke();

  // Foreground railing & foliage details (for sharpness / focus peaking)
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  ctx.lineTo(w, h * 0.81);
  ctx.stroke();

  // Floating subtle bokeh lights (right side)
  const bokehs = [
    { x: 0.78, y: 0.76, r: 16, c: 'rgba(255, 210, 130, 0.34)' },
    { x: 0.85, y: 0.71, r: 10, c: 'rgba(120, 220, 255, 0.28)' },
    { x: 0.72, y: 0.83, r: 20, c: 'rgba(255, 165, 120, 0.24)' }
  ];
  for (const b of bokehs) {
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.arc(w * b.x, h * b.y + Math.sin(timeSec + b.r) * 3, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
