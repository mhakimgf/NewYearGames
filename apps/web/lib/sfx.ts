const MUTE_KEY = 'sipaling_v1_sfx_muted';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockBound = false;

function bindFirstGestureUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (isSfxMuted()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    bindFirstGestureUnlock();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(MUTE_KEY) === '1';
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
}

export function triggerHaptic(pattern: number | number[] = 15): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration errors on unsupported browsers
  }
}

function playTone(
  freq: number,
  durationSec: number,
  options: {
    type?: OscillatorType;
    gain?: number;
    delaySec?: number;
    slideToFreq?: number;
  } = {}
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const startTime = ctx.currentTime + (options.delaySec ?? 0);
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = options.type ?? 'square';
  osc.frequency.setValueAtTime(freq, startTime);
  if (options.slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(options.slideToFreq, startTime + durationSec);
  }

  const peak = options.gain ?? 0.08;
  gainNode.gain.setValueAtTime(0.001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peak, startTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

function playNoiseBurst(
  durationSec: number,
  options: { delaySec?: number; gain?: number; filterFreq?: number } = {}
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const startTime = ctx.currentTime + (options.delaySec ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(options.filterFreq ?? 1800, startTime);

  const gainNode = ctx.createGain();
  const peak = options.gain ?? 0.06;
  gainNode.gain.setValueAtTime(0.001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peak, startTime + 0.005);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  src.start(startTime);
  src.stop(startTime + durationSec + 0.02);
}

export function playTap(): void {
  playTone(680, 0.035, { type: 'triangle', gain: 0.045, slideToFreq: 920 });
}

export function playJoinBlip(): void {
  playTone(659.25, 0.06, { type: 'square', gain: 0.05, delaySec: 0 });
  playTone(987.77, 0.1, { type: 'square', gain: 0.055, delaySec: 0.055 });
}

export function playRoundStart(): void {
  const notes = [392.0, 523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.18 : 0.075, {
      type: 'square',
      gain: 0.065,
      delaySec: idx * 0.065,
    });
  });
}

export function playTick(urgent = false): void {
  playTone(urgent ? 940 : 540, 0.06, { type: 'square', gain: urgent ? 0.07 : 0.04 });
  if (urgent) {
    playTone(110, 0.09, { type: 'triangle', gain: 0.09, delaySec: 0, slideToFreq: 65 });
  }
}

export function playVoteConfirm(): void {
  playTone(523.25, 0.075, { type: 'square', gain: 0.065, delaySec: 0 });
  playTone(783.99, 0.09, { type: 'square', gain: 0.075, delaySec: 0.065 });
  playTone(1174.66, 0.14, { type: 'triangle', gain: 0.065, delaySec: 0.13 });
}

export function playVotingClosed(): void {
  playTone(330, 0.12, { type: 'sawtooth', gain: 0.08, delaySec: 0 });
  playTone(185, 0.28, { type: 'sawtooth', gain: 0.09, delaySec: 0.11, slideToFreq: 110 });
}

export function playDrumroll(): void {
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const delay = i * 0.11 - i * i * 0.004;
    playNoiseBurst(0.045, {
      delaySec: Math.max(0, delay),
      gain: 0.04 + i * 0.004,
      filterFreq: 1500 + i * 160,
    });
    playTone(140 + i * 16, 0.05, {
      type: 'triangle',
      gain: 0.045,
      delaySec: Math.max(0, delay),
    });
  }
}

export function playRevealFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.34 : 0.1, {
      type: 'square',
      gain: 0.08,
      delaySec: idx * 0.085,
    });
  });
  playTone(261.63, 0.36, { type: 'triangle', gain: 0.085, delaySec: 0.25 });
}

export function playAwardsFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.45 : 0.11, {
      type: 'square',
      gain: 0.08,
      delaySec: idx * 0.095,
    });
  });
  playTone(261.63, 0.45, { type: 'triangle', gain: 0.09, delaySec: 0.55 });
}

export function playSecretSent(): void {
  playTone(392.0, 0.1, { type: 'sine', gain: 0.07, delaySec: 0, slideToFreq: 523.25 });
  playTone(587.33, 0.16, { type: 'triangle', gain: 0.06, delaySec: 0.1, slideToFreq: 493.88 });
}

export function playDangerAlarm(): void {
  playTone(220, 0.11, { type: 'sawtooth', gain: 0.075, delaySec: 0, slideToFreq: 310 });
  playTone(220, 0.13, { type: 'sawtooth', gain: 0.08, delaySec: 0.14, slideToFreq: 340 });
  playTone(110, 0.22, { type: 'triangle', gain: 0.09, delaySec: 0.02, slideToFreq: 85 });
}

export function playChallengeHorn(): void {
  playTone(293.66, 0.11, { type: 'sawtooth', gain: 0.07, delaySec: 0 });
  playTone(440.0, 0.22, { type: 'sawtooth', gain: 0.08, delaySec: 0.11 });
}

export function playSuitLock(): void {
  playTone(260, 0.08, { type: 'triangle', gain: 0.09, delaySec: 0, slideToFreq: 130 });
  playNoiseBurst(0.05, { delaySec: 0.02, gain: 0.06, filterFreq: 2400 });
}

export function playSuitWin(): void {
  playRevealFanfare();
}

export function playSuitDraw(): void {
  playTone(370, 0.09, { type: 'sawtooth', gain: 0.075, delaySec: 0 });
  playTone(370, 0.15, { type: 'sawtooth', gain: 0.075, delaySec: 0.12 });
}

export function playSecretKept(): void {
  playTone(392.0, 0.09, { type: 'triangle', gain: 0.075, delaySec: 0 });
  playTone(493.88, 0.1, { type: 'triangle', gain: 0.075, delaySec: 0.08 });
  playTone(659.25, 0.22, { type: 'sine', gain: 0.08, delaySec: 0.17 });
}

export function playQuestionExposed(): void {
  playNoiseBurst(0.16, { delaySec: 0, gain: 0.085, filterFreq: 1400 });
  const notes = [293.66, 349.23, 440.0, 587.33];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.36 : 0.1, {
      type: 'sawtooth',
      gain: 0.075,
      delaySec: 0.06 + idx * 0.085,
    });
  });
}
