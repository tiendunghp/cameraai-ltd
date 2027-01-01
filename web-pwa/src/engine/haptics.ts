let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playClickSound(freq: number, durationMs: number, gainLevel: number) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.35), ctx.currentTime + durationMs / 1000);
    gain.gain.setValueAtTime(gainLevel, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Audio playback optional
  }
}

/**
 * Tiered Haptics: distinct physical & tactile signatures for lens switches,
 * ruler dial ticks, mechanical shutter release, and AI completion.
 */
export const Haptics = {
  dialTick(enabled = true) {
    if (!enabled) return;
    if (navigator.vibrate) navigator.vibrate(4);
    playClickSound(920, 12, 0.025);
  },
  lensSwitch(enabled = true) {
    if (!enabled) return;
    if (navigator.vibrate) navigator.vibrate(10);
    playClickSound(540, 24, 0.045);
  },
  shutterRelease(enabled = true) {
    if (!enabled) return;
    if (navigator.vibrate) navigator.vibrate([18, 22, 12]);
    playClickSound(210, 48, 0.11);
    setTimeout(() => playClickSound(360, 28, 0.06), 36);
  },
  aiSuccess(enabled = true) {
    if (!enabled) return;
    if (navigator.vibrate) navigator.vibrate([8, 30, 16]);
    playClickSound(660, 40, 0.04);
    setTimeout(() => playClickSound(880, 55, 0.04), 50);
  }
};
