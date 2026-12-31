'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy } from 'lucide-react';

interface QRCodeCardProps {
  roomCode: string;
  size?: number;
}

export function QRCodeCard({ roomCode, size = 220 }: QRCodeCardProps) {
  const [joinUrl, setJoinUrl] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !roomCode) return;
    const url = `${window.location.origin}/join?code=${encodeURIComponent(roomCode.toUpperCase())}`;
    setJoinUrl(url);
    QRCode.toDataURL(url, {
      width: size,
      margin: 2,
      color: {
        dark: '#17152B',
        light: '#FFFFFF',
      },
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [roomCode, size]);

  const handleCopy = async () => {
    if (!joinUrl || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="pixel-card flex flex-col items-center gap-3 rounded-2xl p-4 text-center">
      <div className="text-xs font-semibold uppercase tracking-widest text-arcade-blue">
        Scan Untuk Join
      </div>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code Room ${roomCode}`}
          width={size}
          height={size}
          className="rounded-xl border-4 border-arcade-yellow bg-white p-1"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-xl border-2 border-arcade-purple/40 bg-arcade-bg text-xs text-arcade-purple"
        >
          Memuat QR...
        </div>
      )}
      <div className="font-arcade text-xl tracking-widest text-arcade-yellow">{roomCode}</div>
      {joinUrl && (
        <button
          type="button"
          onClick={handleCopy}
          className="pixel-btn inline-flex items-center gap-2 rounded-lg border border-arcade-purple/50 bg-arcade-bg px-3 py-1.5 text-xs font-medium text-white hover:border-arcade-blue"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Link Tersalin!' : 'Salin Link Join'}
        </button>
      )}
    </div>
  );
}
