const MUTE_KEY = 'sipaling_v1_sfx_muted';

let audioCtx: AudioContext | null = null;
let sfxBus: { ctx: AudioContext; input: GainNode } | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockBound = false;

function getSfxOutputNode(ctx: AudioContext): AudioNode {
  if (sfxBus && sfxBus.ctx === ctx) {
    return sfxBus.input;
  }

  const input = ctx.createGain();
  input.gain.setValueAtTime(2.6, ctx.currentTime);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-10, ctx.currentTime);
  compressor.knee.setValueAtTime(12, ctx.currentTime);
  compressor.ratio.setValueAtTime(6, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.12, ctx.currentTime);

  input.connect(compressor);
  compressor.connect(ctx.destination);
  sfxBus = { ctx, input };
  return input;
}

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

function getSharedContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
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

function getAudioContext(): AudioContext | null {
  if (isSfxMuted()) return null;
  return getSharedContext();
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.35);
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

function playToneOnContext(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  options: {
    type?: OscillatorType;
    gain?: number;
    delaySec?: number;
    slideToFreq?: number;
    destination?: AudioNode;
  } = {}
): void {
  const startTime = ctx.currentTime + (options.delaySec ?? 0);
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = options.type ?? 'square';
  osc.frequency.setValueAtTime(freq, startTime);
  if (options.slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.slideToFreq),
      startTime + durationSec
    );
  }

  const peak = options.gain ?? 0.08;
  gainNode.gain.setValueAtTime(0.001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peak, startTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  osc.connect(gainNode);
  gainNode.connect(options.destination ?? ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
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
  playToneOnContext(ctx, freq, durationSec, {
    ...options,
    destination: getSfxOutputNode(ctx),
  });
}

function playNoiseOnContext(
  ctx: AudioContext,
  durationSec: number,
  options: {
    delaySec?: number;
    gain?: number;
    filterFreq?: number;
    filterType?: BiquadFilterType;
    destination?: AudioNode;
  } = {}
): void {
  const startTime = ctx.currentTime + (options.delaySec ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(options.filterFreq ?? 1800, startTime);

  const gainNode = ctx.createGain();
  const peak = options.gain ?? 0.06;
  gainNode.gain.setValueAtTime(0.001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peak, startTime + 0.005);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(options.destination ?? ctx.destination);
  src.start(startTime);
  src.stop(startTime + durationSec + 0.02);
}

function playNoiseBurst(
  durationSec: number,
  options: {
    delaySec?: number;
    gain?: number;
    filterFreq?: number;
    filterType?: BiquadFilterType;
  } = {}
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playNoiseOnContext(ctx, durationSec, {
    ...options,
    destination: getSfxOutputNode(ctx),
  });
}

// ==========================================
// SI PALING & SHARED UI SFX
// ==========================================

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
    playTone(freq, idx === notes.length - 1 ? 0.22 : 0.08, {
      type: 'square',
      gain: 0.07,
      delaySec: idx * 0.065,
    });
  });
  playTone(196.0, 0.26, { type: 'triangle', gain: 0.08, delaySec: 0.19, slideToFreq: 261.63 });
}

export function playVotePop(votedCount: number, totalPlayers: number): void {
  const ratio = totalPlayers > 0 ? Math.min(1, votedCount / totalPlayers) : 0;
  const freq = 520 + ratio * 440;
  playTone(freq, 0.055, { type: 'sine', gain: 0.045, slideToFreq: freq * 1.25 });
  if (totalPlayers > 0 && votedCount >= totalPlayers) {
    playTone(1174.66, 0.14, { type: 'triangle', gain: 0.065, delaySec: 0.05 });
  }
}

export function playTick(urgent = false): void {
  playTone(urgent ? 940 : 540, 0.06, { type: 'square', gain: urgent ? 0.075 : 0.04 });
  if (urgent) {
    playTone(110, 0.1, { type: 'triangle', gain: 0.095, delaySec: 0, slideToFreq: 62 });
  }
}

export function playVoteConfirm(): void {
  playTone(523.25, 0.075, { type: 'square', gain: 0.065, delaySec: 0 });
  playTone(783.99, 0.09, { type: 'square', gain: 0.075, delaySec: 0.065 });
  playTone(1174.66, 0.14, { type: 'triangle', gain: 0.065, delaySec: 0.13 });
}

