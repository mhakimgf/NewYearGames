const MUTE_KEY = 'sipaling_v1_sfx_muted';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (isSfxMuted()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(MUTE_KEY) === '1';
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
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

export function playTick(urgent = false): void {
  playTone(urgent ? 880 : 520, 0.06, { type: 'square', gain: urgent ? 0.07 : 0.04 });
}

export function playVoteConfirm(): void {
  playTone(523.25, 0.08, { type: 'square', gain: 0.07, delaySec: 0 });
  playTone(783.99, 0.14, { type: 'square', gain: 0.08, delaySec: 0.07 });
}

export function playVotingClosed(): void {
  playTone(330, 0.12, { type: 'sawtooth', gain: 0.08, delaySec: 0 });
  playTone(220, 0.25, { type: 'sawtooth', gain: 0.09, delaySec: 0.12 });
}

export function playRevealFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.28 : 0.1, {
      type: 'square',
      gain: 0.08,
      delaySec: idx * 0.09,
    });
  });
}

export function playAwardsFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.4 : 0.11, {
      type: 'square',
      gain: 0.08,
      delaySec: idx * 0.1,
    });
  });
}

export function playSuitWin(): void {
  playRevealFanfare();
}

export function playSuitDraw(): void {
  playTone(440, 0.1, { type: 'triangle', gain: 0.08, delaySec: 0 });
  playTone(440, 0.14, { type: 'triangle', gain: 0.08, delaySec: 0.13 });
}
