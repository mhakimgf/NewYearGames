'use client';

import { useEffect, useRef, useState } from 'react';
import { playTick } from '@/lib/sfx';

interface CountdownTimerProps {
  endsAt: string | null;
  serverNow: number;
  durationSeconds: number;
  size?: 'sm' | 'md' | 'xl';
  enableTickSound?: boolean;
}

export function CountdownTimer({
  endsAt,
  serverNow,
  durationSeconds,
  size = 'md',
  enableTickSound = false,
}: CountdownTimerProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!endsAt) return durationSeconds * 1000;
    return Math.max(0, new Date(endsAt).getTime() - serverNow);
  });
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    if (!endsAt) {
      setRemainingMs(0);
      lastTickSecRef.current = null;
      return;
    }

    const offsetMs = serverNow - Date.now();
    const endsAtMs = new Date(endsAt).getTime();

    const update = () => {
      const estimatedServerNow = Date.now() + offsetMs;
      setRemainingMs(Math.max(0, endsAtMs - estimatedServerNow));
    };

    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [endsAt, serverNow]);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const totalMs = Math.max(1000, durationSeconds * 1000);
  const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const isUrgent = secondsLeft <= 5 && secondsLeft > 0;

  useEffect(() => {
    if (!enableTickSound || secondsLeft <= 0 || secondsLeft > 5) return;
    if (lastTickSecRef.current !== secondsLeft) {
      lastTickSecRef.current = secondsLeft;
      playTick(secondsLeft <= 3);
    }
  }, [enableTickSound, secondsLeft]);

  const textSizeClass =
    size === 'xl'
      ? 'text-5xl sm:text-7xl'
      : size === 'sm'
      ? 'text-2xl'
      : 'text-4xl';

  return (
    <div className="w-full space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-widest text-arcade-purple">
          Sisa Waktu
        </span>
        <span
          className={`font-arcade ${textSizeClass} tabular-nums ${
            secondsLeft === 0
              ? 'text-rose-400'
              : isUrgent
              ? 'text-rose-400 animate-pulse'
              : 'text-arcade-yellow'
          }`}
        >
          {secondsLeft}s
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full border border-arcade-purple/40 bg-arcade-bg">
        <div
          className={`h-full transition-all duration-100 ${
            isUrgent ? 'bg-rose-500' : 'bg-gradient-to-r from-arcade-blue to-arcade-yellow'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
