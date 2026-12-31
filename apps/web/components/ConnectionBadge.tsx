'use client';

interface ConnectionBadgeProps {
  connected: boolean;
  label?: string;
}

export function ConnectionBadge({ connected, label }: ConnectionBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
        connected
          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
          : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
        }`}
      />
      {label ?? (connected ? 'Terhubung' : 'Menghubungkan...')}
    </span>
  );
}
