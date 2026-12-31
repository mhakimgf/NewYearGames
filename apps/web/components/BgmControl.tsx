'use client';

import { useEffect, useRef, useState } from 'react';
import { Music, VolumeX } from 'lucide-react';

interface BgmControlProps {
  defaultEnabled?: boolean;
  showVolume?: boolean;
  compact?: boolean;
}

export function BgmControl({
  defaultEnabled = false,
  showVolume = false,
  compact = false,
}: BgmControlProps) {
  const storageKey = defaultEnabled ? 'sipaling_v1_bgm_display' : 'sipaling_v1_bgm_mobile';
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [enabled, setEnabled] = useState<boolean>(defaultEnabled);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.32);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(storageKey);
    if (saved === '1') setEnabled(true);
    else if (saved === '0') setEnabled(false);
    else setEnabled(defaultEnabled);
  }, [storageKey, defaultEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio('/audio/bgm.mp3');
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = volume;
    audioRef.current = audio;

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!enabled) {
      audio.pause();
      setPlaying(false);
      return;
    }

    let cancelled = false;
    const tryPlay = () => {
      audio.play().catch(() => {
        if (cancelled) return;
        setPlaying(false);
      });
    };

    tryPlay();

    const unlock = () => {
      if (enabled && audio.paused) {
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
  }, [enabled]);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, next ? '1' : '0');
    }
    const audio = audioRef.current;
    if (audio && next) {
      audio.play().catch(() => undefined);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggle}
        title={enabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        aria-label={enabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        className={`pixel-btn inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
          enabled
            ? playing
              ? 'border-arcade-blue/60 bg-arcade-blue/20 text-arcade-blue'
              : 'border-arcade-yellow/60 bg-arcade-yellow/15 text-arcade-yellow animate-pulse'
            : 'border-white/20 bg-arcade-bg/80 text-white/55 hover:text-white'
        }`}
      >
        {enabled ? <Music className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        {!compact && (
          <span className="hidden sm:inline">
            {enabled ? (playing ? 'BGM On' : 'Tap untuk Musik') : 'BGM Off'}
          </span>
        )}
        {compact && <span>{enabled ? (playing ? 'BGM' : 'Tap') : 'BGM'}</span>}
      </button>

      {showVolume && enabled && (
        <input
          type="range"
          min={0.05}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volume Musik Latar"
          className="hidden h-1.5 w-16 cursor-pointer accent-arcade-blue sm:block"
        />
      )}
    </div>
  );
}
