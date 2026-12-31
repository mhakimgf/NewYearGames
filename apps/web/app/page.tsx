import Link from 'next/link';
import { Flame, Monitor, Play, Sparkles, Swords, Trophy, Users } from 'lucide-react';

export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-4 py-10">
      <div className="pixel-card w-full rounded-3xl p-6 text-center sm:p-10">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-arcade-blue/50 bg-arcade-bg/90 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-arcade-blue">
          <Sparkles className="h-3.5 w-3.5 text-arcade-yellow" />
          New Year Arcade 2027
        </div>

        <h1 className="font-arcade text-2xl leading-relaxed text-arcade-yellow drop-shadow-[0_4px_0_rgba(12,10,24,0.9)] sm:text-5xl">
          SI PALING ARCADE
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base text-white/85 sm:text-lg">
          Dua game pesta multiplayer real-time untuk 24 teman lewat HP! Mulai dari voting rahasia
          hingga duel Suit membongkar pertanyaan.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 text-left">
          <div className="rounded-2xl border-2 border-arcade-yellow/50 bg-arcade-bg/85 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-arcade text-sm text-arcade-yellow">1. SI PALING</span>
              <Trophy className="h-5 w-5 text-arcade-yellow" />
            </div>
            <p className="text-sm text-white/75">
              Voting anonim 20 detik untuk menentukan siapa temanmu yang paling cocok di tiap
              kategori kocak, lengkap dengan SI PALING AWARDS 2027.
            </p>
            <Link
              href="/host?game=SI_PALING"
              className="pixel-btn inline-flex w-full items-center justify-center gap-2 rounded-xl border border-arcade-yellow bg-arcade-yellow/20 px-4 py-2.5 text-xs font-extrabold text-arcade-yellow hover:bg-arcade-yellow hover:text-arcade-bg"
            >
              <Play className="h-4 w-4" />
              HOST SI PALING
            </Link>
          </div>

          <div className="rounded-2xl border-2 border-arcade-blue/50 bg-arcade-bg/85 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-arcade text-sm text-arcade-blue">2. GAME ANJING</span>
              <Swords className="h-5 w-5 text-arcade-blue" />
            </div>
            <p className="text-sm text-white/75">
              Pemain A lempar pertanyaan rahasia ke B. B menjawab ke publik, lalu duel Suit (atau
              tantang pemain lain!) untuk menentukan pertanyaannya disebar atau tetap rahasia.
            </p>
            <Link
              href="/host?game=GAME_ANJING"
              className="pixel-btn inline-flex w-full items-center justify-center gap-2 rounded-xl border border-arcade-blue bg-arcade-blue/20 px-4 py-2.5 text-xs font-extrabold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg"
            >
              <Flame className="h-4 w-4" />
              HOST GAME ANJING
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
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
            HOST DASHBOARD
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
            24 Pemain | Real-Time | Same Room
          </span>
        </div>
      </div>
    </main>
  );
}