export function playVotingClosed(): void {
  playNoiseBurst(0.14, { delaySec: 0, gain: 0.075, filterFreq: 900, filterType: 'lowpass' });
  playTone(330, 0.12, { type: 'sawtooth', gain: 0.085, delaySec: 0 });
  playTone(185, 0.3, { type: 'sawtooth', gain: 0.095, delaySec: 0.11, slideToFreq: 95 });
}

export function playDrumroll(): void {
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const delay = i * 0.105 - i * i * 0.0035;
    playNoiseBurst(0.048, {
      delaySec: Math.max(0, delay),
      gain: 0.042 + i * 0.0045,
      filterFreq: 1450 + i * 170,
    });
    playTone(135 + i * 16, 0.055, {
      type: 'triangle',
      gain: 0.05,
      delaySec: Math.max(0, delay),
    });
  }
}

export function playRevealFanfare(isTie = false): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.38 : 0.1, {
      type: 'square',
      gain: 0.08,
      delaySec: idx * 0.085,
    });
  });
  playTone(261.63, 0.4, { type: 'triangle', gain: 0.09, delaySec: 0.24 });
  playNoiseBurst(0.2, { delaySec: 0.25, gain: 0.065, filterFreq: 4200, filterType: 'highpass' });
  if (isTie) {
    playTone(1318.51, 0.16, { type: 'triangle', gain: 0.07, delaySec: 0.38 });
    playTone(1567.98, 0.24, { type: 'triangle', gain: 0.075, delaySec: 0.48 });
  }
}

export function playAwardsFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.48 : 0.11, {
      type: 'square',
      gain: 0.082,
      delaySec: idx * 0.095,
    });
  });
  playTone(261.63, 0.48, { type: 'triangle', gain: 0.095, delaySec: 0.56 });
  playNoiseBurst(0.24, { delaySec: 0.56, gain: 0.07, filterFreq: 4500, filterType: 'highpass' });
}

// ==========================================
// GAME ANJING ENRICHED STAGE-BY-STAGE SFX
// ==========================================

export function playDangerStart(): void {
  playTone(110, 0.35, { type: 'sawtooth', gain: 0.075, delaySec: 0, slideToFreq: 73.42 });
  playTone(440, 0.09, { type: 'sine', gain: 0.06, delaySec: 0.12 });
  playTone(440, 0.14, { type: 'sine', gain: 0.055, delaySec: 0.26 });
}

export function playAskerTurn(): void {
  playTone(293.66, 0.09, { type: 'triangle', gain: 0.065, delaySec: 0 });
  playTone(349.23, 0.09, { type: 'triangle', gain: 0.065, delaySec: 0.08 });
  playTone(440.0, 0.14, { type: 'square', gain: 0.055, delaySec: 0.16 });
}

export function playNextAskerPass(): void {
  playTone(493.88, 0.07, { type: 'triangle', gain: 0.06, delaySec: 0 });
  playTone(587.33, 0.08, { type: 'triangle', gain: 0.065, delaySec: 0.07 });
  playTone(739.99, 0.16, { type: 'square', gain: 0.06, delaySec: 0.15 });
}

export function playSecretSent(): void {
  playNoiseBurst(0.12, { delaySec: 0, gain: 0.045, filterFreq: 2600 });
  playTone(392.0, 0.1, { type: 'sine', gain: 0.07, delaySec: 0.03, slideToFreq: 523.25 });
  playTone(587.33, 0.18, { type: 'triangle', gain: 0.065, delaySec: 0.13, slideToFreq: 493.88 });
}

export function playSecretReceived(): void {
  playTone(587.33, 0.08, { type: 'sine', gain: 0.075, delaySec: 0 });
  playTone(880.0, 0.12, { type: 'sine', gain: 0.075, delaySec: 0.09 });
  playTone(98, 0.14, { type: 'triangle', gain: 0.085, delaySec: 0.04, slideToFreq: 68 });
}

export function playDangerAlarm(): void {
  playNoiseBurst(0.16, { delaySec: 0, gain: 0.08, filterFreq: 1100, filterType: 'lowpass' });
  playTone(105, 0.28, { type: 'triangle', gain: 0.1, delaySec: 0, slideToFreq: 58 });
  playTone(235, 0.11, { type: 'sawtooth', gain: 0.08, delaySec: 0.02, slideToFreq: 330 });
  playTone(235, 0.14, { type: 'sawtooth', gain: 0.085, delaySec: 0.16, slideToFreq: 360 });
}

