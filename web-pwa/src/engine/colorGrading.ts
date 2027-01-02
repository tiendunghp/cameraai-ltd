import { ColorGradeParams, EditAdjustments } from '../types';

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_intensity;

uniform float u_exposure;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_vibrance;
uniform float u_temperature;
uniform float u_tint;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_fade;
uniform float u_vignette;
uniform float u_grain;
uniform float u_sharpness;
uniform float u_monochrome;
uniform vec3 u_shadowTint;
uniform vec3 u_highlightTint;
uniform vec3 u_channelGain;

uniform float u_focusPeaking;
uniform float u_relightEnabled;
uniform vec2 u_relightPos;
uniform float u_relightIntensity;
uniform float u_relightWarmth;
uniform float u_mirrorX;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = v_uv;
  if (u_mirrorX > 0.5) {
    uv.x = 1.0 - uv.x;
  }

  vec3 base = texture(u_tex, uv).rgb;
  vec3 col = base;

  // Unsharp mask / Natural Look softness
  if (abs(u_sharpness) > 0.01) {
    vec2 px = 1.0 / max(u_resolution, vec2(1.0));
    vec3 blur = (
      texture(u_tex, uv + vec2(px.x, 0.0)).rgb +
      texture(u_tex, uv - vec2(px.x, 0.0)).rgb +
      texture(u_tex, uv + vec2(0.0, px.y)).rgb +
      texture(u_tex, uv - vec2(0.0, px.y)).rgb
    ) * 0.25;
    col = clamp(col + (col - blur) * (u_sharpness * 1.4), 0.0, 1.0);
  }

  // Exposure
  col *= pow(2.0, u_exposure);

  // Channel gain (camera brand color science)
  col *= u_channelGain;

  // Temperature & Tint
  col.r += u_temperature * 0.14;
  col.b -= u_temperature * 0.14;
  col.g -= u_tint * 0.09;
  col.r += u_tint * 0.04;
  col.b += u_tint * 0.04;

  // Shadows & Highlights recovery
  float lum = luma(col);
  float shadowMask = pow(1.0 - clamp(lum, 0.0, 1.0), 2.0);
  float highlightMask = pow(clamp(lum, 0.0, 1.0), 2.0);
  col += shadowMask * u_shadows * 0.42;
  col += highlightMask * u_highlights * 0.38;

  // Split Toning (Shadow Tint & Highlight Tint)
  col += shadowMask * u_shadowTint;
  col += highlightMask * u_highlightTint;

  // Filmic S-curve contrast
  float cFactor = 1.0 + u_contrast * 0.85;
  col = (col - 0.5) * cFactor + 0.5;

  // Fade / Black lift (analog film look)
  col = col * (1.0 - u_fade) + vec3(u_fade * 0.85);

  // Vibrance & Saturation
  float gLum = luma(col);
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float satMask = 1.0 - (maxC - minC);
  float totalSat = 1.0 + u_saturation + u_vibrance * satMask * 0.7;
  col = mix(vec3(gLum), col, max(totalSat, 0.0));

  // Monochrome film channel mix
  if (u_monochrome > 0.5) {
    float bw = dot(col, vec3(0.32, 0.54, 0.14));
    col = vec3(bw) + shadowMask * u_shadowTint * 0.4 + highlightMask * u_highlightTint * 0.4;
  }

  // Interactive 3D AI Relighting (pseudo-depth normal lighting)
  if (u_relightEnabled > 0.5) {
    vec2 px = 2.0 / max(u_resolution, vec2(1.0));
    float lL = luma(texture(u_tex, uv - vec2(px.x, 0.0)).rgb);
    float lR = luma(texture(u_tex, uv + vec2(px.x, 0.0)).rgb);
    float lU = luma(texture(u_tex, uv - vec2(0.0, px.y)).rgb);
    float lD = luma(texture(u_tex, uv + vec2(0.0, px.y)).rgb);
    vec3 normal = normalize(vec3((lL - lR) * 3.5, (lU - lD) * 3.5, 0.65));

    vec2 lightDelta = u_relightPos - uv;
    float dist = length(lightDelta);
    vec3 lightDir = normalize(vec3(lightDelta.x, lightDelta.y, 0.42));
    float ndl = max(dot(normal, lightDir), 0.0);
    float falloff = exp(-dist * dist * 2.4);
    float spec = pow(ndl, 6.0) * 0.25;

    vec3 lightCol = vec3(
      1.0 + max(u_relightWarmth, 0.0) * 0.35,
      1.0 + u_relightWarmth * 0.08,
      1.0 - max(u_relightWarmth, 0.0) * 0.3 + max(-u_relightWarmth, 0.0) * 0.35
    );
    float str = u_relightIntensity;
    // Gently darken far side for dramatic 3D sculpting
    float shadowSculpt = mix(1.0, 0.72 + 0.28 * falloff, str * 0.7);
    col = col * shadowSculpt + (col * 0.55 + 0.14) * lightCol * (falloff * (0.45 + ndl * 0.85) + spec) * str;
  }

  // Vignette
  if (u_vignette > 0.005) {
    vec2 vigPos = uv - 0.5;
    float vig = 1.0 - dot(vigPos, vigPos) * (u_vignette * 1.65);
    col *= clamp(vig, 0.28, 1.0);
  }

  // Organic film grain
  if (u_grain > 0.005) {
    float n = hash12(uv * u_resolution + vec2(u_time * 13.7, u_time * 7.3)) - 0.5;
    col += n * u_grain * 0.22;
  }

  // Blend with original by intensity
  col = mix(base, clamp(col, 0.0, 1.0), clamp(u_intensity, 0.0, 1.0));

  // Focus Peaking overlay (Sobel edge detection in amber/gold)
  if (u_focusPeaking > 0.5) {
    vec2 px = 1.5 / max(u_resolution, vec2(1.0));
    float tl = luma(texture(u_tex, uv + vec2(-px.x, -px.y)).rgb);
    float tr = luma(texture(u_tex, uv + vec2(px.x, -px.y)).rgb);
    float bl = luma(texture(u_tex, uv + vec2(-px.x, px.y)).rgb);
    float br = luma(texture(u_tex, uv + vec2(px.x, px.y)).rgb);
    float gx = -tl - bl + tr + br;
    float gy = -tl - tr + bl + br;
    float edge = sqrt(gx * gx + gy * gy);
    if (edge > 0.22) {
      col = mix(col, vec3(0.98, 0.72, 0.15), clamp((edge - 0.22) * 3.8, 0.0, 0.92));
    }
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export interface RenderOptions {
  params: ColorGradeParams;
  intensity?: number;
  evOffset?: number;
  wbKelvin?: number;
  focusPeaking?: boolean;
  mirrorX?: boolean;
  relight?: {
    enabled: boolean;
    x: number;
    y: number;
    intensity: number;
    warmth: number;
  };
  extraAdjust?: Partial<EditAdjustments>;
}

export class WebGLColorRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private startTime = performance.now();

  private contextLost = false;
  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.gl = null;
    this.program = null;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    try {
      this.initGL();
    } catch {
      this.gl = null;
      this.program = null;
    }
  }

  private initGL() {
    const gl = this.canvas.getContext('webgl2', {
      preserveDrawingBuffer: true,
      antialias: false,
      alpha: false,
      powerPreference: 'default'
    });
    if (!gl) return;
    this.gl = gl;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      this.gl = null;
      return;
    }

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      this.gl = null;
      return;
    }
    this.program = prog;

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.vao = vao;

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.tex = tex;

    const names = [
      'u_tex', 'u_resolution', 'u_time', 'u_intensity',
      'u_exposure', 'u_contrast', 'u_saturation', 'u_vibrance',
      'u_temperature', 'u_tint', 'u_highlights', 'u_shadows',
      'u_fade', 'u_vignette', 'u_grain', 'u_sharpness', 'u_monochrome',
      'u_shadowTint', 'u_highlightTint', 'u_channelGain',
      'u_focusPeaking', 'u_relightEnabled', 'u_relightPos',
      'u_relightIntensity', 'u_relightWarmth', 'u_mirrorX'
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  public get isWebGLReady() {
    return Boolean(this.gl && this.program);
  }

  public render(
    source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
    options: RenderOptions
  ) {
    const merged = mergeGradeOptions(options);
    const gl = this.gl;

    if (this.contextLost || !gl || !this.program || !this.tex || !this.vao) {
      // Seamless Canvas2D fallback when WebGL2 is unavailable or dropped by iOS
      renderFallback2D(this.canvas, source, merged, options);
      return;
    }

    try {
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } catch {
      this.contextLost = true;
      renderFallback2D(this.canvas, source, merged, options);
      return;
    }

    const u = this.uniforms;
    gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_resolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.u_time, (performance.now() - this.startTime) * 0.001);
    gl.uniform1f(u.u_intensity, options.intensity ?? 1.0);

    gl.uniform1f(u.u_exposure, merged.exposure);
    gl.uniform1f(u.u_contrast, merged.contrast);
    gl.uniform1f(u.u_saturation, merged.saturation);
    gl.uniform1f(u.u_vibrance, merged.vibrance);
    gl.uniform1f(u.u_temperature, merged.temperature);
    gl.uniform1f(u.u_tint, merged.tint);
    gl.uniform1f(u.u_highlights, merged.highlights);
    gl.uniform1f(u.u_shadows, merged.shadows);
    gl.uniform1f(u.u_fade, merged.fade);
    gl.uniform1f(u.u_vignette, merged.vignette);
    gl.uniform1f(u.u_grain, merged.grain);
    gl.uniform1f(u.u_sharpness, merged.sharpness);
    gl.uniform1f(u.u_monochrome, merged.monochrome ? 1.0 : 0.0);
    gl.uniform3fv(u.u_shadowTint, merged.shadowTint);
    gl.uniform3fv(u.u_highlightTint, merged.highlightTint);
    gl.uniform3fv(u.u_channelGain, merged.channelGain);

    gl.uniform1f(u.u_focusPeaking, options.focusPeaking ? 1.0 : 0.0);
    gl.uniform1f(u.u_mirrorX, options.mirrorX ? 1.0 : 0.0);

    const relight = options.relight;
    gl.uniform1f(u.u_relightEnabled, relight?.enabled ? 1.0 : 0.0);
    gl.uniform2f(u.u_relightPos, relight?.x ?? 0.5, relight?.y ?? 0.35);
    gl.uniform1f(u.u_relightIntensity, (relight?.intensity ?? 60) / 100);
    gl.uniform1f(u.u_relightWarmth, (relight?.warmth ?? 15) / 50);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    if (this.gl) {
      try {
        if (this.tex) this.gl.deleteTexture(this.tex);
        if (this.program) this.gl.deleteProgram(this.program);
        if (this.vao) this.gl.deleteVertexArray(this.vao);
      } catch {
        // Ignore cleanup errors on lost context
      }
      this.gl = null;
      this.program = null;
    }
  }
}

