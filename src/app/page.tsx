"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { CinematicIntro } from "@/components/cinematic-intro";
import { HeritageAvatar, KolamCorner, KolamDivider } from "@/components/kolam-ornament";
import { HERITAGE_LEADERBOARD } from "@/lib/community";
import { computeLevel, usePlayer } from "@/lib/store/player-context";

const HeroBoardShowcase = dynamic(
  () => import("@/components/three/hero-board-showcase").then((m) => m.HeroBoardShowcase),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[280px] sm:h-[360px] lg:h-[410px] grid place-items-center text-sm text-[#e8cfab]">
        Carving 3D teakwood board…
      </div>
    ),
  }
);

let introShownThisPageLoad = false;

export default function LandingPage() {
  const { t, lang, dialogueEnabled, stats, displayName, character, profile } = usePlayer();
  const [showIntro, setShowIntro] = useState(!introShownThisPageLoad);

  const dismissIntro = useCallback(() => {
    introShownThisPageLoad = true;
    setShowIntro(false);
  }, []);

  const levelInfo = useMemo(() => computeLevel(stats.xp), [stats.xp]);
  const previewLeaders = useMemo(() => {
    const entries = [...HERITAGE_LEADERBOARD];
    if (profile || stats.xp > 0) {
      entries.push({
        id: "you",
        name: `${displayName} (You)`,
        character,
        xp: stats.xp,
        wins: stats.wins,
        matches: stats.matchesPlayed,
        seedsCaptured: stats.totalSeedsCaptured,
      });
    }
    return entries.sort((a, b) => b.xp - a.xp).slice(0, 5);
  }, [character, displayName, profile, stats]);

  return (
    <div className="space-y-12">
      {showIntro && (
        <CinematicIntro dialogueEnabled={dialogueEnabled} onDone={dismissIntro} />
      )}

      {/* Hero Section */}
      <section className="teak-panel p-6 sm:p-10 lg:p-14">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <KolamCorner position="bl" />
        <KolamCorner position="br" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="eyebrow-tag">
              <span className="eyebrow-dot" />
              {t.eyebrow}
            </div>

            <div className="space-y-2">
              <p className="font-heritage text-lg sm:text-xl text-[#e7c278] tracking-wide m-0">
                பல்லாங்குழி · PALLANGUZHI ONLINE
              </p>
              <h1 className="font-heritage text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] tracking-tight text-[#fff5e2] m-0">
                {t.heroTitle1}{" "}
                <span className="block text-[#e7c278] italic font-medium mt-1">
                  {t.heroTitle2}
                </span>
              </h1>
            </div>

            <p className="text-sm sm:text-base leading-relaxed text-[#e4cbb0] max-w-xl m-0">
              {t.heroLede}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/play" className="btn-gold">
                {t.playNow} <span aria-hidden="true">→</span>
              </Link>
              <Link href="/play?mode=quick" className="btn-teak">
                {t.quickMatch}
              </Link>
              <Link
                href="/how-to-play"
                className="btn-ivory !bg-transparent !text-[#f5dfb0] !border-[#9b6b3b] hover:!bg-white/5"
              >
                {t.exploreRules}
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#cbb08c]">
              <span>✦ 100% Free-to-Play</span>
              <span>✦ Authoritative 1v1 Multiplayer</span>
              <span>✦ Tamil &amp; English</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="rounded-2xl border border-[#d6a24b]/35 bg-gradient-to-b from-[#2e1a12]/80 to-[#140a07]/90 p-3 shadow-inner">
              <HeroBoardShowcase />
              <div className="flex items-center justify-between px-3 pb-1 text-[11px] text-[#d9bc92]">
                <span>Handcrafted 14-Pit Teakwood Board</span>
                <span>70 Manjadi Seeds · 5-Seed Rules</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How to Play Section */}
      <section className="space-y-6">
        <div className="text-center space-y-2">
          <div className="eyebrow-tag justify-center">TRADITIONAL TAMIL FIVE-SEED RULES</div>
          <h2 className="font-heritage text-3xl sm:text-4xl font-semibold m-0">
            {lang === "ta" ? "பல்லாங்குழி விளையாடும் முறை" : "How Pallanguzhi Is Played"}
          </h2>
          <KolamDivider className="max-w-xs mx-auto" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              step: "01",
              title: lang === "ta" ? "இடஞ்சுழி விதைப்பு" : "Anticlockwise Sowing & Relay",
              desc:
                lang === "ta"
                  ? "உங்கள் வரிசையில் உள்ள குழியிலிருந்து விதைகளை எடுத்து, ஒவ்வொரு குழியிலும் ஒன்றாக இடஞ்சுழியாக இடுங்கள். கை காலியானால் அடுத்த குழியில் உள்ள விதைகளை எடுத்துத் தொடருங்கள்."
                  : "Lift all seeds from any pit on your side and sow one by one anticlockwise. When your hand empties, pick up from the very next pit to keep the relay alive.",
            },
            {
              step: "02",
              title: lang === "ta" ? "பசு (4 விதைகள்)" : "Pasu — Four Seeds",
              desc:
                lang === "ta"
                  ? "எந்தக் குழியிலாவது 4 விதைகள் சேர்ந்தால் அது 'பசு' ஆகும். அந்த விதைகள் உடனே குழி உரிமையாளருக்குக் கிடைக்கும்."
                  : "Whenever any pit reaches exactly 4 seeds during sowing, it becomes a Pasu—captured immediately by that pit’s owner (or by the mover if it was their final seed).",
            },
            {
              step: "03",
              title: lang === "ta" ? "வெற்றுக் குழி பிடிப்பு" : "Empty-Pit & Opposite Capture",
              desc:
                lang === "ta"
                  ? "கடைசி விதைக்கு அடுத்த குழி காலியாக இருந்தால், அதற்கடுத்த குழியில் உள்ள விதைகளையும் அதன் எதிர்க்குழி விதைகளையும் கைப்பற்றலாம்."
                  : "If your hand ends before an empty pit, your turn ends and you capture all seeds in the pit beyond it—plus the seeds directly opposite across the board.",
            },
          ].map((card) => (
            <div key={card.step} className="heritage-card p-6 space-y-3">
              <span className="heritage-badge">Step {card.step}</span>
              <h3 className="font-heritage text-xl font-semibold m-0">{card.title}</h3>
              <p className="text-sm leading-relaxed text-[var(--text-muted)] m-0">{card.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features & Three Selectable Characters */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 heritage-card p-6 sm:p-8 space-y-5">
          <div className="eyebrow-tag">CRAFTED FOR HERITAGE PLAY</div>
          <h2 className="font-heritage text-2xl sm:text-3xl font-semibold m-0">
            Three Animated Traditional Players
          </h2>
          <p className="text-sm text-[var(--text-muted)] m-0 leading-relaxed">
            Sit across a polished South Indian teakwood board with expressive 3D characters wearing
            authentic Tamil attire—or switch to our 2D illustrated craft board anytime.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            {(
              [
                {
                  role: "male" as const,
                  name: t.characters.male,
                  detail: "Crisp white veshti, angavastram & gold border",
                },
                {
                  role: "female" as const,
                  name: t.characters.female,
                  detail: "Peacock teal silk saree with temple jewelry",
                },
                {
                  role: "ammachi" as const,
                  name: t.characters.ammachi,
                  detail: "Warm Tamil grandmother, mentor & AI opponent",
                },
              ] as const
            ).map((char) => (
              <div
                key={char.role}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col items-center text-center gap-2.5"
              >
                <HeritageAvatar role={char.role} size={64} active />
                <strong className="text-sm font-semibold">{char.name}</strong>
                <span className="text-xs text-[var(--text-muted)] leading-snug">{char.detail}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Community & Leaderboard Preview */}
        <div className="lg:col-span-5 heritage-card p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="eyebrow-tag">SABAI LEADERBOARD</div>
              <Link href="/leaderboard" className="text-xs font-semibold text-[var(--accent)] no-underline">
                View all →
              </Link>
            </div>
            <h2 className="font-heritage text-2xl font-semibold m-0">Top Heritage Players</h2>

            <div className="space-y-2.5">
              {previewLeaders.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border ${
                    entry.id === "you"
                      ? "border-[var(--gold-500)] bg-[var(--gold-500)]/10"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center text-xs font-bold text-[var(--accent)]">
                      #{idx + 1}
                    </span>
                    <HeritageAvatar role={entry.character} size={32} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate m-0">{entry.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)] m-0">
                        {entry.wins} wins · {entry.matches} matches
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[var(--accent)]">{entry.xp} XP</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">
              Your Rank: <strong>Lv. {levelInfo.level} {levelInfo.title}</strong>
            </span>
            <Link href="/dashboard" className="btn-ivory !py-1.5 !px-3 !text-xs">
              Dashboard →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