export function playChallengerStepUp(): void {
  playTone(293.66, 0.09, { type: 'sawtooth', gain: 0.075, delaySec: 0 });
  playTone(369.99, 0.09, { type: 'sawtooth', gain: 0.075, delaySec: 0.08 });
  playTone(440.0, 0.18, { type: 'sawtooth', gain: 0.085, delaySec: 0.16 });
}

export function playChallengeHorn(): void {
  playChallengerStepUp();
}

export function playDuelStart(): void {
  // Metallic sword ring + battle gong impact
  playNoiseBurst(0.16, { delaySec: 0, gain: 0.08, filterFreq: 3600, filterType: 'highpass' });
  playTone(1250, 0.22, { type: 'sine', gain: 0.06, delaySec: 0.01, slideToFreq: 1620 });
  playTone(98, 0.36, { type: 'triangle', gain: 0.1, delaySec: 0.04, slideToFreq: 55 });
  playTone(293.66, 0.18, { type: 'sawtooth', gain: 0.07, delaySec: 0.14 });
}

export function playFighterLocked(): void {
  playTone(480, 0.055, { type: 'square', gain: 0.06, delaySec: 0, slideToFreq: 720 });
  playNoiseBurst(0.04, { delaySec: 0.01, gain: 0.05, filterFreq: 2400 });
}

export function playSuitLock(): void {
  playTone(260, 0.085, { type: 'triangle', gain: 0.09, delaySec: 0, slideToFreq: 130 });
  playNoiseBurst(0.055, { delaySec: 0.02, gain: 0.065, filterFreq: 2400 });
}

export function playSuitWin(): void {
  playRevealFanfare();
}

export function playSuitDraw(): void {
  playNoiseBurst(0.1, { delaySec: 0, gain: 0.065, filterFreq: 2200 });
  playTone(370, 0.09, { type: 'sawtooth', gain: 0.08, delaySec: 0 });
  playTone(370, 0.14, { type: 'sawtooth', gain: 0.08, delaySec: 0.12 });
  playTone(415, 0.16, { type: 'sawtooth', gain: 0.075, delaySec: 0.25, slideToFreq: 554 });
}

export function playSuitPoint(winner: 'CHALLENGER' | 'ANSWERER', isMatchPoint = false): void {
  if (winner === 'CHALLENGER') {
    playNoiseBurst(0.08, { delaySec: 0, filterFreq: 1800, gain: 0.06 });
    playTone(115, 0.16, { type: 'triangle', gain: 0.095, delaySec: 0, slideToFreq: 65 });
    playTone(329.63, 0.075, { type: 'sawtooth', gain: 0.075, delaySec: 0.02 });
    playTone(440.0, 0.085, { type: 'sawtooth', gain: 0.08, delaySec: 0.09 });
    playTone(587.33, 0.14, { type: 'sawtooth', gain: 0.085, delaySec: 0.16 });
    if (isMatchPoint) {
      playTone(880.0, 0.18, { type: 'square', gain: 0.07, delaySec: 0.22 });
    }
    return;
  }

  playTone(440.0, 0.075, { type: 'triangle', gain: 0.075, delaySec: 0 });
  playTone(659.25, 0.09, { type: 'triangle', gain: 0.08, delaySec: 0.07 });
  playTone(880.0, 0.16, { type: 'sine', gain: 0.08, delaySec: 0.14 });
  if (isMatchPoint) {
    playTone(1174.66, 0.18, { type: 'triangle', gain: 0.075, delaySec: 0.22 });
  }
}

export function playSecretKept(): void {
  playTone(392.0, 0.09, { type: 'triangle', gain: 0.08, delaySec: 0 });
  playTone(493.88, 0.1, { type: 'triangle', gain: 0.08, delaySec: 0.08 });
  playTone(659.25, 0.24, { type: 'sine', gain: 0.085, delaySec: 0.17 });
  playTone(987.77, 0.22, { type: 'triangle', gain: 0.06, delaySec: 0.27 });
}