export function mergeGradeOptions(options: RenderOptions): ColorGradeParams {
  const base = options.params;
  const wbOffset = options.wbKelvin ? (options.wbKelvin - 5500) / 2800 : 0;
  const evOffset = (options.evOffset ?? 0) * 0.45;
  const adj = options.extraAdjust;

  return {
    exposure: base.exposure + evOffset + ((adj?.exposure ?? 0) / 100) * 0.85,
    contrast: base.contrast + ((adj?.contrast ?? 0) / 100) * 0.55,
    saturation: base.saturation + ((adj?.saturation ?? 0) / 100) * 0.75,
    vibrance: base.vibrance,
    temperature: base.temperature + wbOffset + ((adj?.temperature ?? 0) / 100) * 0.75,
    tint: base.tint,
    highlights: base.highlights + ((adj?.highlights ?? 0) / 100) * 0.5,
    shadows: base.shadows + ((adj?.shadows ?? 0) / 100) * 0.5,
    fade: base.fade,
    vignette: Math.min(0.8, base.vignette + ((adj?.vignette ?? 0) / 100) * 0.45),
    grain: Math.min(0.5, base.grain + ((adj?.grain ?? 0) / 100) * 0.28),
    sharpness: base.sharpness + ((adj?.sharpness ?? 0) / 100) * 0.55,
    monochrome: base.monochrome,
    shadowTint: base.shadowTint,
    highlightTint: base.highlightTint,
    channelGain: base.channelGain
  };
}

