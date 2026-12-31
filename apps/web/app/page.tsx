import Link from 'next/link';
import { Flame, Monitor, Play, Sparkles, Swords, Trophy, Users } from 'lucide-react';
import { AmbientBackdrop } from '@/components/AmbientBackdrop';

export default function LandingPage() {
  return (
    <div className="relative min-h-[100dvh]">
      <AmbientBackdrop theme="arcade" scanlines />
      <main className="relative z-10 mx-auto flex min-h-[100dvh] max-w-5xl flex-col items-center justify-center px-3 py-6 sm:px-4 sm:py-10">
        <div className="pixel-card animate-arcade-pop w-full rounded-3xl p-5 text-center sm:p-10">
          <div className="animate-float mb-3 inline-flex items-center gap-2 rounded-full border border-arcade-blue/50 bg-arcade-bg/90 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-arcade-blue sm:mb-4 sm:px-4 sm:py-1.5 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5 text-arcade-yellow" />
            New Year Arcade 2027
          </div>

        <h1 className="font-arcade text-2xl leading-relaxed text-arcade-yellow drop-shadow-[0_4px_0_rgba(12,10,24,0.9)] sm:text-5xl">
          SI PALING ARCADE
        </h1>

        <p className="mx-auto mt-3 max-w-2xl text-sm text-white/85 sm:mt-4 sm:text-lg">
          Dua game pesta multiplayer real-time untuk 24 teman langsung dari HP!
        </p>

        {/* Primary Join CTA right above the fold on smartphones */}
        <div className="mt-5 grid gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4">
          <Link
            href="/join"
            className="pixel-btn flex items-center justify-center gap-3 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow px-6 py-4 text-base font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300 sm:text-lg"
          >
            <Users className="h-5 w-5 sm:h-6 sm:w-6" />
            JOIN GAME (PEMAIN)
          </Link>

          <Link
            href="/host"
            className="pixel-btn flex items-center justify-center gap-3 rounded-2xl border-2 border-arcade-purple bg-arcade-purple/25 px-6 py-3.5 text-base font-bold text-white shadow-neon-purple hover:bg-arcade-purple/40 sm:py-4 sm:text-lg"
          >
            <Play className="h-5 w-5 text-arcade-yellow sm:h-6 sm:w-6" />
            HOST DASHBOARD
          </Link>
        </div>

        <div className="mt-6 grid gap-3 text-left sm:mt-8 sm:grid-cols-2 sm:gap-4">
          <div
            className="animate-slide-up space-y-2.5 rounded-2xl border-2 border-arcade-yellow/40 bg-arcade-bg/85 p-4 sm:space-y-3 sm:p-5"
            style={{ animationDelay: '60ms' }}
          >
            <div className="flex items-center justify-between">
              <span className="font-arcade text-xs text-arcade-yellow sm:text-sm">1. SI PALING</span>
              <Trophy className="h-5 w-5 text-arcade-yellow" />
            </div>
            <p className="text-xs text-white/75 sm:text-sm">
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

          <div
            className="animate-slide-up relative overflow-hidden rounded-2xl border-2 border-red-500/65 bg-gradient-to-b from-[#2A0B12] to-[#140509] shadow-danger-red"
            style={{ animationDelay: '140ms' }}
          >
            <div className="danger-stripe h-1.5 w-full" />
            <div className="space-y-2.5 p-4 sm:space-y-3 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="font-arcade text-xs text-red-400 sm:text-sm">2. GAME ANJING</span>
                <Swords className="h-5 w-5 text-red-500" />
              </div>
              <p className="text-xs text-red-100/80 sm:text-sm">
                Pemain A lempar pertanyaan rahasia ke B. B menjawab ke publik, lalu duel Suit (atau
                tantang pemain lain!) untuk menentukan pertanyaannya disebar atau tetap rahasia.
              </p>
              <Link
                href="/host?game=GAME_ANJING"
                className="pixel-btn inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-400 bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-danger-red hover:bg-red-500"
              >
                <Flame className="h-4 w-4 text-orange-300" />
                HOST GAME ANJING
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-arcade-purple/30 pt-5 text-xs text-white/70 sm:mt-6 sm:gap-4 sm:pt-6 sm:text-sm">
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
    </div>
  );
}