export function playQuestionExposed(): void {
  playNoiseBurst(0.22, { delaySec: 0, gain: 0.095, filterFreq: 1600 });
  playTone(90, 0.35, { type: 'triangle', gain: 0.1, delaySec: 0, slideToFreq: 48 });
  const notes = [293.66, 349.23, 440.0, 587.33];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.42 : 0.1, {
      type: 'sawtooth',
      gain: 0.08,
      delaySec: 0.06 + idx * 0.085,
    });
  });
}

// ==========================================
// PROCEDURAL DYNAMIC SUIT BATTLE BGM
// ==========================================

let suitBgmTimer: ReturnType<typeof setInterval> | null = null;
let suitBgmVolume = 0.3;
let suitBgmIntensity = 1;
let suitStep = 0;

// D minor Phrygian boss-battle pattern (16 steps)
const BASS_PATTERN = [73.42, 73.42, 0, 87.31, 98.0, 0, 103.83, 98.0, 73.42, 73.42, 0, 87.31, 110.0, 98.0, 87.31, 65.41];
const LEAD_PATTERN = [587.33, 0, 698.46, 0, 622.25, 587.33, 0, 523.25, 587.33, 0, 783.99, 0, 698.46, 622.25, 587.33, 0];

function scheduleSuitStep(): void {
  const ctx = getSharedContext();
  if (!ctx) return;

  const idx = suitStep % 16;
  suitStep += 1;
  const vol = Math.max(0.04, Math.min(0.45, suitBgmVolume)) * 0.85;

  // Kick on beat 0, 4, 8, 12 (and extra syncopated kick on 10 when intensity >= 2)
  if (idx % 4 === 0 || (suitBgmIntensity >= 2 && idx === 10)) {
    playToneOnContext(ctx, 130, 0.11, {
      type: 'triangle',
      gain: 0.22 * vol,
      slideToFreq: 46,
    });
  }

  // Crisp hi-hat tick every off-beat (or every 16th when intensity >= 2)
  if (idx % 2 === 1 || suitBgmIntensity >= 2) {
    playNoiseOnContext(ctx, 0.032, {
      gain: (idx % 2 === 1 ? 0.08 : 0.045) * vol,
      filterFreq: 5200,
      filterType: 'highpass',
    });
  }

  // Snare hit on 4 and 12
  if (idx === 4 || idx === 12) {
    playNoiseOnContext(ctx, 0.09, {
      gain: 0.14 * vol,
      filterFreq: 1900,
      filterType: 'bandpass',
    });
  }

  // Driving bassline
  const bassFreq = BASS_PATTERN[idx];
  if (bassFreq > 0) {
    playToneOnContext(ctx, bassFreq, 0.11, {
      type: 'sawtooth',
      gain: 0.13 * vol,
    });
  }

  // Tense synth lead (shifts up an octave on overdrive intensity >= 2!)
  const leadFreq = LEAD_PATTERN[idx];
  if (leadFreq > 0) {
    const octaveBoost = suitBgmIntensity >= 2 ? 1.5 : 1;
    playToneOnContext(ctx, leadFreq * octaveBoost, 0.085, {
      type: 'square',
      gain: 0.07 * vol,
    });
  }
}

export function startSuitBgm(volume = 0.3, intensity = 1): void {
  suitBgmVolume = volume;
  const clampedIntensity = Math.max(1, Math.min(3, intensity));
  const bpm = clampedIntensity === 1 ? 138 : clampedIntensity === 2 ? 156 : 172;
  const stepMs = Math.round((60000 / bpm) / 4);

  if (suitBgmTimer && suitBgmIntensity === clampedIntensity) {
    return;
  }

  stopSuitBgm();
  suitBgmIntensity = clampedIntensity;
  suitStep = 0;

  scheduleSuitStep();
  suitBgmTimer = setInterval(scheduleSuitStep, stepMs);
}

export function updateSuitBgm(volume: number, intensity: number): void {
  suitBgmVolume = volume;
  if (suitBgmTimer && Math.max(1, Math.min(3, intensity)) !== suitBgmIntensity) {
    startSuitBgm(volume, intensity);
  }
}

export function stopSuitBgm(): void {
  if (suitBgmTimer) {
    clearInterval(suitBgmTimer);
    suitBgmTimer = null;
  }
}