function renderFallback2D(
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
  p: ColorGradeParams,
  options: RenderOptions
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.save();
  if (options.mirrorX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  const brightness = 100 + p.exposure * 50;
  const contrast = 100 + p.contrast * 65;
  const saturate = p.monochrome ? 0 : Math.max(0, 100 + p.saturation * 80);
  const sepia = Math.max(0, p.temperature * 30);
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%)`;
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
}

// Single persistent scratch canvas (prevents iOS WebKit canvas memory exhaustion)
let histogramScratchCanvas: HTMLCanvasElement | null = null;
let histogramScratchCtx: CanvasRenderingContext2D | null = null;

export function computeHistogram(
  canvas: HTMLCanvasElement,
  bins = 32
): { r: number[]; g: number[]; b: number[]; luma: number[] } {
  if (!histogramScratchCanvas) {
    histogramScratchCanvas = document.createElement('canvas');
    histogramScratchCanvas.width = 48;
    histogramScratchCanvas.height = 36;
    histogramScratchCtx = histogramScratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  const sample = histogramScratchCanvas;
  const ctx = histogramScratchCtx;
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const luma = new Array<number>(bins).fill(0);
  if (!ctx) return { r, g, b, luma };

  try {
    ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
    const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
    let maxVal = 1;
    for (let i = 0; i < data.length; i += 4) {
      const rv = data[i];
      const gv = data[i + 1];
      const bv = data[i + 2];
      const lv = Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv);
      const rb = Math.min(bins - 1, Math.floor((rv / 256) * bins));
      const gb = Math.min(bins - 1, Math.floor((gv / 256) * bins));
      const bb = Math.min(bins - 1, Math.floor((bv / 256) * bins));
      const lb = Math.min(bins - 1, Math.floor((lv / 256) * bins));
      r[rb]++;
      g[gb]++;
      b[bb]++;
      luma[lb]++;
      if (luma[lb] > maxVal) maxVal = luma[lb];
    }
    for (let i = 0; i < bins; i++) {
      r[i] /= maxVal;
      g[i] /= maxVal;
      b[i] /= maxVal;
      luma[i] /= maxVal;
    }
  } catch {
    // Ignore CORS / unread canvas frames
  }
  return { r, g, b, luma };
}
