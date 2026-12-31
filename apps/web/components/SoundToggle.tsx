'use client';

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSfxMuted, setSfxMuted } from '@/lib/sfx';

export function SoundToggle() {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isSfxMuted());
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={muted ? 'Nyalakan Efek Suara' : 'Matikan Efek Suara'}
      aria-label={muted ? 'Nyalakan Efek Suara' : 'Matikan Efek Suara'}
      className={`pixel-btn inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
        muted
          ? 'border-white/20 bg-arcade-bg/80 text-white/50 hover:text-white'
          : 'border-arcade-yellow/50 bg-arcade-yellow/15 text-arcade-yellow hover:bg-arcade-yellow/25'
      }`}
    >
      {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{muted ? 'SFX Off' : 'SFX On'}</span>
    </button>
  );
}
