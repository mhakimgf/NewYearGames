import Link from 'next/link';
import { Monitor, Play, Sparkles, Trophy, Users } from 'lucide-react';

export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-4 py-10">
      <div className="pixel-card w-full rounded-3xl p-6 text-center sm:p-10">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-arcade-blue/50 bg-arcade-bg/90 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-arcade-blue">
          <Sparkles className="h-3.5 w-3.5 text-arcade-yellow" />
          New Year Arcade 2027
        </div>

        <h1 className="font-arcade text-3xl leading-relaxed text-arcade-yellow drop-shadow-[0_4px_0_rgba(12,10,24,0.9)] sm:text-5xl">
          SI PALING
        </h1>

        <p className="mx-auto mt-4 max-w-xl text-base text-white/85 sm:text-lg">
          Game voting paling kocak untuk malam tahun baru! Pilih siapa temanmu yang paling cocok
          untuk setiap kategori dalam waktu 20 detik.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Link
            href="/join"
            className="pixel-btn flex items-center justify-center gap-3 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow px-6 py-4 text-lg font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300"
          >
            <Users className="h-6 w-6" />
            JOIN GAME
          </Link>

          <Link
            href="/host"
            className="pixel-btn flex items-center justify-center gap-3 rounded-2xl border-2 border-arcade-purple bg-arcade-purple/25 px-6 py-4 text-lg font-bold text-white shadow-neon-purple hover:bg-arcade-purple/40"
          >
            <Play className="h-6 w-6 text-arcade-yellow" />
            HOST LOGIN
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 border-t border-arcade-purple/30 pt-6 text-sm text-white/70">
          <Link
            href="/display"
            className="inline-flex items-center gap-2 rounded-xl border border-arcade-blue/40 bg-arcade-bg/80 px-4 py-2 font-semibold text-arcade-blue hover:border-arcade-blue hover:text-white"
          >
            <Monitor className="h-4 w-4" />
            Buka Main Display / Proyektor
          </Link>
          <span className="inline-flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-arcade-yellow" />
            24 Pemain | Anonim | Real-Time
          </span>
        </div>
      </div>
    </main>
  );
}
