'use client';

interface AmbientBackdropProps {
  theme?: 'arcade' | 'danger';
  scanlines?: boolean;
  dangerVignette?: boolean;
}

const SPARKS = [
  { left: '8%', top: '75%', size: 4, delay: '0s', dur: '7s' },
  { left: '19%', top: '42%', size: 5, delay: '1.2s', dur: '8.5s' },
  { left: '33%', top: '82%', size: 3, delay: '0.6s', dur: '6.5s' },
  { left: '48%', top: '60%', size: 4, delay: '2.1s', dur: '9s' },
  { left: '64%', top: '78%', size: 5, delay: '0.4s', dur: '7.4s' },
  { left: '77%', top: '48%', size: 4, delay: '1.7s', dur: '8s' },
  { left: '89%', top: '70%', size: 5, delay: '2.8s', dur: '6.8s' },
  { left: '56%', top: '30%', size: 3, delay: '3.2s', dur: '7.6s' },
];

export function AmbientBackdrop({
  theme = 'arcade',
  scanlines = false,
  dangerVignette = false,
}: AmbientBackdropProps) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {SPARKS.map((s, idx) => (
        <span
          key={idx}
          className={`absolute rounded-sm ${
            theme === 'danger'
              ? idx % 2 === 0
                ? 'bg-red-500/55 shadow-[0_0_8px_rgba(239,68,68,0.65)]'
                : 'bg-orange-400/50 shadow-[0_0_8px_rgba(251,146,60,0.6)]'
              : idx % 2 === 0
              ? 'bg-arcade-yellow/45 shadow-[0_0_8px_rgba(255,230,109,0.55)]'
              : 'bg-arcade-blue/45 shadow-[0_0_8px_rgba(56,189,248,0.55)]'
          }`}
          style={{
            left: s.left,
            top: s.top,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animation: `sparkDrift ${s.dur} ease-in-out ${s.delay} infinite`,
          }}
        />
      ))}

      {scanlines && <div className="arcade-scanlines absolute inset-0" />}
      {dangerVignette && <div className="danger-vignette-pulse absolute inset-0" />}
    </div>
  );
}
