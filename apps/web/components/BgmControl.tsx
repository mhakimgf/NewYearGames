'use client';

import { useEffect, useRef, useState } from 'react';
import { Music, Swords, VolumeX } from 'lucide-react';

interface BgmControlProps {
  defaultEnabled?: boolean;
  showVolume?: boolean;
  compact?: boolean;
  mode?: 'normal' | 'suit' | 'ducked';
  suitIntensity?: number;
}

export function BgmControl({
  defaultEnabled = false,
  showVolume = false,
  compact = false,
  mode = 'normal',
  suitIntensity = 1,
}: BgmControlProps) {
  const storageKey = defaultEnabled ? 'sipaling_v1_bgm_display' : 'sipaling_v1_bgm_mobile';
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const suitAudioRef = useRef<HTMLAudioElement | null>(null);
  const prevModeRef = useRef<'normal' | 'suit' | 'ducked'>(mode);

  const [enabled, setEnabled] = useState<boolean>(defaultEnabled);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.13);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(storageKey);
    if (saved === '1') setEnabled(true);
    else if (saved === '0') setEnabled(false);
    else setEnabled(defaultEnabled);
  }, [storageKey, defaultEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bgm = new Audio('/audio/bgm.mp3');
    bgm.loop = true;
    bgm.preload = 'none';
    bgm.volume = volume;
    bgmAudioRef.current = bgm;

    const suit = new Audio('/audio/suit-bgm.mp3');
    suit.loop = true;
    suit.preload = 'none';
    suit.volume = Math.min(0.5, volume * 1.4);
    suitAudioRef.current = suit;

    const syncPlaying = () => {
      setPlaying(!bgm.paused || !suit.paused);
    };
    bgm.addEventListener('play', syncPlaying);
    bgm.addEventListener('pause', syncPlaying);
    suit.addEventListener('play', syncPlaying);
    suit.addEventListener('pause', syncPlaying);

    return () => {
      bgm.removeEventListener('play', syncPlaying);
      bgm.removeEventListener('pause', syncPlaying);
      suit.removeEventListener('play', syncPlaying);
      suit.removeEventListener('pause', syncPlaying);
      bgm.pause();
      suit.pause();
      bgmAudioRef.current = null;
      suitAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const bgm = bgmAudioRef.current;
    const suit = suitAudioRef.current;
    if (!bgm || !suit) return;

    if (!enabled) {
      bgm.pause();
      suit.pause();
      setPlaying(false);
      prevModeRef.current = mode;
      return;
    }

    const active = mode === 'suit' ? suit : bgm;
    const inactive = mode === 'suit' ? bgm : suit;
    inactive.pause();

    if (mode === 'suit' && prevModeRef.current !== 'suit') {
      suit.currentTime = 0;
    }
    prevModeRef.current = mode;

    if (mode === 'suit') {
      suit.volume = Math.min(0.5, volume * 1.4);
    } else if (mode === 'ducked') {
      bgm.volume = Math.max(0.02, volume * 0.22);
    } else {
      bgm.volume = volume;
    }

    let cancelled = false;
    const tryPlay = () => {
      active.play().catch(() => {
        if (cancelled) return;
        setPlaying(false);
      });
    };

    tryPlay();

    const unlock = () => {
      if (enabled && active.paused) {
        tryPlay();
      }
    };

    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [enabled, mode, volume, suitIntensity]);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, next ? '1' : '0');
    }
    const bgm = bgmAudioRef.current;
    const suit = suitAudioRef.current;
    if (!next) {
      bgm?.pause();
      suit?.pause();
    } else if (mode === 'suit') {
      bgm?.pause();
      if (suit) {
        suit.volume = Math.min(0.5, volume * 1.4);
        suit.play().catch(() => undefined);
      }
    } else if (bgm) {
      suit?.pause();
      bgm.play().catch(() => undefined);
    }
  };

  const isSuit = enabled && mode === 'suit';

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggle}
        title={enabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        aria-label={enabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        className={`pixel-btn inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
          isSuit
            ? 'border-red-400 bg-red-600/30 text-red-200 shadow-danger-red animate-pulse'
            : enabled
            ? playing
              ? 'border-arcade-blue/60 bg-arcade-blue/20 text-arcade-blue'
              : 'border-arcade-yellow/60 bg-arcade-yellow/15 text-arcade-yellow animate-pulse'
            : 'border-white/20 bg-arcade-bg/80 text-white/55 hover:text-white'
        }`}
      >
        {isSuit ? (
          <Swords className="h-3.5 w-3.5 text-orange-300" />
        ) : enabled ? (
          <Music className="h-3.5 w-3.5" />
        ) : (
          <VolumeX className="h-3.5 w-3.5" />
        )}
        {!compact && (
          <span className="hidden sm:inline">
            {isSuit
              ? suitIntensity >= 2
                ? 'MATCH POINT BGM'
                : 'SUIT BGM'
              : enabled
              ? playing
                ? 'BGM On'
                : 'Tap untuk Musik'
              : 'BGM Off'}
          </span>
        )}
        {compact && <span>{isSuit ? 'SUIT!' : enabled ? (playing ? 'BGM' : 'Tap') : 'BGM'}</span>}
      </button>

      {showVolume && enabled && (
        <input
          type="range"
          min={0.02}
          max={0.5}
          step={0.02}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volume Musik Latar"
          className="hidden h-1.5 w-16 cursor-pointer accent-arcade-blue sm:block"
        />
      )}
    </div>
  );
}
